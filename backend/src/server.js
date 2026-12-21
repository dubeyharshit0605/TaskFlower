import { config } from './config.js';
import { connectDb, closeDb } from './db.js';
import { connectCache, closeCache } from './services/cache.js';
import { connectQueue, closeQueue } from './services/queue.js';
import { startReminderWorker, stopReminderWorker } from './services/reminders.js';
import { createApp } from './app.js';

try {
  await connectDb();
} catch (err) {
  console.error(`[db] could not connect to MongoDB at ${config.mongoUrl.replace(/\/\/[^@]*@/, '//***@')}: ${err.message}`);
  console.error('    Start it with: docker compose up -d mongo redis rabbitmq   (from the project root)');
  process.exit(1);
}
await connectCache();
await connectQueue();
startReminderWorker();

const server = createApp().listen(config.port, () => {
  console.log(`TaskFlower API listening on http://localhost:${config.port}`);
});

async function shutdown(signal) {
  console.log(`\n${signal} received, shutting down...`);
  stopReminderWorker();
  server.close();
  await closeQueue();
  await closeCache();
  await closeDb();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
