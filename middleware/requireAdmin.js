'use strict';

/**
 * middleware/requireAdmin.js
 * Convenience wrapper around requireAuth + requireRole('admin').
 * Keeps route files readable: `router.post('/', requireAdmin, ...)`.
 */

const { requireAuth, requireRole } = require('./auth');

const requireAdmin = [requireAuth, requireRole('admin')];

module.exports = requireAdmin;