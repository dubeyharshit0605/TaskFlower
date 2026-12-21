import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { pingDb } from './db.js';
import { requireAuth } from './lib/auth.js';
import { cacheBackend } from './services/cache.js';
import { queueStats } from './services/queue.js';
import { mailConfigured } from './services/mailer.js';
import { scanForReminders } from './services/reminders.js';
import authRoutes from './routes/auth.js';
import taskRoutes from './routes/tasks.js';
import jobRoutes from './routes/jobs.js';
import templateRoutes from './routes/templates.js';
import companyRoutes from './routes/companies.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Simple fixed-window rate limit for auth endpoints (brute-force protection)
  const hits = new Map();
  const authLimiter = (req, res, next) => {
    if (req.method !== 'POST' || req.path === '/logout') return next();
    const key = `${req.ip}:${req.path}`;
    const nowTs = Date.now();
    const rec = hits.get(key);
    if (!rec || rec.reset < nowTs) {
      hits.set(key, { count: 1, reset: nowTs + 15 * 60 * 1000 });
      return next();
    }
    if (++rec.count > 20) return res.status(429).json({ detail: 'Too many attempts, try again later' });
    next();
  };
  if (process.env.NODE_ENV !== 'test') app.use('/api/auth', authLimiter);

  app.get('/api/health', async (req, res) => {
    let database = 'mongodb';
    try { await pingDb(); } catch { database = 'error'; }
    res.status(database !== 'error' ? 200 : 503).json({
      status: database !== 'error' ? 'healthy' : 'unhealthy',
      services: { database, cache: cacheBackend(), mail: mailConfigured() ? 'smtp' : 'console', queue: queueStats() },
    });
  });

  // Interview reminders triggered by a scheduler (Vercel Cron) instead of the
  // in-process worker. Only enabled when CRON_SECRET is set; Vercel sends it
  // as "Authorization: Bearer <CRON_SECRET>".
  if (process.env.CRON_SECRET) {
    app.get('/api/cron/reminders', async (req, res, next) => {
      if (req.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
        return res.status(401).json({ detail: 'Unauthorized' });
      }
      try {
        res.json({ queued: await scanForReminders() });
      } catch (err) {
        next(err);
      }
    });
  }

  app.use('/api/auth', authRoutes);
  app.use('/api/tasks', requireAuth, taskRoutes);
  app.use('/api/jobs', requireAuth, jobRoutes);
  app.use('/api/templates', requireAuth, templateRoutes);
  app.use('/api/companies', requireAuth, companyRoutes);
  app.use('/api', (req, res) => res.status(404).json({ detail: 'Not found' }));

  // In production, serve the built frontend from the same origin
  if (fs.existsSync(config.frontendDist)) {
    app.use(express.static(config.frontendDist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(config.frontendDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ detail: 'Invalid JSON body' });
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ detail: status === 500 ? 'Internal server error' : err.message });
  });

  return app;
}
