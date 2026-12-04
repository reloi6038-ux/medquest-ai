'use strict';

const Examination = require('../models/Examination');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const User = require('../models/User');
const scoringService = require('./scoringService');
const xpService = require('./xpService');
const streakService = require('./streakService');
const achievementService = require('./achievementService');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { ATTEMPT_STATUS, NOTIFICATION_TYPE } = require('../utils/constants');

async function start({ examinationId, userId, ip = '', ua = '' }) {
  const user = await User.findById(userId).select('isSuspended').lean();
  if (!user) { const e = new Error('User not found'); e.status = 404; e.code = 'USER_NOT_FOUND'; throw e; }
  if (user.isSuspended) { const e = new Error('Account is suspended'); e.status = 403; e.code = 'ACCOUNT_SUSPENDED'; throw e; }

  const exam = await Examination.findOne({ _id: examinationId, user: userId });
  if (!exam) { const e = new Error('Examination not found'); e.status = 404; e.code = 'EXAM_NOT_FOUND'; throw e; }
  if (exam.completed) { const e = new Error('This examination has already been completed'); e.status = 409; e.code = 'EXAM_ALREADY_COMPLETED'; throw e; }

  const existing = await ExaminationAttempt.findOne({ examination: exam._id, user: userId });
  if (existing) {
    if (exam.isExpired() && existing.status === ATTEMPT_STATUS.IN_PROGRESS) {
      return submit({ attemptId: existing._id.toString(), method: 'auto_timer' });
    }
    return existing;
  }
  if (exam.isExpired()) { const e = new Error('Examination window has expired'); e.status = 410; e.code = 'EXAM_EXPIRED'; throw e; }

  return ExaminationAttempt.create({
    user: userId, examination: exam._id, status: ATTEMPT_STATUS.IN_PROGRESS,
    startedAt: new Date(),
    ipAddress: String(ip || '').slice(0, 100),
    userAgent: String(ua || '').slice(0, 500),
  });
}

async function saveAnswer(params) {
  const { attemptId, userId, questionId, selectedOptionIds = [], timeSpentSeconds = 0, flaggedForReview } = params;
  const attempt = await ExaminationAttempt.findOne({ _id: attemptId, user: userId });
  if (!attempt) { const e = new Error('Attempt not found'); e.status = 404; e.code = 'ATTEMPT_NOT_FOUND'; throw e; }
  if (attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) { const e = new Error('Attempt is no longer accepting answers'); e.status = 409; e.code = 'ATTEMPT_LOCKED'; throw e; }

  const exam = await Examination.findById(attempt.examination);
  if (!exam) { const e = new Error('Linked examination missing'); e.status = 500; e.code = 'EXAM_MISSING'; throw e; }
  if (exam.isExpired()) {
    await submit({ attemptId: attempt._id.toString(), method: 'auto_timer' });
    const e = new Error('Examination time has expired'); e.status = 410; e.code = 'EXAM_EXPIRED'; throw e;
  }
  const examEntry = exam.questions.find((q) => q.question.toString() === String(questionId));
  if (!examEntry) { const e = new Error('Question does not belong to this examination'); e.status = 400; e.code = 'QUESTION_NOT_IN_EXAM'; throw e; }

  const idx = attempt.answers.findIndex((a) => a.question.toString() === String(questionId));
  if (idx >= 0) {
    attempt.answers[idx].selectedOptionIds = selectedOptionIds;
    attempt.answers[idx].timeSpentSeconds = Math.max(0, Number(timeSpentSeconds) || 0);
    if (typeof flaggedForReview === 'boolean') attempt.answers[idx].flaggedForReview = flaggedForReview;
  } else {
    attempt.answers.push({
      question: examEntry.question, order: examEntry.order, selectedOptionIds,
      timeSpentSeconds: Math.max(0, Number(timeSpentSeconds) || 0),
      flaggedForReview: !!flaggedForReview,
    });
  }
  await attempt.save();
  return attempt;
}

