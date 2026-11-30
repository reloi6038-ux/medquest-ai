'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const { hashPassword, comparePassword } = require('../utils/hash');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const emailService = require('./emailService');

async function register({ email, fullName, password }) {
  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    const err = new Error('An account with this email already exists');
    err.status = 409; err.code = 'EMAIL_TAKEN';
    throw err;
  }
  const passwordHash = await hashPassword(password);
  const user = await User.create({
    email: email.toLowerCase().trim(),
    fullName: fullName.trim(),
    passwordHash,
    role: 'player',
    isVerified: false,
  });

  // Fire-and-forget: send verification email (stubbed in dev).
  try {
    const token = await generateVerificationToken(user._id.toString());
    emailService.sendVerificationEmail({ to: user.email, fullName: user.fullName, token })
      .catch((err) => console.error('[authService] verification email failed:', err.message));
  } catch (err) {
    console.error('[authService] verification token failed:', err.message);
  }

  return issueTokens(user);
}

async function login({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash +refreshTokenHash');
  if (!user) { const e = new Error('Invalid credentials'); e.status = 401; e.code = 'INVALID_CREDENTIALS'; throw e; }
  if (user.isSuspended) { const e = new Error('Account is suspended'); e.status = 403; e.code = 'ACCOUNT_SUSPENDED'; throw e; }

  const ok = await comparePassword(password, user.passwordHash);
  if (!ok) { const e = new Error('Invalid credentials'); e.status = 401; e.code = 'INVALID_CREDENTIALS'; throw e; }

  user.lastLoginAt = new Date();
  await user.save();
  return issueTokens(user);
}

async function refresh(refreshToken) {
  let payload;
  try { payload = verifyRefreshToken(refreshToken); }
  catch { const e = new Error('Invalid or expired refresh token'); e.status = 401; e.code = 'INVALID_REFRESH_TOKEN'; throw e; }

  const user = await User.findById(payload.sub).select('+refreshTokenHash');
  if (!user || !user.refreshTokenHash) { const e = new Error('Refresh token has been revoked'); e.status = 401; e.code = 'REFRESH_REVOKED'; throw e; }

  const providedHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  if (providedHash !== user.refreshTokenHash) {
    user.refreshTokenHash = undefined;
    await user.save();
    const e = new Error('Refresh token reuse detected — all sessions revoked');
    e.status = 401; e.code = 'REFRESH_REUSE';
    throw e;
  }
  return issueTokens(user);
}

async function logout(userId) {
  await User.findByIdAndUpdate(userId, { $unset: { refreshTokenHash: '' } });
}

async function generateVerificationToken(userId) {
  const raw = crypto.randomBytes(32).toString('hex');
  await User.findByIdAndUpdate(userId, {
    verificationToken: raw,
    verificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return raw;
}

async function verifyEmail(token) {
  const user = await User.findOne({
    verificationToken: token,
    verificationExpires: { $gt: new Date() },
  }).select('+verificationToken +verificationExpires');
  if (!user) { const e = new Error('Invalid or expired verification token'); e.status = 400; e.code = 'INVALID_VERIFICATION_TOKEN'; throw e; }
  user.isVerified = true;
  user.verificationToken = undefined;
  user.verificationExpires = undefined;
  await user.save();
}

async function generateResetToken(email) {
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) return null;

  const raw = crypto.randomBytes(32).toString('hex');
  user.resetToken = raw;
  user.resetExpires = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();

  // Fire-and-forget.
  emailService.sendPasswordResetEmail({ to: user.email, fullName: user.fullName, token: raw })
    .catch((err) => console.error('[authService] reset email failed:', err.message));

  return raw;
}

async function resetPassword({ token, newPassword }) {
  const user = await User.findOne({
    resetToken: token,
    resetExpires: { $gt: new Date() },
  }).select('+resetToken +resetExpires');
  if (!user) { const e = new Error('Invalid or expired reset token'); e.status = 400; e.code = 'INVALID_RESET_TOKEN'; throw e; }
  user.passwordHash = await hashPassword(newPassword);
  user.resetToken = undefined;
  user.resetExpires = undefined;
  user.refreshTokenHash = undefined;
  await user.save();
}

async function issueTokens(user) {
  const accessToken = signAccessToken({ sub: user._id.toString(), role: user.role });
  const refreshToken = signRefreshToken({
    sub: user._id.toString(),
    jti: crypto.randomBytes(16).toString('hex'),
  });
  user.refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save();
  return { user: user.toSafeJSON(), accessToken, refreshToken };
}

module.exports = {
  register, login, refresh, logout,
  generateVerificationToken, verifyEmail,
  generateResetToken, resetPassword,
};