'use strict';

/**
 * models/Notification.js
 * ---------------------------------------------------------------------------
 * In-app notification for a user. Delivery channels (email, push) are tracked
 * separately to allow retry without duplicating the notification.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const { NOTIFICATION_TYPE } = require('../utils/constants');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPE),
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    link: { type: String, default: '', trim: true, maxlength: 500 },
    icon: { type: String, default: '', trim: true },

    readAt: { type: Date, default: null, index: true },
    emailSentAt: { type: Date, default: null },

    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);