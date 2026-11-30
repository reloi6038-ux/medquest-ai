'use strict';

/**
 * models/Achievement.js
 * ---------------------------------------------------------------------------
 * Achievement definition (what the badge is) — distinct from UserAchievement
 * (which is stored on the User document via earnedAchievements subdocument).
 *
 * Keeping the definition separate allows admins to add/edit achievements
 * without touching user documents, and lets us count how many users earned
 * each one for analytics.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const achievementSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,     // creates unique index automatically
      trim: true,
      match: [/^[a-z0-9_]+$/, 'Key may only contain lowercase letters, numbers, underscores'],
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    icon: { type: String, default: 'medal', trim: true },
    category: {
      type: String,
      enum: ['performance', 'consistency', 'milestone', 'special'],
      default: 'performance',
      index: true,
    },
    xpReward: { type: Number, default: 0, min: 0 },
    criteria: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
      // Human-readable description of how to earn it (e.g., "Score 90%+ on 5 exams").
    },
    isActive: { type: Boolean, default: true, index: true },
    totalEarned: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Achievement', achievementSchema);