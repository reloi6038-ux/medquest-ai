'use strict';

/**
 * services/studyPlanService.js
 * ---------------------------------------------------------------------------
 * Business logic for the study planner.
 *
 * Key operations:
 *   - generate(): build the day-by-day plan from exam date + specialties
 *   - create(): save a new plan (deletes any existing active plan first)
 *   - getActive(): fetch current plan (auto-expires if past exam date)
 *   - getToday(): today's specific day from the active plan
 *   - update(): rename or pause/resume
 *   - remove(): delete
 *   - autoProgress(): called on exam submission — credits today's day
 * ---------------------------------------------------------------------------
 */

const StudyPlan = require('../models/StudyPlan');
const Specialty = require('../models/Specialty');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_PLAN_DAYS = 120;

function utcDateOnly(d) {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

function dateKey(d) {
  return utcDateOnly(d).toISOString().slice(0, 10);
}

/**
 * Build the plan structure without saving.
 */
async function buildPlan({ examDate, specialtyIds, dailyQuestionTarget }) {
  const today = utcDateOnly(new Date());
  const examD = utcDateOnly(examDate);

  if (examD < today) {
    const err = new Error('Exam date must be today or in the future');
    err.status = 400; err.code = 'INVALID_EXAM_DATE';
    throw err;
  }

  const daysAvailable = Math.min(
    MAX_PLAN_DAYS,
    Math.max(1, Math.ceil((examD - today) / MS_PER_DAY) + 1) // include today and exam day
  );

  const specialties = await Specialty.find({ _id: { $in: specialtyIds } }).select('_id name department').lean();
  if (specialties.length === 0) {
    const err = new Error('At least one valid specialty is required');
    err.status = 400; err.code = 'NO_SPECIALTIES';
    throw err;
  }

  // Order specialties by displayOrder to make rotation predictable
  const ordered = await Specialty.find({ _id: { $in: specialtyIds } })
    .sort({ displayOrder: 1, name: 1 })
    .select('_id department')
    .lean();

  const planDays = [];
  const deptSet = new Set();

  for (let i = 0; i < daysAvailable; i++) {
    const spec = ordered[i % ordered.length];
    const dayDate = new Date(today);
    dayDate.setUTCDate(dayDate.getUTCDate() + i);

    planDays.push({
      date: dateKey(dayDate),
      specialtyId: spec._id,
      departmentId: spec.department,
      targetQuestions: dailyQuestionTarget,
      completedQuestions: 0,
      completed: false,
      attemptIds: [],
    });

    deptSet.add(spec.department.toString());
  }

  return {
    plan: planDays,
    departments: Array.from(deptSet),
    specialties: ordered.map((s) => s._id),
    totalPlanned: planDays.reduce((s, d) => s + d.targetQuestions, 0),
    daysAvailable,
  };
}

async function create({ userId, title, examDate, specialtyIds, dailyQuestionTarget }) {
  // Delete any existing active plan (partial unique index requires this)
  await StudyPlan.deleteOne({ user: userId, status: 'active' });

  const built = await buildPlan({ examDate, specialtyIds, dailyQuestionTarget });

  return StudyPlan.create({
    user: userId,
    title: title.trim(),
    examDate: utcDateOnly(examDate),
    dailyQuestionTarget,
    departments: built.departments,
    specialties: built.specialties,
    plan: built.plan,
    totalPlanned: built.totalPlanned,
    status: 'active',
  });
}

/**
 * Fetch the active plan (auto-expires if exam date passed).
 */
async function getActive(userId) {
  const raw = await StudyPlan.findOne({ user: userId, status: 'active' }).lean();
  if (!raw) return null;

  const today = utcDateOnly(new Date());
  const examD = utcDateOnly(raw.examDate);

  if (examD < today) {
    await StudyPlan.updateOne({ _id: raw._id }, { $set: { status: 'expired' } });
    return null;
  }

  return StudyPlan.findById(raw._id)
    .populate('plan.specialtyId', 'name slug')
    .populate('plan.departmentId', 'name slug')
    .populate('specialties', 'name slug')
    .populate('departments', 'name slug')
    .lean();
}

/**
 * Get today's plan day, plus tomorrow's preview (for the dashboard card).
 */
async function getToday(userId) {
  const plan = await getActive(userId);
  if (!plan) return { plan: null, day: null, tomorrow: null };

  const today = dateKey(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
  const tomorrow = dateKey(tomorrowDate);

  const day = plan.plan.find((d) => d.date === today) || null;
  const tomorrowDay = plan.plan.find((d) => d.date === tomorrow) || null;

  return { plan, day, tomorrow: tomorrowDay };
}

async function update(id, userId, patch) {
  const plan = await StudyPlan.findOne({ _id: id, user: userId });
  if (!plan) {
    const err = new Error('Study plan not found');
    err.status = 404; err.code = 'PLAN_NOT_FOUND';
    throw err;
  }

  if (typeof patch.title === 'string' && patch.title.trim().length >= 2) {
    plan.title = patch.title.trim().slice(0, 200);
  }

  if (patch.status === 'paused' && plan.status === 'active') {
    plan.status = 'paused';
  } else if (patch.status === 'active' && plan.status === 'paused') {
    // Check no other active plan exists
    const other = await StudyPlan.findOne({ user: userId, status: 'active', _id: { $ne: plan._id } });
    if (other) {
      const err = new Error('You already have another active plan. Pause or delete it first.');
      err.status = 409; err.code = 'ACTIVE_PLAN_EXISTS';
      throw err;
    }
    plan.status = 'active';
  }

  await plan.save();
  return plan;
}

async function remove(id, userId) {
  const plan = await StudyPlan.findOne({ _id: id, user: userId });
  if (!plan) {
    const err = new Error('Study plan not found');
    err.status = 404; err.code = 'PLAN_NOT_FOUND';
    throw err;
  }
  await StudyPlan.deleteOne({ _id: plan._id });
}

/**
 * Called after exam submission. Credits today's plan day if the exam
 * matches the day's specialty (or is a mixed-dept exam in the same dept).
 *
 * Never throws — failures here shouldn't break exam submission.
 */
async function autoProgress({ userId, exam }) {
  try {
    if (!exam || !exam.totalQuestions) return;

    const plan = await StudyPlan.findOne({ user: userId, status: 'active' });
    if (!plan) return;

    const today = dateKey(new Date());
    const dayIdx = plan.plan.findIndex((d) => d.date === today);
    if (dayIdx === -1) return;

    const day = plan.plan[dayIdx];
    if (day.completed) return;

    const examSpecId = exam.specialty ? exam.specialty.toString() : null;
    const examDeptId = exam.department ? exam.department.toString() : null;
    const daySpecId = day.specialtyId.toString();
    const dayDeptId = day.departmentId.toString();

    // Exact specialty match OR mixed-dept exam in the same department
    const matches = examSpecId === daySpecId || (!examSpecId && examDeptId === dayDeptId);
    if (!matches) return;

    day.completedQuestions = Math.min(
      day.targetQuestions,
      (day.completedQuestions || 0) + exam.totalQuestions
    );
    if (day.completedQuestions >= day.targetQuestions) {
      day.completed = true;
    }
    if (exam._id) day.attemptIds.push(exam._id);

    plan.totalCompleted = plan.plan.reduce((s, d) => s + (d.completedQuestions || 0), 0);

    // Auto-complete plan if all days are done AND exam date passed
    const allDone = plan.plan.every((d) => d.completed);
    if (allDone) plan.status = 'completed';

    await plan.save();
  } catch (err) {
    console.error('[studyPlanService.autoProgress] failed:', err.message);
  }
}

module.exports = { create, getActive, getToday, update, remove, autoProgress };