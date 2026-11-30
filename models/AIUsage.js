'use strict';

/**
 * models/AIUsage.js
 * ---------------------------------------------------------------------------
 * Audit log of every Gemini API call. Enables per-user rate limits, cost
 * tracking, and abuse detection without hitting Gemini's dashboard.
 *
 * Retention: 90 days (a cleanup job in Phase 14 will remove older records).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { AI_FEATURE } = require('../utils/constants');

const aiUsageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },

    feature: {
      type: String,
      enum: Object.values(AI_FEATURE),
      required: true,
      index: true,
    },
    model: { type: String, required: true, trim: true },

    promptTokens: { type: Number, default: 0, min: 0 },
    completionTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },

    success: { type: Boolean, default: true, index: true },
    errorCode: { type: String, default: '', trim: true },
    errorMessage: { type: String, default: '', maxlength: 2000 },
    latencyMs: { type: Number, default: 0, min: 0 },

    // SHA-256 of the request payload (not stored raw for privacy).
    requestHash: { type: String, default: '', index: true },
  },
  { timestamps: true }
);

aiUsageSchema.index({ user: 1, createdAt: -1 });
aiUsageSchema.index({ feature: 1, createdAt: -1 });
aiUsageSchema.index({ success: 1, createdAt: -1 });

module.exports = mongoose.model('AIUsage', aiUsageSchema);