'use strict';

/**
 * routes/examinations.js
 *   POST /api/examinations                     (curated bank exam)
 *   POST /api/examinations/ai-generate         (AI on-demand exam)
 *   POST /api/examinations/from-ids            (admin)
 *   GET  /api/examinations/:examId             (player view)
 *   POST /api/examinations/:examId/start       (create attempt)
 */

const express = require('express');
const controller = require('../controllers/examinationController');
const validators = require('../validators/examinationValidators');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { aiRateLimit } = require('../middleware/aiRateLimit');

const router = express.Router();

// Curated bank
router.post('/', requireAuth, validators.create, validate, controller.create);

// AI on-demand — rate-limited per user
router.post('/ai-generate', requireAuth, aiRateLimit, validators.createAI, validate, controller.createAI);

// Admin-only curated-by-ids
router.post('/from-ids', requireAuth, requireRole('admin'), validators.createFromIds, validate, controller.createFromIds);

// Player view + attempt start
router.get('/:examId', requireAuth, validators.attemptStart, validate, controller.getPlayerView);
router.post('/:examId/start', requireAuth, validators.attemptStart, validate, controller.startAttempt);

module.exports = router;