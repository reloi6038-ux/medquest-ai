'use strict';

/**
 * middleware/errorHandler.js
 * ---------------------------------------------------------------------------
 * Centralized Express error handler. Registered LAST, after notFound().
 *
 * Contract:
 *   next(err)  ->  this function  ->  consistent JSON to the client
 *
 * Response shape (always):
 *   { success: false, error: { code, message, details? } }
 *
 * Security rules:
 *   - Never leak stack traces or internal messages in production.
 *   - Recognize common error shapes (Mongoose validation, cast, duplicate key,
 *     JWT errors) once those libs are in use — registered here early so the
 *     handlers stay stable across phases.
 * ---------------------------------------------------------------------------
 */

const appConfig = require('../config/app');

/**
 * Map a raw error to { status, code, message, details }.
 * @param {any} err
 * @returns {{ status: number, code: string, message: string, details?: any }}
 */
function normalizeError(err) {
  // Default
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details;

  if (!err || typeof err !== 'object') {
    return { status, code, message };
  }

  // Honour explicitly-set status/code/message from throwers.
  if (Number.isInteger(err.status) && err.status >= 400 && err.status <= 599) {
    status = err.status;
  } else if (Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode <= 599) {
    status = err.statusCode;
  }

  if (typeof err.code === 'string' && err.code.length <= 64) {
    code = err.code;
  }

  if (typeof err.message === 'string' && err.message.trim()) {
    message = err.message;
  }

  if (err.details !== undefined) {
    details = err.details;
  }

  // --- Mongoose / Mongo error shapes (dormant until Phase 3+) ---------------
  if (err.name === 'ValidationError' && err.errors) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = Object.fromEntries(
      Object.entries(err.errors).map(([k, v]) => [k, v && v.message ? v.message : 'Invalid'])
    );
  } else if (err.name === 'CastError') {
    status = 400;
    code = 'CAST_ERROR';
    message = `Invalid value for ${err.path || 'field'}`;
  } else if (err.code === 11000 && err.keyValue) {
    status = 409;
    code = 'DUPLICATE_KEY';
    message = 'A record with that value already exists';
    details = err.keyValue;
  }

  // --- JWT shapes (dormant until Phase 4+) ----------------------------------
  if (err.name === 'JsonWebTokenError') {
    status = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token';
  } else if (err.name === 'TokenExpiredError') {
    status = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Authentication token has expired';
  }

  // --- Body-parser JSON syntax error ---------------------------------------
  if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body is not valid JSON';
  }

  // --- Payload too large ---------------------------------------------------
  if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large';
  }

  return { status, code, message, details };
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  const normalized = normalizeError(err);

  // Server-side log — always full detail.
  if (normalized.status >= 500) {
    console.error('[error]', {
      method: req.method,
      url: req.originalUrl,
      status: normalized.status,
      code: normalized.code,
      message: normalized.message,
      stack: err && err.stack,
    });
  } else {
    console.warn('[warn]', req.method, req.originalUrl, '->', normalized.status, normalized.code);
  }

  // Client-side payload — trimmed in production.
  const payload = {
    success: false,
    error: {
      code: normalized.code,
      message: normalized.message,
    },
  };

  if (normalized.details !== undefined) {
    payload.error.details = normalized.details;
  }

  // Only expose stack in development.
  if (appConfig.isDev && err && err.stack) {
    payload.error.stack = err.stack;
  }

  res.status(normalized.status).json(payload);
}

module.exports = errorHandler;