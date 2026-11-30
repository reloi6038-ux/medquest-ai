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

// Validate Gemini model name — catch obvious typos before making API calls
(function validateGeminiModel() {
  const model = appConfig.gemini.model || '';
  const validPattern = /^gemini-(1\.5|2\.0|2\.5|3\.0|4\.0|latest|[a-z]+-[a-z]+)(-(flash|pro|flash-8b|flash-lite|flash-exp|pro-exp|vision|thinking|preview-\d{2}-\d{4}|lite|8b))?$/i;
  const suspectedBad = /\d+\.\d+-flash/i.test(model) && !/(1\.5|2\.0|2\.5|3\.0)/.test(model);

  if (suspectedBad || !model.startsWith('gemini-')) {
    console.warn('');
    console.warn('⚠ ═══════════════════════════════════════════════════════════');
    console.warn('⚠  INVALID GEMINI MODEL: "' + model + '"');
    console.warn('⚠  Google has no model by this name. Every AI call will 503.');
    console.warn('⚠');
    console.warn('⚠  Set GEMINI_MODEL in .env to one of:');
    console.warn('⚠    gemini-2.5-flash   (recommended)');
    console.warn('⚠    gemini-2.0-flash');
    console.warn('⚠    gemini-1.5-flash');
    console.warn('⚠    gemini-1.5-flash-8b  (fastest)');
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