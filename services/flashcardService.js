'use strict';

/**
 * services/flashcardService.js
 * ---------------------------------------------------------------------------
 * SM-2 (SuperMemo 2) algorithm implementation + flashcard CRUD + review.
 *
 * Algorithm reference: P.A. Woźniak, 1990. Standard SM-2 with 4-button UI:
 *   Again (q=1): repetitions=0, interval=1, EF decreases by 0.2
 *   Hard  (q=3): repetitions+=1, interval scales mildly
 *   Good  (q=4): repetitions+=1, interval *= EF (standard)
 *   Easy  (q=5): repetitions+=1, interval *= EF*1.3 (accelerated)
 *
 * The core invariant: interval growth is multiplicative AFTER the first
 * two successful reviews (1 day → 6 days → interval * EF).
 * ---------------------------------------------------------------------------
 */

const Flashcard = require('../models/Flashcard');
const Question = require('../models/Question');
const streakService = require('./streakService');

// Map our 4-button UI to SM-2 quality scores (0-5 scale)
const RATING_TO_QUALITY = {
  again: 1,  // failed recall — reset
  hard: 3,   // barely recalled
  good: 4,   // correct recall
  easy: 5,   // perfect recall
};

function utcMidnight(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

function addDaysUtc(date, days) {
  const x = new Date(date);
  x.setUTCDate(x.getUTCDate() + days);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

/**
 * Apply SM-2 to a card given a rating. Returns the updated field set.
 */
function applySm2(card, rating) {
  const quality = RATING_TO_QUALITY[rating];
  if (quality === undefined) {
    const err = new Error('Invalid rating. Use again | hard | good | easy');
    err.status = 400;
    err.code = 'INVALID_RATING';
    throw err;
  }

  let { easeFactor, interval, repetitions, lapses } = card;
  const passed = quality >= 3;

  if (passed) {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else {
      // Easy accelerates slightly, hard slightly less, good is standard
      let multiplier = easeFactor;
      if (rating === 'easy') multiplier *= 1.3;
      else if (rating === 'hard') multiplier *= 0.8;
      interval = Math.max(1, Math.round(interval * multiplier));
    }
    repetitions += 1;
  } else {
    repetitions = 0;
    interval = 1;
    lapses = (lapses || 0) + 1;
  }

  // SM-2 ease factor update formula
  const efDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  easeFactor = Math.min(5.0, Math.max(1.3, easeFactor + efDelta));
  easeFactor = Math.round(easeFactor * 100) / 100;

  // Derive state from repetitions and lapse history
  let state;
  if (repetitions === 0) {
    state = (card.totalReviews > 0) ? 'relearning' : 'new';
  } else if (repetitions <= 2) {
    state = 'learning';
  } else {
    state = 'review';
  }

  const now = new Date();
  return {
    easeFactor,
    interval,
    repetitions,
    lapses,
    state,
    lastReviewedAt: now,
    nextReviewAt: addDaysUtc(now, interval),
    totalReviews: (card.totalReviews || 0) + 1,
  };
}

// ---------------------------------------------------------------------------
// Card creation (from wrong answers)
// ---------------------------------------------------------------------------
async function addCard({ userId, questionId, source = 'manual' }) {
  const q = await Question.findById(questionId).select('_id').lean();
  if (!q) {
    const err = new Error('Question not found');
    err.status = 404; err.code = 'QUESTION_NOT_FOUND';
    throw err;
  }

  const now = new Date();
  const today = utcMidnight(now);

  // Upsert: don't touch existing cards (preserves SM-2 state)
  const result = await Flashcard.findOneAndUpdate(
    { user: userId, question: questionId },
    {
      $setOnInsert: {
        user: userId,
        question: questionId,
        easeFactor: 2.5,
        interval: 0,
        repetitions: 0,
        totalReviews: 0,
        lapses: 0,
        nextReviewAt: today,
        state: 'new',
        source,
      },
    },
    { upsert: true, returnDocument: 'after', lean: true }
  );

  return result.value || result;
}

async function bulkAdd({ userId, questionIds, source = 'bulk' }) {
  if (!Array.isArray(questionIds) || questionIds.length === 0) {
    return { added: 0, skipped: 0 };
  }

  const today = utcMidnight(new Date());
  let added = 0, skipped = 0;

  for (const qid of questionIds.slice(0, 500)) { // safety cap
    try {
      const result = await Flashcard.findOneAndUpdate(
        { user: userId, question: qid },
        {
          $setOnInsert: {
            user: userId,
            question: qid,
            easeFactor: 2.5,
            interval: 0,
            repetitions: 0,
            totalReviews: 0,
            lapses: 0,
            nextReviewAt: today,
            state: 'new',
            source,
          },
        },
        { upsert: true, returnDocument: 'after', lean: true, includeResultMetadata: true }
      );
      // If the document was created (not just matched), count as added
      const wasInserted = !result.lastErrorObject || result.lastErrorObject.updatedExisting === false;
      if (wasInserted) added++;
      else skipped++;
    } catch (err) {
      if (err.code === 11000) skipped++;
      else console.error('[flashcards.bulkAdd] failed for', qid, err.message);
    }
  }

  return { added, skipped };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
async function getDueCards({ userId, limit = 20 }) {
  const today = utcMidnight(new Date());
  const cards = await Flashcard.find({
    user: userId,
    state: { $ne: 'suspended' },
    nextReviewAt: { $lte: today },
  })
    .sort({ nextReviewAt: 1, state: 1 })
    .limit(Math.min(100, Math.max(1, limit)))
    .populate({
      path: 'question',
      select: '+options.isCorrect',
      populate: [
        { path: 'department', select: 'name slug' },
        { path: 'specialty', select: 'name slug' },
      ],
    })
    .lean();

  return cards.filter((c) => c.question); // skip orphaned cards
}

async function getStats(userId) {
  const today = utcMidnight(new Date());

  const [total, due, byState] = await Promise.all([
    Flashcard.countDocuments({ user: userId }),
    Flashcard.countDocuments({
      user: userId,
      state: { $ne: 'suspended' },
      nextReviewAt: { $lte: today },
    }),
    Flashcard.aggregate([
      { $match: { user: userId } },
      { $group: { _id: '$state', count: { $sum: 1 } } },
    ]),
  ]);

  const states = { new: 0, learning: 0, review: 0, relearning: 0, suspended: 0 };
  byState.forEach((s) => { states[s._id] = s.count; });

  return {
    total,
    dueToday: due,
    byState: states,
    matureCards: states.review, // cards in 'review' state = mastered
    youngCards: states.learning + states.relearning,
  };
}

async function listCards({ userId, state, page = 1, limit = 30 }) {
  const filter = { user: userId };
  if (state && ['new', 'learning', 'review', 'relearning', 'suspended'].includes(state)) {
    filter.state = state;
  }

  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const [items, total] = await Promise.all([
    Flashcard.find(filter)
      .sort({ nextReviewAt: 1, createdAt: -1 })
      .skip(skip).limit(Math.min(100, Math.max(1, limit)))
      .populate({
        path: 'question',
        select: 'text difficulty',
        populate: [
          { path: 'department', select: 'name' },
          { path: 'specialty', select: 'name' },
        ],
      })
      .lean(),
    Flashcard.countDocuments(filter),
  ]);

  return { cards: items, total, page, limit };
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------
async function reviewCard({ userId, flashcardId, rating }) {
  const card = await Flashcard.findOne({ _id: flashcardId, user: userId }).lean();
  if (!card) {
    const err = new Error('Flashcard not found');
    err.status = 404; err.code = 'FLASHCARD_NOT_FOUND';
    throw err;
  }
  if (card.state === 'suspended') {
    const err = new Error('This card is suspended — unsuspend it before reviewing');
    err.status = 400; err.code = 'CARD_SUSPENDED';
    throw err;
  }

  const update = applySm2(card, rating);
  const updated = await Flashcard.findByIdAndUpdate(card._id, { $set: update }, { returnDocument: 'after', lean: true });

  // Touch user's streak — flashcard review counts as activity
  try { await streakService.touch(userId); } catch (err) { console.error('[flashcards] streak touch failed:', err.message); }

  return updated.value || updated;
}

async function suspendCard({ userId, flashcardId, suspended }) {
  const card = await Flashcard.findOne({ _id: flashcardId, user: userId });
  if (!card) {
    const err = new Error('Flashcard not found');
    err.status = 404; err.code = 'FLASHCARD_NOT_FOUND';
    throw err;
  }
  card.state = suspended ? 'suspended' : (card.repetitions >= 3 ? 'review' : (card.repetitions > 0 ? 'learning' : 'new'));
  await card.save();
  return card;
}

async function deleteCard({ userId, flashcardId }) {
  const result = await Flashcard.deleteOne({ _id: flashcardId, user: userId });
  if (result.deletedCount === 0) {
    const err = new Error('Flashcard not found');
    err.status = 404; err.code = 'FLASHCARD_NOT_FOUND';
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Auto-add hook (called from attemptService after submit)
// ---------------------------------------------------------------------------
async function autoAddWrongAnswers({ userId, answerResults, source = 'auto_wrong' }) {
  try {
    const wrongIds = (answerResults || [])
      .filter((a) => a.isAnswered && !a.isCorrect)
      .map((a) => a.question);
    if (wrongIds.length === 0) return { added: 0 };
    return await bulkAdd({ userId, questionIds: wrongIds, source });
  } catch (err) {
    console.error('[flashcards.autoAdd] failed:', err.message);
    return { added: 0 };
  }
}

module.exports = {
  addCard, bulkAdd, getDueCards, getStats, listCards,
  reviewCard, suspendCard, deleteCard, autoAddWrongAnswers,
};