'use strict';

const attemptService = require('../services/attemptService');

function enrichSubmitted(attempt) {
  const safe = attempt.toSafeJSON();
  if (attempt._gamification) safe.gamification = attempt._gamification;
  if (attempt._issuedCertificateId) safe.certificateId = attempt._issuedCertificateId;
  return safe;
}

async function getAttempt(req, res, next) {
  try {
    const { attempt, exam } = await attemptService.getAttempt({ attemptId: req.params.attemptId, userId: req.userId });

    const safe = attempt.toSafeJSON();
    // Include answers so the exam page can restore state on refresh.
    safe.answers = (attempt.answers || []).map((a) => ({
      questionId: a.question.toString(),
      order: a.order,
      selectedOptionIds: (a.selectedOptionIds || []).map((x) => x.toString()),
      flaggedForReview: a.flaggedForReview === true,
      isCorrect: a.isCorrect,
      timeSpentSeconds: a.timeSpentSeconds || 0,
    }));
    safe.currentQuestionIndex = attempt.currentQuestionIndex || 0;

    res.json({
      success: true,
      data: {
        attempt: safe,
        examination: {
          id: exam._id.toString(),
          title: exam.title,
          mode: exam.mode,
          durationSeconds: exam.durationSeconds,
          startedAt: exam.startedAt,
          expiresAt: exam.expiresAt,
          totalQuestions: exam.totalQuestions,
          completed: exam.completed,
          department: exam.department,
          specialty: exam.specialty,
        },
      },
    });
  } catch (err) { next(err); }
}

async function saveAnswer(req, res, next) {
  try {
    const attempt = await attemptService.saveAnswer({
      attemptId: req.params.attemptId,
      userId: req.userId,
      questionId: req.body.questionId,
      selectedOptionIds: req.body.selectedOptionIds || [],
      timeSpentSeconds: req.body.timeSpentSeconds || 0,
      flaggedForReview: req.body.flaggedForReview,
    });
    res.json({ success: true, data: { attempt: attempt.toSafeJSON() } });
  } catch (err) { next(err); }
}

async function submit(req, res, next) {
  try {
    const attempt = await attemptService.submit({ attemptId: req.params.attemptId, userId: req.userId, method: 'manual' });
    res.json({ success: true, data: { attempt: enrichSubmitted(attempt) } });
  } catch (err) { next(err); }
}

async function autoSubmit(req, res, next) {
  try {
    const attempt = await attemptService.submit({ attemptId: req.params.attemptId, userId: req.userId, method: 'auto_timer' });
    res.json({ success: true, data: { attempt: enrichSubmitted(attempt) } });
  } catch (err) { next(err); }
}

async function listAttempts(req, res, next) {
  try {
    const result = await attemptService.listAttempts({ userId: req.userId, page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 20 });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

module.exports = { getAttempt, saveAnswer, submit, autoSubmit, listAttempts };