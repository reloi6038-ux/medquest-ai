'use strict';

const { app, request, connect, disconnect, clearAll, createUser, loginAs, bearer } = require('./helpers');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Question = require('../models/Question');

let adminToken, playerToken, deptId, specId, questionId;

beforeAll(async () => {
  await connect();
  await clearAll();

  await createUser({ email: 'admin@exam.test', role: 'admin' });
  await createUser({ email: 'player@exam.test', role: 'player' });
  adminToken = await loginAs('admin@exam.test');
  playerToken = await loginAs('player@exam.test');

  const dept = await Department.create({ name: 'Test Dept', slug: 'test-dept' });
  const spec = await Specialty.create({ department: dept._id, name: 'Test Spec', slug: 'test-spec' });
  deptId = dept._id.toString();
  specId = spec._id.toString();

  // Get a real admin user id for createdBy
  const User = require('../models/User');
  const admin = await User.findOne({ email: 'admin@exam.test' });

  const q = await Question.create({
    department: dept._id, specialty: spec._id,
    text: 'What is 2 + 2? (exam test)',
    type: 'single_best_answer', difficulty: 'beginner',
    options: [
      { label: 'A', text: '4', isCorrect: true },
      { label: 'B', text: '5', isCorrect: false },
    ],
    status: 'published',
    createdBy: admin._id,
    fingerprint: 'exam-test-fp-' + Date.now(),
    publishedAt: new Date(),
  });
  questionId = q._id.toString();
});

afterAll(async () => { await disconnect(); });

describe('Exam flow', () => {
  test('player can create an examination', async () => {
    const res = await request(app).post('/api/examinations').set(bearer(playerToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.examination.totalQuestions).toBe(1);
  });

  test('full flow: create exam -> start -> answer -> submit', async () => {
    const examRes = await request(app).post('/api/examinations').set(bearer(playerToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    const examId = examRes.body.data.examination._id;

    const startRes = await request(app).post(`/api/examinations/${examId}/start`).set(bearer(playerToken));
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.attempt.id;

    const view = await request(app).get(`/api/examinations/${examId}`).set(bearer(playerToken));
    expect(view.status).toBe(200);
    const q = view.body.data.examination.questions[0];
    expect(q.options.some((o) => o.isCorrect)).toBe(false); // player view hides answers

    const correctOpt = q.options.find((o) => o.text === '4').id;
    await request(app).patch(`/api/attempts/${attemptId}/answer`).set(bearer(playerToken))
      .send({ questionId: q.id, selectedOptionIds: [correctOpt] });

    const submit = await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(playerToken));
    expect(submit.status).toBe(200);
    expect(submit.body.data.attempt.result.correct).toBe(1);
    expect(submit.body.data.attempt.result.percentage).toBe(100);
    expect(submit.body.data.attempt.result.passed).toBe(true);
  });

  test('submit is idempotent', async () => {
    const examRes = await request(app).post('/api/examinations').set(bearer(playerToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    const examId = examRes.body.data.examination._id;
    const startRes = await request(app).post(`/api/examinations/${examId}/start`).set(bearer(playerToken));
    const attemptId = startRes.body.data.attempt.id;

    const s1 = await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(playerToken));
    const s2 = await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(playerToken));
    expect(s1.body.data.attempt.result.percentage).toBe(s2.body.data.attempt.result.percentage);
  });

  test('cannot save answer after submit', async () => {
    const examRes = await request(app).post('/api/examinations').set(bearer(playerToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    const examId = examRes.body.data.examination._id;
    const startRes = await request(app).post(`/api/examinations/${examId}/start`).set(bearer(playerToken));
    const attemptId = startRes.body.data.attempt.id;

    await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(playerToken));

    const view = await request(app).get(`/api/examinations/${examId}`).set(bearer(playerToken));
    const q = view.body.data.examination.questions[0];

    const res = await request(app).patch(`/api/attempts/${attemptId}/answer`).set(bearer(playerToken))
      .send({ questionId: q.id, selectedOptionIds: [] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ATTEMPT_LOCKED');
  });
});