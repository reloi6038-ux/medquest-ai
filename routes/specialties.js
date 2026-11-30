'use strict';

/**
 * routes/specialties.js
 *   GET    /api/specialties/by-department/:departmentId
 *   GET    /api/specialties/:idOrSlug
 *   POST   /api/specialties                 (admin)
 *   PATCH  /api/specialties/:id             (admin)
 *   DELETE /api/specialties/:id             (admin)
 */

const express = require('express');
const controller = require('../controllers/specialtyController');
const validators = require('../validators/specialtyValidators');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/by-department/:departmentId', controller.listByDepartment);
router.get('/:idOrSlug', controller.get);

router.post('/', ...requireAdmin, validators.create, validate, controller.create);
router.patch('/:id', ...requireAdmin, validators.update, validate, controller.update);
router.delete('/:id', ...requireAdmin, validators.idParam, validate, controller.remove);

module.exports = router;