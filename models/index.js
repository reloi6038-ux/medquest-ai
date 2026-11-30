'use strict';

/**
 * models/index.js
 * Convenience barrel — `require('./models')` returns every model.
 * Controllers may import individual models directly; this exists so
 * Phase 14's background jobs and Phase 13's admin controllers can grab
 * them all in one call without circular-require issues.
 */

module.exports = {
  User: require('./User'),
  Department: require('./Department'),
  Specialty: require('./Specialty'),
  Topic: require('./Topic'),
  Question: require('./Question'),
  Examination: require('./Examination'),
  ExaminationAttempt: require('./ExaminationAttempt'),
  Certificate: require('./Certificate'),
  Achievement: require('./Achievement'),
  Notification: require('./Notification'),
  AIUsage: require('./AIUsage'),
  AdminLog: require('./AdminLog'),
};