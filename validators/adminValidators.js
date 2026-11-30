'use strict';

const { body, param, query } = require('express-validator');

const userId = [param('id').isMongoId().withMessage('Invalid user id')];

const suspend = [
  ...userId,
  body('suspended').isBoolean().toBoolean(),
];

const setRole = [
  ...userId,
  body('role').isIn(['player', 'admin']),
];

const listUsersQuery = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('role').optional().isIn(['player', 'admin']),
];

const questionId = [param('id').isMongoId()];
const approveReject = [
  ...questionId,
  body('notes').optional().isString().isLength({ max: 2000 }),
];
const approvePublish = [
  ...questionId,
  body('notes').optional().isString().isLength({ max: 2000 }),
  body('publish').optional().isBoolean().toBoolean(),
];

module.exports = { userId, suspend, setRole, listUsersQuery, questionId, approveReject, approvePublish };