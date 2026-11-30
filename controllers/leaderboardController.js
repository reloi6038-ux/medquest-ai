'use strict';

const leaderboardService = require('../services/leaderboardService');

async function global(req, res, next) {
  try {
    const entries = await leaderboardService.global({ limit: Number(req.query.limit) || 20 });
    res.json({ success: true, data: { entries } });
  } catch (err) { next(err); }
}

async function weekly(req, res, next) {
  try {
    const entries = await leaderboardService.weekly({ limit: Number(req.query.limit) || 20 });
    res.json({ success: true, data: { entries } });
  } catch (err) { next(err); }
}

async function monthly(req, res, next) {
  try {
    const entries = await leaderboardService.monthly({ limit: Number(req.query.limit) || 20 });
    res.json({ success: true, data: { entries } });
  } catch (err) { next(err); }
}

async function byDepartment(req, res, next) {
  try {
    const entries = await leaderboardService.byDepartment({
      departmentId: req.params.departmentId,
      limit: Number(req.query.limit) || 20,
    });
    res.json({ success: true, data: { entries } });
  } catch (err) { next(err); }
}

async function myRank(req, res, next) {
  try {
    const rank = await leaderboardService.userGlobalRank(req.userId);
    res.json({ success: true, data: rank });
  } catch (err) { next(err); }
}

module.exports = { global, weekly, monthly, byDepartment, myRank };