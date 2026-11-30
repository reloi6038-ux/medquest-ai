'use strict';

/**
 * services/aiUsageService.js
 * ---------------------------------------------------------------------------
 * Records every Gemini API call to AIUsage. Used for per-user rate limits,
 * cost tracking, and abuse detection.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');
const AIUsage = require('../models/AIUsage');
const { AI_FEATURE } = require('../utils/constants');

/**
 * Record a single AI call.
 * @param {object} entry
 * @param {string} [entry.userId]
 * @param {string} entry.feature
 * @param {string} entry.model
 * @param {boolean} entry.success
 * @param {number} [entry.latencyMs]
 * @param {number} [entry.promptTokens]
 * @param {number} [entry.completionTokens]
 * @param {string} [entry.errorCode]
 * @param {string} [entry.errorMessage]
 * @param {string} [entry.requestPayload]  (raw; hashed, not stored)
 */
async function record(entry) {
  try {
    const requestHash = entry.requestPayload
      ? crypto.createHash('sha256').update(entry.requestPayload).digest('hex')
      : '';

    await AIUsage.create({
      user: entry.userId || undefined,
      feature: entry.feature,
      model: entry.model,
      success: entry.success,
      latencyMs: entry.latencyMs || 0,
      promptTokens: entry.promptTokens || 0,
      completionTokens: entry.completionTokens || 0,
      totalTokens: (entry.promptTokens || 0) + (entry.completionTokens || 0),
      errorCode: entry.errorCode || '',
      errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 2000) : '',
      requestHash,
    });
  } catch (err) {
    // Logging must never break the AI call path.
    console.error('[aiUsage] failed to record:', err.message);
  }
}

/**
 * Count AI calls for a user within a rolling window.
 * @param {string} userId
 * @param {number} windowMs
 * @returns {Promise<number>}
 */
async function countUserCallsInWindow(userId, windowMs) {
  const since = new Date(Date.now() - windowMs);
  return AIUsage.countDocuments({ user: userId, createdAt: { $gte: since } });
}

module.exports = { record, countUserCallsInWindow, FEATURE: AI_FEATURE };