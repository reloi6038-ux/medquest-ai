'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

function readString(key, opts = {}) {
  const { required = false, default: def } = opts;
  const raw = process.env[key];
  const value = raw === undefined || raw === null ? '' : String(raw).trim();
  if (!value) {
    if (required) throw new Error(`[config] Missing required environment variable: ${key}`);
    return def !== undefined ? String(def) : '';
  }
  return value;
}

function readInt(key, opts = {}) {
  const { required = false, default: def, min, max } = opts;
  const raw = readString(key, { required, default: def === undefined ? undefined : String(def) });
  if (raw === '') {
    if (required) throw new Error(`[config] Missing required integer env var: ${key}`);
    return def !== undefined ? def : 0;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new Error(`[config] ${key} must be an integer`);
  if (min !== undefined && n < min) throw new Error(`[config] ${key} must be >= ${min}`);
  if (max !== undefined && n > max) throw new Error(`[config] ${key} must be <= ${max}`);
  return n;
}

function readBool(key, opts = {}) {
  const raw = readString(key, { default: opts.default === undefined ? '' : String(opts.default) }).toLowerCase();
  if (raw === '' || raw === 'false' || raw === '0' || raw === 'no') return false;
  return raw === 'true' || raw === '1' || raw === 'yes';
}

const env = readString('NODE_ENV', { default: 'development' });
const isProd = env === 'production';

const appConfig = {
  env,
  isProd,
  isDev: env === 'development',

  server: {
    port: readInt('PORT', { default: 5000, min: 1, max: 65535 }),
    host: readString('HOST', { default: '0.0.0.0' }),
  },

  urls: {
    client: readString('CLIENT_URL', { default: 'http://localhost:5000' }),
    corsOrigin: readString('CORS_ORIGIN', { default: 'http://localhost:5000' }),
  },

  db: { uri: readString('MONGODB_URI', { required: true }) },

  jwt: {
    secret: readString('JWT_SECRET', { required: true }),
    expiresIn: readString('JWT_EXPIRES_IN', { default: '15m' }),
    refreshSecret: readString('JWT_REFRESH_SECRET', { required: true }),
    refreshExpiresIn: readString('JWT_REFRESH_EXPIRES_IN', { default: '7d' }),
  },

  bcrypt: { saltRounds: readInt('BCRYPT_SALT_ROUNDS', { default: 12, min: 10, max: 15 }) },

  gemini: {
    apiKey: readString('GEMINI_API_KEY', { required: true }),
    model: readString('GEMINI_MODEL', { default: 'gemini-3.8-flash' }),
    maxOutputTokens: readInt('GEMINI_MAX_OUTPUT_TOKENS', { default: 4096, min: 256, max: 16384 }),
    temperature: Number(readString('GEMINI_TEMPERATURE', { default: '0.7' })),
  },

  email: {
    stub: readBool('EMAIL_STUB', { default: !isProd }),
    host: readString('EMAIL_HOST', { default: '' }),
    port: readInt('EMAIL_PORT', { default: 587 }),
    secure: readBool('EMAIL_SECURE', { default: false }),
    user: readString('EMAIL_USER', { default: '' }),
    pass: readString('EMAIL_PASS', { default: '' }),
    from: readString('EMAIL_FROM', { default: 'MedQuest AI <noreply@medquest.ai>' }),
  },
};

// Validate Gemini model name — warn only on genuinely malformed names.
// Google ships new versions regularly; we do NOT enumerate versions.
(function validateGeminiModel() {
  const model = String(appConfig.gemini.model || '').trim();
  let problem = null;
  if (!model) problem = 'GEMINI_MODEL is empty';
  else if (!model.startsWith('gemini-')) problem = 'GEMINI_MODEL must start with "gemini-" (got "' + model + '")';
  else if (model.length < 8) problem = 'GEMINI_MODEL is too short (got "' + model + '")';

  if (problem) {
    console.warn('');
    console.warn('⚠ ═══════════════════════════════════════════════════════════');
    console.warn('⚠  ' + problem);
    console.warn('⚠  Every AI call will fail until this is fixed.');
    console.warn('⚠  Set GEMINI_MODEL in .env to a current model ID.');
    console.warn('⚠  See: https://ai.google.dev/gemini-api/docs/models');
    console.warn('⚠ ═══════════════════════════════════════════════════════════');
    console.warn('');
  }
})();

Object.freeze(appConfig.server);
Object.freeze(appConfig.urls);
Object.freeze(appConfig.db);
Object.freeze(appConfig.jwt);
Object.freeze(appConfig.bcrypt);
Object.freeze(appConfig.gemini);
Object.freeze(appConfig.email);
Object.freeze(appConfig);

module.exports = appConfig;