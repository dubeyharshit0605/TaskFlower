// Background jobs over RabbitMQ (same role as in the original Taskflow).
//
//   enqueue(type, payload)  -> publishes a persistent message to the queue
//   startConsumer()         -> consumes messages and runs the registered handler
//
// Failed jobs are retried with a growing delay (via a TTL'd "retry" queue that
// dead-letters back into the main queue). After MAX_ATTEMPTS they are parked in
// the ".failed" queue, where they can be inspected in the RabbitMQ UI.
//
// If RabbitMQ is unreachable, jobs run in-process instead so password-reset
// codes still go out; the connection is retried in the background.
import amqp from 'amqplib';
import { config } from '../config.js';

export const QUEUE = process.env.RABBITMQ_QUEUE || 'taskflower.jobs';
const RETRY_QUEUE = `${QUEUE}.retry`;
const FAILED_QUEUE = `${QUEUE}.failed`;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = Number(process.env.RABBITMQ_RETRY_DELAY_MS) || 5000;

const handlers = new Map();
const stats = { published: 0, completed: 0, retried: 0, failed: 0, inline: 0 };

let url = config.rabbitmqUrl;
let conn = null;
let pubChannel = null;
let consumeChannel = null;
let wantConsumer = false;
let closing = false;
let reconnectTimer = null;
let inFlight = 0;
let warned = false;

export function registerHandler(type, fn) {
  handlers.set(type, fn);
}

async function setupTopology(ch) {
  await ch.assertQueue(QUEUE, { durable: true });
  await ch.assertQueue(FAILED_QUEUE, { durable: true });
  // Messages wait here for their per-message TTL, then dead-letter back into QUEUE
  await ch.assertQueue(RETRY_QUEUE, {
    durable: true,
    deadLetterExchange: '',
    deadLetterRoutingKey: QUEUE,
  });
}

export async function connectQueue({ url: u = config.rabbitmqUrl, consume = true } = {}) {
  url = u;
  wantConsumer = consume;
  closing = false;
  await connect();
}

async function connect() {
  try {
    conn = await amqp.connect(url, { timeout: 3000 });
    conn.on('error', (err) => console.warn('[queue] RabbitMQ connection error:', err.message));
    conn.on('close', () => {
      conn = pubChannel = consumeChannel = null;
      if (!closing) {
        console.warn('[queue] RabbitMQ connection closed; reconnecting');
        scheduleReconnect();
      }
    });
    pubChannel = await conn.createConfirmChannel();
    await setupTopology(pubChannel);
    if (wantConsumer) await startConsumer();
    warned = false;
    console.log(`[queue] connected to RabbitMQ (queue "${QUEUE}")`);
  } catch (err) {
    conn = pubChannel = consumeChannel = null;
    if (!warned) console.warn(`[queue] RabbitMQ not reachable (${err.message}); running jobs in-process until it is`);
    warned = true;
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (closing || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, 5000);
  reconnectTimer.unref?.();
}

async function startConsumer() {
  consumeChannel = await conn.createChannel();
  await consumeChannel.prefetch(5);
  await consumeChannel.consume(QUEUE, (msg) => msg && handleMessage(consumeChannel, msg));
}

async function handleMessage(ch, msg) {
  inFlight++;
  let job;
  try {
    job = JSON.parse(msg.content.toString());
  } catch {
    console.error('[queue] dropping malformed message');
    ch.ack(msg);
    inFlight--;
    return;
  }
  const attempt = (msg.properties.headers?.['x-attempt'] ?? 0) + 1;
  try {
    const handler = handlers.get(job.type);
    if (!handler) throw new Error(`no handler for job type "${job.type}"`);
    await handler(job.payload);
    stats.completed++;
  } catch (err) {
    const opts = { persistent: true, contentType: 'application/json', headers: { 'x-attempt': attempt } };
    if (attempt < MAX_ATTEMPTS) {
      stats.retried++;
      console.warn(`[queue] ${job.type} failed (attempt ${attempt}/${MAX_ATTEMPTS}), retrying:`, err.message);
      ch.sendToQueue(RETRY_QUEUE, msg.content, { ...opts, expiration: String(RETRY_DELAY_MS * 2 ** (attempt - 1)) });
    } else {
      stats.failed++;
      console.error(`[queue] ${job.type} failed permanently, moved to ${FAILED_QUEUE}:`, err.message);
      ch.sendToQueue(FAILED_QUEUE, msg.content, { ...opts, headers: { ...opts.headers, 'x-error': String(err.message) } });
    }
  } finally {
    ch.ack(msg);
    inFlight--;
  }
}

/** Run a job in this process (used when RabbitMQ is down), with simple retries. */
async function runInline(job, attempt = 1) {
  stats.inline++;
  try {
    await handlers.get(job.type)(job.payload);
    stats.completed++;
  } catch (err) {
    if (attempt < MAX_ATTEMPTS) {
      setTimeout(() => runInline(job, attempt + 1), 1000 * 2 ** attempt).unref?.();
    } else {
      stats.failed++;
      console.error(`[queue] ${job.type} failed permanently:`, err.message);
    }
  }
}

export async function enqueue(type, payload) {
  if (!handlers.has(type)) throw new Error(`No handler registered for job type "${type}"`);
  const job = { type, payload, enqueued_at: new Date().toISOString() };
  if (pubChannel) {
    try {
      pubChannel.sendToQueue(QUEUE, Buffer.from(JSON.stringify(job)), {
        persistent: true, contentType: 'application/json',
      });
      await pubChannel.waitForConfirms();
      stats.published++;
      return;
    } catch (err) {
      console.warn('[queue] publish failed, running job in-process:', err.message);
    }
  }
  // Await the first attempt: on serverless hosts (Vercel) the process can be
  // frozen as soon as the response is sent, so a fire-and-forget email would be lost.
  await runInline(job);
}

export const queueStats = () => ({ backend: pubChannel ? 'rabbitmq' : 'in-process', queue: QUEUE, ...stats });

/** Wait until the queue is empty and nothing is being processed (used by tests). */
export async function flushQueue(timeoutMs = 5000) {
  const until = Date.now() + timeoutMs;
  let quiet = 0;
  while (Date.now() < until) {
    let pending = 0;
    if (pubChannel) pending = (await pubChannel.checkQueue(QUEUE)).messageCount;
    // Two quiet checks in a row, so a message on its way to the consumer isn't missed
    quiet = !pending && !inFlight ? quiet + 1 : 0;
    if (quiet >= 2) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('queue did not drain in time');
}

export async function closeQueue() {
  closing = true;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  try {
    await conn?.close();
  } catch { /* ignore */ }
  conn = pubChannel = consumeChannel = null;
}
