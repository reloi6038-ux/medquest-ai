'use strict';

/**
 * routes/attempts.js
 *   GET   /api/attempts                (list own attempts)
 *   GET   /api/attempts/:attemptId     (get one)
 *   PATCH /api/attempts/:attemptId/answer   (save one answer)
 *   POST  /api/attempts/:attemptId/submit   (manual submit)
 *   POST  /api/attempts/:attemptId/auto-submit (client-triggered auto-submit)
 */

const express = require('express');
const controller = require('../controllers/attemptController');
const validators = require('../validators/examinationValidators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, controller.listAttempts);
router.get('/:attemptId', requireAuth, validators.submitAttempt, validate, controller.getAttempt);
router.patch('/:attemptId/answer', requireAuth, validators.saveAnswer, validate, controller.saveAnswer);
router.post('/:attemptId/submit', requireAuth, validators.submitAttempt, validate, controller.submit);
router.post('/:attemptId/auto-submit', requireAuth, validators.submitAttempt, validate, controller.autoSubmit);

module.exports = router;