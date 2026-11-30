'use strict';

/**
 * routes/dailyChallenge.js
 *   GET /api/daily-challenge/today
 */

const express = require('express');
const controller = require('../controllers/dailyChallengeController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/today', requireAuth, controller.today);

module.exports = router;