import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { col } from '../db.js';

export const COOKIE = 'tf_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function issueSession(res, userId) {
  const token = jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: MAX_AGE_MS,
    path: '/',
  });
  return token;
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export async function requireAuth(req, res, next) {
  let token = req.cookies?.[COOKIE];
  const header = req.headers.authorization;
  if (!token && header?.startsWith('Bearer ')) token = header.slice(7);
  if (!token) return res.status(401).json({ detail: 'Not authenticated' });

  let sub;
  try {
    ({ sub } = jwt.verify(token, config.jwtSecret));
  } catch {
    return res.status(401).json({ detail: 'Invalid or expired session' });
  }
  try {
    const user = await col('users').findOne({ _id: sub }, { projection: { _id: 1 } });
    if (!user) return res.status(401).json({ detail: 'Session no longer valid' });
  } catch (err) {
    return next(err);
  }
  req.userId = sub;
  next();
}
