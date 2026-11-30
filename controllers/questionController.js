'use strict';

const questionService = require('../services/questionService');
const importExport = require('../services/questionImportExport');

async function listPublic(req, res, next) {
  try {
    const result = await questionService.listPublic({
      departmentId: req.query.department,
      specialtyId: req.query.specialty,
      topicId: req.query.topic,
      difficulty: req.query.difficulty,
      type: req.query.type,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function getPublic(req, res, next) {
  try {
    const q = await questionService.getPublicById(req.params.id);
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function listAdmin(req, res, next) {
  try {
    const result = await questionService.listAdmin({
      status: req.query.status,
      departmentId: req.query.department,
      specialtyId: req.query.specialty,
      topicId: req.query.topic,
      difficulty: req.query.difficulty,
      type: req.query.type,
      search: req.query.search,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function getAdmin(req, res, next) {
  try {
    const q = await questionService.getAdminById(req.params.id);
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const q = await questionService.create(req.body, req.userId);
    res.status(201).json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const q = await questionService.update(req.params.id, req.body);
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await questionService.remove(req.params.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

async function publish(req, res, next) {
  try {
    const q = await questionService.publish(req.params.id);
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function archive(req, res, next) {
  try {
    const q = await questionService.archive(req.params.id);
    res.json({ success: true, data: { question: q } });
  } catch (err) { next(err); }
}

async function bulkImport(req, res, next) {
  try {
    const result = await importExport.importQuestions(req.body.questions, req.userId);
    res.status(result.importedCount > 0 ? 201 : 400).json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function exportQuestions(req, res, next) {
  try {
    const items = await importExport.exportQuestions({
      status: req.query.status,
      departmentId: req.query.department,
      specialtyId: req.query.specialty,
      topicId: req.query.topic,
      difficulty: req.query.difficulty,
      type: req.query.type,
    });
    res.json({ success: true, data: { count: items.length, questions: items } });
  } catch (err) { next(err); }
}

module.exports = {
  listPublic, getPublic,
  listAdmin, getAdmin,
  create, update, remove, publish, archive,
  bulkImport, exportQuestions,
};