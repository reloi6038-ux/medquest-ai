'use strict';

const { body } = require('express-validator');
const { DIFFICULTY } = require('../utils/constants');

const generate = [
  body('departmentId').isMongoId().withMessage('Valid departmentId required'),
  body('specialtyId').isMongoId().withMessage('Valid specialtyId required'),
  body('topicId').optional({ nullable: true }).isMongoId(),
  body('difficulty').isIn(Object.values(DIFFICULTY)),
  body('count').isInt({ min: 1, max: 20 }).toInt(),
  body('type').optional().isString(),
  body('format').optional().isIn(['theoretical', 'clinical_case']),
];

const explain = [
  body('questionText').trim().isLength({ min: 10, max: 4000 }),
  body('options').isArray({ min: 2, max: 12 }),
  body('options.*.label').trim().notEmpty(),
  body('options.*.text').trim().notEmpty(),
  body('options.*.isCorrect').optional().isBoolean().toBoolean(),
];

const assistant = [
  body('question').trim().isLength({ min: 5, max: 2000 }),
];

module.exports = { generate, explain, assistant };