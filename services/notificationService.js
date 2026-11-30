'use strict';

/**
 * services/notificationService.js
 * ---------------------------------------------------------------------------
 * In-app notifications. Every notification is stored in MongoDB and can be
 * listed, marked as read, or bulk-marked.
 * ---------------------------------------------------------------------------
 */

const Notification = require('../models/Notification');

async function create({ userId, type, title, body, link = '', icon = '', metadata = {} }) {
  return Notification.create({ user: userId, type, title, body, link, icon, metadata });
}

async function list({ userId, onlyUnread = false, page = 1, limit = 30 } = {}) {
  const filter = { user: userId };
  if (onlyUnread) filter.readAt = null;
  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Math.min(100, Math.max(1, limit))).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: userId, readAt: null }),
  ]);
  return { notifications: items, total, unreadCount, page, limit };
}

async function markRead({ notificationId, userId }) {
  const n = await Notification.findOneAndUpdate(
    { _id: notificationId, user: userId },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!n) {
    const err = new Error('Notification not found');
    err.status = 404; err.code = 'NOTIFICATION_NOT_FOUND';
    throw err;
  }
  return n;
}

async function markAllRead({ userId }) {
  const r = await Notification.updateMany(
    { user: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return { updated: r.modifiedCount || 0 };
}

module.exports = { create, list, markRead, markAllRead };