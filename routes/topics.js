'use strict';

/**
 * routes/topics.js
 *   GET    /api/topics/by-specialty/:specialtyId
 *   GET    /api/topics/:idOrSlug
 *   POST   /api/topics                      (admin)
 *   PATCH  /api/topics/:id                  (admin)
 *   DELETE /api/topics/:id                  (admin)
 */

const express = require('express');
const controller = require('../controllers/topicController');
const validators = require('../validators/topicValidators');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/by-specialty/:specialtyId', controller.listBySpecialty);
router.get('/:idOrSlug', controller.get);

router.post('/', ...requireAdmin, validators.create, validate, controller.create);
router.patch('/:id', ...requireAdmin, validators.update, validate, controller.update);
router.delete('/:id', ...requireAdmin, validators.idParam, validate, controller.remove);

module.exports = router;