'use strict';

/**
 * services/questionApprovalService.js
 * ---------------------------------------------------------------------------
 * Admin review workflow for pending questions (mostly AI-generated).
 *
 * States: pending_review -> approved | rejected
 *   approved + publish=true  -> published
 *
 * Every action is recorded in aiMetadata for auditability.
 * ---------------------------------------------------------------------------
 */

const Question = require('../models/Question');
const { QUESTION_STATUS } = require('../utils/constants');
const questionService = require('./questionService');

async function listPending({ page = 1, limit = 20, source } = {}) {
  const filter = { status: QUESTION_STATUS.PENDING_REVIEW };
  if (source) filter.source = source;
  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total] = await Promise.all([
    Question.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip).limit(Math.min(100, Math.max(1, limit)))
      .select('+options.isCorrect')
      .populate('department', 'name slug')
      .populate('specialty', 'name slug')
      .populate('createdBy', 'fullName email')
      .lean(),
    Question.countDocuments(filter),
  ]);
  return { questions: items, total, page, limit };
}

async function approve({ questionId, adminId, notes = '' }) {
  const q = await Question.findById(questionId);
  if (!q) {
    const err = new Error('Question not found');
    err.status = 404; err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  if (q.status !== QUESTION_STATUS.PENDING_REVIEW) {
    const err = new Error(`Question is in status "${q.status}" — only pending_review can be approved`);
    err.status = 400; err.code = 'QUESTION_NOT_PENDING';
    throw err;
  }
  q.status = QUESTION_STATUS.APPROVED;
  q.aiMetadata = q.aiMetadata || {};
  q.aiMetadata.reviewedBy = adminId;
  q.aiMetadata.reviewedAt = new Date();
  q.aiMetadata.reviewNotes = String(notes || '').slice(0, 2000);
  await q.save();
  return q;
}

async function reject({ questionId, adminId, notes = '' }) {
  const q = await Question.findById(questionId);
  if (!q) {
    const err = new Error('Question not found');
    err.status = 404; err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }
  if (q.status !== QUESTION_STATUS.PENDING_REVIEW) {
    const err = new Error(`Question is in status "${q.status}" — only pending_review can be rejected`);
    err.status = 400; err.code = 'QUESTION_NOT_PENDING';
    throw err;
  }
  q.status = QUESTION_STATUS.REJECTED;
  q.aiMetadata = q.aiMetadata || {};
  q.aiMetadata.reviewedBy = adminId;
  q.aiMetadata.reviewedAt = new Date();
  q.aiMetadata.reviewNotes = String(notes || '').slice(0, 2000);
  await q.save();
  return q;
}

async function approveAndPublish({ questionId, adminId, notes = '' }) {
  const q = await approve({ questionId, adminId, notes });
  return questionService.publish(q._id.toString());
}

module.exports = { listPending, approve, reject, approveAndPublish };