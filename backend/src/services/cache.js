// Redis cache. If Redis is down the app keeps working: reads go straight
// to MongoDB, and the client reconnects in the background.
import { createClient } from 'redis';
import { config } from '../config.js';

let client = null;
let warned = false;

export async function connectCache(url = config.redisUrl) {
  client = createClient({
    url,
    socket: { connectTimeout: 3000, reconnectStrategy: (retries) => Math.min(retries * 500, 5000) },
  });
  client.on('error', (err) => {
    if (!warned) console.warn('[cache] Redis error, serving without cache:', err.message);
    warned = true;
  });
  client.on('ready', () => {
    console.log('[cache] connected to Redis');
    warned = false;
  });
  try {
    // Don't block startup forever if Redis isn't there yet
    await Promise.race([client.connect(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]);
  } catch (err) {
    console.warn(`[cache] Redis not reachable at startup (${err.message}); will keep retrying`);
  }
}

const ready = () => Boolean(client?.isReady);
export const cacheBackend = () => (ready() ? 'redis' : 'unavailable');

export async function getCache(key) {
  if (!ready()) return null;
  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setCache(key, value, ttlSeconds = 300) {
  if (!ready()) return;
  try {
    await client.setEx(key, ttlSeconds, JSON.stringify(value));
  } catch { /* cache is best-effort */ }
}

export async function delCache(key) {
  if (!ready()) return;
  try {
    await client.del(key);
  } catch { /* best-effort */ }
}

export async function closeCache() {
  if (!client) return;
  try {
    if (client.isOpen) await client.quit();
  } catch { /* ignore */ }
  client = null;
}
