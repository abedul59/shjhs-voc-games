import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { serverSupabaseServiceRole } from '#supabase/server';

const SESSION = 'reviewer_admin_session';
const sessionSeconds = 8 * 60 * 60;
const digest = value => createHash('sha256').update(value).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b));
const sign = (secret, expires) => createHmac('sha256', secret).update(`reviewer-admin:${expires}`).digest('hex');

export default defineEventHandler(async event => {
  const expected = process.env.REVIEWER_PASSWORD_ADMIN_KEY || process.env.ADMIN_PASSWORD;
  const admin = ['superadmin', 'true'].includes(getCookie(event, 'isAdmin'));
  const [expires, signature] = (getCookie(event, SESSION) || '').split('.');
  const now = Math.floor(Date.now() / 1000);
  const verified = Boolean(admin && expected && signature && Number(expires) > now
    && same(signature, sign(expected, expires)));
  setResponseHeader(event, 'Cache-Control', 'no-store');
  if (getMethod(event) === 'GET') return { configured: Boolean(expected), verified };
  assertMethod(event, 'POST');
  if (!expected) throw createError({ statusCode: 503, statusMessage: 'Reviewer administration is not configured' });
  const { adminKey, password } = await readBody(event) || {};
  if (!admin || (!verified && (typeof adminKey !== 'string' || !same(adminKey, expected)))) {
    throw createError({ statusCode: 403, statusMessage: 'Administrator verification failed' });
  }
  if (typeof password !== 'string' || password.trim().length < 8 || Buffer.byteLength(password) > 72) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid reviewer password length' });
  }
  const db = serverSupabaseServiceRole(event);
  const { error } = await db.rpc('set_vocabulary_reviewer_password', { p_password: password });
  if (error) throw createError({ statusCode: 503, statusMessage: 'Reviewer password could not be saved' });
  const deadline = String(now + sessionSeconds);
  setCookie(event, SESSION, `${deadline}.${sign(expected, deadline)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict',
    path: '/api/reviewer-password', maxAge: sessionSeconds
  });
  return { saved: true, verified: true };
});
