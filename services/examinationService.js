'use strict';

const mongoose = require('mongoose');
const Examination = require('../models/Examination');
const Question = require('../models/Question');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const appConfig = require('../config/app');
const geminiService = require('./geminiService');
const { fingerprint } = require('../utils/fingerprint');
const { QUESTION_STATUS, EXAM_MODE } = require('../utils/constants');
const { DEFAULT_THRESHOLDS } = require('../utils/grading');

function toObjectIdOrNull(v) {
  if (!v) return null;
  if (v instanceof mongoose.Types.ObjectId) return v;
  if (typeof v === 'string' && mongoose.Types.ObjectId.isValid(v)) {
    return new mongoose.Types.ObjectId(v);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Curated bank exam
// ---------------------------------------------------------------------------
async function createExamination(params) {
  const {
    userId, department, specialty, topic, difficulty,
    count, durationSeconds, mode,
    title, thresholds = {}, allowResume = true, shuffleQuestions = true,
  } = params;

  const filter = { status: QUESTION_STATUS.PUBLISHED };
  const deptId = toObjectIdOrNull(department);
  const specId = toObjectIdOrNull(specialty);
  const topId = toObjectIdOrNull(topic);
  if (deptId) filter.department = deptId;
  if (specId) filter.specialty = specId;
  if (topId) filter.topic = topId;
  if (difficulty) filter.difficulty = difficulty;

  const pipeline = [
    { $match: filter },
    { $sample: { size: Number(count) } },
    { $project: { _id: 1, options: 1 } },
  ];
  const pool = await Question.aggregate(pipeline);
  if (pool.length === 0) {
    const err = new Error('No published questions match the selected filters');
    err.status = 400;
    err.code = 'NO_QUESTIONS_AVAILABLE';
    throw err;
  }

  const frozenQuestions = pool.map((q, idx) => {
    const correctOptionIds = (q.options || [])
      .filter((o) => o.isCorrect === true)
      .map((o) => o._id);
    return { question: q._id, correctOptionIds, order: idx };
  });

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + Number(durationSeconds) * 1000);
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };

  const doc = await Examination.create({
    user: userId,
    title: (title && title.trim()) || `Practice Exam — ${startedAt.toISOString().slice(0, 10)}`,
    mode,
    source: 'bank',
    department: deptId || null,
    specialty: specId || null,
    topic: topId || null,
    difficulty: difficulty || null,
    durationSeconds: Number(durationSeconds),
    startedAt,
    expiresAt,
    questions: frozenQuestions,
    totalQuestions: frozenQuestions.length,
    passingScore: t.passingScore,
    meritScore: t.meritScore,
    distinctionScore: t.distinctionScore,
    excellentScore: t.excellentScore,
    allowResume,
    shuffleQuestions,
  });

  return doc;
}

// ---------------------------------------------------------------------------
// Curated-by-ids (admin)
// ---------------------------------------------------------------------------
async function createFromIds(params) {
  const { userId, questionIds, durationSeconds, mode, title, thresholds = {} } = params;

  if (!Array.isArray(questionIds) || questionIds.length === 0) {
    const err = new Error('questionIds must be a non-empty array');
    err.status = 400;
    err.code = 'NO_QUESTION_IDS';
    throw err;
  }

  const objectIds = questionIds.map((id) => toObjectIdOrNull(id)).filter(Boolean);
  if (objectIds.length === 0) {
    const err = new Error('No valid questionIds provided');
    err.status = 400;
    err.code = 'NO_QUESTION_IDS';
    throw err;
  }

  const questions = await Question.find({
    _id: { $in: objectIds },
    status: QUESTION_STATUS.PUBLISHED,
  }).select('_id options');

  if (questions.length === 0) {
    const err = new Error('None of the provided questions are published');
    err.status = 400;
    err.code = 'NO_QUESTIONS_AVAILABLE';
    throw err;
  }

  const frozenQuestions = questions.map((q, idx) => ({
    question: q._id,
    correctOptionIds: (q.options || []).filter((o) => o.isCorrect === true).map((o) => o._id),
    order: idx,
  }));

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + Number(durationSeconds) * 1000);
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };

  return Examination.create({
    user: userId,
    title: (title && title.trim()) || `Curated Exam — ${startedAt.toISOString().slice(0, 10)}`,
    mode,
    source: 'bank',
    durationSeconds: Number(durationSeconds),
    startedAt,
    expiresAt,
    questions: frozenQuestions,
    totalQuestions: frozenQuestions.length,
    passingScore: t.passingScore,
    meritScore: t.meritScore,
    distinctionScore: t.distinctionScore,
    excellentScore: t.excellentScore,
  });
}

