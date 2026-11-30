'use strict';

const topicService = require('../services/topicService');

async function listBySpecialty(req, res, next) {
  try {
    const includeInactive = req.query.includeInactive === 'true' && req.user && req.user.role === 'admin';
    const topics = await topicService.listBySpecialty(req.params.specialtyId, { includeInactive });
    res.json({ success: true, data: { topics } });
  } catch (err) { next(err); }
}

async function get(req, res, next) {
  try {
    const t = await topicService.getBySlugOrId(req.params.idOrSlug);
    res.json({ success: true, data: { topic: t } });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const t = await topicService.create(req.body);
    res.status(201).json({ success: true, data: { topic: t } });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const t = await topicService.update(req.params.id, req.body);
    res.json({ success: true, data: { topic: t } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await topicService.remove(req.params.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

module.exports = { listBySpecialty, get, create, update, remove };