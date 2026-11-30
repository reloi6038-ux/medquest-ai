'use strict';

/**
 * utils/grading.js
 * ---------------------------------------------------------------------------
 * Grade computation from a percentage score.
 *
 * Defaults (overridable at exam creation — snapshot stored on Examination):
 *   < 70   -> fail
 *   70-79  -> pass
 *   80-84  -> merit
 *   85-89  -> distinction
 *   >= 90  -> excellent
 * ---------------------------------------------------------------------------
 */

const { GRADE } = require('./constants');

const DEFAULT_THRESHOLDS = Object.freeze({
  passingScore: 70,
  meritScore: 80,
  distinctionScore: 85,
  excellentScore: 90,
});

/**
 * @param {number} percentage  0..100
 * @param {{ passingScore:number, meritScore:number, distinctionScore:number, excellentScore:number }} thresholds
 * @returns {{ grade: string, passed: boolean }}
 */
function computeGrade(percentage, thresholds = DEFAULT_THRESHOLDS) {
  const p = Number(percentage) || 0;
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };
  if (p >= t.excellentScore) return { grade: GRADE.EXCELLENT, passed: true };
  if (p >= t.distinctionScore) return { grade: GRADE.DISTINCTION, passed: true };
  if (p >= t.meritScore) return { grade: GRADE.MERIT, passed: true };
  if (p >= t.passingScore) return { grade: GRADE.PASS, passed: true };
  return { grade: GRADE.FAIL, passed: false };
}

module.exports = { computeGrade, DEFAULT_THRESHOLDS };