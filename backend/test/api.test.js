import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// Runs against the real MongoDB, Redis and RabbitMQ (docker compose up -d mongo redis rabbitmq),
// using a throwaway database and queue so dev data is never touched.
const runId = crypto.randomBytes(4).toString('hex');
process.env.NODE_ENV = 'test';
process.env.COMPANY_LOOKUP = 'off';
process.env.SMTP_HOST = ''; // never send real email from tests
process.env.RABBITMQ_QUEUE = `taskflower.test.${runId}`;
process.env.RABBITMQ_RETRY_DELAY_MS = '50';

const { connectDb, closeDb, getDb, col } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { connectCache, closeCache, cacheBackend } = await import('../src/services/cache.js');
const { connectQueue, closeQueue, flushQueue, queueStats, registerHandler, enqueue } = await import('../src/services/queue.js');
const { scanForReminders } = await import('../src/services/reminders.js');
const { config } = await import('../src/config.js');

let server;
let base;
let amqpConn;

before(async () => {
  await connectDb(config.mongoUrl, `taskflower_test_${runId}`);
  await connectCache();
  await connectQueue();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.close();
  // Remove the throwaway queues and database
  const amqp = (await import('amqplib')).default;
  amqpConn = await amqp.connect(config.rabbitmqUrl);
  const ch = await amqpConn.createChannel();
  await closeQueue();
  for (const q of ['', '.retry', '.failed']) await ch.deleteQueue(process.env.RABBITMQ_QUEUE + q);
  await amqpConn.close();
  await getDb().dropDatabase();
  await closeDb();
  await closeCache();
});

test('services: MongoDB, Redis and RabbitMQ are all in use', async () => {
  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.services.database, 'mongodb');
  assert.equal(cacheBackend(), 'redis');
  assert.equal(queueStats().backend, 'rabbitmq');
});

/** Minimal cookie-keeping client. */
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json();
    return { status: res.status, data, headers: res.headers };
  };
}

async function signup(email = `u${Math.random().toString(36).slice(2)}@example.com`) {
  const api = client();
  const r = await api('POST', '/auth/register', { name: 'Test User', email, password: 'password123' });
  assert.equal(r.status, 201);
  return { api, email };
}

test('auth: register, me, duplicate, login, logout', async () => {
  const { api, email } = await signup('alice@example.com');
  assert.equal((await api('GET', '/auth/me')).data.email, email);
  assert.equal((await client()('POST', '/auth/register', { name: 'x', email, password: 'password123' })).status, 409);
  assert.equal((await client()('POST', '/auth/login', { email, password: 'wrongpass1' })).status, 401);

  const api2 = client();
  assert.equal((await api2('POST', '/auth/login', { email: 'ALICE@example.com', password: 'password123' })).status, 200);
  assert.equal((await api2('GET', '/auth/me')).status, 200);
  await api2('POST', '/auth/logout');
  assert.equal((await client()('GET', '/tasks')).status, 401);
});

test('auth: password rules and validation', async () => {
  const api = client();
  assert.equal((await api('POST', '/auth/register', { name: 'a', email: 'bad', password: 'password123' })).status, 400);
  assert.equal((await api('POST', '/auth/register', { name: 'a', email: 'a@b.co', password: 'short' })).status, 400);
});

test('auth: OTP password reset', async () => {
  const { email } = await signup();
  const api = client();
  const published = queueStats().published;
  const r = await api('POST', '/auth/forgot-password', { email });
  assert.equal(r.status, 200);
  // the reset email went through RabbitMQ
  assert.equal(queueStats().published, published + 1);
  await flushQueue();
  // unknown email gets the same response
  assert.deepEqual((await api('POST', '/auth/forgot-password', { email: 'nobody@example.com' })).data, r.data);

  // We can't read the OTP (only its hash is stored), so swap in a known one
  await col('password_resets').updateOne({ email }, { $set: { otp_hash: crypto.createHash('sha256').update('123456').digest('hex') } });

  assert.equal((await api('POST', '/auth/reset-password', { email, otp: '000000', newPassword: 'newpassword1' })).status, 400);
  assert.equal((await api('POST', '/auth/reset-password', { email, otp: '123456', newPassword: 'newpassword1' })).status, 200);
  // code is single-use
  assert.equal((await api('POST', '/auth/reset-password', { email, otp: '123456', newPassword: 'newpassword2' })).status, 400);
  assert.equal((await api('POST', '/auth/login', { email, password: 'newpassword1' })).status, 200);
});

test('tasks: CRUD, validation and isolation between users', async () => {
  const { api } = await signup();
  const { api: other } = await signup();

  const created = await api('POST', '/tasks', { title: 'Prep DSA', date: '2026-12-20', priority: 'high', tags: ['dsa', 'dsa', ' prep '] });
  assert.equal(created.status, 201);
  assert.deepEqual(created.data.tags, ['dsa', 'prep']);
  assert.equal(created.data.completed, false);

  assert.equal((await api('POST', '/tasks', { title: 'x', date: 'tomorrow' })).status, 400);
  assert.equal((await api('POST', '/tasks', { title: 'x', date: '2026-12-20', priority: 'urgent' })).status, 400);

  const id = created.data.id;
  const updated = await api('PUT', `/tasks/${id}`, { completed: true });
  assert.equal(updated.data.completed, true);
  assert.equal(updated.data.title, 'Prep DSA');

  assert.equal((await other('PUT', `/tasks/${id}`, { completed: false })).status, 404);
  assert.equal((await other('GET', '/tasks')).data.length, 0);
  assert.equal((await api('DELETE', `/tasks/${id}`)).status, 200);
  assert.equal((await api('GET', '/tasks')).data.length, 0);
});

