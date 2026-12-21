import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { col } from '../db.js';
import { ah, HttpError, newId, now } from '../lib/ids.js';
import { issueSession, clearSession, requireAuth } from '../lib/auth.js';
import { enqueue } from '../services/queue.js';
import { seedDefaultTemplates } from './templates.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
// Compared against when the email is unknown, so timing doesn't reveal account existence
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (u) => ({ id: u._id, email: u.email, name: u.name, created_at: u.created_at });
const normEmail = (e) => String(e).trim().toLowerCase();
const hashOtp = (otp) => crypto.createHash('sha256').update(otp).digest('hex');

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
}

router.post('/register', ah(async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (!email || !password || !name?.trim()) throw new HttpError(400, 'Name, email and password are required');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
  validatePassword(password);

  const user = {
    _id: newId('user'),
    email: normEmail(email),
    name: name.trim(),
    password: await bcrypt.hash(password, 10),
    created_at: now(),
  };
  try {
    await col('users').insertOne(user);
  } catch (err) {
    // Unique index on email (also catches two sign-ups racing each other)
    if (err.code === 11000) throw new HttpError(409, 'An account with this email already exists');
    throw err;
  }
  await seedDefaultTemplates(user._id);

  issueSession(res, user._id);
  res.status(201).json(publicUser(user));
}));

router.post('/login', ah(async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) throw new HttpError(400, 'Email and password are required');

  const user = await col('users').findOne({ email: normEmail(email) });
  const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');

  issueSession(res, user._id);
  res.json(publicUser(user));
}));

router.get('/me', requireAuth, ah(async (req, res) => {
  const user = await col('users').findOne({ _id: req.userId });
  res.json(publicUser(user));
}));

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ message: 'Logged out' });
});

router.post('/forgot-password', ah(async (req, res) => {
  const { email } = req.body ?? {};
  if (!email) throw new HttpError(400, 'Email is required');

  const user = await col('users').findOne({ email: normEmail(email) }, { projection: { email: 1, name: 1 } });
  // Same response whether or not the account exists, to avoid user enumeration
  const response = { message: 'If an account exists for that email, a reset code has been sent.' };
  if (!user) return res.json(response);

  const otp = crypto.randomInt(100000, 1000000).toString();
  // One active code per email; requesting a new one replaces the old
  await col('password_resets').replaceOne(
    { email: user.email },
    { email: user.email, otp_hash: hashOtp(otp), attempts: 0, expires_at: new Date(Date.now() + OTP_TTL_MS) },
    { upsert: true },
  );

  await enqueue('email', {
    to: user.email,
    subject: 'Your TaskFlower password reset code',
    text: `Hi ${user.name},\n\nYour password reset code is ${otp}. It expires in 10 minutes.\n\nIf you didn't request this, you can ignore this email.`,
  });
  res.json(response);
}));

router.post('/reset-password', ah(async (req, res) => {
  const { email, otp, newPassword } = req.body ?? {};
  if (!email || !otp || !newPassword) throw new HttpError(400, 'Email, code and new password are required');
  validatePassword(newPassword);

  const resets = col('password_resets');
  const reset = await resets.findOne({ email: normEmail(email) });
  const invalid = new HttpError(400, 'Invalid or expired code');
  if (!reset || new Date(reset.expires_at) < new Date() || reset.attempts >= MAX_OTP_ATTEMPTS) throw invalid;

  const a = Buffer.from(hashOtp(String(otp).trim()));
  const b = Buffer.from(reset.otp_hash);
  if (!crypto.timingSafeEqual(a, b)) {
    await resets.updateOne({ _id: reset._id }, { $inc: { attempts: 1 } });
    throw invalid;
  }

  const hash = await bcrypt.hash(newPassword, 10);
  // Delete first so the same code can't be used twice, even by concurrent requests
  const { deletedCount } = await resets.deleteOne({ _id: reset._id, otp_hash: reset.otp_hash });
  if (!deletedCount) throw invalid;
  await col('users').updateOne({ email: reset.email }, { $set: { password: hash } });
  res.json({ message: 'Password updated. You can now sign in.' });
}));

export default router;
