// Seeds a demo account with sample applications and tasks.
// Usage: npm run seed   (uses MONGO_URL / MONGO_DB like the server does)
import bcrypt from 'bcryptjs';
import { connectDb, closeDb, col } from '../src/db.js';
import { newId, now } from '../src/lib/ids.js';
import { seedDefaultTemplates } from '../src/routes/templates.js';

export const DEMO_EMAIL = 'demo@taskflower.test';
export const DEMO_PASSWORD = 'demo-password-123';

await connectDb();
const old = await col('users').findOne({ email: DEMO_EMAIL });
if (old) {
  await Promise.all(['tasks', 'jobs', 'templates'].map((c) => col(c).deleteMany({ user_id: old._id })));
  await col('users').deleteOne({ _id: old._id });
}

const userId = newId('user');
await col('users').insertOne({
  _id: userId, email: DEMO_EMAIL, name: 'Demo User', password: bcrypt.hashSync(DEMO_PASSWORD, 10), created_at: now(),
});
await seedDefaultTemplates(userId);

const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const logo = (d) => `https://www.google.com/s2/favicons?domain=${d}&sz=128`;

const jobs = [
  ['Stripe', 'stripe.com', 'Backend Engineer', { applied: 'yes', referral: 'yes' }],
  ['Cloudflare', 'cloudflare.com', 'Systems Engineer', { applied: 'yes', shortlisted: 'yes', interviews: 'done', selected: 'offer' }],
  ['Datadog', 'datadoghq.com', 'Software Engineer', { applied: 'yes', shortlisted: 'yes', interviews: 'in_process' }, 1.2],
  ['Vercel', 'vercel.com', 'Frontend Engineer', { applied: 'yes', shortlisted: 'yes' }, 3],
  ['Notion', 'notion.so', 'Product Engineer', { applied: 'yes', shortlisted: 'no' }],
  ['Linear', 'linear.app', 'Full-stack Engineer', {}],
  ['Figma', 'figma.com', 'Software Engineer', { opening_type: 'internal' }],
  ['Razorpay', 'razorpay.com', 'SDE II', { applied: 'yes' }],
];
const ids = {};
await col('jobs').insertMany(jobs.map(([company, domain, role, st, interviewInDays], i) => {
  const ts = new Date(Date.now() - i * 36e5).toISOString();
  ids[company] = newId('job');
  return {
    _id: ids[company], user_id: userId, company, role, date: day(-i * 2),
    applied: st.applied ?? 'no', opening_type: st.opening_type ?? 'public', referral: st.referral ?? 'not_available',
    shortlisted: st.shortlisted ?? 'waiting', interviews: st.interviews ?? 'waiting', selected: st.selected ?? 'waiting',
    company_logo: logo(domain), company_domain: domain, job_url: null, notes: null,
    interview_at: interviewInDays ? new Date(Date.now() + interviewInDays * 864e5).toISOString() : null,
    reminder_sent: false, created_at: ts, updated_at: ts,
  };
}));

const tasks = [
  ['Mock system design interview', 'Focus on rate limiting and caching', 'high', ['prep'], day(0), ids.Datadog],
  ['Send thank-you note to Cloudflare', null, 'medium', ['follow-up'], day(-1), ids.Cloudflare],
  ['Apply to Linear', 'Tailor resume for product engineering', 'high', ['apply'], day(0), ids.Linear],
  ['2 LeetCode mediums', null, 'low', ['dsa'], day(0), null],
  ['Research Vercel team', null, 'medium', ['prep'], day(1), ids.Vercel],
  ['Update LinkedIn headline', null, 'low', ['networking'], day(4), null],
];
await col('tasks').insertMany(tasks.map(([title, description, priority, tags, date, jobId]) => ({
  _id: newId('task'), user_id: userId, title, description, priority, tags, date, completed: false, job_id: jobId, created_at: now(),
})));

console.log(`Seeded demo account ${DEMO_EMAIL} (password in scripts/seed.js)`);
await closeDb();
