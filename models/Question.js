'use strict';

/**
 * models/Question.js
 * ---------------------------------------------------------------------------
 * Mongoose 7+ pre-validate hooks must return a Promise or be async — they no
 * longer receive a `next` callback. This file uses `async` and `return` /
 * `throw` instead.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const {
  DIFFICULTY,
  QUESTION_TYPE,
  QUESTION_STATUS,
  QUESTION_SOURCE,
} = require('../utils/constants');

const optionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    isCorrect: { type: Boolean, default: false, select: false },
    imageUrl: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const explanationSchema = new mongoose.Schema(
  {
    correctReason: { type: String, trim: true, maxlength: 3000, default: '' },
    wrongReasons: { type: Map, of: String, default: {} },
    concept: { type: String, trim: true, maxlength: 1000, default: '' },
    clinicalRelevance: { type: String, trim: true, maxlength: 1000, default: '' },
    examTip: { type: String, trim: true, maxlength: 1000, default: '' },
    furtherReading: { type: [String], default: [] },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    specialty:  { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty',  required: true, index: true },
    topic:      { type: mongoose.Schema.Types.ObjectId, ref: 'Topic',      default: null, index: true },

    text: {
      type: String,
      required: [true, 'Question text is required'],
      trim: true,
      minlength: 10,
      maxlength: 4000,
    },
    imageUrl: { type: String, trim: true, default: '' },

    type: {
      type: String,
      enum: Object.values(QUESTION_TYPE),
      default: QUESTION_TYPE.SINGLE_BEST_ANSWER,
      index: true,
    },
    difficulty: {
      type: String,
      enum: Object.values(DIFFICULTY),
      required: true,
      index: true,
    },

    options: { type: [optionSchema], default: [] },
    explanation: { type: explanationSchema, default: () => ({}) },
    learningObjectives: { type: [String], default: [] },
    references: { type: [String], default: [] },

    status: {
      type: String,
      enum: Object.values(QUESTION_STATUS),
      default: QUESTION_STATUS.DRAFT,
      index: true,
    },
    source: {
      type: String,
      enum: Object.values(QUESTION_SOURCE),
      default: QUESTION_SOURCE.MANUAL,
      index: true,
    },

    aiMetadata: {
      model: { type: String, default: '' },
      prompt: { type: String, default: '', maxlength: 8000 },
      generatedAt: { type: Date },
      confidence: { type: Number, min: 0, max: 1 },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
      reviewNotes: { type: String, default: '', maxlength: 2000 },
      // Sub-topic hint returned by the AI (proves the question is on-specialty)
      topicHint: { type: String, default: '', maxlength: 200 },
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    publishedAt: { type: Date },

    fingerprint: { type: String },

    timesServed: { type: Number, default: 0 },
    timesCorrect: { type: Number, default: 0 },
    timesIncorrect: { type: Number, default: 0 },
  },
  { timestamps: true }
);

questionSchema.index({ department: 1, difficulty: 1, status: 1 });
questionSchema.index({ specialty: 1, difficulty: 1, status: 1 });
questionSchema.index({ topic: 1, status: 1 });
questionSchema.index({ status: 1, publishedAt: -1 });
questionSchema.index(
  { fingerprint: 1 },
  { unique: true, partialFilterExpression: { status: 'published', fingerprint: { $exists: true, $type: 'string' } } }
);

// Mongoose 7+ style: async hook, throw on validation failure.
questionSchema.pre('validate', async function validateOptions() {
  const needOptions = [
    QUESTION_TYPE.SINGLE_BEST_ANSWER,
    QUESTION_TYPE.MULTIPLE_RESPONSE,
    QUESTION_TYPE.CLINICAL_SCENARIO,
    QUESTION_TYPE.CASE_BASED,
    QUESTION_TYPE.IMAGE_INTERPRETATION,
    QUESTION_TYPE.ANATOMY_IDENTIFICATION,
  ];

  if (needOptions.includes(this.type)) {
    if (!this.options || this.options.length < 2) {
      throw new Error(`Question type "${this.type}" requires at least 2 options`);
    }
    const labels = this.options.map((o) => String(o.label || '').trim().toUpperCase());
    if (new Set(labels).size !== labels.length) {
      throw new Error('Option labels must be unique');
    }
    const correctCount = this.options.filter((o) => o.isCorrect === true).length;
    if (this.type === QUESTION_TYPE.SINGLE_BEST_ANSWER && correctCount !== 1) {
      throw new Error('Single-best-answer questions must have exactly one correct option');
    }
    if (this.type === QUESTION_TYPE.MULTIPLE_RESPONSE && correctCount < 1) {
      throw new Error('Multiple-response questions must have at least one correct option');
    }
  }

  if (this.type === QUESTION_TYPE.TRUE_FALSE) {
    if (!this.options || this.options.length !== 2) {
      throw new Error('True/false questions must have exactly 2 options');
    }
  }
});

questionSchema.methods.toPlayerJSON = function () {
  return {
    id: this._id.toString(),
    text: this.text,
    imageUrl: this.imageUrl,
    type: this.type,
    difficulty: this.difficulty,
    options: this.options.map((o) => ({
      id: o._id.toString(),
      label: o.label,
      text: o.text,
      imageUrl: o.imageUrl,
    })),
    learningObjectives: this.learningObjectives,
  };
};

questionSchema.methods.toReviewJSON = function () {
  return {
    id: this._id.toString(),
    text: this.text,
    imageUrl: this.imageUrl,
    type: this.type,
    difficulty: this.difficulty,
    options: this.options.map((o) => ({
      id: o._id.toString(),
      label: o.label,
      text: o.text,
      imageUrl: o.imageUrl,
      isCorrect: o.isCorrect === true,
    })),
    explanation: {
      correctReason: this.explanation.correctReason || '',
      wrongReasons: this.explanation.wrongReasons ? Object.fromEntries(this.explanation.wrongReasons) : {},
      concept: this.explanation.concept || '',
      clinicalRelevance: this.explanation.clinicalRelevance || '',
      examTip: this.explanation.examTip || '',
      furtherReading: this.explanation.furtherReading || [],
    },
    references: this.references,
    learningObjectives: this.learningObjectives,
  };
};

module.exports = mongoose.model('Question', questionSchema);