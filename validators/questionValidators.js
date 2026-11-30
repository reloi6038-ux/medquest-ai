'use strict';

const { body, param } = require('express-validator');
const { DIFFICULTY, QUESTION_TYPE, QUESTION_STATUS } = require('../utils/constants');

const optionRule = body('options')
  .optional()
  .isArray({ max: 12 }).withMessage('At most 12 options');

const optionFields = [
  body('options.*.label').trim().notEmpty().withMessage('Option label required'),
  body('options.*.text').trim().isLength({ min: 1, max: 1000 }).withMessage('Option text required'),
  body('options.*.isCorrect').optional().isBoolean().toBoolean(),
  body('options.*.imageUrl').optional().isString().isLength({ max: 500 }),
];

const create = [
  body('department').isMongoId().withMessage('Valid department id required'),
  body('specialty').isMongoId().withMessage('Valid specialty id required'),
  body('topic').optional({ nullable: true }).isMongoId().withMessage('Invalid topic id'),
  body('text').trim().isLength({ min: 10, max: 4000 }).withMessage('Question text 10–4000 chars'),
  body('imageUrl').optional().isString().isLength({ max: 500 }),
  body('type').optional().isIn(Object.values(QUESTION_TYPE)),
  body('difficulty').isIn(Object.values(DIFFICULTY)),
  optionRule,
  ...optionFields,
  body('status').optional().isIn(Object.values(QUESTION_STATUS)),
  body('learningObjectives').optional().isArray(),
  body('references').optional().isArray(),
];

const update = [
  param('id').isMongoId().withMessage('Invalid question id'),
  body('department').optional().isMongoId(),
  body('specialty').optional().isMongoId(),
  body('topic').optional({ nullable: true }).isMongoId(),
  body('text').optional().trim().isLength({ min: 10, max: 4000 }),
  body('imageUrl').optional().isString().isLength({ max: 500 }),
  body('type').optional().isIn(Object.values(QUESTION_TYPE)),
  body('difficulty').optional().isIn(Object.values(DIFFICULTY)),
  optionRule,
  ...optionFields,
  body('status').optional().isIn(Object.values(QUESTION_STATUS)),
  body('learningObjectives').optional().isArray(),
  body('references').optional().isArray(),
];

const idParam = [param('id').isMongoId().withMessage('Invalid question id')];

const bulkImport = [
  body('questions').isArray({ min: 1, max: 200 }).withMessage('Provide 1–200 questions'),
  body('questions.*.department').isMongoId(),
  body('questions.*.specialty').isMongoId(),
  body('questions.*.text').trim().isLength({ min: 10, max: 4000 }),
  body('questions.*.difficulty').isIn(Object.values(DIFFICULTY)),
  body('questions.*.type').optional().isIn(Object.values(QUESTION_TYPE)),
];

module.exports = { create, update, idParam, bulkImport };