'use strict';

/**
 * jobs/cleanup.js
 * ---------------------------------------------------------------------------
 * Periodic cleanup:
 *   - AIUsage records older than 90 days
 *   - Abandoned attempts (in_progress, expired, never submitted) older than 30d
 *   - Read notifications older than 60 days
 *
 * Runs every 6 hours. Idempotent.
 * ---------------------------------------------------------------------------
 */

const AIUsage = require('../models/AIUsage');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Examination = require('../models/Examination');
const Notification = require('../models/Notification');
const { ATTEMPT_STATUS } = require('../utils/constants');

const INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
let timer = null;

async function runOnce() {
  const now = Date.now();
  const aiCutoff = new Date(now - 90 * 24 * 60 * 60 * 1000);
  const notifCutoff = new Date(now - 60 * 24 * 60 * 60 * 1000);
  const abandonedCutoff = new Date(now - 30 * 24 * 60 * 60 * 1000);

  const [aiRes, notifRes] = await Promise.all([
    AIUsage.deleteMany({ createdAt: { $lt: aiCutoff } }),
    Notification.deleteMany({ createdAt: { $lt: notifCutoff }, readAt: { $ne: null } }),
  ]);

  // Abandoned attempts: in_progress attempts whose exam expired > 30 days ago.
  const oldExams = await Examination.find({
    expiresAt: { $lt: abandonedCutoff },
    completed: false,
  }).select('_id').lean();
  const examIds = oldExams.map((e) => e._id);

  let abandonedRes = { deletedCount: 0 };
  if (examIds.length > 0) {
    abandonedRes = await ExaminationAttempt.deleteMany({
      examination: { $in: examIds },
      status: ATTEMPT_STATUS.IN_PROGRESS,
    });
  }

  if (aiRes.deletedCount || notifRes.deletedCount || abandonedRes.deletedCount) {
    console.log(
      `[cleanup] ai=${aiRes.deletedCount} notifications=${notifRes.deletedCount} abandoned=${abandonedRes.deletedCount}`
    );
  }
}

function start() {
  if (timer) return;
  timer = setInterval(() => {
    runOnce().catch((err) => console.error('[cleanup] run error:', err.message));
  }, INTERVAL_MS);
  if (timer.unref) timer.unref();
  console.log(`[cleanup] started (every ${INTERVAL_MS / 3600000}h)`);
  setTimeout(() => runOnce().catch((err) => console.error('[cleanup] initial run error:', err.message)), 20000);
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
}

module.exports = { start, stop, runOnce };