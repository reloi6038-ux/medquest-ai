'use strict';

/**
 * services/analyticsService.js
 * ---------------------------------------------------------------------------
 * Per-user historical analytics from submitted attempts.
 *
 * Provides:
 *   - Overview: total attempts, pass rate, avg score, best score
 *   - Progression: last N attempts with date + percentage + grade
 *   - By department / by specialty: aggregated correct/total
 *   - Strongest / weakest areas (by specialty, min attempts threshold)
 *   - Recent streak (consecutive passing attempts)
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const { ATTEMPT_STATUS } = require('../utils/constants');

const SUBMITTED_STATUSES = [ATTEMPT_STATUS.SUBMITTED, ATTEMPT_STATUS.AUTO_SUBMITTED];

async function getOverview(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const agg = await ExaminationAttempt.aggregate([
    { $match: { user: uid, status: { $in: SUBMITTED_STATUSES } } },
    {
      $group: {
        _id: null,
        totalAttempts: { $sum: 1 },
        passed: { $sum: { $cond: ['$result.passed', 1, 0] } },
        avgScore: { $avg: '$result.percentage' },
        bestScore: { $max: '$result.percentage' },
        totalCorrect: { $sum: '$result.correct' },
        totalQuestions: { $sum: '$result.totalQuestions' },
      },
    },
  ]);
  const o = agg[0] || {};
  return {
    totalAttempts: o.totalAttempts || 0,
    passed: o.passed || 0,
    passRate: o.totalAttempts ? Number(((o.passed / o.totalAttempts) * 100).toFixed(2)) : 0,
    avgScore: o.avgScore ? Number(o.avgScore.toFixed(2)) : 0,
    bestScore: o.bestScore ? Number(o.bestScore.toFixed(2)) : 0,
    totalCorrect: o.totalCorrect || 0,
    totalQuestions: o.totalQuestions || 0,
    overallAccuracy: o.totalQuestions ? Number(((o.totalCorrect / o.totalQuestions) * 100).toFixed(2)) : 0,
  };
}

async function getProgression(userId, limit = 20) {
  const items = await ExaminationAttempt.find({
    user: userId,
    status: { $in: SUBMITTED_STATUSES },
  })
    .sort({ submittedAt: -1 })
    .limit(Math.min(100, Math.max(1, limit)))
    .select('submittedAt result.percentage result.grade result.passed')
    .populate({ path: 'examination', select: 'title mode' })
    .lean();

  return items.map((i) => ({
    attemptId: i._id.toString(),
    date: i.submittedAt,
    percentage: i.result.percentage,
    grade: i.result.grade,
    passed: i.result.passed,
    examinationTitle: i.examination ? i.examination.title : '',
    mode: i.examination ? i.examination.mode : '',
  })).reverse();
}

async function getByDepartment(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const agg = await ExaminationAttempt.aggregate([
    { $match: { user: uid, status: { $in: SUBMITTED_STATUSES } } },
    { $unwind: '$result.byDepartment' },
    {
      $group: {
        _id: '$result.byDepartment.department',
        correct: { $sum: '$result.byDepartment.correct' },
        total: { $sum: '$result.byDepartment.total' },
      },
    },
  ]);
  const ids = agg.map((x) => x._id).filter(Boolean);
  const depts = await Department.find({ _id: { $in: ids } }).select('name slug').lean();
  const map = new Map(depts.map((d) => [d._id.toString(), d]));
  return agg.map((x) => {
    const d = x._id ? map.get(x._id.toString()) : null;
    return {
      departmentId: x._id ? x._id.toString() : null,
      name: d ? d.name : 'Unknown',
      slug: d ? d.slug : '',
      correct: x.correct,
      total: x.total,
      percentage: x.total ? Number(((x.correct / x.total) * 100).toFixed(2)) : 0,
    };
  }).sort((a, b) => b.total - a.total);
}

async function getBySpecialty(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const agg = await ExaminationAttempt.aggregate([
    { $match: { user: uid, status: { $in: SUBMITTED_STATUSES } } },
    { $unwind: '$result.bySpecialty' },
    {
      $group: {
        _id: '$result.bySpecialty.specialty',
        correct: { $sum: '$result.bySpecialty.correct' },
        total: { $sum: '$result.bySpecialty.total' },
      },
    },
  ]);
  const ids = agg.map((x) => x._id).filter(Boolean);
  const specs = await Specialty.find({ _id: { $in: ids } }).select('name slug').lean();
  const map = new Map(specs.map((s) => [s._id.toString(), s]));
  return agg.map((x) => {
    const s = x._id ? map.get(x._id.toString()) : null;
    return {
      specialtyId: x._id ? x._id.toString() : null,
      name: s ? s.name : 'Unknown',
      slug: s ? s.slug : '',
      correct: x.correct,
      total: x.total,
      percentage: x.total ? Number(((x.correct / x.total) * 100).toFixed(2)) : 0,
    };
  }).sort((a, b) => b.total - a.total);
}

async function getStrongestWeakest(userId, minAttempts = 3) {
  const bySpec = await getBySpecialty(userId);
  const eligible = bySpec.filter((s) => s.total >= minAttempts);
  if (eligible.length === 0) {
    return { strongest: [], weakest: [] };
  }
  const sorted = eligible.slice().sort((a, b) => b.percentage - a.percentage);
  return {
    strongest: sorted.slice(0, 3),
    weakest: sorted.slice(-3).reverse(),
  };
}

async function getRecentStreak(userId) {
  // Get last 20 submitted attempts newest-first
  const recent = await ExaminationAttempt.find({
    user: userId,
    status: { $in: SUBMITTED_STATUSES },
  })
    .sort({ submittedAt: -1 })
    .limit(20)
    .select('result.passed')
    .lean();
  let streak = 0;
  for (const r of recent) {
    if (r.result && r.result.passed) streak += 1;
    else break;
  }
  return { currentStreak: streak };
}

async function getFullAnalytics(userId) {
  const [overview, progression, byDepartment, bySpecialty, strongestWeakest, streak] = await Promise.all([
    getOverview(userId),
    getProgression(userId, 20),
    getByDepartment(userId),
    getBySpecialty(userId),
    getStrongestWeakest(userId),
    getRecentStreak(userId),
  ]);
  return { overview, progression, byDepartment, bySpecialty, ...strongestWeakest, ...streak };
}

module.exports = {
  getOverview, getProgression, getByDepartment, getBySpecialty,
  getStrongestWeakest, getRecentStreak, getFullAnalytics,
};