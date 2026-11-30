'use strict';

const adminService = require('../services/adminService');
const adminLogService = require('../services/adminLogService');
const questionApproval = require('../services/questionApprovalService');
const dailyChallengeJob = require('../jobs/dailyChallenge');
const cleanupJob = require('../jobs/cleanup');
const { ADMIN_ACTION } = require('../utils/constants');

async function listUsers(req, res, next) {
  try {
    const result = await adminService.listUsers({
      search: req.query.search, role: req.query.role,
      suspended: req.query.suspended === 'true' ? true : req.query.suspended === 'false' ? false : undefined,
      page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 20,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function getUser(req, res, next) {
  try { res.json({ success: true, data: await adminService.getUser(req.params.id) }); }
  catch (err) { next(err); }
}

async function suspendUser(req, res, next) {
  try {
    const user = await adminService.setSuspended({ targetId: req.params.id, suspended: req.body.suspended, actorId: req.userId });
    req.logAdmin({ action: req.body.suspended ? ADMIN_ACTION.USER_SUSPEND : ADMIN_ACTION.USER_ACTIVATE, targetType: 'User', targetId: req.params.id, summary: `${req.body.suspended ? 'Suspended' : 'Reactivated'} user ${user.email}` });
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
}

async function setRole(req, res, next) {
  try {
    const user = await adminService.setRole({ targetId: req.params.id, role: req.body.role, actorId: req.userId });
    req.logAdmin({ action: ADMIN_ACTION.UPDATE, targetType: 'User', targetId: req.params.id, summary: `Changed role to ${req.body.role}`, metadata: { role: req.body.role } });
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
}

async function stats(req, res, next) {
  try {
    const [overview, departments] = await Promise.all([adminService.platformStats(), adminService.popularDepartments()]);
    res.json({ success: true, data: { overview, popularDepartments: departments } });
  } catch (err) { next(err); }
}

async function listPendingQuestions(req, res, next) {
  try {
    const result = await questionApproval.listPending({ page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 20, source: req.query.source });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function approveQuestion(req, res, next) {
  try {
    const q = await questionApproval.approve({ questionId: req.params.id, adminId: req.userId, notes: req.body.notes || '' });
    req.logAdmin({ action: ADMIN_ACTION.APPROVE, targetType: 'Question', targetId: req.params.id, summary: `Approved question ${req.params.id}` });
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function rejectQuestion(req, res, next) {
  try {
    const q = await questionApproval.reject({ questionId: req.params.id, adminId: req.userId, notes: req.body.notes || '' });
    req.logAdmin({ action: ADMIN_ACTION.REJECT, targetType: 'Question', targetId: req.params.id, summary: `Rejected question ${req.params.id}`, metadata: { notes: req.body.notes || '' } });
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function approveAndPublishQuestion(req, res, next) {
  try {
    const q = await questionApproval.approveAndPublish({ questionId: req.params.id, adminId: req.userId, notes: req.body.notes || '' });
    req.logAdmin({ action: ADMIN_ACTION.PUBLISH, targetType: 'Question', targetId: req.params.id, summary: `Approved and published question ${req.params.id}` });
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function listAdminLogs(req, res, next) {
  try {
    const result = await adminLogService.list({
      page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 30,
      actorId: req.query.actor, action: req.query.action, targetType: req.query.targetType,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function runDailyChallenge(req, res, next) {
  try {
    await dailyChallengeJob.runOnce();
    req.logAdmin({ action: ADMIN_ACTION.CONFIG_CHANGE, targetType: 'Job', summary: 'Manually triggered daily challenge job' });
    res.json({ success: true, data: { message: 'Daily challenge job triggered' } });
  } catch (err) { next(err); }
}

async function runCleanup(req, res, next) {
  try {
    await cleanupJob.runOnce();
    req.logAdmin({ action: ADMIN_ACTION.CONFIG_CHANGE, targetType: 'Job', summary: 'Manually triggered cleanup job' });
    res.json({ success: true, data: { message: 'Cleanup job triggered' } });
  } catch (err) { next(err); }
}


async function listAllCertificates(req, res, next) {
  try {
    const certificateService = require('../services/certificateService');
    const result = await certificateService.listAll({
      search: req.query.search,
      status: req.query.status,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 30,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function revokeCertificateAdmin(req, res, next) {
  try {
    const certificateService = require('../services/certificateService');
    const cert = await certificateService.revoke({
      certificateId: req.params.certificateId,
      reason: req.body.reason || '',
      adminId: req.userId,
    });
    req.logAdmin({
      action: 'revoke',
      targetType: 'Certificate',
      targetId: cert._id,
      summary: 'Revoked certificate ' + cert.certificateId,
      metadata: { reason: req.body.reason || '' },
    });
    res.json({ success: true, data: { certificateId: cert.certificateId, status: cert.status } });
  } catch (err) { next(err); }
}

module.exports = {
  listUsers, getUser, suspendUser, setRole, stats,
  listPendingQuestions, approveQuestion, rejectQuestion, approveAndPublishQuestion,
  listAdminLogs, runDailyChallenge, runCleanup, listAllCertificates, revokeCertificateAdmin,
};