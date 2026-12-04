'use strict';

/**
 * models/Flashcard.js
 * ---------------------------------------------------------------------------
 * Per-user flashcard for a specific question. Uses the SM-2 (SuperMemo 2)
 * spaced repetition algorithm — proven approach from Anki/SuperMemo lineage.
 *
 * Fields explained:
 *   easeFactor    — 2.5 default. Multiplier for interval growth. Min 1.3.
 *   interval      — Days until next review (0 for brand-new cards).
 *   repetitions   — Consecutive successful reviews (resets on "Again").
 *   totalReviews  — Lifetime review count (for stats, never resets).
 *   nextReviewAt  — UTC midnight of the day this card is next due.
 *   state         — new / learning / review / relearning / suspended
 *
 * Unique per (user, question) — one card per user per question.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const flashcardSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },

    // SM-2 state
    easeFactor: { type: Number, default: 2.5, min: 1.3, max: 5.0 },
    interval: { type: Number, default: 0, min: 0 },
    repetitions: { type: Number, default: 0, min: 0 },
    totalReviews: { type: Number, default: 0, min: 0 },
    lapses: { type: Number, default: 0, min: 0 },

    nextReviewAt: { type: Date, required: true, index: true },
    lastReviewedAt: { type: Date },

    state: {
      type: String,
      enum: ['new', 'learning', 'review', 'relearning', 'suspended'],
      default: 'new',
      index: true,
    },

    source: {
      type: String,
      enum: ['auto_wrong', 'manual', 'bulk'],
      default: 'auto_wrong',
    },

    // Optional user note or context
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

// One flashcard per (user, question)
flashcardSchema.index({ user: 1, question: 1 }, { unique: true });

// Common query paths
flashcardSchema.index({ user: 1, state: 1, nextReviewAt: 1 });
flashcardSchema.index({ user: 1, nextReviewAt: 1 });

module.exports = mongoose.model('Flashcard', flashcardSchema);