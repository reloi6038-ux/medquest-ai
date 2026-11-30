'use strict';

/**
 * middleware/validate.js
 * ---------------------------------------------------------------------------
 * Runs express-validator's validationResult and converts failures into a
 * structured 422 error handled by the central error handler.
 * ---------------------------------------------------------------------------
 */

const { validationResult } = require('express-validator');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  const details = errors.array().map((e) => ({ field: e.path, message: e.msg }));
  const err = new Error('Request validation failed');
  err.status = 422;
  err.code = 'VALIDATION_ERROR';
  err.details = details;
  next(err);
}

module.exports = validate;