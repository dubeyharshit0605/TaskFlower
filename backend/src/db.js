import { MongoClient } from 'mongodb';
import { config } from './config.js';

let client;
let db;

/** Connect to MongoDB and make sure the indexes exist. */
export async function connectDb(url = config.mongoUrl, dbName = config.mongoDb) {
  client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  db = client.db(dbName);

  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('password_resets').createIndex({ email: 1 }, { unique: true }),
    // MongoDB deletes expired reset codes by itself
    db.collection('password_resets').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection('tasks').createIndex({ user_id: 1, date: 1 }),
    db.collection('jobs').createIndex({ user_id: 1, created_at: -1 }),
    db.collection('jobs').createIndex({ reminder_sent: 1, interview_at: 1 }),
    db.collection('templates').createIndex({ user_id: 1, updated_at: -1 }),
  ]);
  console.log(`[db] connected to MongoDB (${dbName})`);
  return db;
}

export function getDb() {
  if (!db) throw new Error('Database not connected');
  return db;
}

export const col = (name) => getDb().collection(name);

export async function pingDb() {
  await getDb().command({ ping: 1 });
}

export async function closeDb() {
  await client?.close();
  client = undefined;
  db = undefined;
}

/** Documents use string ids in _id; the API exposes them as `id`. */
export const out = (doc) => {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
};
