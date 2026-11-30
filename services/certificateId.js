'use strict';

/**
 * services/certificateId.js
 * ---------------------------------------------------------------------------
 * Generates globally unique certificate IDs in the format:
 *   MQ-YYYY-XXXXXX
 *
 * Where:
 *   - MQ is the platform prefix
 *   - YYYY is the issue year
 *   - XXXXXX is a 6-char base32 string (no ambiguous 0/O/1/I)
 *
 * Uniqueness enforced by the Certificate.certificateId unique index.
 * On collision (extremely rare), retries with a fresh random suffix.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');
const Certificate = require('../models/Certificate');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

function randomSuffix(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

/**
 * @returns {Promise<string>}
 */
async function generateCertificateId() {
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = `MQ-${year}-${randomSuffix(6)}`;
    const exists = await Certificate.exists({ certificateId: id });
    if (!exists) return id;
  }
  throw new Error('Failed to generate unique certificate ID after 10 attempts');
}

/**
 * Generate a 64-char verification token (embedded in the QR URL).
 * @returns {string}
 */
function generateVerificationToken() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = { generateCertificateId, generateVerificationToken };