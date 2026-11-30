'use strict';

const express = require('express');
const { param } = require('express-validator');
const controller = require('../controllers/notificationController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, controller.list);
router.post('/read-all', requireAuth, controller.markAllRead);
router.post('/:id/read', requireAuth, [param('id').isMongoId()], validate, controller.markRead);

module.exports = router;