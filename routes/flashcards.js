'use strict';

const express = require('express');
const controller = require('../controllers/flashcardController');
const validators = require('../validators/flashcardValidators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// Specific routes first
router.get('/due', controller.due);
router.get('/stats', controller.stats);
router.get('/', controller.list);
router.post('/bulk', validators.bulkAdd, validate, controller.bulkAdd);
router.post('/', validators.add, validate, controller.add);

// Param routes
router.post('/:id/review', validators.review, validate, controller.review);
router.patch('/:id/suspend', validators.suspend, validate, controller.suspend);
router.delete('/:id', validators.idParam, validate, controller.remove);

module.exports = router;