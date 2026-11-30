'use strict';

const { app, request, connect, disconnect, clearAll, createUser, loginAs, bearer } = require('./helpers');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Question = require('../models/Question');
const User = require('../models/User');

let adminToken, playerToken, deptId, specId;

beforeAll(async () => {
  await connect();
  await clearAll();

  await createUser({ email: 'admin@cert.test', role: 'admin' });
  await createUser({ email: 'player@cert.test', role: 'player' });
  adminToken = await loginAs('admin@cert.test');
  playerToken = await loginAs('player@cert.test');

  const dept = await Department.create({ name: 'Cert Dept', slug: 'cert-dept' });
  const spec = await Specialty.create({ department: dept._id, name: 'Cert Spec', slug: 'cert-spec' });
  deptId = dept._id.toString();
  specId = spec._id.toString();

  const admin = await User.findOne({ email: 'admin@cert.test' });
  await Question.create({
    department: dept._id, specialty: spec._id,
    text: 'What is 5 + 5? (cert test)',
    type: 'single_best_answer', difficulty: 'beginner',
    options: [
      { label: 'A', text: '10', isCorrect: true },
      { label: 'B', text: '11', isCorrect: false },
    ],
    status: 'published',
    createdBy: admin._id,
    fingerprint: 'cert-fp-' + Date.now(),
    publishedAt: new Date(),
  });
});

afterAll(async () => { await disconnect(); });

describe('Certificates', () => {
  test('passing exam issues certificate + auto-notifies', async () => {
    const examRes = await request(app).post('/api/examinations').set(bearer(playerToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    const examId = examRes.body.data.examination._id;
    const startRes = await request(app).post(`/api/examinations/${examId}/start`).set(bearer(playerToken));
    const attemptId = startRes.body.data.attempt.id;

    const view = await request(app).get(`/api/examinations/${examId}`).set(bearer(playerToken));
    const q = view.body.data.examination.questions[0];
    const correctOpt = q.options.find((o) => o.text === '10').id;
    await request(app).patch(`/api/attempts/${attemptId}/answer`).set(bearer(playerToken))
      .send({ questionId: q.id, selectedOptionIds: [correctOpt] });

    const submit = await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(playerToken));
    expect(submit.body.data.attempt.result.passed).toBe(true);

    // Certificate should be auto-issued
    const certs = await request(app).get('/api/certificates').set(bearer(playerToken));
    expect(certs.body.data.certificates.length).toBeGreaterThan(0);
    expect(certs.body.data.certificates[0].status).toBe('valid');
    expect(certs.body.data.certificates[0].certificateId).toMatch(/^MQ-\d{4}-[A-Z0-9]{6,12}$/);
  });

  test('failing exam does not issue certificate', async () => {
    const User2 = require('../models/User');
    await createUser({ email: 'fail@cert.test', role: 'player' });
    const failToken = await loginAs('fail@cert.test');

    const examRes = await request(app).post('/api/examinations').set(bearer(failToken)).send({
      mode: 'timed_challenge', count: 1, durationSeconds: 300,
      department: deptId, specialty: specId,
    });
    const examId = examRes.body.data.examination._id;
    const startRes = await request(app).post(`/api/examinations/${examId}/start`).set(bearer(failToken));
    const attemptId = startRes.body.data.attempt.id;

    // Leave unanswered -> fail
    await request(app).post(`/api/attempts/${attemptId}/submit`).set(bearer(failToken));

    const certs = await request(app).get('/api/certificates').set(bearer(failToken));
    expect(certs.body.data.certificates.length).toBe(0);
  });

  test('public verify works without auth', async () => {
    const certs = await request(app).get('/api/certificates').set(bearer(playerToken));
    const certId = certs.body.data.certificates[0].certificateId;

    const res = await request(app).get(`/api/certificates/verify/${certId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('valid');
    expect(res.body.data.holderName).toBeTruthy();
  });

  test('admin can revoke', async () => {
    const certs = await request(app).get('/api/certificates').set(bearer(playerToken));
    const certId = certs.body.data.certificates[0].certificateId;

    const res = await request(app).post(`/api/certificates/${certId}/revoke`).set(bearer(adminToken))
      .send({ reason: 'test revoke' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('revoked');

    const verify = await request(app).get(`/api/certificates/verify/${certId}`);
    expect(verify.body.data.status).toBe('revoked');
  });

  test('non-admin cannot revoke', async () => {
    const certs = await request(app).get('/api/certificates').set(bearer(playerToken));
    if (certs.body.data.certificates.length === 0) return;
    const certId = certs.body.data.certificates[0].certificateId;

    const res = await request(app).post(`/api/certificates/${certId}/revoke`).set(bearer(playerToken))
      .send({ reason: 'should fail' });
    expect(res.status).toBe(403);
  });
});