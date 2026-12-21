import { Router } from 'express';
import { col, out } from '../db.js';
import { ah, HttpError, isDate, newId, now, oneOf } from '../lib/ids.js';

const router = Router();
const PRIORITIES = ['low', 'medium', 'high'];

function cleanTags(tags) {
  if (tags === undefined) return undefined;
  if (!Array.isArray(tags)) throw new HttpError(400, 'tags must be an array of strings');
  return [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))].slice(0, 10);
}

async function assertOwnJob(userId, jobId) {
  if (jobId && !(await col('jobs').findOne({ _id: String(jobId), user_id: userId }, { projection: { _id: 1 } }))) {
    throw new HttpError(400, 'Linked job application not found');
  }
}

router.get('/', ah(async (req, res) => {
  const tasks = await col('tasks').find({ user_id: req.userId }).sort({ date: 1, created_at: -1 }).toArray();
  res.json(tasks.map(out));
}));

router.post('/', ah(async (req, res) => {
  const { title, description, priority = 'medium', tags = [], date, job_id = null } = req.body ?? {};
  if (!title?.trim()) throw new HttpError(400, 'Title is required');
  if (!isDate(date)) throw new HttpError(400, 'date must be YYYY-MM-DD');
  oneOf('priority', priority, PRIORITIES);
  await assertOwnJob(req.userId, job_id);

  const task = {
    _id: newId('task'),
    user_id: req.userId,
    title: title.trim(),
    description: description?.trim() || null,
    priority,
    tags: cleanTags(tags),
    date,
    completed: false,
    job_id: job_id || null,
    created_at: now(),
  };
  await col('tasks').insertOne(task);
  res.status(201).json(out(task));
}));

router.put('/:id', ah(async (req, res) => {
  const b = req.body ?? {};
  if (b.title !== undefined && !String(b.title).trim()) throw new HttpError(400, 'Title cannot be empty');
  if (b.date !== undefined && !isDate(b.date)) throw new HttpError(400, 'date must be YYYY-MM-DD');
  oneOf('priority', b.priority, PRIORITIES);
  if (b.job_id !== undefined) await assertOwnJob(req.userId, b.job_id);
  const tags = cleanTags(b.tags);

  const set = {};
  if (b.title !== undefined) set.title = String(b.title).trim();
  if (b.description !== undefined) set.description = b.description?.trim() || null;
  if (b.priority !== undefined) set.priority = b.priority;
  if (tags !== undefined) set.tags = tags;
  if (b.date !== undefined) set.date = b.date;
  if (b.completed !== undefined) set.completed = Boolean(b.completed);
  if (b.job_id !== undefined) set.job_id = b.job_id || null;

  const filter = { _id: req.params.id, user_id: req.userId };
  const task = Object.keys(set).length
    ? await col('tasks').findOneAndUpdate(filter, { $set: set }, { returnDocument: 'after' })
    : await col('tasks').findOne(filter);
  if (!task) throw new HttpError(404, 'Task not found');
  res.json(out(task));
}));

router.delete('/:id', ah(async (req, res) => {
  const r = await col('tasks').deleteOne({ _id: req.params.id, user_id: req.userId });
  if (!r.deletedCount) throw new HttpError(404, 'Task not found');
  res.json({ message: 'Task deleted' });
}));

export default router;
