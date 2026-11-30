'use strict';

/**
 * routes/results.js
 *   GET /api/results/:attemptId  (owner only)
 */

const express = require('express');
const { param } = require('express-validator');
const controller = require('../controllers/resultsController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/:attemptId', requireAuth, [param('attemptId').isMongoId()], validate, controller.getResults);

module.exports = router;