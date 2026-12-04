'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');

const appConfig = require('./config/app');
const { connectDB, closeDb } = require('./config/database');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const requestId = require('./middleware/requestId');
const mongoSanitize = require('./middleware/mongoSanitize');
const generalLimiter = require('./middleware/rateLimiter');

const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const departmentsRouter = require('./routes/departments');
const specialtiesRouter = require('./routes/specialties');
const topicsRouter = require('./routes/topics');
const questionsRouter = require('./routes/questions');
const aiRouter = require('./routes/ai');
const examinationsRouter = require('./routes/examinations');
const attemptsRouter = require('./routes/attempts');
const resultsRouter = require('./routes/results');
const analyticsRouter = require('./routes/analytics');
const certificatesRouter = require('./routes/certificates');
const leaderboardsRouter = require('./routes/leaderboards');
const achievementsRouter = require('./routes/achievements');
const profileRouter = require('./routes/profile');
const adminRouter = require('./routes/admin');
const notificationsRouter = require('./routes/notifications');
const dailyChallengeRouter = require('./routes/dailyChallenge');
const studyPlansRouter = require('./routes/studyPlans');
const flashcardsRouter = require('./routes/flashcards');
const seoRouter = require('./routes/seo');

const expireAttemptsJob = require('./jobs/expireAttempts');
const dailyChallengeJob = require('./jobs/dailyChallenge');
const cleanupJob = require('./jobs/cleanup');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(requestId);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());

const allowedOrigins = appConfig.urls.corsOrigin.split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('CORS: origin not allowed: ' + origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(morgan(appConfig.isProd ? 'combined' : 'dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(mongoSanitize);
app.use(express.static(path.join(__dirname, 'public'), { index: false, extensions: ['html'] }));

// API responses should never be indexed
app.use('/api', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.use('/api', generalLimiter);

// ---- API routes ----
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/specialties', specialtiesRouter);
app.use('/api/topics', topicsRouter);
app.use('/api/questions', questionsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/examinations', examinationsRouter);
app.use('/api/attempts', attemptsRouter);
app.use('/api/results', resultsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/certificates', certificatesRouter);
app.use('/api/leaderboards', leaderboardsRouter);
app.use('/api/achievements', achievementsRouter);
app.use('/api/profile', profileRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/daily-challenge', dailyChallengeRouter);
app.use('/api/study-plans', studyPlansRouter);
app.use('/api/flashcards', flashcardsRouter);
app.use('/api/admin', adminRouter);

// ---- Frontend routes ----
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get(['/admin', '/admin/'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin', 'index.html')));

app.get(/^\/([a-z0-9-]+)$/i, (req, res, next) => {
  const name = req.params[0];
  const file = path.join(__dirname, 'public', name + '.html');
  res.sendFile(file, (err) => { if (err) next(); });
});

app.get(/^\/verify\/[A-Za-z0-9-]+$/, (req, res, next) => {
  res.sendFile(path.join(__dirname, 'public', 'verify.html'), (err) => { if (err) next(); });
});

app.get('/favicon.ico', (req, res) => res.status(204).end());

// 404: API → JSON; HTML → serve 404.html
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'), (err) => {
    if (err) res.status(404).send('Not found');
  });
});

app.use(notFound);
app.use(errorHandler);

let server;

async function start() {
  try {
    await connectDB();
    console.log('[boot] MongoDB connected');
  } catch (err) {
    console.error('[boot] FATAL: MongoDB connection failed:', err.message);
    process.exit(1);
  }

  expireAttemptsJob.start();
  dailyChallengeJob.start();
  cleanupJob.start();

  server = app.listen(appConfig.server.port, appConfig.server.host, () => {
    console.log('──────────────────────────────────────────────');
    console.log('  MedQuest AI API');
    console.log('  Env      : ' + appConfig.env);
    console.log('  Listening: http://' + appConfig.server.host + ':' + appConfig.server.port);
    console.log('──────────────────────────────────────────────');
  });
}

process.on('unhandledRejection', (reason) => console.error('[fatal] Unhandled rejection:', reason));
process.on('uncaughtException', (err) => {
  console.error('[fatal] Uncaught exception:', err);
  if (appConfig.isProd) shutdown('uncaughtException');
});

async function shutdown(signal) {
  console.log('[shutdown] ' + signal + ' received. Closing...');
  try {
    expireAttemptsJob.stop(); dailyChallengeJob.stop(); cleanupJob.stop();
    if (server) { await new Promise((r) => server.close(r)); console.log('[shutdown] HTTP closed'); }
    await closeDb();
    console.log('[shutdown] MongoDB closed');
    process.exit(0);
  } catch (err) {
    console.error('[shutdown] error:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

if (require.main === module) start();

module.exports = app;