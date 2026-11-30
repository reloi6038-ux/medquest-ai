'use strict';

/**
 * services/questionImportExport.js
 * ---------------------------------------------------------------------------
 * Bulk JSON import/export of questions.
 *
 * Import:
 *   - Partial-success model: each item is attempted independently.
 *   - Returns { imported, failed, errors: [{ index, code, message }] }.
 *
 * Export:
 *   - Emits a JSON-safe array of questions (full admin projection).
 * ---------------------------------------------------------------------------
 */

const questionService = require('./questionService');

async function importQuestions(items, userId) {
  const imported = [];
  const errors = [];

  for (let i = 0; i < items.length; i += 1) {
    try {
      const created = await questionService.create(items[i], userId);
      imported.push(created._id.toString());
    } catch (err) {
      errors.push({
        index: i,
        code: err.code || 'IMPORT_FAILED',
        message: err.message || 'Unknown error',
      });
    }
  }

  return { imported, importedCount: imported.length, failedCount: errors.length, errors };
}

async function exportQuestions(query = {}) {
  // Use the admin list endpoint's filter logic with a very high limit.
  const result = await questionService.listAdmin({ ...query, page: 1, limit: 100 });
  return result.questions.map((q) => ({
    department: q.department && q.department._id ? q.department._id.toString() : String(q.department),
    specialty: q.specialty && q.specialty._id ? q.specialty._id.toString() : String(q.specialty),
    topic: q.topic && q.topic._id ? q.topic._id.toString() : (q.topic || null),
    text: q.text,
    imageUrl: q.imageUrl,
    type: q.type,
    difficulty: q.difficulty,
    options: q.options.map((o) => ({ label: o.label, text: o.text, isCorrect: o.isCorrect, imageUrl: o.imageUrl })),
    explanation: {
      correctReason: q.explanation.correctReason,
      wrongReasons: q.explanation.wrongReasons ? Object.fromEntries(q.explanation.wrongReasons) : {},
      concept: q.explanation.concept,
      clinicalRelevance: q.explanation.clinicalRelevance,
      examTip: q.explanation.examTip,
      furtherReading: q.explanation.furtherReading,
    },
    learningObjectives: q.learningObjectives,
    references: q.references,
    status: q.status,
    source: q.source,
  }));
}

module.exports = { importQuestions, exportQuestions };