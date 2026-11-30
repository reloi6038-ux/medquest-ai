'use strict';

const express = require('express');
const { param, body } = require('express-validator');
const controller = require('../controllers/certificateController');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Public: certificate verification + QR (no auth)
router.get(
  '/verify/:certificateId',
  [param('certificateId').isString().isLength({ min: 6, max: 40 })],
  validate,
  controller.verifyPublic
);

router.get(
  '/verify/:certificateId/qr',
  [param('certificateId').isString().isLength({ min: 6, max: 40 })],
  validate,
  controller.getQrPng
);

// Authenticated user routes
router.get('/', requireAuth, controller.listMine);

router.get(
  '/:certificateId',
  requireAuth,
  [param('certificateId').isString().isLength({ min: 6, max: 40 })],
  validate,
  controller.getOwned
);

router.get(
  '/:certificateId/pdf',
  requireAuth,
  [param('certificateId').isString().isLength({ min: 6, max: 40 })],
  validate,
  controller.downloadPdf
);

// Admin
router.post(
  '/:certificateId/revoke',
  requireAuth,
  requireRole('admin'),
  [
    param('certificateId').isString().isLength({ min: 6, max: 40 }),
    body('reason').optional().isString().isLength({ max: 1000 }),
  ],
  validate,
  controller.revoke
);

module.exports = router;