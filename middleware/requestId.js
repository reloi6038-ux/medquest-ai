'use strict';

const crypto = require('crypto');

function requestId(req, res, next) {
  const id = req.headers['x-request-id'] || crypto.randomBytes(8).toString('hex');
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = requestId;