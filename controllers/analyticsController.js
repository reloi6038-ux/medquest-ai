'use strict';

const analyticsService = require('../services/analyticsService');
const recommendationService = require('../services/recommendationService');

async function me(req, res, next) {
  try {
    const analytics = await analyticsService.getFullAnalytics(req.userId);
    res.json({ success: true, data: analytics });
  } catch (err) { next(err); }
}

async function recommendations(req, res, next) {
  try {
    const rec = await recommendationService.generateForUser(req.userId);
    res.json({ success: true, data: rec });
  } catch (err) { next(err); }
}

module.exports = { me, recommendations };