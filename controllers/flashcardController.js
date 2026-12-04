'use strict';

const flashcardService = require('../services/flashcardService');

async function add(req, res, next) {
  try {
    const card = await flashcardService.addCard({ userId: req.userId, questionId: req.body.questionId, source: 'manual' });
    res.status(201).json({ success: true, data: { flashcard: card } });
  } catch (err) { next(err); }
}

async function bulkAdd(req, res, next) {
  try {
    const result = await flashcardService.bulkAdd({ userId: req.userId, questionIds: req.body.questionIds, source: 'bulk' });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function due(req, res, next) {
  try {
    const cards = await flashcardService.getDueCards({ userId: req.userId, limit: Number(req.query.limit) || 20 });
    res.json({ success: true, data: { cards, count: cards.length } });
  } catch (err) { next(err); }
}

async function stats(req, res, next) {
  try {
    const stats = await flashcardService.getStats(req.userId);
    res.json({ success: true, data: stats });
  } catch (err) { next(err); }
}

async function list(req, res, next) {
  try {
    const result = await flashcardService.listCards({
      userId: req.userId,
      state: req.query.state,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 30,
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function review(req, res, next) {
  try {
    const card = await flashcardService.reviewCard({
      userId: req.userId,
      flashcardId: req.params.id,
      rating: req.body.rating,
    });
    res.json({ success: true, data: { flashcard: card } });
  } catch (err) { next(err); }
}

async function suspend(req, res, next) {
  try {
    const card = await flashcardService.suspendCard({
      userId: req.userId, flashcardId: req.params.id, suspended: req.body.suspended !== false,
    });
    res.json({ success: true, data: { flashcard: card } });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await flashcardService.deleteCard({ userId: req.userId, flashcardId: req.params.id });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) { next(err); }
}

module.exports = { add, bulkAdd, due, stats, list, review, suspend, remove };