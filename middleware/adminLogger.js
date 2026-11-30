'use strict';

/**
 * middleware/adminLogger.js
 * ---------------------------------------------------------------------------
 * Attaches a `req.logAdmin(entry)` helper to every admin request.
 * Controllers call it after successful mutations. The helper is fire-and-forget
 * (never blocks the response) and never throws.
 * ---------------------------------------------------------------------------
 */

const adminLogService = require('../services/adminLogService');

function adminLogger(req, res, next) {
  req.logAdmin = (entry) => {
    adminLogService.record({
      actorId: req.userId,
      ip: req.ip,
      ua: req.headers['user-agent'] || '',
      ...entry,
    }).catch((err) => console.error('[adminLogger] log failed:', err.message));
  };
  next();
}

module.exports = adminLogger;