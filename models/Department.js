'use strict';

/**
 * models/Department.js
 * ---------------------------------------------------------------------------
 * Top-level medical category (e.g., "Surgery", "Internal Medicine").
 * Hierarchy: Department -> Specialty -> Topic -> Question.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Department name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      unique: true,      // creates a unique index automatically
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
    icon: {
      type: String,
      trim: true,
      default: 'stethoscope',
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Query index (non-unique; slug already has unique via field option).
departmentSchema.index({ isActive: 1, displayOrder: 1 });

module.exports = mongoose.model('Department', departmentSchema);