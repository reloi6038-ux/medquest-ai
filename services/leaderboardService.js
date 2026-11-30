'use strict';

/**
 * services/leaderboardService.js
 * ---------------------------------------------------------------------------
 * Leaderboard aggregations. Two variants:
 *   - XP-based (global, weekly, monthly) — from User.xp, filtered by activity.
 *   - Attempt-based (department) — from ExaminationAttempt aggregations.
 *
 * Public projection exposes only: id, fullName, avatarUrl, level, xp, rank.
 * Never expose email.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Department = require('../models/Department');
const { ATTEMPT_STATUS } = require('../utils/constants');

const SUBMITTED = [ATTEMPT_STATUS.SUBMITTED, ATTEMPT_STATUS.AUTO_SUBMITTED];

function publicEntry(u, rank) {
  return {
    rank,
    id: u._id.toString(),
    fullName: u.fullName,
    avatarUrl: (u.profile && u.profile.avatarUrl) || '',
    level: u.level || 1,
    xp: u.xp || 0,
  };
}

/**
 * Global leaderboard (top N by XP).
 * @param {{ limit?: number }} opts
 */
async function global({ limit = 20 } = {}) {
  const lim = Math.min(100, Math.max(1, limit));
  const users = await User.find({ role: 'player', isSuspended: false })
    .sort({ xp: -1 })
    .limit(lim)
    .select('fullName xp level profile.avatarUrl')
    .lean();
  return users.map((u, i) => publicEntry(u, i + 1));
}

/**
 * Weekly leaderboard: sum of XP gains from attempts in the last 7 days.
 * Approximation: uses submitted attempts' graded result to recompute XP.
 * In a future phase, we can add a per-user weekly XP counter.
 * @param {{ limit?: number }} opts
 */
async function weekly({ limit = 20 } = {}) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return attemptAggLeaderboard({ since, limit });
}

/**
 * Monthly leaderboard.
 * @param {{ limit?: number }} opts
 */
async function monthly({ limit = 20 } = {}) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  return attemptAggLeaderboard({ since, limit });
}

/**
 * Department leaderboard — top users by correct answers in a given department.
 * @param {{ departmentId: string, limit?: number }} opts
 */
async function byDepartment({ departmentId, limit = 20 }) {
  const lim = Math.min(100, Math.max(1, limit));
  const dept = await Department.findById(departmentId).select('name slug').lean();
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404; err.code = 'DEPARTMENT_NOT_FOUND';
    throw err;
  }

  const uid = new mongoose.Types.ObjectId(String(departmentId));
  const agg = await ExaminationAttempt.aggregate([
    { $match: { status: { $in: SUBMITTED } } },
    { $unwind: '$result.byDepartment' },
    { $match: { 'result.byDepartment.department': uid } },
    {
      $group: {
        _id: '$user',
        correct: { $sum: '$result.byDepartment.correct' },
        total: { $sum: '$result.byDepartment.total' },
      },
    },
    { $sort: { correct: -1, total: 1 } },
    { $limit: lim },
  ]);

  const ids = agg.map((x) => x._id);
  const users = await User.find({ _id: { $in: ids } })
    .select('fullName xp level profile.avatarUrl').lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));

  return agg.map((x, i) => {
    const u = byId.get(x._id.toString());
    return {
      rank: i + 1,
      id: x._id.toString(),
      fullName: u ? u.fullName : 'Unknown',
      avatarUrl: (u && u.profile && u.profile.avatarUrl) || '',
      level: u ? u.level : 1,
      xp: u ? u.xp : 0,
      departmentCorrect: x.correct,
      departmentTotal: x.total,
    };
  });
}

/**
 * Get a single user's global rank.
 * @param {string} userId
 */
async function userGlobalRank(userId) {
  const user = await User.findById(userId).select('xp').lean();
  if (!user) return null;
  const above = await User.countDocuments({ role: 'player', isSuspended: false, xp: { $gt: user.xp || 0 } });
  return { rank: above + 1, xp: user.xp || 0 };
}

// Helpers -------------------------------------------------------------------

async function attemptAggLeaderboard({ since, limit }) {
  const lim = Math.min(100, Math.max(1, limit));
  const agg = await ExaminationAttempt.aggregate([
    { $match: { status: { $in: SUBMITTED }, submittedAt: { $gte: since } } },
    {
      $group: {
        _id: '$user',
        totalCorrect: { $sum: '$result.correct' },
        attempts: { $sum: 1 },
      },
    },
    { $sort: { totalCorrect: -1, attempts: -1 } },
    { $limit: lim },
  ]);
  const ids = agg.map((x) => x._id);
  const users = await User.find({ _id: { $in: ids } })
    .select('fullName xp level profile.avatarUrl').lean();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  return agg.map((x, i) => {
    const u = byId.get(x._id.toString());
    return {
      rank: i + 1,
      id: x._id.toString(),
      fullName: u ? u.fullName : 'Unknown',
      avatarUrl: (u && u.profile && u.profile.avatarUrl) || '',
      level: u ? u.level : 1,
      xp: u ? u.xp : 0,
      periodCorrect: x.totalCorrect,
      periodAttempts: x.attempts,
    };
  });
}

module.exports = { global, weekly, monthly, byDepartment, userGlobalRank };