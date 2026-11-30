'use strict';

const express = require('express');
const controller = require('../controllers/adminController');
const validators = require('../validators/adminValidators');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const adminLogger = require('../middleware/adminLogger');

const router = express.Router();

router.use(requireAuth, requireRole('admin'), adminLogger);

router.get('/users', validators.listUsersQuery, validate, controller.listUsers);
router.get('/users/:id', validators.userId, validate, controller.getUser);
router.post('/users/:id/suspend', validators.suspend, validate, controller.suspendUser);
router.post('/users/:id/role', validators.setRole, validate, controller.setRole);

router.get('/stats', controller.stats);

router.get('/questions/pending', controller.listPendingQuestions);
router.post('/questions/:id/approve', validators.approveReject, validate, controller.approveQuestion);
router.post('/questions/:id/reject', validators.approveReject, validate, controller.rejectQuestion);
router.post('/questions/:id/approve-publish', validators.approvePublish, validate, controller.approveAndPublishQuestion);

router.get('/logs', controller.listAdminLogs);

router.post('/jobs/daily-challenge', controller.runDailyChallenge);
router.post('/jobs/cleanup', controller.runCleanup);

router.get('/certificates', controller.listAllCertificates);
router.post('/certificates/:certificateId/revoke', controller.revokeCertificateAdmin);

module.exports = router;