'use strict';

/**
 * services/dailyChallengeService.js
 * ---------------------------------------------------------------------------
 * Get or create today's daily challenge for a user.
 * Prefers curated bank. Falls back to AI generation if bank is empty.
 * Idempotent: returns the existing challenge if one exists for today.
 * ---------------------------------------------------------------------------
 */

const Examination = require('../models/Examination');
const examinationService = require('./examinationService');
const { EXAM_MODE } = require('../utils/constants');

const DAILY_COUNT = 10;
const DAILY_DURATION_SECONDS = 600;

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

async function getOrCreateForUser(userId) {
  const today = todayUtc();
  const titleRegex = new RegExp('^Daily Challenge — ' + today + '$');

  // 1. Existing?
  const existing = await Examination.findOne({
    user: userId,
    mode: EXAM_MODE.DAILY_CHALLENGE,
    title: titleRegex,
  });
  if (existing) {
    return { examination: existing, created: false };
  }

  const title = 'Daily Challenge — ' + today;

  // 2. Try curated bank first (fast, deterministic)
  try {
    const exam = await examinationService.createExamination({
      userId,
      count: DAILY_COUNT,
      durationSeconds: DAILY_DURATION_SECONDS,
      mode: EXAM_MODE.DAILY_CHALLENGE,
      title,
    });
    // createExamination sets source: 'bank' by default
    return { examination: exam, created: true };
  } catch (err) {
    if (err.code !== 'NO_QUESTIONS_AVAILABLE') throw err;
    // Bank empty → fall through to AI
  }

  // 3. AI fallback (no department/specialty filter → mixed)
  const Department = require('../models/Department');
  const anyDept = await Department.findOne({ isActive: true }).sort({ displayOrder: 1 });
  if (!anyDept) {
    const err = new Error('No departments available — cannot create a daily challenge');
    err.status = 500;
    err.code = 'NO_DEPARTMENTS';
    throw err;
  }

  const aiExam = await examinationService.createAIExamination({
    userId,
    department: anyDept._id,
    specialty: null,
    difficulty: 'intermediate',
    count: DAILY_COUNT,
    durationSeconds: DAILY_DURATION_SECONDS,
    mode: EXAM_MODE.DAILY_CHALLENGE,
    title,
  });
  return { examination: aiExam, created: true };
}

module.exports = { getOrCreateForUser, todayUtc, DAILY_COUNT, DAILY_DURATION_SECONDS };