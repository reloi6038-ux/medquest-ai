'use strict';

/**
 * models/Topic.js
 * ---------------------------------------------------------------------------
 * Third-level category under a Specialty (e.g., "Heart Failure" under
 * "Cardiology"). Questions can attach to a Topic for granular analytics.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema(
  {
    specialty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Specialty',
      required: true,
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Topic name is required'],
      trim: true,
      minlength: 2,
      maxlength: 150,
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
      maxlength: 2000,
      default: '',
    },
    learningObjectives: {
      type: [String],
      default: [],
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

topicSchema.index({ specialty: 1, slug: 1 }, { unique: true });
topicSchema.index({ department: 1, isActive: 1 });

module.exports = mongoose.model('Topic', topicSchema);