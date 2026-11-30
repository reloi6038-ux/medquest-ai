'use strict';

/**
 * services/departmentService.js
 * ---------------------------------------------------------------------------
 * Business logic for Departments. No HTTP concepts here.
 * ---------------------------------------------------------------------------
 */

const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const { slugify, uniqueSlug } = require('../utils/slugify');

async function list({ includeInactive = false } = {}) {
  const filter = includeInactive ? {} : { isActive: true };
  return Department.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
}

async function getBySlugOrId(idOrSlug, { includeInactive = false } = {}) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
  const filter = isObjectId ? { _id: idOrSlug } : { slug: idOrSlug };
  if (!includeInactive) filter.isActive = true;

  const dept = await Department.findOne(filter);
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404;
    err.code = 'DEPARTMENT_NOT_FOUND';
    throw err;
  }
  return dept;
}

async function create({ name, description = '', icon = 'stethoscope', displayOrder = 0 }) {
  const existing = await Department.find({}, 'slug').lean();
  const slug = uniqueSlug(slugify(name), existing.map((d) => d.slug));

  const dept = await Department.create({ name, slug, description, icon, displayOrder });
  return dept;
}

async function update(id, patch) {
  const dept = await Department.findById(id);
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404;
    err.code = 'DEPARTMENT_NOT_FOUND';
    throw err;
  }

  // Name change does NOT auto-change slug — slugs are stable URLs.
  if (typeof patch.name === 'string' && patch.name.trim()) dept.name = patch.name.trim();
  if (typeof patch.description === 'string') dept.description = patch.description;
  if (typeof patch.icon === 'string') dept.icon = patch.icon;
  if (Number.isInteger(patch.displayOrder)) dept.displayOrder = patch.displayOrder;
  if (typeof patch.isActive === 'boolean') dept.isActive = patch.isActive;

  await dept.save();
  return dept;
}

/**
 * Delete a department only if it has no specialties, topics, or questions.
 * Otherwise, return 409 with counts so the admin can decide to archive instead.
 */
async function remove(id) {
  const dept = await Department.findById(id);
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404;
    err.code = 'DEPARTMENT_NOT_FOUND';
    throw err;
  }

  const [specialties, topics, questions] = await Promise.all([
    Specialty.countDocuments({ department: dept._id }),
    Topic.countDocuments({ department: dept._id }),
    Question.countDocuments({ department: dept._id }),
  ]);

  if (specialties + topics + questions > 0) {
    const err = new Error(
      `Department is in use (${specialties} specialties, ${topics} topics, ${questions} questions). Archive it instead.`
    );
    err.status = 409;
    err.code = 'DEPARTMENT_IN_USE';
    err.details = { specialties, topics, questions };
    throw err;
  }

  await Department.deleteOne({ _id: dept._id });
}

module.exports = { list, getBySlugOrId, create, update, remove };