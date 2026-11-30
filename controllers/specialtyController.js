'use strict';

const specialtyService = require('../services/specialtyService');

async function listByDepartment(req, res, next) {
  try {
    const includeInactive = req.query.includeInactive === 'true' && req.user && req.user.role === 'admin';
    const specialties = await specialtyService.listByDepartment(req.params.departmentId, { includeInactive });
    res.json({ success: true, data: { specialties } });
  } catch (err) { next(err); }
}

async function get(req, res, next) {
  try {
    const s = await specialtyService.getBySlugOrId(req.params.idOrSlug);
    res.json({ success: true, data: { specialty: s } });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const s = await specialtyService.create(req.body);
    res.status(201).json({ success: true, data: { specialty: s } });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const s = await specialtyService.update(req.params.id, req.body);
    res.json({ success: true, data: { specialty: s } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await specialtyService.remove(req.params.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

module.exports = { listByDepartment, get, create, update, remove };