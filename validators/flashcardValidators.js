'use strict';

const { body, param } = require('express-validator');

const add = [body('questionId').isMongoId()];

const bulkAdd = [
  body('questionIds').isArray({ min: 1, max: 500 }),
  body('questionIds.*').isMongoId(),
];

const review = [
  param('id').isMongoId(),
  body('rating').isIn(['again', 'hard', 'good', 'easy']),
];

const idParam = [param('id').isMongoId()];
const suspend = [param('id').isMongoId(), body('suspended').optional().isBoolean().toBoolean()];

module.exports = { add, bulkAdd, review, idParam, suspend };