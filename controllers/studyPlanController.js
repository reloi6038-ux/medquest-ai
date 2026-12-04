'use strict';

const studyPlanService = require('../services/studyPlanService');

async function create(req, res, next) {
  try {
    const plan = await studyPlanService.create({
      userId: req.userId,
      title: req.body.title,
      examDate: req.body.examDate,
      specialtyIds: req.body.specialtyIds,
      dailyQuestionTarget: req.body.dailyQuestionTarget,
    });
    res.status(201).json({ success: true, data: { plan: plan.toObject() } });
  } catch (err) { next(err); }
}

async function getActive(req, res, next) {
  try {
    const plan = await studyPlanService.getActive(req.userId);
    res.json({ success: true, data: { plan } });
  } catch (err) { next(err); }
}

async function getToday(req, res, next) {
  try {
    const result = await studyPlanService.getToday(req.userId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const plan = await studyPlanService.update(req.params.id, req.userId, req.body);
    res.json({ success: true, data: { plan: plan.toObject() } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await studyPlanService.remove(req.params.id, req.userId);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

module.exports = { create, getActive, getToday, update, remove };