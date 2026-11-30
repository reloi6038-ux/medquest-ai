'use strict';

/**
 * utils/hash.js
 * ---------------------------------------------------------------------------
 * Bcrypt password hashing wrappers.
 *
 * Why bcrypt: adaptive cost factor makes brute-force expensive. Salt rounds
 * are configurable via BCRYPT_SALT_ROUNDS (default 12).
 * ---------------------------------------------------------------------------
 */

const bcrypt = require('bcryptjs');
const appConfig = require('../config/app');

/**
 * Hash a plaintext password.
 * @param {string} plain
 * @returns {Promise<string>}
 */
async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 1) {
    throw new Error('hashPassword: plaintext password required');
  }
  const salt = await bcrypt.genSalt(appConfig.bcrypt.saltRounds);
  return bcrypt.hash(plain, salt);
}

/**
 * Compare a plaintext password to a hash.
 * @param {string} plain
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
async function comparePassword(plain, hash) {
  if (typeof plain !== 'string' || typeof hash !== 'string') return false;
  return bcrypt.compare(plain, hash);
}

module.exports = { hashPassword, comparePassword };