test('jobs: CRUD, pipeline normalisation and cache invalidation', async () => {
  const { api } = await signup();
  assert.equal((await api('POST', '/jobs', { company: 'Stripe', date: '2026-12-01' })).status, 400);

  const job = await api('POST', '/jobs', {
    company: 'Stripe', role: 'SWE', date: '2026-12-01', applied: 'no', shortlisted: 'yes', interviews: 'done',
  });
  assert.equal(job.status, 201);
  // can't be shortlisted before applying
  assert.equal(job.data.shortlisted, 'waiting');
  assert.equal(job.data.interviews, 'waiting');

  const first = await api('GET', '/jobs');
  assert.equal(first.headers.get('x-cache'), 'MISS');
  assert.equal((await api('GET', '/jobs')).headers.get('x-cache'), 'HIT');

  const upd = await api('PUT', `/jobs/${job.data.id}`, { applied: 'yes', shortlisted: 'yes', interviews: 'done', selected: 'offer' });
  assert.equal(upd.data.selected, 'offer');
  const after = await api('GET', '/jobs');
  assert.equal(after.headers.get('x-cache'), 'MISS');
  assert.equal(after.data[0].selected, 'offer');

  assert.equal((await api('PUT', `/jobs/${job.data.id}`, { applied: 'maybe' })).status, 400);
  assert.equal((await api('DELETE', `/jobs/${job.data.id}`)).status, 200);
  assert.equal((await api('GET', '/jobs')).data.length, 0);
});

test('jobs: tasks linked to a deleted job are unlinked, not deleted', async () => {
  const { api } = await signup();
  const job = await api('POST', '/jobs', { company: 'Acme', role: 'SWE', date: '2026-12-01' });
  const task = await api('POST', '/tasks', { title: 'Follow up', date: '2026-12-21', job_id: job.data.id });
  assert.equal(task.data.job_id, job.data.id);
  await api('DELETE', `/jobs/${job.data.id}`);
  const tasks = (await api('GET', '/tasks')).data;
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].job_id, null);
});

test('templates: seeded on signup, CRUD, type validation', async () => {
  const { api } = await signup();
  const seeded = (await api('GET', '/templates')).data;
  assert.ok(seeded.length >= 3);
  assert.equal((await api('GET', '/templates?category=cold_message')).data.every((t) => t.category === 'cold_message'), true);

  assert.equal((await api('POST', '/templates', { category: 'cold_message', template_type: 'role_fit', title: 't', content: 'c' })).status, 400);
  const t = await api('POST', '/templates', { category: 'application', template_type: 'role_fit', title: 'Why me', content: 'Because' });
  assert.equal(t.status, 201);
  const u = await api('PUT', `/templates/${t.data.id}`, { content: 'Because I can' });
  assert.equal(u.data.content, 'Because I can');
  assert.equal((await api('DELETE', `/templates/${t.data.id}`)).status, 200);
});

test('companies: search returns known company first and caches', async () => {
  const { api } = await signup();
  const r = await api('POST', '/companies/search', { company_name: 'Google' });
  assert.equal(r.status, 200);
  assert.equal(r.data[0].domain, 'google.com');
  assert.match(r.data[0].logo_url, /google\.com/);
  assert.equal((await api('POST', '/companies/search', { company_name: 'google' })).headers.get('x-cache'), 'HIT');
  assert.equal((await api('POST', '/companies/search', { company_name: 'a' })).status, 400);
});

test('reminders: upcoming interviews are reminded once', async () => {
  const { api } = await signup();
  const soon = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
  const later = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  const j1 = await api('POST', '/jobs', { company: 'A', role: 'R', date: '2026-12-01', interview_at: soon });
  await api('POST', '/jobs', { company: 'B', role: 'R', date: '2026-12-01', interview_at: later });

  const before = await scanForReminders();
  assert.ok(before >= 1);
  assert.equal(await scanForReminders(), 0);
  await flushQueue();

  // rescheduling resets the reminder
  const moved = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  const upd = await api('PUT', `/jobs/${j1.data.id}`, { interview_at: moved });
  assert.equal(upd.data.reminder_sent, false);
  assert.equal(await scanForReminders(), 1);
  await flushQueue();
});

test('queue: failed jobs are retried through RabbitMQ, then parked', async () => {
  let calls = 0;
  registerHandler('flaky', () => {
    calls++;
    if (calls < 2) throw new Error('temporary failure');
  });
  const before = queueStats();
  await enqueue('flaky', {});
  for (let i = 0; i < 100 && queueStats().completed === before.completed; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 2);
  assert.equal(queueStats().retried, before.retried + 1);

  registerHandler('broken', () => { throw new Error('always fails'); });
  await enqueue('broken', {});
  for (let i = 0; i < 200 && queueStats().failed === before.failed; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(queueStats().failed, before.failed + 1);
});
