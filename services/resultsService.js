'use strict';

/**
 * services/resultsService.js
 * ---------------------------------------------------------------------------
 * Read-only assembly of a submitted attempt into a full review payload.
 *
 * Returns:
 *   {
 *     attempt: { id, status, startedAt, submittedAt, submissionMethod },
 *     examination: { title, mode, department, specialty },
 *     result: { totalQuestions, correct, incorrect, unanswered, percentage,
 *               grade, passed, timeTakenSeconds, byDepartment, bySpecialty },
 *     questions: [
 *       { order, question, playerSelectedIds, correctOptionIds, isCorrect,
 *         playerAnswerText, correctAnswerText, explanation, references }
 *     ]
 *   }
 *
 * Safe for the owning user only — caller must verify ownership.
 * ---------------------------------------------------------------------------
 */

const Examination = require('../models/Examination');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Question = require('../models/Question');

function optionTextById(options, id) {
  const o = options.find((x) => x._id.toString() === String(id));
  return o ? o.text : null;
}

async function buildResults({ attemptId, userId }) {
  const attempt = await ExaminationAttempt.findOne({ _id: attemptId, user: userId });
  if (!attempt) {
    const err = new Error('Attempt not found');
    err.status = 404;
    err.code = 'ATTEMPT_NOT_FOUND';
    throw err;
  }
  if (attempt.status === 'in_progress') {
    const err = new Error('Attempt is still in progress');
    err.status = 409;
    err.code = 'ATTEMPT_IN_PROGRESS';
    throw err;
  }

  const exam = await Examination.findById(attempt.examination)
    .populate('department', 'name slug')
    .populate('specialty', 'name slug');

  if (!exam) {
    const err = new Error('Linked examination missing');
    err.status = 500;
    err.code = 'EXAM_MISSING';
    throw err;
  }

  // Load all questions with full fields (including isCorrect and explanation)
  const qids = exam.questions.map((q) => q.question);
  const questions = await Question.find({ _id: { $in: qids } })
    .select('+options.isCorrect')
    .populate('department', 'name slug')
    .populate('specialty', 'name slug')
    .populate('topic', 'name slug');
  const qMap = new Map(questions.map((q) => [q._id.toString(), q]));

  // Index answers by question id
  const ansMap = new Map();
  for (const a of attempt.answers) {
    ansMap.set(a.question.toString(), a);
  }

  // Build per-question review rows in exam order
  const reviewRows = [];
  for (const entry of exam.questions.slice().sort((a, b) => a.order - b.order)) {
    const qid = entry.question.toString();
    const q = qMap.get(qid);
    if (!q) continue;
    const ans = ansMap.get(qid);
    const selectedIds = ans ? ans.selectedOptionIds.map((x) => x.toString()) : [];
    const correctIds = entry.correctOptionIds.map((x) => x.toString());
    const isAnswered = selectedIds.length > 0;
    const isCorrect = isAnswered && selectedIds.length === correctIds.length &&
      selectedIds.every((id) => correctIds.includes(id));

    const playerAnswerText = selectedIds.map((id) => optionTextById(q.options, id)).filter(Boolean);
    const correctAnswerText = correctIds.map((id) => optionTextById(q.options, id)).filter(Boolean);
    const wrongReasons = q.explanation && q.explanation.wrongReasons
      ? Object.fromEntries(q.explanation.wrongReasons)
      : {};

    reviewRows.push({
      order: entry.order,
      questionId: qid,
      text: q.text,
      type: q.type,
      difficulty: q.difficulty,
      options: q.options.map((o) => ({
        id: o._id.toString(),
        label: o.label,
        text: o.text,
        isCorrect: o.isCorrect === true,
      })),
      playerSelectedIds: selectedIds,
      correctOptionIds: correctIds,
      isAnswered,
      isCorrect,
      playerAnswerText,
      correctAnswerText,
      explanation: {
        correctReason: q.explanation.correctReason || '',
        wrongReasons,
        concept: q.explanation.concept || '',
        clinicalRelevance: q.explanation.clinicalRelevance || '',
        examTip: q.explanation.examTip || '',
        furtherReading: q.explanation.furtherReading || [],
      },
      learningObjectives: q.learningObjectives,
      references: q.references,
      department: q.department,
      specialty: q.specialty,
      topic: q.topic,
    });
  }

  // Look up department/specialty names for the byDept/bySpec breakdown
  // (they are stored as ObjectIds on attempt.result).
  const Department = require('../models/Department');
  const Specialty = require('../models/Specialty');
  const deptIds = (attempt.result.byDepartment || []).map((x) => x.department).filter(Boolean);
  const specIds = (attempt.result.bySpecialty || []).map((x) => x.specialty).filter(Boolean);
  const [depts, specs] = await Promise.all([
    Department.find({ _id: { $in: deptIds } }).select('name slug').lean(),
    Specialty.find({ _id: { $in: specIds } }).select('name slug').lean(),
  ]);
  const deptName = new Map(depts.map((d) => [d._id.toString(), d]));
  const specName = new Map(specs.map((s) => [s._id.toString(), s]));

  const byDepartment = (attempt.result.byDepartment || []).map((x) => ({
    id: x.department ? x.department.toString() : null,
    name: x.department ? (deptName.get(x.department.toString()) || {}).name || 'Unknown' : 'Unknown',
    correct: x.correct,
    total: x.total,
    percentage: x.total > 0 ? Number(((x.correct / x.total) * 100).toFixed(2)) : 0,
  }));
  const bySpecialty = (attempt.result.bySpecialty || []).map((x) => ({
    id: x.specialty ? x.specialty.toString() : null,
    name: x.specialty ? (specName.get(x.specialty.toString()) || {}).name || 'Unknown' : 'Unknown',
    correct: x.correct,
    total: x.total,
    percentage: x.total > 0 ? Number(((x.correct / x.total) * 100).toFixed(2)) : 0,
  }));

  return {
    attempt: {
      id: attempt._id.toString(),
      status: attempt.status,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      submissionMethod: attempt.submissionMethod,
    },
    examination: {
      id: exam._id.toString(),
      title: exam.title,
      mode: exam.mode,
      source: exam.source || 'bank',
      department: exam.department,
      specialty: exam.specialty,
      passingScore: exam.passingScore,
      meritScore: exam.meritScore,
      distinctionScore: exam.distinctionScore,
      excellentScore: exam.excellentScore,
    },
    result: {
      totalQuestions: attempt.result.totalQuestions,
      correct: attempt.result.correct,
      incorrect: attempt.result.incorrect,
      unanswered: attempt.result.unanswered,
      percentage: attempt.result.percentage,
      grade: attempt.result.grade,
      passed: attempt.result.passed,
      timeTakenSeconds: attempt.result.timeTakenSeconds,
      byDepartment,
      bySpecialty,
    },
    questions: reviewRows,
  };
}

module.exports = { buildResults };