'use strict';

const resultsService = require('../services/resultsService');

async function getResults(req, res, next) {
  try {
    const data = await resultsService.buildResults({
      attemptId: req.params.attemptId,
      userId: req.userId,
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

module.exports = { getResults };