'use strict';

/**
 * services/xpService.js
 * ---------------------------------------------------------------------------
 * Applies XP to a user safely (atomic increment) and returns the before/after
 * level so the API can surface level-up notifications.
 * ---------------------------------------------------------------------------
 */

const User = require('../models/User');
const { computeAttemptXp, levelForXp } = require('../utils/xp');

/**
 * Award XP for a submitted attempt.
 * @param {{ userId: string, result: object, source?: string }} params
 * @returns {Promise<{ xpEarned: number, breakdown: object, xpBefore: number, xpAfter: number, levelBefore: number, levelAfter: number, leveledUp: boolean }>}
 */
async function awardForAttempt({ userId, result }) {
  const { total, breakdown } = computeAttemptXp(result);

  const before = await User.findById(userId).select('xp level').lean();
  const xpBefore = before ? before.xp || 0 : 0;
  const levelBefore = before ? before.level || levelForXp(xpBefore) : 1;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { xp: total } },
    { new: true }
  ).select('xp level').lean();

  const xpAfter = updated ? updated.xp : xpBefore + total;
  const levelAfter = levelForXp(xpAfter);

  // Persist the derived level if it changed.
  if (levelAfter !== (updated && updated.level)) {
    await User.findByIdAndUpdate(userId, { $set: { level: levelAfter } });
  }

  return {
    xpEarned: total,
    breakdown,
    xpBefore,
    xpAfter,
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
  };
}

/**
 * Award a raw XP amount (e.g., streak bonus). Atomic.
 * @param {{ userId: string, amount: number }} params
 */
async function awardRaw({ userId, amount }) {
  if (!amount || amount <= 0) return { xpEarned: 0 };
  const before = await User.findById(userId).select('xp level').lean();
  const levelBefore = before ? before.level || 1 : 1;

  const updated = await User.findByIdAndUpdate(userId, { $inc: { xp: amount } }, { new: true })
    .select('xp level').lean();
  const levelAfter = levelForXp(updated.xp);
  if (levelAfter !== updated.level) {
    await User.findByIdAndUpdate(userId, { $set: { level: levelAfter } });
  }
  return { xpEarned: amount, xpAfter: updated.xp, levelAfter, leveledUp: levelAfter > levelBefore };
}

module.exports = { awardForAttempt, awardRaw };