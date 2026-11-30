'use strict';

/**
 * middleware/aiRateLimit.js
 * ---------------------------------------------------------------------------
 * Per-user AI endpoint rate limit backed by the AIUsage collection.
 * Default: 20 calls per rolling hour.
 * ---------------------------------------------------------------------------
 */

const aiUsage = require('../services/aiUsageService');
const appConfig = require('../config/app');

const WINDOW_MS = 60 * 60 * 1000;
const MAX_CALLS = Number(process.env.AI_RATE_LIMIT_PER_HOUR) || 20;

async function aiRateLimit(req, res, next) {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, error: { code: 'NO_USER', message: 'Authentication required' } });
    }
    const count = await aiUsage.countUserCallsInWindow(req.userId, WINDOW_MS);
    if (count >= MAX_CALLS) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'AI_RATE_LIMITED',
          message: `AI usage limit reached (${MAX_CALLS}/hour). Try again later.`,
        },
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { aiRateLimit, MAX_CALLS, WINDOW_MS };