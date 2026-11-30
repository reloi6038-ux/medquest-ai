'use strict';

/**
 * models/ExaminationAttempt.js
 * ---------------------------------------------------------------------------
 * A player's attempt at an Examination. Stores:
 *   - per-question answers (option ids selected by the player)
 *   - the computed result (correct, incorrect, unanswered, percentage, grade)
 *   - timestamps (start, submit, auto-submit)
 *
 * Design:
 *   - One attempt per examination (enforced by unique index on examination).
 *   - Result fields are only populated after submission.
 *   - `submissionMethod` distinguishes manual vs auto (timer expiry) vs admin.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { ATTEMPT_STATUS, GRADE } = require('../utils/constants');

const answerSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    order: { type: Number, required: true },
    selectedOptionIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    isCorrect: { type: Boolean, default: null },
    timeSpentSeconds: { type: Number, default: 0, min: 0 },
    flaggedForReview: { type: Boolean, default: false },
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    totalQuestions: { type: Number, default: 0 },
    correct: { type: Number, default: 0 },
    incorrect: { type: Number, default: 0 },
    unanswered: { type: Number, default: 0 },
    percentage: { type: Number, default: 0, min: 0, max: 100 },
    grade: { type: String, enum: Object.values(GRADE), default: null },
    passed: { type: Boolean, default: false },
    timeTakenSeconds: { type: Number, default: 0, min: 0 },
    byDepartment: {
      type: [{ department: mongoose.Schema.Types.ObjectId, correct: Number, total: Number }],
      default: [],
    },
    bySpecialty: {
      type: [{ specialty: mongoose.Schema.Types.ObjectId, correct: Number, total: Number }],
      default: [],
    },
  },
  { _id: false }
);

const examinationAttemptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    examination: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Examination',
      required: true,
      unique: true, // one attempt per examination
    },

    status: {
      type: String,
      enum: Object.values(ATTEMPT_STATUS),
      default: ATTEMPT_STATUS.IN_PROGRESS,
      index: true,
    },

    answers: { type: [answerSchema], default: [] },
    currentQuestionIndex: { type: Number, default: 0, min: 0 },

    startedAt: { type: Date, required: true, default: () => new Date() },
    submittedAt: { type: Date },
    submissionMethod: {
      type: String,
      enum: ['manual', 'auto_timer', 'admin'],
      default: null,
    },

    result: { type: resultSchema, default: () => ({}) },

    // Context captured at submission (never trusted from client, always server-derived).
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

examinationAttemptSchema.index({ user: 1, createdAt: -1 });
examinationAttemptSchema.index({ user: 1, status: 1 });
examinationAttemptSchema.index({ status: 1, submittedAt: -1 });

/**
 * Safe projection for API responses.
 * @returns {object}
 */
examinationAttemptSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    examinationId: this.examination.toString(),
    status: this.status,
    startedAt: this.startedAt,
    submittedAt: this.submittedAt,
    submissionMethod: this.submissionMethod,
    result: this.result,
    totalQuestions: this.result.totalQuestions,
  };
};

module.exports = mongoose.model('ExaminationAttempt', examinationAttemptSchema);