'use strict';

/**
 * models/Specialty.js
 * ---------------------------------------------------------------------------
 * Second-level category under a Department (e.g., "Cardiology" under "Internal
 * Medicine"). Slug is unique per department, not globally.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const specialtySchema = new mongoose.Schema(
  {
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Specialty name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and dashes'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Slug unique within a department only.
specialtySchema.index({ department: 1, slug: 1 }, { unique: true });
specialtySchema.index({ department: 1, isActive: 1, displayOrder: 1 });

module.exports = mongoose.model('Specialty', specialtySchema);