// ---------------------------------------------------------------------------
// AI on-demand exam
// ---------------------------------------------------------------------------
async function createAIExamination(params) {
  const {
    userId, department, specialty, difficulty,
    count = 3, durationSeconds = 600, mode = 'practice',
    title, thresholds = {},
  } = params;

  // ---- 1. Load taxonomy ----
  const dept = await Department.findById(department);
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 400; err.code = 'INVALID_DEPARTMENT';
    throw err;
  }

  let spec = null;
  if (specialty) {
    spec = await Specialty.findById(specialty);
    if (!spec) {
      const err = new Error('Specialty not found');
      err.status = 400; err.code = 'INVALID_SPECIALTY';
      throw err;
    }
    if (spec.department.toString() !== dept._id.toString()) {
      const err = new Error('Specialty does not belong to department');
      err.status = 400; err.code = 'SPECIALTY_DEPARTMENT_MISMATCH';
      throw err;
    }
  } else {
    spec = await Specialty.findOne({ department: dept._id }).sort({ displayOrder: 1 });
  }

  const targetCount = Math.min(10, Math.max(1, Number(count) || 3));

  // ---- 2. One fast AI attempt (30s timeout inside geminiService) ----
  let collected = [];
  let aiError = null;
  try {
    const result = await geminiService.generateFastQuestions({
      departmentName: dept.name,
      specialtyName: spec ? spec.name : null,
      difficulty: difficulty || 'intermediate',
      count: targetCount,
      userId,
    });
    collected = (result.questions || []).slice(0, targetCount);
  } catch (err) {
    aiError = err;
    console.warn('[createAIExamination] AI failed:', err.code || 'AI_ERROR', '-', err.message);
  }

  // ---- 3. Fallback: curated bank with cascade from specific to broad ----
  if (collected.length === 0) {
    console.warn('[createAIExamination] AI failed (' + (aiError ? aiError.code || 'AI_ERROR' : 'unknown') + ') — trying curated bank cascade');

    // Cascade: broaden the filter only WITHIN the user's chosen scope.
    //   - If user chose a specialty, we ONLY try (dept + spec + difficulty) → (dept + spec).
    //   - If user chose only a department, we try (dept + difficulty) → (dept) → (any).
    // This guarantees we NEVER silently return questions from a different specialty
    // when the user explicitly selected one.
    const userChoseSpecialty = !!spec;
    const cascade = [
      {
        label: 'exact',
        department: dept._id.toString(),
        specialty: spec ? spec._id.toString() : null,
        difficulty: difficulty || null,
      },
      {
        label: 'ignore-difficulty',
        department: dept._id.toString(),
        specialty: spec ? spec._id.toString() : null,
        difficulty: null,
      },
    ];

    if (!userChoseSpecialty) {
      // Only widen past the department when the user didn't pick a specialty
      cascade.push({ label: 'any-difficulty', department: dept._id.toString(), specialty: null, difficulty: null });
      cascade.push({ label: 'any-published', department: null, specialty: null, difficulty: null });
    }

    let fallbackExam = null;
    let lastBankError = null;

    for (const step of cascade) {
      try {
        fallbackExam = await createExamination({
          userId,
          department: step.department,
          specialty: step.specialty,
          difficulty: step.difficulty,
          count: targetCount,
          durationSeconds,
          mode: mode || 'practice',
          title: title || ('Exam — ' + dept.name + (spec ? ' / ' + spec.name : '')),
          thresholds,
        });
        console.warn('[createAIExamination] fallback succeeded at step:', step.label);
        fallbackExam.source = 'ai_fallback_curated';
        await fallbackExam.save();
        return fallbackExam;
      } catch (bankErr) {
        lastBankError = bankErr;
        if (bankErr.code !== 'NO_QUESTIONS_AVAILABLE') throw bankErr;
      }
    }

    // All cascade steps failed
    let message;
    let errorCode = 'AI_AND_BANK_BOTH_FAILED';

    if (lastBankError && lastBankError.code === 'NO_QUESTIONS_AVAILABLE') {
      if (userChoseSpecialty) {
        // User picked a specialty — be honest that nothing exists for it
        message = 'AI could not generate questions right now, AND there are no curated ' +
          spec.name + ' questions available yet. ' +
          'Try again in a moment, or go back and select a different specialty.';
        errorCode = 'SPECIALTY_EMPTY';
      } else {
        message = 'AI could not generate questions right now, AND the curated question bank ' +
          'is completely empty (0 published questions). ' +
          'Try again in a moment, or ask an admin to seed the bank.';
      }
      if (aiError) message += ' (AI error: ' + aiError.message + ')';
    } else {
      message = (aiError ? 'AI generation failed: ' + aiError.message + '. ' : '') +
        'Curated bank fallback also failed: ' + (lastBankError ? lastBankError.message : 'unknown');
    }

    const err = new Error(message);
    err.status = 502;
    err.code = errorCode;
    err.details = {
      aiError: aiError ? { code: aiError.code, message: aiError.message } : null,
      specialtyChosen: userChoseSpecialty,
      specialtyName: spec ? spec.name : null,
    };
    throw err;
  }

  // ---- 4. Save AI questions as ephemeral ----
  const savedQuestions = [];
  for (const aiQ of collected) {
    const options = (aiQ.options || []).map((o) => ({
      label: String(o.label || '').trim().toUpperCase(),
      text: String(o.text || '').trim(),
      isCorrect: o.isCorrect === true,
    }));
    const fp = fingerprint({ text: aiQ.text, options });

    try {
      const doc = await Question.create({
        department: dept._id,
        specialty: spec ? spec._id : (await Specialty.findOne({ department: dept._id }))._id,
        text: aiQ.text,
        type: aiQ.type || 'single_best_answer',
        difficulty: aiQ.difficulty || difficulty || 'intermediate',
        options,
        explanation: aiQ.explanation || { correctReason: '', wrongReasons: {}, concept: '', clinicalRelevance: '', examTip: '', furtherReading: [] },
        learningObjectives: Array.isArray(aiQ.learningObjectives) ? aiQ.learningObjectives : [],
        references: Array.isArray(aiQ.references) ? aiQ.references : [],
        status: 'ephemeral',
        source: 'ai_generated',
        createdBy: userId,
        fingerprint: fp,
        aiMetadata: {
          model: appConfig.gemini.model,
          generatedAt: new Date(),
          topicHint: (aiQ.topicHint || '').slice(0, 200),
        },
      });
      savedQuestions.push(doc);
    } catch (err) {
      console.error('[createAIExamination] failed to save generated question:', err.message);
    }
  }

  if (savedQuestions.length === 0) {
    const err = new Error('All AI-generated questions failed validation');
    err.status = 502;
    err.code = 'AI_VALIDATION_FAILED';
    throw err;
  }

  // ---- 5. Create the examination ----
  const frozenQuestions = savedQuestions.map((q, idx) => ({
    question: q._id,
    correctOptionIds: q.options.filter((o) => o.isCorrect === true).map((o) => o._id),
    order: idx,
  }));

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + Number(durationSeconds) * 1000);
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };

  const defaultTitle = 'AI Exam — ' + dept.name + (spec ? ' / ' + spec.name : '');

  return Examination.create({
    user: userId,
    title: (title && title.trim()) || defaultTitle,
    mode,
    source: 'ai_on_demand',
    department: dept._id,
    specialty: spec ? spec._id : null,
    difficulty: difficulty || null,
    durationSeconds: Number(durationSeconds),
    startedAt,
    expiresAt,
    questions: frozenQuestions,
    totalQuestions: frozenQuestions.length,
    passingScore: t.passingScore,
    meritScore: t.meritScore,
    distinctionScore: t.distinctionScore,
    excellentScore: t.excellentScore,
    allowResume: true,
    shuffleQuestions: true,
  });
}

