'use strict';

const Achievement = require('../models/Achievement');
const User = require('../models/User');
const achievementService = require('../services/achievementService');

async function listAll(req, res, next) {
  try {
    const achievements = await Achievement.find({ isActive: true }).sort({ category: 1, name: 1 }).lean();
    const user = await User.findById(req.userId).select('earnedAchievements').lean();
    const earnedIds = new Set((user.earnedAchievements || []).map((e) => e.achievement.toString()));
    const enriched = achievements.map((a) => ({
      key: a.key,
      name: a.name,
      description: a.description,
      icon: a.icon,
      category: a.category,
      xpReward: a.xpReward,
      criteria: a.criteria,
      earned: earnedIds.has(a._id.toString()),
    }));
    res.json({ success: true, data: { achievements: enriched } });
  } catch (err) { next(err); }
}

async function evaluate(req, res, next) {
  try {
    const result = await achievementService.evaluateAndAward(req.userId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

module.exports = { listAll, evaluate };