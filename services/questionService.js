'use strict';

/**
 * services/questionService.js
 * ---------------------------------------------------------------------------
 * Question bank business logic.
 *
 * Lifecycle:
 *   create -> draft | pending_review | approved | published
 *   Admin review flow is a later phase; this phase allows direct status set.
 *
 * Duplicate detection:
 *   Every question gets a fingerprint on save. The DB enforces unique
 *   fingerprints only for status='published'. A duplicate insert returns 409.
 *
 * Player safety:
 *   `listPublic` and `getPublicById` strip correctness + explanation.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Question = require('../models/Question');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Topic = require('../models/Topic');
const { fingerprint } = require('../utils/fingerprint');
const { QUESTION_STATUS, QUESTION_TYPE, DIFFICULTY } = require('../utils/constants');

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

async function assertRefs({ department, specialty, topic }) {
  const d = await Department.findById(department);
  if (!d) {
    const err = new Error('Department not found');
    err.status = 400;
    err.code = 'INVALID_DEPARTMENT';
    throw err;
  }
  const s = await Specialty.findById(specialty);
  if (!s) {
    const err = new Error('Specialty not found');
    err.status = 400;
    err.code = 'INVALID_SPECIALTY';
    throw err;
  }
  if (s.department.toString() !== d._id.toString()) {
    const err = new Error('Specialty does not belong to the selected department');
    err.status = 400;
    err.code = 'SPECIALTY_DEPARTMENT_MISMATCH';
    throw err;
  }
  if (topic) {
    const t = await Topic.findById(topic);
    if (!t) {
      const err = new Error('Topic not found');
      err.status = 400;
      err.code = 'INVALID_TOPIC';
      throw err;
    }
    if (t.specialty.toString() !== s._id.toString()) {
      const err = new Error('Topic does not belong to the selected specialty');
      err.status = 400;
      err.code = 'TOPIC_SPECIALTY_MISMATCH';
      throw err;
    }
  }
  return { department: d, specialty: s };
}

function normalizeOptionInput(rawOptions) {
  if (!Array.isArray(rawOptions)) return [];
  return rawOptions.map((o) => ({
    label: String(o.label || '').trim().toUpperCase(),
    text: String(o.text || '').trim(),
    isCorrect: o.isCorrect === true,
    imageUrl: String(o.imageUrl || '').trim(),
  }));
}

function computeFingerprint(question) {
  try {
    return fingerprint({
      text: question.text,
      options: question.options || [],
    });
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Public reads (players) — no correct answers exposed
// ---------------------------------------------------------------------------

async function listPublic({
  departmentId, specialtyId, topicId, difficulty, type,
  page = 1, limit = 20,
} = {}) {
  const filter = { status: QUESTION_STATUS.PUBLISHED };
  if (departmentId) filter.department = departmentId;
  if (specialtyId) filter.specialty = specialtyId;
  if (topicId) filter.topic = topicId;
  if (difficulty) filter.difficulty = difficulty;
  if (type) filter.type = type;

  const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
  const [items, total] = await Promise.all([
    Question.find(filter)
      .select('-options.isCorrect -explanation -aiMetadata.prompt')
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(Math.min(100, Math.max(1, limit)))
      .populate('department', 'name slug')
      .populate('specialty', 'name slug'),
    Question.countDocuments(filter),
  ]);

  return {
    questions: items.map((q) => ({
      id: q._id.toString(),
      text: q.text,
      type: q.type,
      difficulty: q.difficulty,
      department: q.department,
      specialty: q.specialty,
      options: q.options.map((o) => ({ label: o.label, text: o.text, imageUrl: o.imageUrl })),
    })),
    total,
    page: Math.max(1, page),
    limit: Math.min(100, Math.max(1, limit)),
  };
}

async function getPublicById(id) {
  const q = await Question.findOne({ _id: id, status: QUESTION_STATUS.PUBLISHED })
    .select('-options.isCorrect -explanation -aiMetadata.prompt')
    .populate('department', 'name slug')
    .populate('specialty', 'name slug')
    .populate('topic', 'name slug');
  if (!q) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  return q;
}

// ---------------------------------------------------------------------------
// Admin reads — full content
// ---------------------------------------------------------------------------

async function listAdmin({
  status, departmentId, specialtyId, topicId, difficulty, type,
  search, page = 1, limit = 20,
} = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (departmentId) filter.department = departmentId;
  if (specialtyId) filter.specialty = specialtyId;
  if (topicId) filter.topic = topicId;
  if (difficulty) filter.difficulty = difficulty;
  if (type) filter.type = type;
  if (search && search.trim()) {
    filter.$text = { $search: search.trim() };
  }

  const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
  const query = Question.find(filter)
    .select('+options.isCorrect') // admin needs to see correctness
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Math.min(100, Math.max(1, limit)))
    .populate('department', 'name slug')
    .populate('specialty', 'name slug')
    .populate('topic', 'name slug');

  const [items, total] = await Promise.all([query, Question.countDocuments(filter)]);
  return { questions: items, total, page: Math.max(1, page), limit: Math.min(100, Math.max(1, limit)) };
}

async function getAdminById(id) {
  const q = await Question.findById(id)
    .select('+options.isCorrect')
    .populate('department', 'name slug')
    .populate('specialty', 'name slug')
    .populate('topic', 'name slug');
  if (!q) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  return q;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

async function create(payload, userId) {
  const {
    department, specialty, topic = null,
    text, imageUrl = '', type = QUESTION_TYPE.SINGLE_BEST_ANSWER,
    difficulty, options = [], explanation = {},
    learningObjectives = [], references = [],
    status = QUESTION_STATUS.DRAFT, source,
  } = payload;

  await assertRefs({ department, specialty, topic });

  const normalizedOptions = normalizeOptionInput(options);
  const fp = computeFingerprint({ text, options: normalizedOptions });

  const doc = new Question({
    department, specialty, topic,
    text: String(text).trim(),
    imageUrl,
    type,
    difficulty,
    options: normalizedOptions,
    explanation: {
      correctReason: (explanation.correctReason || '').trim(),
      wrongReasons: explanation.wrongReasons || {},
      concept: (explanation.concept || '').trim(),
      clinicalRelevance: (explanation.clinicalRelevance || '').trim(),
      examTip: (explanation.examTip || '').trim(),
      furtherReading: Array.isArray(explanation.furtherReading) ? explanation.furtherReading : [],
    },
    learningObjectives: Array.isArray(learningObjectives) ? learningObjectives : [],
    references: Array.isArray(references) ? references : [],
    status,
    source: source || 'manual',
    createdBy: userId,
    fingerprint: fp,
    publishedAt: status === QUESTION_STATUS.PUBLISHED ? new Date() : undefined,
  });

  try {
    await doc.save();
  } catch (err) {
    if (err && err.code === 11000 && err.keyPattern && err.keyPattern.fingerprint) {
      const e = new Error('A published question with identical content already exists');
      e.status = 409;
      e.code = 'DUPLICATE_QUESTION';
      throw e;
    }
    throw err;
  }

  return doc;
}

async function update(id, patch) {
  const doc = await Question.findById(id).select('+options.isCorrect');
  if (!doc) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }

  // Check refs only if changed
  const nextDept = patch.department !== undefined ? patch.department : doc.department;
  const nextSpec = patch.specialty !== undefined ? patch.specialty : doc.specialty;
  const nextTopic = patch.topic !== undefined ? patch.topic : doc.topic;
  if (patch.department !== undefined || patch.specialty !== undefined || patch.topic !== undefined) {
    await assertRefs({ department: nextDept, specialty: nextSpec, topic: nextTopic });
  }

  if (typeof patch.text === 'string') doc.text = patch.text.trim();
  if (typeof patch.imageUrl === 'string') doc.imageUrl = patch.imageUrl;
  if (typeof patch.type === 'string') doc.type = patch.type;
  if (typeof patch.difficulty === 'string') doc.difficulty = patch.difficulty;
  if (Array.isArray(patch.options)) doc.options = normalizeOptionInput(patch.options);
  if (patch.explanation && typeof patch.explanation === 'object') {
    if (typeof patch.explanation.correctReason === 'string') doc.explanation.correctReason = patch.explanation.correctReason;
    if (patch.explanation.wrongReasons) doc.explanation.wrongReasons = patch.explanation.wrongReasons;
    if (typeof patch.explanation.concept === 'string') doc.explanation.concept = patch.explanation.concept;
    if (typeof patch.explanation.clinicalRelevance === 'string') doc.explanation.clinicalRelevance = patch.explanation.clinicalRelevance;
    if (typeof patch.explanation.examTip === 'string') doc.explanation.examTip = patch.explanation.examTip;
    if (Array.isArray(patch.explanation.furtherReading)) doc.explanation.furtherReading = patch.explanation.furtherReading;
  }
  if (Array.isArray(patch.learningObjectives)) doc.learningObjectives = patch.learningObjectives;
  if (Array.isArray(patch.references)) doc.references = patch.references;

  if (typeof patch.status === 'string' && patch.status !== doc.status) {
    doc.status = patch.status;
    if (patch.status === QUESTION_STATUS.PUBLISHED && !doc.publishedAt) doc.publishedAt = new Date();
  }

  // Recompute fingerprint whenever text or options change
  if (patch.text !== undefined || patch.options !== undefined) {
    doc.fingerprint = computeFingerprint({ text: doc.text, options: doc.options });
  }

  try {
    await doc.save();
  } catch (err) {
    if (err && err.code === 11000 && err.keyPattern && err.keyPattern.fingerprint) {
      const e = new Error('A published question with identical content already exists');
      e.status = 409;
      e.code = 'DUPLICATE_QUESTION';
      throw e;
    }
    throw err;
  }
  return doc;
}

async function remove(id) {
  const doc = await Question.findById(id);
  if (!doc) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  await Question.deleteOne({ _id: doc._id });
}

async function publish(id) {
  const doc = await Question.findById(id).select('+options.isCorrect');
  if (!doc) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  if (doc.status === QUESTION_STATUS.PUBLISHED) return doc;
  doc.status = QUESTION_STATUS.PUBLISHED;
  doc.publishedAt = doc.publishedAt || new Date();
  await doc.save();
  return doc;
}

async function archive(id) {
  const doc = await Question.findById(id);
  if (!doc) {
    const err = new Error('Question not found');
    err.status = 404;
    err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  doc.status = QUESTION_STATUS.ARCHIVED;
  await doc.save();
  return doc;
}

module.exports = {
  listPublic,
  getPublicById,
  listAdmin,
  getAdminById,
  create,
  update,
  remove,
  publish,
  archive,
};