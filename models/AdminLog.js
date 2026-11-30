'use strict';

/**
 * models/AdminLog.js
 * ---------------------------------------------------------------------------
 * Immutable audit trail of administrative actions. Never update or delete
 * records from this collection — append-only.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { ADMIN_ACTION } = require('../utils/constants');

const adminLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: {
      type: String,
      enum: Object.values(ADMIN_ACTION),
      required: true,
      index: true,
    },
    targetType: { type: String, trim: true, maxlength: 50 },  // 'User' | 'Question' | 'Certificate' | ...
    targetId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },

    summary: { type: String, required: true, trim: true, maxlength: 500 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },

    ipAddress: { type: String, default: '', trim: true },
    userAgent: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

adminLogSchema.index({ createdAt: -1 });
adminLogSchema.index({ actor: 1, createdAt: -1 });
adminLogSchema.index({ targetType: 1, targetId: 1 });

module.exports = mongoose.model('AdminLog', adminLogSchema);