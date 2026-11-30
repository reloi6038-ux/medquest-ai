'use strict';

/**
 * utils/fingerprint.js
 * ---------------------------------------------------------------------------
 * Deterministic fingerprint for duplicate-question detection.
 *
 * Normalization steps:
 *   - lowercase
 *   - collapse whitespace
 *   - strip punctuation
 *   - concatenate question text + sorted option texts
 *
 * Two questions that differ only by whitespace/punctuation/case produce the
 * same fingerprint and are rejected by the partial unique index on Question.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');

function normalize(str) {
  if (typeof str !== 'string') return '';
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {{ text: string, options?: Array<{ text: string }> }} question
 * @returns {string} 64-char hex
 */
function fingerprint(question) {
  const parts = [normalize(question.text)];
  const optionTexts = (question.options || [])
    .map((o) => normalize(o.text || ''))
    .filter(Boolean)
    .sort();
  parts.push(...optionTexts);
  const payload = parts.join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

module.exports = { fingerprint };