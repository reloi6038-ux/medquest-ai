'use strict';

/**
 * services/adminLogService.js
 * ---------------------------------------------------------------------------
 * Append-only audit trail for admin actions. Never updates or deletes.
 * ---------------------------------------------------------------------------
 */

const AdminLog = require('../models/AdminLog');

/**
 * @param {object} entry
 * @param {string} entry.actorId
 * @param {string} entry.action          enum from ADMIN_ACTION
 * @param {string} [entry.targetType]    "User" | "Question" | "Certificate" | ...
 * @param {string} [entry.targetId]
 * @param {string} entry.summary
 * @param {object} [entry.metadata]
 * @param {string} [entry.ip]
 * @param {string} [entry.ua]
 */
async function record(entry) {
  try {
    await AdminLog.create({
      actor: entry.actorId,
      action: entry.action,
      targetType: entry.targetType || '',
      targetId: entry.targetId || null,
      summary: String(entry.summary || '').slice(0, 500),
      metadata: entry.metadata || {},
      ipAddress: String(entry.ip || '').slice(0, 100),
      userAgent: String(entry.ua || '').slice(0, 500),
    });
  } catch (err) {
    console.error('[adminLog] failed to record:', err.message);
  }
}

/**
 * @param {{ page?: number, limit?: number, actorId?: string, action?: string, targetType?: string }} opts
 */
async function list({ page = 1, limit = 30, actorId, action, targetType } = {}) {
  const filter = {};
  if (actorId) filter.actor = actorId;
  if (action) filter.action = action;
  if (targetType) filter.targetType = targetType;

  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total] = await Promise.all([
    AdminLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Math.min(100, Math.max(1, limit)))
      .populate('actor', 'fullName email role')
      .lean(),
    AdminLog.countDocuments(filter),
  ]);
  return { logs: items, total, page, limit };
}

module.exports = { record, list };