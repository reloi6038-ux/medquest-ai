'use strict';

/**
 * services/certificateService.js
 * ---------------------------------------------------------------------------
 * Certificate issuance, verification, and revocation.
 *
 * Rules:
 *   - One certificate per passing attempt (idempotent — re-issue returns the
 *     same doc if it already exists).
 *   - Only `passed: true` attempts get a certificate.
 *   - Verification is public — no auth required.
 *   - Revocation flips status to 'revoked' and stores reason + actor.
 * ---------------------------------------------------------------------------
 */

const Certificate = require('../models/Certificate');
const ExaminationAttempt = require('../models/ExaminationAttempt');
const Examination = require('../models/Examination');
const { generateCertificateId, generateVerificationToken } = require('./certificateId');
const qrService = require('./qrService');
const { CERTIFICATE_STATUS } = require('../utils/constants');

/**
 * Issue a certificate for a passing attempt (idempotent).
 * @param {{ attempt: object, examination: object, user: object }} params
 * @returns {Promise<object>}  the Certificate document
 */
async function issueForAttempt({ attempt, examination, user }) {
  if (!attempt.result || !attempt.result.passed) {
    const err = new Error('Cannot issue a certificate for a failing attempt');
    err.status = 400;
    err.code = 'NOT_PASSING';
    throw err;
  }

  // Idempotency — return the existing cert if one exists.
  const existing = await Certificate.findOne({ examinationAttempt: attempt._id });
  if (existing) return existing;

  const certificateId = await generateCertificateId();
  const verificationToken = generateVerificationToken();
  const verificationUrl = qrService.buildVerificationUrl(certificateId);

  const deptName = examination.department && examination.department.name ? examination.department.name : '';
  const specName = examination.specialty && examination.specialty.name ? examination.specialty.name : '';

  const cert = await Certificate.create({
    user: user._id,
    examinationAttempt: attempt._id,
    certificateId,
    verificationToken,
    holderName: user.fullName,
    examinationTitle: examination.title,
    departmentName: deptName,
    specialtyName: specName,
    examinationSource: examination.source === 'ai_on_demand' ? 'ai_on_demand' : 'bank',
    score: Number(attempt.result.percentage),
    grade: String(attempt.result.grade || 'pass').toUpperCase(),
    issuedAt: new Date(),
    signatory: 'Kelvin Ikpeni',
    status: CERTIFICATE_STATUS.VALID,
    verificationUrl,
  });

  return cert;
}

/**
 * Find all certificates for a user.
 * @param {string} userId
 */
async function listForUser(userId) {
  return Certificate.find({ user: userId }).sort({ issuedAt: -1 }).lean();
}

/**
 * Fetch a certificate by id.
 * - Normal users: must own the certificate
 * - Admins: can access any certificate (for audit, support, and recovery)
 * @param {{ certificateId: string, userId: string, isAdmin?: boolean }} params
 */
async function getOwned({ certificateId, userId, isAdmin = false }) {
  const filter = isAdmin ? { certificateId } : { certificateId, user: userId };
  const cert = await Certificate.findOne(filter).lean();
  if (!cert) {
    const err = new Error('Certificate not found');
    err.status = 404;
    err.code = 'CERTIFICATE_NOT_FOUND';
    throw err;
  }
  return cert;
}

/**
 * Public verification — no auth, no ownership check.
 * @param {string} certificateId
 */
async function verifyPublic(certificateId) {
  const cert = await Certificate.findOne({ certificateId }).lean();
  if (!cert) {
    const err = new Error('Certificate not found');
    err.status = 404;
    err.code = 'CERTIFICATE_NOT_FOUND';
    throw err;
  }
  return {
    certificateId: cert.certificateId,
    holderName: cert.holderName,
    examinationTitle: cert.examinationTitle,
    departmentName: cert.departmentName,
    specialtyName: cert.specialtyName,
    score: cert.score,
    grade: cert.grade,
    issuedAt: cert.issuedAt,
    signatory: cert.signatory,
    status: cert.status,
    revokedAt: cert.revokedAt,
    revokedReason: cert.status === CERTIFICATE_STATUS.REVOKED ? cert.revokedReason : undefined,
  };
}

/**
 * Revoke a certificate (admin-only).
 * @param {{ certificateId: string, reason: string, adminId: string }} params
 */
async function revoke({ certificateId, reason, adminId }) {
  const cert = await Certificate.findOne({ certificateId });
  if (!cert) {
    const err = new Error('Certificate not found');
    err.status = 404;
    err.code = 'CERTIFICATE_NOT_FOUND';
    throw err;
  }
  if (cert.status === CERTIFICATE_STATUS.REVOKED) {
    return cert; // idempotent
  }
  cert.status = CERTIFICATE_STATUS.REVOKED;
  cert.revokedAt = new Date();
  cert.revokedReason = String(reason || '').slice(0, 1000);
  cert.revokedBy = adminId;
  await cert.save();
  return cert;
}

/**
 * Generate the PDF buffer for a certificate (owner- or admin-triggered).
 * @param {object} cert
 */
async function generatePdf(cert) {
  const pdfService = require('./pdfService');
  return pdfService.generateCertificatePdf(cert);
}


/**
 * Admin: list all certificates with filters.
 * @param {{ search?: string, status?: 'valid'|'revoked', page?: number, limit?: number }} opts
 */
async function listAll({ search, status, page = 1, limit = 30 } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (search && search.trim()) {
    const re = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\module.exports = {'), 'i');
    filter.$or = [
      { certificateId: re },
      { holderName: re },
      { examinationTitle: re },
    ];
  }

  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total, validCount, revokedCount] = await Promise.all([
    Certificate.find(filter).sort({ issuedAt: -1 })
      .skip(skip).limit(Math.min(100, Math.max(1, limit))).lean(),
    Certificate.countDocuments(filter),
    Certificate.countDocuments({ ...filter, status: 'valid' }),
    Certificate.countDocuments({ ...filter, status: 'revoked' }),
  ]);

  return { certificates: items, total, validCount, revokedCount, page, limit };
}

module.exports = {
  issueForAttempt,
  listForUser,
  getOwned,
  verifyPublic,
  revoke,
  generatePdf, listAll,
};