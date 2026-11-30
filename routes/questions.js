'use strict';

/**
 * routes/questions.js
 *
 * Public:
 *   GET    /api/questions                  (published only)
 *   GET    /api/questions/:id              (published only)
 *
 * Admin:
 *   GET    /api/questions/admin            (all statuses, filters)
 *   GET    /api/questions/admin/:id        (full content)
 *   POST   /api/questions                  (create)
 *   PATCH  /api/questions/:id              (update)
 *   DELETE /api/questions/:id              (delete)
 *   POST   /api/questions/:id/publish
 *   POST   /api/questions/:id/archive
 *   POST   /api/questions/import           (bulk JSON)
 *   GET    /api/questions/export           (JSON)
 *
 * IMPORTANT: `/admin/*` routes MUST come before `/:id` to avoid :id capturing
 * the literal "admin" string.
 */

const express = require('express');
const controller = require('../controllers/questionController');
const validators = require('../validators/questionValidators');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

// Public
router.get('/', controller.listPublic);

// Admin — must precede '/:id'
router.get('/admin', ...requireAdmin, controller.listAdmin);
router.get('/admin/:id', ...requireAdmin, validators.idParam, validate, controller.getAdmin);
router.post('/import', ...requireAdmin, validators.bulkImport, validate, controller.bulkImport);
router.get('/export', ...requireAdmin, controller.exportQuestions);
router.post('/', ...requireAdmin, validators.create, validate, controller.create);
router.patch('/:id', ...requireAdmin, validators.update, validate, controller.update);
router.delete('/:id', ...requireAdmin, validators.idParam, validate, controller.remove);
router.post('/:id/publish', ...requireAdmin, validators.idParam, validate, controller.publish);
router.post('/:id/archive', ...requireAdmin, validators.idParam, validate, controller.archive);

// Public by id — must be last
router.get('/:id', validators.idParam, validate, controller.getPublic);

module.exports = router;