import { createHash, timingSafeEqual } from 'node:crypto';
import { serverSupabaseServiceRole } from '#supabase/server';

const digest = value => createHash('sha256').update(value).digest();

export default defineEventHandler(async event => {
  const expected = process.env.REVIEWER_PASSWORD_ADMIN_KEY || process.env.ADMIN_PASSWORD;
  if (!expected) throw createError({ statusCode: 503, statusMessage: 'Reviewer administration is not configured' });
  const { adminKey, password } = await readBody(event) || {};
  if (getCookie(event, 'isAdmin') !== 'superadmin' || typeof adminKey !== 'string'
    || !timingSafeEqual(digest(adminKey), digest(expected))) {
    throw createError({ statusCode: 403, statusMessage: 'Administrator verification failed' });
  }
  if (typeof password !== 'string' || password.trim().length < 10 || Buffer.byteLength(password) > 72) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid reviewer password length' });
  }
  const db = serverSupabaseServiceRole(event);
  const { error } = await db.rpc('set_vocabulary_reviewer_password', { p_password: password });
  if (error) throw createError({ statusCode: 503, statusMessage: 'Reviewer password could not be saved' });
  return { saved: true };
});
