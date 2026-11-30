'use strict';

/**
 * services/adminService.js
 * ---------------------------------------------------------------------------
 * Admin user management + platform-wide stats.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Certificate = require('../models/Certificate');
const Question = require('../models/Question');
const AIUsage = require('../models/AIUsage');
const { ATTEMPT_STATUS } = require('../utils/constants');

const SUBMITTED = [ATTEMPT_STATUS.SUBMITTED, ATTEMPT_STATUS.AUTO_SUBMITTED];

async function listUsers({ search, role, suspended, page = 1, limit = 20 } = {}) {
  const filter = {};
  if (role) filter.role = role;
  if (typeof suspended === 'boolean') filter.isSuspended = suspended;
  if (search && search.trim()) {
    filter.$or = [
      { email: { $regex: search.trim(), $options: 'i' } },
      { fullName: { $regex: search.trim(), $options: 'i' } },
    ];
  }
  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip).limit(Math.min(100, Math.max(1, limit)))
      .select('email fullName role isVerified isSuspended xp level currentStreak createdAt lastLoginAt')
      .lean(),
    User.countDocuments(filter),
  ]);
  return { users: items, total, page, limit };
}

async function getUser(id) {
  const user = await User.findById(id).select(
    'email fullName role isVerified isSuspended xp level currentStreak longestStreak earnedAchievements createdAt lastLoginAt profile'
  ).lean();
  if (!user) {
    const err = new Error('User not found');
    err.status = 404; err.code = 'USER_NOT_FOUND';
    throw err;
  }
  const [attemptCount, certCount, recentAttempts] = await Promise.all([
    ExaminationAttempt.countDocuments({ user: id, status: { $in: SUBMITTED } }),
    Certificate.countDocuments({ user: id }),
    ExaminationAttempt.find({ user: id })
      .sort({ submittedAt: -1 })
      .limit(5)
      .select('examination submittedAt result.percentage result.grade result.passed')
      .populate({ path: 'examination', select: 'title' })
      .lean(),
  ]);
  return { user, attemptCount, certCount, recentAttempts };
}

async function setSuspended({ targetId, suspended, actorId }) {
  if (String(targetId) === String(actorId)) {
    const err = new Error('Cannot change your own suspension status');
    err.status = 400; err.code = 'SELF_SUSPEND';
    throw err;
  }
  const target = await User.findById(targetId).select('role isSuspended');
  if (!target) { const e = new Error('User not found'); e.status = 404; e.code = 'USER_NOT_FOUND'; throw e; }
  if (target.role === 'admin' && suspended) {
    const err = new Error('Cannot suspend another admin');
    err.status = 400; err.code = 'ADMIN_SUSPEND_BLOCKED';
    throw err;
  }
  return User.findByIdAndUpdate(targetId, { $set: { isSuspended: !!suspended } }, { new: true })
    .select('email fullName role isSuspended').lean();
}

async function setRole({ targetId, role, actorId }) {
  if (String(targetId) === String(actorId)) {
    const err = new Error('Cannot change your own role');
    err.status = 400; err.code = 'SELF_ROLE_CHANGE';
    throw err;
  }
  if (!['player', 'admin'].includes(role)) {
    const err = new Error('Invalid role');
    err.status = 400; err.code = 'INVALID_ROLE';
    throw err;
  }
  const target = await User.findById(targetId);
  if (!target) { const e = new Error('User not found'); e.status = 404; e.code = 'USER_NOT_FOUND'; throw e; }
  target.role = role;
  await target.save();
  return target.toSafeJSON();
}

async function platformStats() {
  const now = new Date();
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalUsers, activeUsers24h, newUsers7d,
    totalAttempts, attempts7d,
    totalCertificates, certificates7d,
    questionCounts,
    aiCalls24h,
  ] = await Promise.all([
    User.countDocuments({ role: 'player' }),
    User.countDocuments({ role: 'player', lastLoginAt: { $gte: last24h } }),
    User.countDocuments({ role: 'player', createdAt: { $gte: last7d } }),
    ExaminationAttempt.countDocuments({ status: { $in: SUBMITTED } }),
    ExaminationAttempt.countDocuments({ status: { $in: SUBMITTED }, submittedAt: { $gte: last7d } }),
    Certificate.countDocuments({}),
    Certificate.countDocuments({ issuedAt: { $gte: last7d } }),
    Question.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    AIUsage.countDocuments({ createdAt: { $gte: last24h } }),
  ]);

  const qByStatus = {};
  for (const q of questionCounts) qByStatus[q._id] = q.count;

  // Pass rate over all submitted attempts
  const passAgg = await ExaminationAttempt.aggregate([
    { $match: { status: { $in: SUBMITTED } } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        passed: { $sum: { $cond: ['$result.passed', 1, 0] } },
        avgScore: { $avg: '$result.percentage' },
      },
    },
  ]);
  const p = passAgg[0] || { total: 0, passed: 0, avgScore: 0 };

  return {
    users: {
      total: totalUsers,
      activeLast24h: activeUsers24h,
      newLast7d: newUsers7d,
    },
    attempts: {
      total: totalAttempts,
      last7d: attempts7d,
      passRate: p.total ? Number(((p.passed / p.total) * 100).toFixed(2)) : 0,
      avgScore: p.avgScore ? Number(p.avgScore.toFixed(2)) : 0,
    },
    certificates: {
      total: totalCertificates,
      last7d: certificates7d,
    },
    questions: {
      byStatus: qByStatus,
    },
    ai: {
      callsLast24h: aiCalls24h,
    },
  };
}

async function popularDepartments() {
  const Department = require('../models/Department');
  const agg = await ExaminationAttempt.aggregate([
    { $match: { status: { $in: SUBMITTED } } },
    { $unwind: '$result.byDepartment' },
    {
      $group: {
        _id: '$result.byDepartment.department',
        attempts: { $sum: 1 },
        correct: { $sum: '$result.byDepartment.correct' },
      },
    },
    { $sort: { attempts: -1 } },
    { $limit: 10 },
  ]);
  const ids = agg.map((a) => a._id).filter(Boolean);
  const depts = await Department.find({ _id: { $in: ids } }).select('name slug').lean();
  const byId = new Map(depts.map((d) => [d._id.toString(), d]));
  return agg.map((a) => ({
    departmentId: a._id ? a._id.toString() : null,
    name: a._id ? (byId.get(a._id.toString()) || {}).name || 'Unknown' : 'Unknown',
    attempts: a.attempts,
    correct: a.correct,
  }));
}

module.exports = { listUsers, getUser, setSuspended, setRole, platformStats, popularDepartments };