'use strict';

/**
 * routes/studyPlans.js
 *   GET    /api/study-plans/active          current plan
 *   GET    /api/study-plans/active/today    today's day + tomorrow preview
 *   POST   /api/study-plans                 create a new plan
 *   PATCH  /api/study-plans/:id             rename / pause / resume
 *   DELETE /api/study-plans/:id             delete
 */

const express = require('express');
const controller = require('../controllers/studyPlanController');
const validators = require('../validators/studyPlanValidators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// Specific routes before param routes
router.get('/active', controller.getActive);
router.get('/active/today', controller.getToday);

router.post('/', validators.create, validate, controller.create);
router.patch('/:id', validators.update, validate, controller.update);
router.delete('/:id', validators.idParam, validate, controller.remove);

module.exports = router;