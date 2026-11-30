'use strict';

const examinationService = require('../services/examinationService');
const attemptService = require('../services/attemptService');

async function create(req, res, next) {
  try {
    const exam = await examinationService.createExamination({
      userId: req.userId,
      department: req.body.department || null,
      specialty: req.body.specialty || null,
      topic: req.body.topic || null,
      difficulty: req.body.difficulty || null,
      count: req.body.count,
      durationSeconds: req.body.durationSeconds,
      mode: req.body.mode,
      title: req.body.title,
      thresholds: req.body.thresholds || {},
      allowResume: req.body.allowResume,
      shuffleQuestions: req.body.shuffleQuestions,
    });
    res.status(201).json({ success: true, data: { examination: exam } });
  } catch (err) { next(err); }
}

async function createAI(req, res, next) {
  try {
    console.log('[createAI] body:', {
      department: req.body.department,
      specialty: req.body.specialty,
      count: req.body.count,
      mode: req.body.mode,
    });

    const exam = await examinationService.createAIExamination({
      userId: req.userId,
      department: req.body.department,
      specialty: req.body.specialty || null,
      difficulty: req.body.difficulty || null,
      count: req.body.count,
      durationSeconds: req.body.durationSeconds,
      mode: req.body.mode || 'practice',
      format: req.body.format || 'clinical_case',
      title: req.body.title,
      thresholds: req.body.thresholds || {},
    });

    const response = {
      examination: {
        _id: exam._id.toString(),
        title: exam.title,
        mode: exam.mode,
        source: exam.source,
        totalQuestions: exam.totalQuestions,
        durationSeconds: exam.durationSeconds,
        expiresAt: exam.expiresAt,
      },
    };

    if (exam.source === 'ai_fallback_curated') {
      response.warning = 'AI generation took too long — your exam uses curated questions instead.';
    }

    res.status(201).json({ success: true, data: response });
  } catch (err) {
    console.error('[createAI] error:', err && err.stack ? err.stack : err);
    next(err);
  }
}

async function createFromIds(req, res, next) {
  try {
    const exam = await examinationService.createFromIds({
      userId: req.userId,
      questionIds: req.body.questionIds,
      durationSeconds: req.body.durationSeconds,
      mode: req.body.mode,
      title: req.body.title,
      thresholds: req.body.thresholds || {},
    });
    res.status(201).json({ success: true, data: { examination: exam } });
  } catch (err) { next(err); }
}

async function getPlayerView(req, res, next) {
  try {
    const exam = await examinationService.getPlayerExamination(req.params.examId, req.userId);
    res.json({ success: true, data: { examination: exam } });
  } catch (err) { next(err); }
}

async function startAttempt(req, res, next) {
  try {
    const attempt = await attemptService.start({
      examinationId: req.params.examId,
      userId: req.userId,
      ip: req.ip,
      ua: req.headers['user-agent'] || '',
    });
    res.status(201).json({ success: true, data: { attempt: attempt.toSafeJSON() } });
  } catch (err) { next(err); }
}

module.exports = { create, createAI, createFromIds, getPlayerView, startAttempt };