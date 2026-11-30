'use strict';

/**
 * models/Certificate.js
 * ---------------------------------------------------------------------------
 * Certificate of completion issued to a player who passed an eligible exam.
 *
 * Key invariants:
 *   - certificateId is a globally unique, human-readable id (e.g., MQ-2026-A1B2C3).
 *   - verificationToken is a long random string embedded in the QR URL.
 *   - The PDF itself is NOT stored here (Render ephemeral filesystem); it is
 *     generated on-demand from this record. This keeps storage cheap and
 *     guarantees the PDF always reflects the authoritative DB state.
 *   - A revoked certificate stays in the DB with status=revoked so audits work.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { CERTIFICATE_STATUS } = require('../utils/constants');

const certificateSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    examinationAttempt: { type: mongoose.Schema.Types.ObjectId, ref: 'ExaminationAttempt', required: true, index: true },

    // --- Identity -----------------------------------------------------------
    certificateId: {
      type: String,
      required: true,
      unique: true,        // creates unique index automatically
      trim: true,
      match: [/^MQ-\d{4}-[A-Z0-9]{6,12}$/, 'Invalid certificate id format'],
    },
    verificationToken: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 32,
    },

    // --- Snapshot of result at issuance (for auditability) ------------------
    holderName: { type: String, required: true, trim: true, maxlength: 200 },
    examinationTitle: { type: String, required: true, trim: true, maxlength: 200 },
    departmentName: { type: String, default: '', trim: true },
    specialtyName: { type: String, default: '', trim: true },
    // Snapshot of the exam's source at issue time
    examinationSource: {
      type: String,
      enum: ['bank', 'ai_on_demand'],
      default: 'bank',
    },
    score: { type: Number, required: true, min: 0, max: 100 },
    grade: { type: String, required: true, trim: true },
    issuedAt: { type: Date, required: true, default: () => new Date() },
    signatory: { type: String, default: 'MedQuest AI Academic Board', trim: true },

    // --- Status -------------------------------------------------------------
    status: {
      type: String,
      enum: Object.values(CERTIFICATE_STATUS),
      default: CERTIFICATE_STATUS.VALID,
      index: true,
    },
    revokedAt: { type: Date },
    revokedReason: { type: String, default: '', maxlength: 1000 },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // --- Shareable public URL components -----------------------------------
    verificationUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

certificateSchema.index({ user: 1, issuedAt: -1 });
certificateSchema.index({ user: 1, status: 1 });

/**
 * Public projection — safe to show on the verification page to anyone.
 * @returns {object}
 */
certificateSchema.methods.toPublicJSON = function () {
  return {
    certificateId: this.certificateId,
    holderName: this.holderName,
    examinationTitle: this.examinationTitle,
    departmentName: this.departmentName,
    specialtyName: this.specialtyName,
    score: this.score,
    grade: this.grade,
    issuedAt: this.issuedAt,
    signatory: this.signatory,
    status: this.status,
    revokedAt: this.revokedAt,
    revokedReason: this.status === CERTIFICATE_STATUS.REVOKED ? this.revokedReason : undefined,
    verificationUrl: this.verificationUrl,
  };
};

module.exports = mongoose.model('Certificate', certificateSchema);