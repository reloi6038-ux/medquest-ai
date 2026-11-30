'use strict';

/**
 * services/scoringService.js
 * ---------------------------------------------------------------------------
 * Authoritative scoring against the frozen examination.
 *
 * Rules:
 *   - A question is correct only if `selectedOptionIds` exactly equals the
 *     frozen `correctOptionIds` (set equality, no partial credit).
 *   - Unanswered = empty selectedOptionIds.
 *   - Per-department and per-specialty breakdown computed from Question metadata.
 *
 * IMPORTANT: never trust anything from the client except option ids; the
 * correctness check uses ONLY server-stored `correctOptionIds`.
 * ---------------------------------------------------------------------------
 */

const Question = require('../models/Question');
const { computeGrade } = require('../utils/grading');

function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const setB = new Set(b.map((x) => x.toString()));
  return a.every((x) => setB.has(x.toString()));
}

/**
 * @param {object} examination   the Mongoose doc (frozen snapshot)
 * @param {Array<{question:string, selectedOptionIds:string[]}>} answers
 * @returns {Promise<{correct:number,incorrect:number,unanswered:number,percentage:number,grade:string,passed:boolean,totalQuestions:number,byDepartment:Array,bySpecialty:Array,answerResults:Array}>}
 */
async function score(examination, answers) {
  const answersByQid = new Map();
  for (const a of answers || []) {
    answersByQid.set(a.question.toString(), (a.selectedOptionIds || []).map((x) => x.toString()));
  }

  // Fetch question metadata (department, specialty) for the breakdown.
  const qids = examination.questions.map((q) => q.question);
  const questions = await Question.find({ _id: { $in: qids } })
    .select('department specialty')
    .lean();
  const qMap = new Map(questions.map((q) => [q._id.toString(), q]));

  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;

  const byDeptMap = new Map(); // deptId -> { correct, total }
  const bySpecMap = new Map(); // specId -> { correct, total }
  const answerResults = [];

  for (const entry of examination.questions) {
    const qid = entry.question.toString();
    const selected = answersByQid.get(qid) || [];
    const isAnswered = selected.length > 0;
    const isCorrect = isAnswered && sameSet(selected, entry.correctOptionIds);

    if (isCorrect) correct += 1;
    else if (isAnswered) incorrect += 1;
    else unanswered += 1;

    const meta = qMap.get(qid);
    if (meta) {
      const deptId = meta.department ? meta.department.toString() : null;
      const specId = meta.specialty ? meta.specialty.toString() : null;
      if (deptId) {
        const d = byDeptMap.get(deptId) || { correct: 0, total: 0 };
        d.total += 1;
        if (isCorrect) d.correct += 1;
        byDeptMap.set(deptId, d);
      }
      if (specId) {
        const s = bySpecMap.get(specId) || { correct: 0, total: 0 };
        s.total += 1;
        if (isCorrect) s.correct += 1;
        bySpecMap.set(specId, s);
      }
    }

    answerResults.push({
      question: qid,
      selectedOptionIds: selected,
      correctOptionIds: entry.correctOptionIds.map((x) => x.toString()),
      isCorrect: !!isCorrect,
      isAnswered,
    });
  }

  const total = examination.totalQuestions;
  const percentage = total === 0 ? 0 : Number(((correct / total) * 100).toFixed(2));
  const { grade, passed } = computeGrade(percentage, {
    passingScore: examination.passingScore,
    meritScore: examination.meritScore,
    distinctionScore: examination.distinctionScore,
    excellentScore: examination.excellentScore,
  });

  return {
    totalQuestions: total,
    correct,
    incorrect,
    unanswered,
    percentage,
    grade,
    passed,
    byDepartment: Array.from(byDeptMap.entries()).map(([department, v]) => ({ department, ...v })),
    bySpecialty: Array.from(bySpecMap.entries()).map(([specialty, v]) => ({ specialty, ...v })),
    answerResults,
  };
}

module.exports = { score };