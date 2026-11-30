'use strict';

const dailyChallengeService = require('../services/dailyChallengeService');

async function today(req, res, next) {
  try {
    const { examination, created } = await dailyChallengeService.getOrCreateForUser(req.userId);
    res.json({
      success: true,
      data: {
        examination: {
          _id: examination._id.toString(),
          title: examination.title,
          mode: examination.mode,
          source: examination.source,
          totalQuestions: examination.totalQuestions,
          durationSeconds: examination.durationSeconds,
          expiresAt: examination.expiresAt,
          completed: examination.completed,
        },
        created,
        date: dailyChallengeService.todayUtc(),
      },
    });
  } catch (err) { next(err); }
}

module.exports = { today };