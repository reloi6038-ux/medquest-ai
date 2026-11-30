'use strict';

/**
 * routes/analytics.js
 *   GET  /api/analytics/me                 (own analytics)
 *   POST /api/analytics/recommendations    (AI recommendations, rate-limited via AIUsage)
 */

const express = require('express');
const controller = require('../controllers/analyticsController');
const { requireAuth } = require('../middleware/auth');
const { aiRateLimit } = require('../middleware/aiRateLimit');

const router = express.Router();

router.get('/me', requireAuth, controller.me);
router.post('/recommendations', requireAuth, aiRateLimit, controller.recommendations);

module.exports = router;