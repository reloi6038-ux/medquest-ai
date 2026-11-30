'use strict';

const { body, param } = require('express-validator');
const { DIFFICULTY, EXAM_MODE } = require('../utils/constants');

const create = [
  body('mode').isIn(Object.values(EXAM_MODE)),
  body('count').isInt({ min: 1, max: 100 }).toInt(),
  body('durationSeconds').isInt({ min: 30, max: 4 * 60 * 60 }).toInt(),
  body('department').optional({ nullable: true }).isMongoId(),
  body('specialty').optional({ nullable: true }).isMongoId(),
  body('topic').optional({ nullable: true }).isMongoId(),
  body('difficulty').optional({ nullable: true }).isIn(Object.values(DIFFICULTY)),
  body('title').optional().isString().isLength({ max: 200 }),
  body('allowResume').optional().isBoolean().toBoolean(),
  body('shuffleQuestions').optional().isBoolean().toBoolean(),
  body('thresholds.passingScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.meritScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.distinctionScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.excellentScore').optional().isInt({ min: 0, max: 100 }).toInt(),
];

const createAI = [
  body('department').isMongoId().withMessage('Valid department id required'),
  body('specialty').optional({ nullable: true }).isMongoId(),
  body('difficulty').optional({ nullable: true }).isIn(Object.values(DIFFICULTY)),
  body('count').isInt({ min: 1, max: 10 }).toInt(),
  body('durationSeconds').isInt({ min: 30, max: 4 * 60 * 60 }).toInt(),
  body('mode').optional().isIn(Object.values(EXAM_MODE)),
  body('format').optional().isIn(['theoretical', 'clinical_case']),
  body('title').optional().isString().isLength({ max: 200 }),
  body('thresholds.passingScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.meritScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.distinctionScore').optional().isInt({ min: 0, max: 100 }).toInt(),
  body('thresholds.excellentScore').optional().isInt({ min: 0, max: 100 }).toInt(),
];

const createFromIds = [
  body('questionIds').isArray({ min: 1, max: 200 }),
  body('questionIds.*').isMongoId(),
  body('durationSeconds').isInt({ min: 30, max: 4 * 60 * 60 }).toInt(),
  body('mode').isIn(Object.values(EXAM_MODE)),
  body('title').optional().isString().isLength({ max: 200 }),
];

const attemptStart = [param('examId').isMongoId()];

const saveAnswer = [
  param('attemptId').isMongoId(),
  body('questionId').isMongoId(),
  body('selectedOptionIds').optional().isArray({ max: 12 }),
  body('selectedOptionIds.*').optional().isMongoId(),
  body('timeSpentSeconds').optional().isInt({ min: 0, max: 4 * 60 * 60 }).toInt(),
  body('flaggedForReview').optional().isBoolean().toBoolean(),
];

const submitAttempt = [param('attemptId').isMongoId()];

module.exports = { create, createAI, createFromIds, attemptStart, saveAnswer, submitAttempt };