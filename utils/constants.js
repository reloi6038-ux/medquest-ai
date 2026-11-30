'use strict';

/**
 * utils/constants.js
 * ---------------------------------------------------------------------------
 * Shared enums and constants consumed by models, validators, and services.
 * Single source of truth — do not redefine these anywhere else.
 * ---------------------------------------------------------------------------
 */

const DIFFICULTY = Object.freeze({
  BEGINNER: 'beginner',
  INTERMEDIATE: 'intermediate',
  ADVANCED: 'advanced',
  EXPERT: 'expert',
});

const QUESTION_TYPE = Object.freeze({
  SINGLE_BEST_ANSWER: 'single_best_answer',
  MULTIPLE_RESPONSE: 'multiple_response',
  TRUE_FALSE: 'true_false',
  CLINICAL_SCENARIO: 'clinical_scenario',
  CASE_BASED: 'case_based',
  MATCHING: 'matching',
  IMAGE_INTERPRETATION: 'image_interpretation',
  ANATOMY_IDENTIFICATION: 'anatomy_identification',
});

const QUESTION_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  APPROVED: 'approved',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
  ARCHIVED: 'archived',
  // Ephemeral = AI-generated for a single on-demand exam.
  // Never selected by createExamination. Never appears in the curated bank.
  EPHEMERAL: 'ephemeral',
});

const QUESTION_SOURCE = Object.freeze({
  MANUAL: 'manual',
  AI_GENERATED: 'ai_generated',
  IMPORTED: 'imported',
});

const EXAM_MODE = Object.freeze({
  PRACTICE: 'practice',
  TIMED_CHALLENGE: 'timed_challenge',
  EXAMINATION: 'examination',
  DAILY_CHALLENGE: 'daily_challenge',
  DEPARTMENT_CHALLENGE: 'department_challenge',
  MIXED_SPECIALTY: 'mixed_specialty',
  CLINICAL_CASE: 'clinical_case',
  SURVIVAL: 'survival',
});

const ATTEMPT_STATUS = Object.freeze({
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
  AUTO_SUBMITTED: 'auto_submitted',
  ABANDONED: 'abandoned',
  EXPIRED: 'expired',
});

const GRADE = Object.freeze({
  FAIL: 'fail',
  PASS: 'pass',
  MERIT: 'merit',
  DISTINCTION: 'distinction',
  EXCELLENT: 'excellent',
});

const CERTIFICATE_STATUS = Object.freeze({
  VALID: 'valid',
  REVOKED: 'revoked',
});

const NOTIFICATION_TYPE = Object.freeze({
  SYSTEM: 'system',
  ACHIEVEMENT: 'achievement',
  CERTIFICATE: 'certificate',
  EXAM_REMINDER: 'exam_reminder',
  DAILY_CHALLENGE: 'daily_challenge',
  STREAK: 'streak',
});

const AI_FEATURE = Object.freeze({
  QUESTION_GENERATION: 'question_generation',
  ANSWER_EXPLANATION: 'answer_explanation',
  LEARNING_ASSISTANT: 'learning_assistant',
  PERFORMANCE_RECOMMENDATIONS: 'performance_recommendations',
});

const ADMIN_ACTION = Object.freeze({
  LOGIN: 'login',
  LOGOUT: 'logout',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  APPROVE: 'approve',
  REJECT: 'reject',
  PUBLISH: 'publish',
  REVOKE: 'revoke',
  CONFIG_CHANGE: 'config_change',
  USER_SUSPEND: 'user_suspend',
  USER_ACTIVATE: 'user_activate',
});

module.exports = {
  DIFFICULTY,
  QUESTION_TYPE,
  QUESTION_STATUS,
  QUESTION_SOURCE,
  EXAM_MODE,
  ATTEMPT_STATUS,
  GRADE,
  CERTIFICATE_STATUS,
  NOTIFICATION_TYPE,
  AI_FEATURE,
  ADMIN_ACTION,
};