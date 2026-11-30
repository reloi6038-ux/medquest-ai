'use strict';

/**
 * controllers/authController.js
 * ---------------------------------------------------------------------------
 * HTTP handlers for auth routes. Thin — delegates to authService.
 * Every handler wraps async work in try/catch and forwards to next(err).
 * ---------------------------------------------------------------------------
 */

const authService = require('../services/authService');

async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function refresh(req, res, next) {
  try {
    const result = await authService.refresh(req.body.refreshToken);
    res.status(200).json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.userId);
    res.status(200).json({ success: true, data: { message: 'Logged out' } });
  } catch (err) { next(err); }
}

async function me(req, res, next) {
  try {
    res.status(200).json({ success: true, data: { user: req.user.toSafeJSON() } });
  } catch (err) { next(err); }
}

async function verifyEmail(req, res, next) {
  try {
    await authService.verifyEmail(req.body.token);
    res.status(200).json({ success: true, data: { message: 'Email verified' } });
  } catch (err) { next(err); }
}

async function forgotPassword(req, res, next) {
  try {
    // Always return 200 — do not reveal whether the email exists
    await authService.generateResetToken(req.body.email);
    res.status(200).json({
      success: true,
      data: { message: 'If that email exists, a reset link has been generated.' },
    });
  } catch (err) { next(err); }
}

async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword(req.body);
    res.status(200).json({ success: true, data: { message: 'Password reset successful' } });
  } catch (err) { next(err); }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  verifyEmail,
  forgotPassword,
  resetPassword,
};