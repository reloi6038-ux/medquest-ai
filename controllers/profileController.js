'use strict';

const User = require('../models/User');
const { levelProgress } = require('../utils/xp');
const leaderboardService = require('../services/leaderboardService');

async function me(req, res, next) {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404; err.code = 'USER_NOT_FOUND';
      throw err;
    }
    const safe = user.toSafeJSON();
    const progress = levelProgress(safe.xp || 0);
    const rank = await leaderboardService.userGlobalRank(req.userId);
    res.json({ success: true, data: { user: safe, levelProgress: progress, rank } });
  } catch (err) { next(err); }
}

async function updateMe(req, res, next) {
  try {
    const { fullName, bio, avatarUrl, publicProfile } = req.body;
    const patch = {};
    if (typeof fullName === 'string' && fullName.trim()) patch.fullName = fullName.trim();
    if (typeof bio === 'string') patch['profile.bio'] = bio.slice(0, 500);
    if (typeof avatarUrl === 'string') patch['profile.avatarUrl'] = avatarUrl.slice(0, 500);
    if (typeof publicProfile === 'boolean') patch['profile.publicProfile'] = publicProfile;
    if (typeof req.body.autoAddFlashcards === 'boolean') patch.autoAddFlashcards = req.body.autoAddFlashcards;

    const updated = await User.findByIdAndUpdate(req.userId, { $set: patch }, { new: true });
    if (!updated) {
      const err = new Error('User not found');
      err.status = 404; err.code = 'USER_NOT_FOUND';
      throw err;
    }
    res.json({ success: true, data: { user: updated.toSafeJSON() } });
  } catch (err) { next(err); }
}

module.exports = { me, updateMe };