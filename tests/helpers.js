'use strict';

/**
 * tests/helpers.js
 * Utilities for integration tests: DB connect, teardown, and helper clients.
 */

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const { hashPassword } = require('../utils/hash');

async function connect() {
  if (mongoose.connection.readyState !== 0) return;
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
  });
}

async function disconnect() {
  await mongoose.disconnect();
}

async function clearAll() {
  const collections = await mongoose.connection.db.collections();
  for (const c of collections) await c.deleteMany({});
}

async function createUser({ email, fullName = 'Test User', password = 'SecurePass123', role = 'player', isVerified = true, isSuspended = false } = {}) {
  const passwordHash = await hashPassword(password);
  return User.create({ email, fullName, passwordHash, role, isVerified, isSuspended });
}

async function loginAs(email, password = 'SecurePass123') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken;
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = { app, request, connect, disconnect, clearAll, createUser, loginAs, bearer };