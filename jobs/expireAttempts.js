'use strict';

/**
 * jobs/expireAttempts.js
 * ---------------------------------------------------------------------------
 * Server-authoritative expiry sweep. Every `INTERVAL_MS` (60s), find all
 * IN_PROGRESS attempts whose linked examination is expired, auto-submit them,
 * and mark the exam completed.
 *
 * This means a player cannot cheat by closing the browser — the score is
 * computed on the server against the frozen answer key the moment time runs
 * out, regardless of whether the client is connected.
 * ---------------------------------------------------------------------------
 */

const Examination = require('../models/Examination');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const attemptService = require('../services/attemptService');
const { ATTEMPT_STATUS } = require('../utils/constants');

const INTERVAL_MS = 60 * 1000;
let timer = null;

async function sweepOnce() {
  const now = new Date();
  // Find expired exams that still have an in-progress attempt.
  const expiredExams = await Examination.find({
    expiresAt: { $lte: now },
    completed: false,
  }).select('_id').lean();

  if (expiredExams.length === 0) return;

  const examIds = expiredExams.map((e) => e._id);
  const attempts = await ExaminationAttempt.find({
    examination: { $in: examIds },
    status: ATTEMPT_STATUS.IN_PROGRESS,
  }).select('_id').lean();

  for (const a of attempts) {
    try {
      await attemptService.submit({ attemptId: a._id.toString(), method: 'auto_timer' });
    } catch (err) {
      console.error('[expireAttempts] failed for', a._id.toString(), err.message);
    }
  }

  if (attempts.length > 0) {
    console.log(`[expireAttempts] auto-submitted ${attempts.length} attempt(s)`);
  }
}

function start() {
  if (timer) return;
  timer = setInterval(() => {
    sweepOnce().catch((err) => console.error('[expireAttempts] sweep error:', err.message));
  }, INTERVAL_MS);
  if (timer.unref) timer.unref();
  console.log(`[expireAttempts] started (every ${INTERVAL_MS / 1000}s)`);
  // Run once at boot for catch-up.
  sweepOnce().catch((err) => console.error('[expireAttempts] initial sweep error:', err.message));
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
}

module.exports = { start, stop, sweepOnce };