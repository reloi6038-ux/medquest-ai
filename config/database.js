'use strict';

/**
 * config/database.js
 * ---------------------------------------------------------------------------
 * MongoDB connection manager using Mongoose.
 *
 * Responsibilities:
 *   1. Connect to MongoDB with sane defaults for Atlas.
 *   2. Retry initial connection on failure (Mongoose does NOT auto-retry
 *      after an initial connect() rejection).
 *   3. Log every lifecycle event: connected, disconnected, reconnected, error.
 *   4. Provide `getDbStatus()` for health checks.
 *   5. Provide `closeDb()` for graceful shutdown.
 *
 * Design rules:
 *   - Never call process.exit() inside this module. The server decides.
 *   - Runtime disconnections are handled by the driver's auto-reconnect;
 *     we only log them.
 *   - All connection options are explicit, not "magic defaults".
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const appConfig = require('./app');

// Connection state map for health checks.
const STATE_NAMES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;

/**
 * Attach lifecycle event listeners exactly once.
 * Safe to call multiple times.
 */
function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  const db = mongoose.connection;

  db.on('connected', () => {
    console.log(`[mongo] connected -> ${db.host}/${db.name}`);
  });

  db.on('disconnected', () => {
    console.warn('[mongo] disconnected — driver will auto-reconnect');
  });

  db.on('reconnected', () => {
    console.log('[mongo] reconnected');
  });

  db.on('error', (err) => {
    console.error('[mongo] connection error:', err && err.message);
  });

  db.on('close', () => {
    console.log('[mongo] connection closed');
  });
}

/**
 * Connect to MongoDB with retry on initial failure.
 *
 * @param {{ maxRetries?: number, delayMs?: number }} [opts]
 * @returns {Promise<typeof mongoose>}
 */
async function connectDB(opts = {}) {
  const { maxRetries = 5, delayMs = 3000 } = opts;

  if (!appConfig.db.uri) {
    throw new Error('[mongo] MONGODB_URI is empty — cannot connect');
  }

  attachListeners();

  // Mongoose global settings (set once).
  mongoose.set('strictQuery', true);
  // In production, disable autoIndex to avoid per-startup index builds.
  mongoose.set('autoIndex', !appConfig.isProd);

  const connectOptions = {
    serverSelectionTimeoutMS: 8000,   // how long to wait for a server
    socketTimeoutMS: 45000,            // per-operation socket timeout
    heartbeatFrequencyMS: 10000,       // health check interval
    maxPoolSize: 10,                   // cap concurrent sockets
  };

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(appConfig.db.uri, connectOptions);
      return mongoose;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      console.error(`[mongo] connect attempt ${attempt}/${maxRetries} failed: ${msg}`);
      if (attempt === maxRetries) {
        throw new Error(`[mongo] could not connect after ${maxRetries} attempts: ${msg}`);
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

/**
 * Current DB status for health checks.
 * @returns {{ readyState: number, status: string }}
 */
function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    status: STATE_NAMES[readyState] || 'unknown',
  };
}

/**
 * Close the DB connection (used in graceful shutdown).
 * @returns {Promise<void>}
 */
async function closeDb() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close();
}

module.exports = { connectDB, getDbStatus, closeDb };