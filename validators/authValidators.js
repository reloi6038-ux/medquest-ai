'use strict';

/**
 * validators/authValidators.js
 * ---------------------------------------------------------------------------
 * express-validator chains for auth endpoints.
 * Each export is an array of middleware to pass to the route.
 * ---------------------------------------------------------------------------
 */

const { body } = require('express-validator');

const register = [
  body('email')
    .isEmail().withMessage('Valid email required')
    .normalizeEmail(),
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters'),
  body('password')
    .isLength({ min: 8, max: 128 }).withMessage('Password must be 8–128 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/[0-9]/).withMessage('Password must contain a number'),
];

const login = [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').isString().isLength({ min: 1 }).withMessage('Password required'),
];

const refresh = [
  body('refreshToken').isString().isLength({ min: 10 }).withMessage('Refresh token required'),
];

const forgotPassword = [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
];

const resetPassword = [
  body('token').isString().isLength({ min: 10 }).withMessage('Reset token required'),
  body('newPassword')
    .isLength({ min: 8, max: 128 }).withMessage('Password must be 8–128 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/[0-9]/).withMessage('Password must contain a number'),
];

const verifyEmail = [
  body('token').isString().isLength({ min: 10 }).withMessage('Verification token required'),
];

module.exports = { register, login, refresh, forgotPassword, resetPassword, verifyEmail };