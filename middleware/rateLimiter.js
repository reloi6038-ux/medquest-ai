'use strict';

/**
 * middleware/rateLimiter.js
 * ---------------------------------------------------------------------------
 * General API rate limit — 300 requests per 15 min per IP.
 * Auth endpoints have a stricter 10/15min limiter (Phase 4).
 *
 * Rate limit is disabled when NODE_ENV=test so test suites don't get throttled.
 * ---------------------------------------------------------------------------
 */

const rateLimit = require('express-rate-limit');
const appConfig = require('../config/app');

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: appConfig.env === 'test' ? 100000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Slow down.' },
  },
});

module.exports = generalLimiter;