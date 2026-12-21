import { Router } from 'express';
import { col, out } from '../db.js';
import { ah, HttpError, isDate, newId, now, oneOf } from '../lib/ids.js';
import { getCache, setCache, delCache } from '../services/cache.js';

const router = Router();

export const JOB_ENUMS = {
  applied: ['yes', 'no'],
  opening_type: ['public', 'internal'],
  referral: ['yes', 'no', 'not_available'],
  shortlisted: ['yes', 'no', 'waiting'],
  interviews: ['waiting', 'in_process', 'done', 'not_selected'],
  selected: ['waiting', 'offer', 'no'],
};
const TEXT_FIELDS = ['company', 'role', 'company_logo', 'company_domain', 'job_url', 'notes'];
const DEFAULTS = {
  applied: 'no', opening_type: 'public', referral: 'not_available',
  shortlisted: 'waiting', interviews: 'waiting', selected: 'waiting',
};

const cacheKey = (userId) => `jobs:${userId}`;

function validate(body, { partial }) {
  for (const [field, allowed] of Object.entries(JOB_ENUMS)) oneOf(field, body[field], allowed);
  for (const f of ['company', 'role']) {
    if ((!partial || body[f] !== undefined) && !String(body[f] ?? '').trim()) {
      throw new HttpError(400, `${f} is required`);
    }
  }
  if ((!partial || body.date !== undefined) && !isDate(body.date)) throw new HttpError(400, 'date must be YYYY-MM-DD');
  if (body.interview_at != null && Number.isNaN(Date.parse(body.interview_at))) {
    throw new HttpError(400, 'interview_at must be an ISO date-time');
  }
  if (body.job_url && !/^https?:\/\//i.test(body.job_url)) throw new HttpError(400, 'job_url must start with http(s)://');
}

/**
 * Keep the pipeline consistent: a later stage can't be set while an earlier one
 * hasn't happened (e.g. no interviews if not shortlisted).
 */
function normalisePipeline(j) {
  if (j.applied === 'no') Object.assign(j, { shortlisted: 'waiting', interviews: 'waiting', selected: 'waiting' });
  if (j.shortlisted !== 'yes') Object.assign(j, { interviews: 'waiting', selected: 'waiting' });
  if (j.interviews !== 'done') j.selected = 'waiting';
  return j;
}

router.get('/', ah(async (req, res) => {
  const cached = await getCache(cacheKey(req.userId));
  if (cached) {
    res.set('X-Cache', 'HIT');
    return res.json(cached);
  }
  const jobs = (await col('jobs').find({ user_id: req.userId }).sort({ created_at: -1, _id: -1 }).toArray()).map(out);
  await setCache(cacheKey(req.userId), jobs, 300);
  res.set('X-Cache', 'MISS');
  res.json(jobs);
}));

router.post('/', ah(async (req, res) => {
  const b = req.body ?? {};
  validate(b, { partial: false });

  const job = { ...DEFAULTS };
  for (const f of Object.keys(JOB_ENUMS)) if (b[f] !== undefined) job[f] = b[f];
  normalisePipeline(job);

  const ts = now();
  const doc = {
    _id: newId('job'),
    user_id: req.userId,
    company: b.company.trim(),
    role: b.role.trim(),
    date: b.date,
    ...job,
    company_logo: b.company_logo || null,
    company_domain: b.company_domain || null,
    job_url: b.job_url || null,
    notes: b.notes?.trim() || null,
    interview_at: b.interview_at ? new Date(b.interview_at).toISOString() : null,
    reminder_sent: false,
    created_at: ts,
    updated_at: ts,
  };
  await col('jobs').insertOne(doc);
  await delCache(cacheKey(req.userId));
  res.status(201).json(out(doc));
}));

router.put('/:id', ah(async (req, res) => {
  const filter = { _id: req.params.id, user_id: req.userId };
  const existing = await col('jobs').findOne(filter);
  if (!existing) throw new HttpError(404, 'Job application not found');

  const b = req.body ?? {};
  validate(b, { partial: true });

  const next = { ...existing };
  for (const f of Object.keys(JOB_ENUMS)) if (b[f] !== undefined) next[f] = b[f];
  for (const f of TEXT_FIELDS) if (b[f] !== undefined) next[f] = typeof b[f] === 'string' ? (b[f].trim() || null) : b[f];
  if (b.date !== undefined) next.date = b.date;
  if (b.interview_at !== undefined) {
    next.interview_at = b.interview_at ? new Date(b.interview_at).toISOString() : null;
    // Rescheduling an interview should trigger a fresh reminder
    if (next.interview_at !== existing.interview_at) next.reminder_sent = false;
  }
  normalisePipeline(next);
  next.updated_at = now();

  const { _id, user_id, created_at, ...set } = next;
  const job = await col('jobs').findOneAndUpdate(filter, { $set: set }, { returnDocument: 'after' });
  await delCache(cacheKey(req.userId));
  if (!job) throw new HttpError(404, 'Job application not found');
  res.json(out(job));
}));

router.delete('/:id', ah(async (req, res) => {
  const r = await col('jobs').deleteOne({ _id: req.params.id, user_id: req.userId });
  if (!r.deletedCount) throw new HttpError(404, 'Job application not found');
  // Keep tasks that pointed at this application, just unlink them
  await col('tasks').updateMany({ user_id: req.userId, job_id: req.params.id }, { $set: { job_id: null } });
  await delCache(cacheKey(req.userId));
  res.json({ message: 'Job application deleted' });
}));

export default router;
