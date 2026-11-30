'use strict';

/**
 * models/Examination.js
 * ---------------------------------------------------------------------------
 * An examination definition (a "template" a player starts). It is a snapshot
 * of a generated question set — once created, the exact question list and
 * correct-answer keys are frozen so future edits to the Question bank cannot
 * retroactively change scoring.
 *
 * The Examination is created at attempt-start; the ExaminationAttempt tracks
 * the player's answers against it.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { DIFFICULTY, EXAM_MODE, QUESTION_TYPE } = require('../utils/constants');

const frozenQuestionSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    // Snapshot of correct option ids at generation time — never read live.
    correctOptionIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    order: { type: Number, required: true },
  },
  { _id: false }
);

const examinationSchema = new mongoose.Schema(
  {
    // --- Who and what -------------------------------------------------------
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    title: { type: String, required: true, trim: true, maxlength: 200 },

    mode: {
      type: String,
      enum: Object.values(EXAM_MODE),
      required: true,
      index: true,
    },

    // Where did the questions come from?
    //   'bank'         = curated question bank (Phase 9 flow)
    //   'ai_on_demand' = generated fresh by Gemini for this specific exam
    source: {
      type: String,
      enum: ['bank', 'ai_on_demand', 'ai_fallback_curated'],
      default: 'bank',
      index: true,
    },

    // --- Scope (null means "any") ------------------------------------------
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
    specialty:  { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty',  default: null, index: true },
    topic:      { type: mongoose.Schema.Types.ObjectId, ref: 'Topic',      default: null, index: true },

    difficulty: { type: String, enum: Object.values(DIFFICULTY), default: null },
    questionType: { type: String, enum: Object.values(QUESTION_TYPE), default: null },

    // --- Timing -------------------------------------------------------------
    durationSeconds: { type: Number, required: true, min: 30, max: 4 * 60 * 60 }, // 30s .. 4h
    startedAt: { type: Date, required: true, default: () => new Date() },
    expiresAt: { type: Date, required: true }, // authoritative — computed = startedAt + durationSeconds

    // --- Question set (frozen) ---------------------------------------------
    questions: { type: [frozenQuestionSchema], required: true, validate: v => Array.isArray(v) && v.length > 0 },
    totalQuestions: { type: Number, required: true, min: 1 },

    // --- Grading configuration (snapshot from admin settings) --------------
    passingScore: { type: Number, required: true, min: 0, max: 100, default: 70 },
    meritScore: { type: Number, required: true, min: 0, max: 100, default: 80 },
    distinctionScore: { type: Number, required: true, min: 0, max: 100, default: 85 },
    excellentScore: { type: Number, required: true, min: 0, max: 100, default: 90 },

    // --- Lifecycle ----------------------------------------------------------
    completed: { type: Boolean, default: false, index: true },
    completedAt: { type: Date },

    // --- Rules snapshot -----------------------------------------------------
    allowResume: { type: Boolean, default: true },
    shuffleQuestions: { type: Boolean, default: true },
    shuffleOptions: { type: Boolean, default: false },
  },
  { timestamps: true }
);

examinationSchema.index({ user: 1, startedAt: -1 });
examinationSchema.index({ user: 1, completed: 1 });
examinationSchema.index({ expiresAt: 1, completed: 1 }); // for cleanup job

/**
 * True if the examination time window has expired (server-authoritative).
 * @returns {boolean}
 */
examinationSchema.methods.isExpired = function () {
  return Date.now() >= this.expiresAt.getTime();
};

/**
 * True if the player can still submit answers (no time left AND not completed).
 * @returns {boolean}
 */
examinationSchema.methods.canAcceptAnswers = function () {
  return !this.completed && !this.isExpired();
};

module.exports = mongoose.model('Examination', examinationSchema);