'use strict';

/**
 * routes/leaderboards.js
 *   GET /api/leaderboards/global
 *   GET /api/leaderboards/weekly
 *   GET /api/leaderboards/monthly
 *   GET /api/leaderboards/department/:departmentId
 *   GET /api/leaderboards/me/rank
 */

const express = require('express');
const { param } = require('express-validator');
const controller = require('../controllers/leaderboardController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/global', controller.global);
router.get('/weekly', controller.weekly);
router.get('/monthly', controller.monthly);
router.get('/me/rank', requireAuth, controller.myRank);
router.get('/department/:departmentId', [param('departmentId').isMongoId()], validate, controller.byDepartment);

module.exports = router;