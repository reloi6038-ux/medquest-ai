'use strict';

/**
 * middleware/authRateLimit.js
 * ---------------------------------------------------------------------------
 * Stricter rate limits on auth endpoints to mitigate brute-force attacks.
 *
 * General API limit (Phase 2 has none yet) will be 100/15min.
 * Auth endpoints get 10/15min per IP.
 * ---------------------------------------------------------------------------
 */

const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many auth attempts. Try again in 15 minutes.' },
  },
});

module.exports = authLimiter;