// ---------------------------------------------------------------------------
// Readers
// ---------------------------------------------------------------------------
async function getUserExamination(examId, userId) {
  const exam = await Examination.findOne({ _id: examId, user: userId })
    .populate('department', 'name slug')
    .populate('specialty', 'name slug');
  if (!exam) {
    const err = new Error('Examination not found');
    err.status = 404;
    err.code = 'EXAM_NOT_FOUND';
    throw err;
  }
  return exam;
}

async function getPlayerExamination(examId, userId) {
  const exam = await getUserExamination(examId, userId);

  const ids = exam.questions.slice().sort((a, b) => a.order - b.order).map((q) => q.question);
  const docs = await Question.find({ _id: { $in: ids } });
  const byId = new Map(docs.map((d) => [d._id.toString(), d]));

  return {
    id: exam._id.toString(),
    title: exam.title,
    mode: exam.mode,
    source: exam.source || 'bank',
    durationSeconds: exam.durationSeconds,
    startedAt: exam.startedAt,
    expiresAt: exam.expiresAt,
    totalQuestions: exam.totalQuestions,
    completed: exam.completed,
    questions: exam.questions
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((entry) => {
        const q = byId.get(entry.question.toString());
        return q ? q.toPlayerJSON() : null;
      })
      .filter(Boolean),
  };
}

module.exports = {
  createExamination,
  createFromIds,
  createAIExamination,
  getUserExamination,
  getPlayerExamination,
};