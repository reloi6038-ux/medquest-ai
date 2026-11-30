'use strict';

/**
 * services/streakService.js
 * ---------------------------------------------------------------------------
 * Daily streak tracking. Uses UTC date string "YYYY-MM-DD" to keep logic
 * simple and timezone-stable.
 *
 * Rules:
 *   - Same day as last activity: no change.
 *   - Yesterday as last activity: streak += 1.
 *   - Older / never: streak resets to 1.
 *   - longestStreak always = max(longest, current).
 *
 * Awards XP for streak milestones (every day of streak grants a small bonus
 * capped at 50 XP — enforced in xpService).
 * ---------------------------------------------------------------------------
 */

const User = require('../models/User');
const xpService = require('./xpService');
const { XP } = require('../utils/xp');

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayUtc() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Update streak for a user after any qualifying activity.
 * @param {string} userId
 * @returns {Promise<{ currentStreak: number, longestStreak: number, xpAwarded: number }>}
 */
async function touch(userId) {
  const user = await User.findById(userId).select('currentStreak longestStreak lastActiveDate').lean();
  if (!user) return { currentStreak: 0, longestStreak: 0, xpAwarded: 0 };

  const today = todayUtc();
  if (user.lastActiveDate === today) {
    return { currentStreak: user.currentStreak || 0, longestStreak: user.longestStreak || 0, xpAwarded: 0 };
  }

  const current = user.lastActiveDate === yesterdayUtc() ? (user.currentStreak || 0) + 1 : 1;
  const longest = Math.max(user.longestStreak || 0, current);
  const xpAwarded = Math.min(XP.STREAK_PER_DAY * current, XP.STREAK_CAP);

  await User.findByIdAndUpdate(userId, {
    $set: { currentStreak: current, longestStreak: longest, lastActiveDate: today },
  });

  if (xpAwarded > 0) {
    await xpService.awardRaw({ userId, amount: xpAwarded });
  }

  return { currentStreak: current, longestStreak: longest, xpAwarded };
}

module.exports = { touch };