'use strict';

/**
 * routes/departments.js
 * Public read, admin write.
 *   GET    /api/departments
 *   GET    /api/departments/:idOrSlug
 *   POST   /api/departments                 (admin)
 *   PATCH  /api/departments/:id             (admin)
 *   DELETE /api/departments/:id             (admin)
 */

const express = require('express');
const controller = require('../controllers/departmentController');
const validators = require('../validators/departmentValidators');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/', controller.list);
router.get('/:idOrSlug', controller.get);

router.post('/', ...requireAdmin, validators.create, validate, controller.create);
router.patch('/:id', ...requireAdmin, validators.update, validate, controller.update);
router.delete('/:id', ...requireAdmin, validators.idParam, validate, controller.remove);

module.exports = router;