'use strict';

const express = require('express');
const appConfig = require('../config/app');
const { getDbStatus } = require('../config/database');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDbStatus();
  const overall = db.readyState === 1 ? 'ok' : 'degraded';

  res.status(overall === 'ok' ? 200 : 503).json({
    success: overall === 'ok',
    data: {
      status: overall,
      env: appConfig.env,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
      dependencies: {
        db: db.status,
        dbReadyState: db.readyState,
      },
      config: {
        geminiModel: appConfig.gemini.model,
        geminiTimeoutMs: appConfig.gemini.timeoutMs,
        geminiHasApiKey: !!appConfig.gemini.apiKey,
        emailStub: appConfig.email.stub,
      },
    },
  });
});

module.exports = router;