'use strict';

/**
 * services/specialtyService.js
 * ---------------------------------------------------------------------------
 * Business logic for Specialties. Each specialty belongs to exactly one
 * department; slug is unique within that department only.
 * ---------------------------------------------------------------------------
 */

const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const { slugify, uniqueSlug } = require('../utils/slugify');

async function listByDepartment(departmentId, { includeInactive = false } = {}) {
  const filter = { department: departmentId };
  if (!includeInactive) filter.isActive = true;
  return Specialty.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
}

async function getBySlugOrId(idOrSlug, { includeInactive = false } = {}) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
  const filter = isObjectId ? { _id: idOrSlug } : { slug: idOrSlug };
  if (!includeInactive) filter.isActive = true;
  const doc = await Specialty.findOne(filter).populate('department', 'name slug');
  if (!doc) {
    const err = new Error('Specialty not found');
    err.status = 404;
    err.code = 'SPECIALTY_NOT_FOUND';
    throw err;
  }
  return doc;
}

async function create({ departmentId, name, description = '', displayOrder = 0 }) {
  const dept = await Department.findById(departmentId);
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404;
    err.code = 'DEPARTMENT_NOT_FOUND';
    throw err;
  }

  const existing = await Specialty.find({ department: dept._id }, 'slug').lean();
  const slug = uniqueSlug(slugify(name), existing.map((s) => s.slug));

  return Specialty.create({
    department: dept._id,
    name: name.trim(),
    slug,
    description,
    displayOrder,
  });
}

async function update(id, patch) {
  const specialty = await Specialty.findById(id);
  if (!specialty) {
    const err = new Error('Specialty not found');
    err.status = 404;
    err.code = 'SPECIALTY_NOT_FOUND';
    throw err;
  }
  if (typeof patch.name === 'string' && patch.name.trim()) specialty.name = patch.name.trim();
  if (typeof patch.description === 'string') specialty.description = patch.description;
  if (Number.isInteger(patch.displayOrder)) specialty.displayOrder = patch.displayOrder;
  if (typeof patch.isActive === 'boolean') specialty.isActive = patch.isActive;
  await specialty.save();
  return specialty;
}

async function remove(id) {
  const specialty = await Specialty.findById(id);
  if (!specialty) {
    const err = new Error('Specialty not found');
    err.status = 404;
    err.code = 'SPECIALTY_NOT_FOUND';
    throw err;
  }

  const [topics, questions] = await Promise.all([
    Topic.countDocuments({ specialty: specialty._id }),
    Question.countDocuments({ specialty: specialty._id }),
  ]);

  if (topics + questions > 0) {
    const err = new Error(
      `Specialty is in use (${topics} topics, ${questions} questions). Archive it instead.`
    );
    err.status = 409;
    err.code = 'SPECIALTY_IN_USE';
    err.details = { topics, questions };
    throw err;
  }

  await Specialty.deleteOne({ _id: specialty._id });
}

module.exports = { listByDepartment, getBySlugOrId, create, update, remove };