'use strict';

const express = require('express');
const controller = require('../controllers/profileController');
const validators = require('../validators/profileValidators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, validators.update, validate, controller.updateMe);

module.exports = router;