// Vercel serverless entry point: runs the Express API as a function.
//
// Vercel rewrites every /api/* request here (see vercel.json) and serves the
// built frontend as static files, so the app and API share one origin and the
// httpOnly session cookie works unchanged.
//
// Connections are opened on the first request and reused while the function
// instance stays warm. Redis and RabbitMQ are optional: they are only used when
// REDIS_URL / RABBITMQ_URL are set; otherwise reads go straight to MongoDB and
// emails are sent in-process. Interview reminders run from Vercel Cron
// (/api/cron/reminders) instead of the long-running worker.
import { createApp } from '../backend/src/app.js';
import { connectDb } from '../backend/src/db.js';
import { connectCache } from '../backend/src/services/cache.js';
import { connectQueue } from '../backend/src/services/queue.js';

const app = createApp();
let ready = null;

function init() {
  ready ??= (async () => {
    await connectDb();
    if (process.env.REDIS_URL) await connectCache();
    // No consumer: a serverless function can't sit and wait for messages
    if (process.env.RABBITMQ_URL) await connectQueue({ consume: false });
  })().catch((err) => {
    ready = null; // retry on the next request
    throw err;
  });
  return ready;
}

export default async function handler(req, res) {
  try {
    await init();
  } catch (err) {
    console.error('[vercel] startup failed:', err.message);
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ detail: 'Service unavailable' }));
  }
  return app(req, res);
}
