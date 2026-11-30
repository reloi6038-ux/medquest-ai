'use strict';

/**
 * services/topicService.js
 * ---------------------------------------------------------------------------
 * Business logic for Topics. Each topic belongs to a specialty and a
 * department (denormalized for fast queries).
 * ---------------------------------------------------------------------------
 */

const Specialty = require('../models/Specialty');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const { slugify, uniqueSlug } = require('../utils/slugify');

async function listBySpecialty(specialtyId, { includeInactive = false } = {}) {
  const filter = { specialty: specialtyId };
  if (!includeInactive) filter.isActive = true;
  return Topic.find(filter).sort({ name: 1 }).lean();
}

async function getBySlugOrId(idOrSlug, { includeInactive = false } = {}) {
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
  const filter = isObjectId ? { _id: idOrSlug } : { slug: idOrSlug };
  if (!includeInactive) filter.isActive = true;
  const doc = await Topic.findOne(filter)
    .populate('specialty', 'name slug')
    .populate('department', 'name slug');
  if (!doc) {
    const err = new Error('Topic not found');
    err.status = 404;
    err.code = 'TOPIC_NOT_FOUND';
    throw err;
  }
  return doc;
}

async function create({ specialtyId, name, description = '', learningObjectives = [] }) {
  const specialty = await Specialty.findById(specialtyId);
  if (!specialty) {
    const err = new Error('Specialty not found');
    err.status = 404;
    err.code = 'SPECIALTY_NOT_FOUND';
    throw err;
  }

  const existing = await Topic.find({ specialty: specialty._id }, 'slug').lean();
  const slug = uniqueSlug(slugify(name), existing.map((t) => t.slug));

  return Topic.create({
    specialty: specialty._id,
    department: specialty.department,
    name: name.trim(),
    slug,
    description,
    learningObjectives: Array.isArray(learningObjectives) ? learningObjectives : [],
  });
}

async function update(id, patch) {
  const topic = await Topic.findById(id);
  if (!topic) {
    const err = new Error('Topic not found');
    err.status = 404;
    err.code = 'TOPIC_NOT_FOUND';
    throw err;
  }
  if (typeof patch.name === 'string' && patch.name.trim()) topic.name = patch.name.trim();
  if (typeof patch.description === 'string') topic.description = patch.description;
  if (Array.isArray(patch.learningObjectives)) topic.learningObjectives = patch.learningObjectives;
  if (typeof patch.isActive === 'boolean') topic.isActive = patch.isActive;
  await topic.save();
  return topic;
}

async function remove(id) {
  const topic = await Topic.findById(id);
  if (!topic) {
    const err = new Error('Topic not found');
    err.status = 404;
    err.code = 'TOPIC_NOT_FOUND';
    throw err;
  }

  const questions = await Question.countDocuments({ topic: topic._id });
  if (questions > 0) {
    const err = new Error(`Topic is in use (${questions} questions). Archive it instead.`);
    err.status = 409;
    err.code = 'TOPIC_IN_USE';
    err.details = { questions };
    throw err;
  }

  await Topic.deleteOne({ _id: topic._id });
}

module.exports = { listBySpecialty, getBySlugOrId, create, update, remove };