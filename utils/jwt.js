'use strict';

/**
 * utils/jwt.js
 * ---------------------------------------------------------------------------
 * JWT token utilities — access + refresh tokens with separate secrets.
 *
 * Access token : short-lived (15m default), sent as Bearer on every request.
 * Refresh token: long-lived (7d default), exchanged at /api/auth/refresh.
 *
 * Separate secrets ensure a leaked access secret cannot forge a refresh token
 * and vice versa.
 * ---------------------------------------------------------------------------
 */

const jwt = require('jsonwebtoken');
const appConfig = require('../config/app');

/**
 * Sign an access token.
 * @param {{ sub: string, role: string }} payload
 * @returns {string}
 */
function signAccessToken(payload) {
  return jwt.sign(payload, appConfig.jwt.secret, {
    expiresIn: appConfig.jwt.expiresIn,
    issuer: 'medquest-ai',
  });
}

/**
 * Sign a refresh token.
 * @param {{ sub: string, jti: string }} payload  (jti = unique token id)
 * @returns {string}
 */
function signRefreshToken(payload) {
  return jwt.sign(payload, appConfig.jwt.refreshSecret, {
    expiresIn: appConfig.jwt.refreshExpiresIn,
    issuer: 'medquest-ai',
  });
}

/**
 * Verify an access token. Throws JsonWebTokenError / TokenExpiredError.
 * @param {string} token
 * @returns {object}
 */
function verifyAccessToken(token) {
  return jwt.verify(token, appConfig.jwt.secret, { issuer: 'medquest-ai' });
}

/**
 * Verify a refresh token.
 * @param {string} token
 * @returns {object}
 */
function verifyRefreshToken(token) {
  return jwt.verify(token, appConfig.jwt.refreshSecret, { issuer: 'medquest-ai' });
}

module.exports = { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken };