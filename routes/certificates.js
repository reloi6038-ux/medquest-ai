'use strict';

/**
 * routes/certificates.js
 *
 *   GET    /api/certificates                     (auth) list mine
 *   GET    /api/certificates/:certificateId      (auth) get owned detail
 *   GET    /api/certificates/:certificateId/pdf  (auth) download PDF
 *   GET    /api/certificates/verify/:certificateId  (public) verify
 *   POST   /api/certificates/:certificateId/revoke (admin)
 *
 * NOTE: /verify/* must be registered before /:certificateId to avoid
 * the param route capturing the literal "verify" segment.
 */

const express = require('express');
const { param, body } = require('express-validator');
const controller = require('../controllers/certificateController');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Public verify — no auth
router.get(
  '/verify/:certificateId',
  [param('certificateId').isString().isLength({ min: 6, max: 40 })],
  validate,
  controller.verifyPublic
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