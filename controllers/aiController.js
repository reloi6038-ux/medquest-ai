'use strict';

const geminiService = require('../services/geminiService');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Topic = require('../models/Topic');

async function generateQuestions(req, res, next) {
  try {
    const { departmentId, specialtyId, topicId, difficulty, count, type, format } = req.body;

    const [dept, spec] = await Promise.all([
      Department.findById(departmentId),
      Specialty.findById(specialtyId),
    ]);
    if (!dept || !spec) {
      const err = new Error('Department or specialty not found');
      err.status = 400; err.code = 'INVALID_TAXONOMY';
      throw err;
    }

    let topicName;
    if (topicId) {
      const t = await Topic.findById(topicId);
      if (!t) { const e = new Error('Topic not found'); e.status = 400; e.code = 'INVALID_TOPIC'; throw e; }
      topicName = t.name;
    }

    const result = await geminiService.generateQuestions({
      departmentName: dept.name,
      specialtyName: spec.name,
      topicName,
      difficulty,
      count,
      type: type || 'single_best_answer',
      format: format || 'theoretical',
      userId: req.userId,
    });

    res.json({
      success: true,
      data: {
        questions: result.questions,
        count: result.questions.length,
        latencyMs: result.latencyMs,
        note: 'AI-generated drafts. Review and publish via POST /api/questions before players can see them.',
      },
    });
  } catch (err) { next(err); }
}

async function explainAnswer(req, res, next) {
  try {
    const result = await geminiService.explainAnswer({
      questionText: req.body.questionText,
      options: req.body.options,
      userId: req.userId,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function assistant(req, res, next) {
  try {
    const result = await geminiService.learningAssistant({
      question: req.body.question,
      userId: req.userId,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

module.exports = { generateQuestions, explainAnswer, assistant };