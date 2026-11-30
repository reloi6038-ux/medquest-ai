'use strict';

const { body, param } = require('express-validator');

const create = [
  body('specialtyId').isMongoId().withMessage('Valid specialtyId required'),
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Name must be 2–150 characters'),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('learningObjectives').optional().isArray(),
  body('learningObjectives.*').optional().isString().isLength({ max: 500 }),
];

const update = [
  param('id').isMongoId().withMessage('Invalid topic id'),
  body('name').optional().trim().isLength({ min: 2, max: 150 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('learningObjectives').optional().isArray(),
  body('isActive').optional().isBoolean().toBoolean(),
];

const idParam = [param('id').isMongoId().withMessage('Invalid topic id')];

module.exports = { create, update, idParam };