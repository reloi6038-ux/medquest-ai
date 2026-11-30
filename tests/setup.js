'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env.test'), override: true, quiet: true });

// Silence noisy logs during tests (keep error logs).
const originalLog = console.log;
console.log = (...args) => {
  const joined = args.map((a) => (typeof a === 'string' ? a : '')).join(' ');
  if (
    joined.includes('[mongo]') ||
    joined.includes('[boot]') ||
    joined.includes('[email:stub]') ||
    joined.includes('[expireAttempts]') ||
    joined.includes('[dailyChallenge]') ||
    joined.includes('[cleanup]') ||
    joined.includes('──────') ||
    joined.includes('MedQuest AI API')
  ) return;
  originalLog(...args);
};