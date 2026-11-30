'use strict';

/**
 * middleware/notFound.js
 * ---------------------------------------------------------------------------
 * Terminal "route not found" middleware. Must be registered AFTER all routes
 * and BEFORE the error handler.
 *
 * It constructs a small Error with `.status = 404` and passes it to `next()`
 * so the centralized error handler produces a consistent JSON response.
 * ---------------------------------------------------------------------------
 */

function notFound(req, res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.status = 404;
  err.code = 'ROUTE_NOT_FOUND';
  next(err);
}

module.exports = notFound;