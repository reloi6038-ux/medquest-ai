'use strict';

/**
 * models/StudyPlan.js
 * ---------------------------------------------------------------------------
 * A user's personalized study schedule leading up to an exam.
 *
 * Structure:
 *   - User picks exam date + specialties + daily question target.
 *   - Service generates a day-by-day plan (which specialty on which day).
 *   - Each day tracks completedQuestions (auto-updated when user takes exams).
 *   - Auto-expires when exam date passes.
 *
 * Invariant: at most ONE active plan per user (enforced by partial unique index).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const daySchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD (UTC)
    specialtyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty', required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    targetQuestions: { type: Number, required: true, min: 1 },
    completedQuestions: { type: Number, default: 0, min: 0 },
    completed: { type: Boolean, default: false },
    attemptIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  },
  { _id: false }
);

const studyPlanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: 2,
      maxlength: 200,
    },
    examDate: { type: Date, required: true },
    dailyQuestionTarget: { type: Number, required: true, min: 5, max: 100 },
    departments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Department' }],
    specialties: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Specialty' }],
    status: {
      type: String,
      enum: ['active', 'paused', 'completed', 'expired'],
      default: 'active',
      index: true,
    },
    plan: [daySchema],
    totalPlanned: { type: Number, default: 0 },
    totalCompleted: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Only one active plan per user
studyPlanSchema.index(
  { user: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

studyPlanSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('StudyPlan', studyPlanSchema);