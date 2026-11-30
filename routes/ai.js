'use strict';

/**
 * routes/ai.js
 *   POST /api/ai/generate-questions   (admin only)
 *   POST /api/ai/explain              (authenticated)
 *   POST /api/ai/assistant            (authenticated)
 *
 * All AI routes use aiRateLimit after auth.
 */

const express = require('express');
const controller = require('../controllers/aiController');
const validators = require('../validators/aiValidators');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { aiRateLimit } = require('../middleware/aiRateLimit');

const router = express.Router();

router.post(
  '/generate-questions',
  requireAuth, requireRole('admin'), aiRateLimit,
  validators.generate, validate,
  controller.generateQuestions
);

router.post(
  '/explain',
  requireAuth, aiRateLimit,
  validators.explain, validate,
  controller.explainAnswer
);

router.post(
  '/assistant',
  requireAuth, aiRateLimit,
  validators.assistant, validate,
  controller.assistant
);

module.exports = router;