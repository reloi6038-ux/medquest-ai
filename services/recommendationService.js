'use strict';

/**
 * services/recommendationService.js
 * ---------------------------------------------------------------------------
 * Personalized learning recommendations via Gemini, based on the user's
 * aggregated performance. Never affects scoring or certificates.
 *
 * Output shape:
 *   {
 *     summary: string,
 *     recommendations: [{ topic, reason, action }],
 *     focusAreas: [string],
 *     disclaimer: "Educational guidance only..."
 *   }
 * ---------------------------------------------------------------------------
 */

const { getModel } = require('../config/gemini');
const appConfig = require('../config/app');
const aiUsage = require('./aiUsageService');
const analyticsService = require('./analyticsService');
const { AI_FEATURE } = require('../utils/constants');

const SAFETY_PREAMBLE = `You are an educational medical learning coach for MedQuest AI.

STRICT RULES:
1. Provide ONLY educational study recommendations.
2. Never diagnose, never prescribe, never suggest dosages.
3. Never claim these recommendations are official grading or accreditation.
4. Never reference identifiable patients.

Return ONLY valid JSON with this schema:
{
  "summary": "string (2-4 sentences summarizing the learner's performance)",
  "recommendations": [
    {
      "topic": "string (specific medical topic or specialty)",
      "reason": "string (why this is recommended based on the data)",
      "action": "string (concrete study action)"
    }
  ],
  "focusAreas": ["string"],
  "disclaimer": "Educational guidance only. Not official grading or medical advice."
}`;

async function generateForUser(userId) {
  const analytics = await analyticsService.getFullAnalytics(userId);

  // If not enough data, short-circuit without hitting Gemini.
  if (analytics.overview.totalAttempts === 0) {
    return {
      summary: 'Complete a few examinations to receive personalized recommendations.',
      recommendations: [],
      focusAreas: [],
      disclaimer: 'Educational guidance only. Not official grading or medical advice.',
      generatedByAI: false,
    };
  }

  const context = {
    totalAttempts: analytics.overview.totalAttempts,
    passRate: analytics.overview.passRate,
    avgScore: analytics.overview.avgScore,
    weakestSpecialties: analytics.weakest.slice(0, 3).map((s) => ({
      name: s.name, percentage: s.percentage, total: s.total,
    })),
    strongestSpecialties: analytics.strongest.slice(0, 3).map((s) => ({
      name: s.name, percentage: s.percentage, total: s.total,
    })),
    recentProgression: analytics.progression.slice(-5).map((p) => ({
      date: p.date, percentage: p.percentage, passed: p.passed,
    })),
  };

  const prompt = `${SAFETY_PREAMBLE}

Learner data:
${JSON.stringify(context, null, 2)}

Produce 3-5 concrete study recommendations targeting the weak areas and building on the strong ones. Keep recommendations specific to medical specialties/topics.`;

  const started = Date.now();
  const model = getModel({ json: true });

  try {
    const result = await model.generateContent(prompt);
    const latencyMs = Date.now() - started;
    const raw = result.response.text();

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw Object.assign(new Error('Malformed JSON from Gemini'), { code: 'AI_MALFORMED_JSON' }); }

    if (!parsed.disclaimer) {
      parsed.disclaimer = 'Educational guidance only. Not official grading or medical advice.';
    }
    parsed.generatedByAI = true;
    parsed.model = appConfig.gemini.model;

    await aiUsage.record({
      userId,
      feature: AI_FEATURE.PERFORMANCE_RECOMMENDATIONS,
      model: appConfig.gemini.model,
      success: true,
      latencyMs,
      requestPayload: prompt,
    });

    return parsed;
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId,
      feature: AI_FEATURE.PERFORMANCE_RECOMMENDATIONS,
      model: appConfig.gemini.model,
      success: false,
      latencyMs,
      errorCode: err.code || 'AI_ERROR',
      errorMessage: err.message,
      requestPayload: prompt,
    });
    throw err;
  }
}


// ---------------------------------------------------------------------------
// Per-attempt recommendations — tailored to THIS specific exam
// ---------------------------------------------------------------------------
async function generateForAttempt({ userId, attemptId }) {
  const ExaminationAttempt = require('../models/ExaminationAttempt');
  const Examination = require('../models/Examination');

  const attempt = await ExaminationAttempt.findOne({ _id: attemptId, user: userId })
    .populate({ path: 'examination', select: 'title mode department specialty' });
  if (!attempt) {
    const err = new Error('Attempt not found');
    err.status = 404; err.code = 'ATTEMPT_NOT_FOUND';
    throw err;
  }
  if (attempt.status === 'in_progress') {
    const err = new Error('Attempt is still in progress');
    err.status = 409; err.code = 'ATTEMPT_IN_PROGRESS';
    throw err;
  }

  const exam = await Examination.findById(attempt.examination._id)
    .populate('department', 'name')
    .populate('specialty', 'name');

  // Aggregate weak points from this attempt
  const wrongBySpecialty = {};
  for (const a of attempt.answers || []) {
    if (a.isCorrect === false) {
      const specKey = a.question ? String(a.question) : 'unknown';
      wrongBySpecialty[specKey] = (wrongBySpecialty[specKey] || 0) + 1;
    }
  }

  const context = {
    examTitle: exam ? exam.title : 'Exam',
    score: attempt.result.percentage,
    passed: attempt.result.passed,
    grade: attempt.result.grade,
    correct: attempt.result.correct,
    incorrect: attempt.result.incorrect,
    unanswered: attempt.result.unanswered,
    byDepartment: (attempt.result.byDepartment || []).map((d) => ({
      departmentId: d.department ? String(d.department) : null,
      correct: d.correct,
      total: d.total,
    })),
    bySpecialty: (attempt.result.bySpecialty || []).map((s) => ({
      specialtyId: s.specialty ? String(s.specialty) : null,
      correct: s.correct,
      total: s.total,
    })),
    wrongCount: Object.values(wrongBySpecialty).reduce((a, b) => a + b, 0),
  };

  const prompt = `${SAFETY_PREAMBLE}

A learner just completed this specific exam:
${JSON.stringify(context, null, 2)}

Generate 3-5 targeted recommendations focused on the weakest areas of THIS exam. Be specific about the medical topics they should revisit. Focus on the specialties/departments where they missed questions.`;

  const started = Date.now();
  const model = getModel({ json: true });

  try {
    const result = await model.generateContent(prompt);
    const latencyMs = Date.now() - started;
    const raw = result.response.text();

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw Object.assign(new Error('Malformed JSON from Gemini'), { code: 'AI_MALFORMED_JSON' }); }

    if (!parsed.disclaimer) {
      parsed.disclaimer = 'Educational guidance only. Not official grading or medical advice.';
    }
    parsed.generatedByAI = true;
    parsed.model = appConfig.gemini.model;
    parsed.examTitle = context.examTitle;

    await aiUsage.record({
      userId,
      feature: AI_FEATURE.PERFORMANCE_RECOMMENDATIONS,
      model: appConfig.gemini.model,
      success: true,
      latencyMs,
      requestPayload: prompt,
    });

    return parsed;
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId,
      feature: AI_FEATURE.PERFORMANCE_RECOMMENDATIONS,
      model: appConfig.gemini.model,
      success: false,
      latencyMs,
      errorCode: err.code || 'AI_ERROR',
      errorMessage: err.message,
      requestPayload: prompt,
    });
    throw err;
  }
}

module.exports = { generateForUser, generateForAttempt };