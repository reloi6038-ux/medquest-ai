'use strict';

/**
 * jobs/dailyChallenge.js
 * ---------------------------------------------------------------------------
 * Generates a daily challenge for every active player once per day.
 *
 * "Active" = has logged in within the last 7 days. Caps the batch size at
 * 500 players per run to avoid thundering-herd on the question bank.
 *
 * The exam is 10 questions, mixed difficulty, 10 minutes, practice mode.
 * Idempotency: checks if a challenge exam already exists for the user for
 * today's UTC date before creating one.
 * ---------------------------------------------------------------------------
 */

const User = require('../models/User');
const Examination = require('../models/Examination');
const examinationService = require('../services/examinationService');
const notificationService = require('../services/notificationService');
const { EXAM_MODE, NOTIFICATION_TYPE } = require('../utils/constants');

const INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
let timer = null;

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

async function runOnce() {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const users = await User.find({
    role: 'player',
    isSuspended: false,
    lastLoginAt: { $gte: since },
  }).select('_id').limit(500).lean();

  const today = todayUtc();
  let created = 0;

  for (const u of users) {
    // Idempotency — one daily challenge per user per day.
    const exists = await Examination.exists({
      user: u._id,
      mode: EXAM_MODE.DAILY_CHALLENGE,
      'title': { $regex: `^Daily Challenge — ${today}$` },
    });
    if (exists) continue;

    try {
      const exam = await examinationService.createExamination({
        userId: u._id,
        count: 10,
        durationSeconds: 600,
        mode: EXAM_MODE.DAILY_CHALLENGE,
        title: `Daily Challenge — ${today}`,
      });
      created += 1;

      notificationService.create({
        userId: u._id,
        type: NOTIFICATION_TYPE.DAILY_CHALLENGE,
        title: "Today's Daily Challenge is ready",
        body: '10 questions, 10 minutes. Beat your score from yesterday!',
        link: `/examinations/${exam._id}`,
        icon: 'calendar-check',
      }).catch((err) => console.error('[dailyChallenge] notif failed:', err.message));
    } catch (err) {
      console.error(`[dailyChallenge] failed for user ${u._id}:`, err.message);
    }
  }

  if (created > 0) console.log(`[dailyChallenge] created ${created} challenge(s) for ${today}`);
}

function start() {
  if (timer) return;
  timer = setInterval(() => {
    runOnce().catch((err) => console.error('[dailyChallenge] run error:', err.message));
  }, INTERVAL_MS);
  if (timer.unref) timer.unref();
  console.log(`[dailyChallenge] started (every ${INTERVAL_MS / 3600000}h)`);
  // Catch-up run after 15 seconds (avoid delaying boot).
  setTimeout(() => runOnce().catch((err) => console.error('[dailyChallenge] initial run error:', err.message)), 15000);
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
}

module.exports = { start, stop, runOnce };