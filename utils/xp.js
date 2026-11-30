'use strict';

/**
 * utils/xp.js
 * ---------------------------------------------------------------------------
 * XP economy and level progression rules.
 *
 * XP awards (server-authoritative — never trust client):
 *   - Each correct answer:  +10 XP
 *   - Passing an exam:     +50 XP bonus
 *   - Distinction:         +100 XP bonus
 *   - Excellent (90%+):    +200 XP bonus
 *   - Daily streak:        +5 XP per consecutive day (capped at 50)
 *   - Certificate issued:  +25 XP
 *
 * Level curve:
 *   level = floor(sqrt(xp / 100)) + 1
 *   So level 2 = 100 XP, 3 = 400, 4 = 900, 5 = 1600, ...
 *   Thresholds: [0, 100, 400, 900, 1600, 2500, 3600, 4900, 6400, 8100, ...]
 * ---------------------------------------------------------------------------
 */

const XP = Object.freeze({
  PER_CORRECT_ANSWER: 10,
  PASS_BONUS: 50,
  MERIT_BONUS: 75,
  DISTINCTION_BONUS: 100,
  EXCELLENT_BONUS: 200,
  CERTIFICATE_BONUS: 25,
  STREAK_PER_DAY: 5,
  STREAK_CAP: 50,
});

/**
 * XP required to reach a level.
 * @param {number} level  1-based
 * @returns {number}
 */
function xpForLevel(level) {
  const n = Math.max(1, Math.floor(level));
  return (n - 1) * (n - 1) * 100;
}

/**
 * Level for a given XP amount.
 * @param {number} xp
 * @returns {number}
 */
function levelForXp(xp) {
  const x = Math.max(0, Number(xp) || 0);
  return Math.floor(Math.sqrt(x / 100)) + 1;
}

/**
 * XP progress within current level.
 * @param {number} xp
 * @returns {{ level: number, currentLevelXp: number, nextLevelXp: number, progressPercent: number, xpToNextLevel: number }}
 */
function levelProgress(xp) {
  const level = levelForXp(xp);
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const withinLevel = xp - currentLevelXp;
  const span = nextLevelXp - currentLevelXp;
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    xpToNextLevel: Math.max(0, nextLevelXp - xp),
    progressPercent: span > 0 ? Number(((withinLevel / span) * 100).toFixed(2)) : 100,
  };
}

/**
 * Compute the total XP awarded for a submitted attempt.
 * @param {{ percentage: number, correct: number, passed: boolean, grade: string }} result
 * @returns {{ total: number, breakdown: object }}
 */
function computeAttemptXp(result) {
  const correct = Math.max(0, Number(result.correct) || 0);
  const pct = Number(result.percentage) || 0;
  const passed = !!result.passed;

  const breakdown = {
    perCorrect: correct * XP.PER_CORRECT_ANSWER,
    passBonus: passed ? XP.PASS_BONUS : 0,
    meritBonus: pct >= 80 ? XP.MERIT_BONUS : 0,
    distinctionBonus: pct >= 85 ? XP.DISTINCTION_BONUS : 0,
    excellentBonus: pct >= 90 ? XP.EXCELLENT_BONUS : 0,
  };
  const total = Object.values(breakdown).reduce((a, b) => a + b, 0);
  return { total, breakdown };
}

module.exports = { XP, xpForLevel, levelForXp, levelProgress, computeAttemptXp };