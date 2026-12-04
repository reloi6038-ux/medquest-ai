'use strict';

/**
 * models/User.js
 * ---------------------------------------------------------------------------
 * User schema. Password is NEVER stored in plaintext — only the bcrypt hash.
 * Phase 5 extends this with gamification: XP, level, streak, earned achievements.
 *
 * Index note: `email` has `unique: true` on the field — that alone creates
 * the unique index. Do NOT also declare `schema.index({ email: 1 }, { unique: true })`.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const earnedAchievementSchema = new mongoose.Schema(
  {
    achievement: { type: mongoose.Schema.Types.ObjectId, ref: 'Achievement', required: true },
    earnedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format'],
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name must be at most 100 characters'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: ['player', 'admin'],
      default: 'player',
    },
    isVerified: { type: Boolean, default: false },
    verificationToken: { type: String, select: false },
    verificationExpires: { type: Date, select: false },
    resetToken: { type: String, select: false },
    resetExpires: { type: Date, select: false },
    refreshTokenHash: { type: String, select: false },
    lastLoginAt: { type: Date },

    // --- Gamification (Phase 12) -------------------------------------------
    xp: { type: Number, default: 0, min: 0, index: true },
    level: { type: Number, default: 1, min: 1, index: true },
    currentStreak: { type: Number, default: 0, min: 0 },
    longestStreak: { type: Number, default: 0, min: 0 },
    lastActiveDate: { type: String, default: '' }, // YYYY-MM-DD in UTC
    earnedAchievements: { type: [earnedAchievementSchema], default: [] },

    // --- Preference / lifecycle --------------------------------------------
    isSuspended: { type: Boolean, default: false, index: true },
    // Automatically turn wrong answers into flashcards after each exam
    autoAddFlashcards: { type: Boolean, default: true },
    profile: {
      avatarUrl: { type: String, default: '', trim: true },
      bio: { type: String, default: '', maxlength: 500, trim: true },
      publicProfile: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1 });
userSchema.index({ xp: -1 }); // leaderboard query

/**
 * Safe public projection — never includes passwordHash, tokens, etc.
 * @returns {object}
 */
userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    email: this.email,
    fullName: this.fullName,
    role: this.role,
    isVerified: this.isVerified,
    lastLoginAt: this.lastLoginAt,
    xp: this.xp,
    level: this.level,
    currentStreak: this.currentStreak,
    longestStreak: this.longestStreak,
    profile: this.profile,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('User', userSchema);