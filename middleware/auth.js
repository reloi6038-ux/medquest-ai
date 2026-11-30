'use strict';

/**
 * middleware/auth.js
 * ---------------------------------------------------------------------------
 * JWT authentication and role-based authorization.
 *
 * requireAuth  : verifies Bearer access token, attaches req.user
 * requireRole  : verifies req.user.role is in the allowed list
 * ---------------------------------------------------------------------------
 */

const { verifyAccessToken } = require('../utils/jwt');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      const err = new Error('Authentication required');
      err.status = 401;
      err.code = 'NO_TOKEN';
      throw err;
    }

    const token = header.slice(7);
    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub);
    if (!user) {
      const err = new Error('User no longer exists');
      err.status = 401;
      err.code = 'USER_GONE';
      throw err;
    }

    req.user = user;
    req.userId = user._id.toString();
    next();
  } catch (err) {
    // Normalize JWT errors into our error shape
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      err.status = 401;
      err.code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
    }
    next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      const err = new Error('Authentication required');
      err.status = 401;
      err.code = 'NO_USER';
      return next(err);
    }
    if (!allowedRoles.includes(req.user.role)) {
      const err = new Error('Insufficient permissions');
      err.status = 403;
      err.code = 'FORBIDDEN';
      return next(err);
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };