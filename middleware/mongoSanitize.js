'use strict';

/**
 * middleware/mongoSanitize.js
 * ---------------------------------------------------------------------------
 * Custom NoSQL-injection sanitizer. Express 5 made req.query a read-only
 * getter, so we cannot reassign it — we sanitize in place instead.
 *
 * Rules:
 *   - Strip keys beginning with "$" or containing "."
 *   - Recurse into arrays and nested objects
 *   - Applied to req.body and req.params
 *   - Query strings are read-only in Express 5; they are escaped in-place
 *     if they are plain objects (they usually are).
 *
 * Behavior matches express-mongo-sanitize for the payloads we care about,
 * without the Express-5 incompatibility.
 * ---------------------------------------------------------------------------
 */

function sanitizeInPlace(obj) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      if (obj[i] && typeof obj[i] === 'object') sanitizeInPlace(obj[i]);
    }
    return;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
      continue;
    }
    const val = obj[key];
    if (val && typeof val === 'object') sanitizeInPlace(val);
  }
}

module.exports = function mongoSanitize(req, res, next) {
  if (req.body && typeof req.body === 'object') sanitizeInPlace(req.body);
  if (req.params && typeof req.params === 'object') sanitizeInPlace(req.params);
  // req.query is a getter in Express 5 — mutating the object it returns is safe.
  try {
    if (req.query && typeof req.query === 'object') sanitizeInPlace(req.query);
  } catch {
    // Ignore — some Express versions may still hand back a frozen object.
  }
  next();
};