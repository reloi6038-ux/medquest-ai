'use strict';

const { body, param } = require('express-validator');

const create = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters'),
  body('description').optional().isString().isLength({ max: 1000 }),
  body('icon').optional().isString().isLength({ max: 100 }),
  body('displayOrder').optional().isInt({ min: 0, max: 10000 }).toInt(),
];

const update = [
  param('id').isMongoId().withMessage('Invalid department id'),
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('description').optional().isString().isLength({ max: 1000 }),
  body('icon').optional().isString().isLength({ max: 100 }),
  body('displayOrder').optional().isInt({ min: 0, max: 10000 }).toInt(),
  body('isActive').optional().isBoolean().toBoolean(),
];

const idParam = [param('id').isMongoId().withMessage('Invalid department id')];

module.exports = { create, update, idParam };