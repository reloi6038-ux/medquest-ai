'use strict';

const departmentService = require('../services/departmentService');

async function list(req, res, next) {
  try {
    const includeInactive = req.query.includeInactive === 'true' && req.user && req.user.role === 'admin';
    const departments = await departmentService.list({ includeInactive });
    res.json({ success: true, data: { departments } });
  } catch (err) { next(err); }
}

async function get(req, res, next) {
  try {
    const dept = await departmentService.getBySlugOrId(req.params.idOrSlug);
    res.json({ success: true, data: { department: dept } });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const dept = await departmentService.create(req.body);
    res.status(201).json({ success: true, data: { department: dept } });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const dept = await departmentService.update(req.params.id, req.body);
    res.json({ success: true, data: { department: dept } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await departmentService.remove(req.params.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

module.exports = { list, get, create, update, remove };