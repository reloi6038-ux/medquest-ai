'use strict';

const { body, param } = require('express-validator');

const create = [
  body('title').trim().isLength({ min: 2, max: 200 }).withMessage('Title must be 2–200 characters'),
  body('examDate').isISO8601().withMessage('Valid exam date required'),
  body('specialtyIds').isArray({ min: 1, max: 50 }).withMessage('Select 1–50 specialties'),
  body('specialtyIds.*').isMongoId().withMessage('Invalid specialty id'),
  body('dailyQuestionTarget')
    .isInt({ min: 5, max: 100 }).withMessage('Daily target must be 5–100')
    .toInt(),
];

const update = [
  param('id').isMongoId(),
  body('title').optional().trim().isLength({ min: 2, max: 200 }),
  body('status').optional().isIn(['active', 'paused']),
];

const idParam = [param('id').isMongoId()];

module.exports = { create, update, idParam };