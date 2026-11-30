'use strict';

const notificationService = require('../services/notificationService');

async function list(req, res, next) {
  try {
    const result = await notificationService.list({
      userId: req.userId,
      onlyUnread: req.query.unread === 'true',
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 30,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function markRead(req, res, next) {
  try {
    const n = await notificationService.markRead({
      notificationId: req.params.id,
      userId: req.userId,
    });
    res.json({ success: true, data: { notification: n } });
  } catch (err) { next(err); }
}

async function markAllRead(req, res, next) {
  try {
    const result = await notificationService.markAllRead({ userId: req.userId });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

module.exports = { list, markRead, markAllRead };