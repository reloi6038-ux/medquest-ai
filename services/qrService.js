'use strict';

/**
 * services/qrService.js
 * ---------------------------------------------------------------------------
 * QR code generation for certificate verification.
 *
 * The QR encodes the public verification URL. Anyone scanning it lands on
 * the public page that shows certificate validity — no login required.
 * ---------------------------------------------------------------------------
 */

const QRCode = require('qrcode');
const appConfig = require('../config/app');

/**
 * Build the verification URL for a certificate.
 * @param {string} certificateId
 * @returns {string}
 */
function buildVerificationUrl(certificateId) {
  const base = appConfig.urls.client.replace(/\/$/, '');
  return `${base}/verify/${encodeURIComponent(certificateId)}`;
}

/**
 * Generate a QR code as a PNG buffer.
 * @param {string} text
 * @returns {Promise<Buffer>}
 */
async function generateQrBuffer(text) {
  return QRCode.toBuffer(text, {
    errorCorrectionLevel: 'M',
    type: 'png',
    margin: 1,
    width: 240,
  });
}

/**
 * Generate a QR code as a data URL (for embedding in HTML if needed).
 * @param {string} text
 * @returns {Promise<string>}
 */
async function generateQrDataUrl(text) {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 240,
  });
}

module.exports = { buildVerificationUrl, generateQrBuffer, generateQrDataUrl };