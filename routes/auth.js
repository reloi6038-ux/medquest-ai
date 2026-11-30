'use strict';

/**
 * routes/auth.js
 * ---------------------------------------------------------------------------
 * Auth routes. Validation → controller. Rate limiting on sensitive endpoints.
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const controller = require('../controllers/authController');
const validators = require('../validators/authValidators');
const validate = require('../middleware/validate');
const authLimiter = require('../middleware/authRateLimit');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Public
router.post('/register', authLimiter, validators.register, validate, controller.register);
router.post('/login', authLimiter, validators.login, validate, controller.login);
router.post('/refresh', validators.refresh, validate, controller.refresh);
router.post('/verify-email', validators.verifyEmail, validate, controller.verifyEmail);
router.post('/forgot-password', authLimiter, validators.forgotPassword, validate, controller.forgotPassword);
router.post('/reset-password', validators.resetPassword, validate, controller.resetPassword);

// Protected
router.post('/logout', requireAuth, controller.logout);
router.get('/me', requireAuth, controller.me);

module.exports = router;