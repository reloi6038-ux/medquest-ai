'use strict';

const { body } = require('express-validator');

const update = [
  body('fullName').optional().trim().isLength({ min: 2, max: 100 }),
  body('bio').optional().isString().isLength({ max: 500 }),
  body('avatarUrl').optional().isString().isLength({ max: 500 }),
  body('publicProfile').optional().isBoolean().toBoolean(),
  body('autoAddFlashcards').optional().isBoolean().toBoolean(),
];

module.exports = { update };