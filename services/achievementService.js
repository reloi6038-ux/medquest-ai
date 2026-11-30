'use strict';

/**
 * services/achievementService.js
 * ---------------------------------------------------------------------------
 * Evaluates achievement criteria and awards any newly-earned badges.
 *
 * Rules are keyed to match the Achievement seeds (scripts/seedAchievements.js):
 *   first_exam        - complete your first exam
 *   five_exams        - complete 5 exams
 *   twentyfive_exams  - complete 25 exams
 *   first_pass        - pass your first exam
 *   perfect_score     - score 100% on an exam
 *   distinction       - earn a distinction grade
 *   streak_3          - 3-day streak
 *   streak_7          - 7-day streak
 *   streak_30         - 30-day streak
 *   first_certificate - receive your first certificate
 *   ten_certificates  - receive 10 certificates
 *   hundred_questions - answer 100 questions correctly
 *
 * Achievements are stored on the User as an array of { achievement, earnedAt }.
 * Duplicate awards are prevented by checking the existing array.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Achievement = require('../models/Achievement');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Certificate = require('../models/Certificate');
const { ATTEMPT_STATUS } = require('../utils/constants');

const SUBMITTED = [ATTEMPT_STATUS.SUBMITTED, ATTEMPT_STATUS.AUTO_SUBMITTED];

/**
 * @param {string} userId
 * @returns {Promise<{ stats: object }>}
 */
async function computeStats(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));

  const [attAgg, certCount, user] = await Promise.all([
    ExaminationAttempt.aggregate([
      { $match: { user: uid, status: { $in: SUBMITTED } } },
      {
        $group: {
          _id: null,
          attempts: { $sum: 1 },
          passes: { $sum: { $cond: ['$result.passed', 1, 0] } },
          perfects: { $sum: { $cond: [{ $gte: ['$result.percentage', 99.99] }, 1, 0] } },
          distinctions: { $sum: { $cond: [{ $gte: ['$result.percentage', 85] }, 1, 0] } },
          correct: { $sum: '$result.correct' },
        },
      },
    ]),
    Certificate.countDocuments({ user: uid }),
    User.findById(userId).select('currentStreak').lean(),
  ]);

  const a = attAgg[0] || {};
  return {
    stats: {
      attempts: a.attempts || 0,
      passes: a.passes || 0,
      perfects: a.perfects || 0,
      distinctions: a.distinctions || 0,
      correctAnswers: a.correct || 0,
      certificates: certCount || 0,
      currentStreak: (user && user.currentStreak) || 0,
    },
  };
}

/**
 * Test whether a rule is satisfied by the user's stats.
 * @param {string} key
 * @param {object} stats
 * @returns {boolean}
 */
function rulePasses(key, stats) {
  switch (key) {
    case 'first_exam': return stats.attempts >= 1;
    case 'five_exams': return stats.attempts >= 5;
    case 'twentyfive_exams': return stats.attempts >= 25;
    case 'first_pass': return stats.passes >= 1;
    case 'perfect_score': return stats.perfects >= 1;
    case 'distinction': return stats.distinctions >= 1;
    case 'streak_3': return stats.currentStreak >= 3;
    case 'streak_7': return stats.currentStreak >= 7;
    case 'streak_30': return stats.currentStreak >= 30;
    case 'first_certificate': return stats.certificates >= 1;
    case 'ten_certificates': return stats.certificates >= 10;
    case 'hundred_questions': return stats.correctAnswers >= 100;
    default: return false;
  }
}

/**
 * Evaluate all achievements and award any newly earned ones.
 * @param {string} userId
 * @returns {Promise<{ newlyEarned: Array<{ key, name }> }>}
 */
async function evaluateAndAward(userId) {
  const { stats } = await computeStats(userId);

  const allAchievements = await Achievement.find({ isActive: true }).lean();
  const user = await User.findById(userId).select('earnedAchievements').lean();
  const already = new Set((user.earnedAchievements || []).map((e) => e.achievement.toString()));

  const newlyEarned = [];
  for (const a of allAchievements) {
    if (already.has(a._id.toString())) continue;
    if (rulePasses(a.key, stats)) {
      await User.findByIdAndUpdate(userId, {
        $push: { earnedAchievements: { achievement: a._id, earnedAt: new Date() } },
      });
      await Achievement.findByIdAndUpdate(a._id, { $inc: { totalEarned: 1 } });
      newlyEarned.push({ key: a.key, name: a.name });
    }
  }
  return { newlyEarned };
}

module.exports = { evaluateAndAward, computeStats };