async function submit(params) {
  const { attemptId, method = 'manual', userId } = params;
  const filter = { _id: attemptId };
  if (userId) filter.user = userId;

  const attempt = await ExaminationAttempt.findOne(filter);
  if (!attempt) { const e = new Error('Attempt not found'); e.status = 404; e.code = 'ATTEMPT_NOT_FOUND'; throw e; }
  if (attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) return attempt;

  const exam = await Examination.findById(attempt.examination)
    .populate('department', 'name slug')
    .populate('specialty', 'name slug');
  if (!exam) { const e = new Error('Linked examination missing'); e.status = 500; e.code = 'EXAM_MISSING'; throw e; }

  const result = await scoringService.score(exam, attempt.answers);
  const correctnessById = new Map(result.answerResults.map((r) => [r.question, r.isCorrect]));
  for (const a of attempt.answers) a.isCorrect = correctnessById.get(a.question.toString()) === true;

  const now = new Date();
  const timeTaken = Math.max(0, Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000));

  attempt.status = method === 'auto_timer' ? ATTEMPT_STATUS.AUTO_SUBMITTED : ATTEMPT_STATUS.SUBMITTED;
  attempt.submittedAt = now;
  attempt.submissionMethod = method;
  attempt.result = {
    totalQuestions: result.totalQuestions, correct: result.correct, incorrect: result.incorrect,
    unanswered: result.unanswered, percentage: result.percentage, grade: result.grade,
    passed: result.passed, timeTakenSeconds: timeTaken,
    byDepartment: result.byDepartment, bySpecialty: result.bySpecialty,
  };
  exam.completed = true;
  exam.completedAt = now;
  await exam.save();
  await attempt.save();

  const user = await User.findById(attempt.user);

  // --- Certificate ------------------------------------------------------
  let issuedCertificateId = null;
  if (attempt.result.passed && user) {
    try {
      const certificateService = require('./certificateService');
      const cert = await certificateService.issueForAttempt({ attempt, examination: exam, user });
      issuedCertificateId = cert.certificateId;

      // In-app notification
      notificationService.create({
        userId: user._id,
        type: NOTIFICATION_TYPE.CERTIFICATE,
        title: 'Certificate issued',
        body: `You earned a certificate for "${exam.title}" (${attempt.result.percentage.toFixed(1)}%, ${attempt.result.grade.toUpperCase()}).`,
        link: `/certificates/${cert.certificateId}`,
        icon: 'certificate',
        metadata: { certificateId: cert.certificateId, attemptId: attempt._id.toString() },
      }).catch((err) => console.error('[attemptService] notification failed:', err.message));

      // Certificate email (fire-and-forget)
      emailService.sendCertificateNotification({
        to: user.email,
        fullName: user.fullName,
        certificateId: cert.certificateId,
        examinationTitle: exam.title,
        score: attempt.result.percentage,
        grade: attempt.result.grade.toUpperCase(),
      }).catch((err) => console.error('[attemptService] cert email failed:', err.message));
    } catch (err) { console.error('[attemptService] cert issuance failed:', err.message); }
  }

  // --- Auto-add wrong answers to flashcards (fire-and-forget) -----------
  try {
    const flashcardService = require('./flashcardService');
    const userPrefs = await User.findById(attempt.user).select('autoAddFlashcards').lean();
    if (userPrefs && userPrefs.autoAddFlashcards !== false) {
      await flashcardService.autoAddWrongAnswers({
        userId: attempt.user,
        answerResults: result.answerResults,
      });
    }
  } catch (err) {
    console.error('[attemptService] flashcard auto-add failed:', err.message);
  }

  // --- Study plan progress (fire-and-forget) ----------------------------
  try {
    const studyPlanService = require('./studyPlanService');
    await studyPlanService.autoProgress({ userId: attempt.user, exam });
  } catch (err) {
    console.error('[attemptService] study plan progress failed:', err.message);
  }

  // --- Gamification -----------------------------------------------------
  let gamification = null;
  try {
    const xpResult = await xpService.awardForAttempt({ userId: attempt.user, result: attempt.result });
    const streakResult = await streakService.touch(attempt.user);
    const achievementResult = await achievementService.evaluateAndAward(attempt.user);

    // In-app notifications for achievements
    if (achievementResult.newlyEarned.length > 0) {
      for (const a of achievementResult.newlyEarned) {
        notificationService.create({
          userId: attempt.user,
          type: NOTIFICATION_TYPE.ACHIEVEMENT,
          title: `Achievement unlocked: ${a.name}`,
          body: `You earned the "${a.name}" badge.`,
          link: '/achievements',
          icon: 'medal',
          metadata: { key: a.key },
        }).catch((err) => console.error('[attemptService] achievement notif failed:', err.message));
      }
    }

    // Level-up notification
    if (xpResult.leveledUp) {
      notificationService.create({
        userId: attempt.user,
        type: NOTIFICATION_TYPE.SYSTEM,
        title: `Level up! You are now level ${xpResult.levelAfter}`,
        body: `Keep going — you earned ${xpResult.xpEarned} XP from this exam.`,
        link: '/profile',
        icon: 'sparkles',
      }).catch((err) => console.error('[attemptService] levelup notif failed:', err.message));
    }

    gamification = {
      xpEarned: xpResult.xpEarned, xpBreakdown: xpResult.breakdown,
      xpBefore: xpResult.xpBefore, xpAfter: xpResult.xpAfter,
      levelBefore: xpResult.levelBefore, levelAfter: xpResult.levelAfter,
      leveledUp: xpResult.leveledUp,
      currentStreak: streakResult.currentStreak, longestStreak: streakResult.longestStreak,
      streakXpAwarded: streakResult.xpAwarded,
      newlyEarnedAchievements: achievementResult.newlyEarned,
      certificateId: issuedCertificateId,
    };
  } catch (err) { console.error('[attemptService] gamification failed:', err.message); }

  attempt._gamification = gamification;
  attempt._issuedCertificateId = issuedCertificateId;
  return attempt;
}

async function getAttempt({ attemptId, userId }) {
  const attempt = await ExaminationAttempt.findOne({ _id: attemptId, user: userId });
  if (!attempt) { const e = new Error('Attempt not found'); e.status = 404; e.code = 'ATTEMPT_NOT_FOUND'; throw e; }
  const exam = await Examination.findById(attempt.examination)
    .populate('department', 'name slug').populate('specialty', 'name slug');
  return { attempt, exam };
}

async function listAttempts({ userId, page = 1, limit = 20 }) {
  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total] = await Promise.all([
    ExaminationAttempt.find({ user: userId })
      .sort({ createdAt: -1 }).skip(skip).limit(Math.min(100, Math.max(1, limit)))
      .populate({ path: 'examination', select: 'title mode totalQuestions durationSeconds' }),
    ExaminationAttempt.countDocuments({ user: userId }),
  ]);
  return { attempts: items, total, page, limit };
}

module.exports = { start, saveAnswer, submit, getAttempt, listAttempts };