'use strict';

const express = require('express');
const controller = require('../controllers/achievementsController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, controller.listAll);
router.post('/evaluate', requireAuth, controller.evaluate);

module.exports = router;