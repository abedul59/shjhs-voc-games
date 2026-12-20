import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { del, list, put } from '@vercel/blob';
import { serverSupabaseClient } from '#supabase/server';
import { getSpellSession } from '../lib/class-spell-auth';
import { readSpellBlob } from '../lib/class-spell-store';

const ACCESS = 'reviewer_access_session';
const sessionSeconds = 8 * 60 * 60;
const secretPath = 'reviewer/settings.json';
const digest = value => createHash('sha256').update(value).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b));
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
const derive = promisify(scrypt);
const blobOptions = { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' };
const valid = value => typeof value === 'string' && [...value.trim()].length >= 8 && Buffer.byteLength(value) <= 72;
const fail = (statusCode, message) => { throw createError({ statusCode, message }); };
const save = (path, value) => put(path, JSON.stringify(value), blobOptions);

function signedCookie(event, name, value) {
  setCookie(event, name, value, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict', path: '/api/reviewer-password', maxAge: sessionSeconds });
}

async function manageDraft(event, body, record, key, now) {
  const [expires, owner, signature] = (getCookie(event, ACCESS) || '').split('.');
  if (!record || !signature || !/^[a-f0-9]{64}$/.test(owner || '') || Number(expires) <= now ||
    !same(signature, sign(key, `reviewer-access:${expires}:${owner}:${record.hash}`))) {
    fail(401, '請重新開啟審題器並輸入目前的密碼。');
  }
  const prefix = `reviewer/drafts/${owner}/`;
  const index = `reviewer/draft-index/${owner}/`;
  if (body.draftAction === 'list') {
    const { blobs } = await list({ prefix: index, limit: 1000 });
    const recent = blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)).slice(0, 100);
    const drafts = await Promise.all(recent.map(item => readSpellBlob(item.pathname)));
    return drafts.filter(Boolean).map(({ value }) => ({ id: value.id, name: value.name, updated_at: value.updated_at }));
  }
  const id = body.id;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) fail(400, '草稿代碼無效。');
  const path = prefix + id;
  if (body.draftAction === 'load') return (await readSpellBlob(path))?.value ?? null;
  if (body.draftAction === 'delete') { await del([path, index + id]); return true; }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (body.draftAction !== 'save' || !name || name.length > 120 || !body.payload ||
    Buffer.byteLength(JSON.stringify(body.payload)) > 2_000_000) fail(400, '草稿名稱或內容無效。');
  const metadata = { id, name, updated_at: new Date().toISOString() };
  await save(path, { ...metadata, payload: body.payload });
  await save(index + id, metadata);
  return id;
}

export default defineEventHandler(async event => {
  const blobKey = process.env.BLOB_READ_WRITE_TOKEN;
  const role = getCookie(event, 'isAdmin');
  const admin = ['superadmin', 'true'].includes(role);
  const now = Math.floor(Date.now() / 1000);
  const verified = admin && getSpellSession(event, 'teacher')?.admin === true;
  setResponseHeader(event, 'Cache-Control', 'no-store');
  if (getMethod(event) === 'GET') return { configured: Boolean(blobKey), verified };
  assertMethod(event, 'POST');
  const body = await readBody(event) || {};

  if (body.action === 'verify' || body.action === 'draft') {
    if (!['teacher', 'superadmin', 'true'].includes(role)) fail(403, '請先登入教師後台。');
    const record = blobKey ? (await readSpellBlob(secretPath))?.value : null;
    if (body.action === 'draft') return manageDraft(event, body, record, blobKey, now);
    if (!valid(body.password)) return { verified: false };
    if (!record) {
      const db = await serverSupabaseClient(event);
      const { data, error } = await db.rpc('verify_vocabulary_reviewer_password', { p_password: body.password });
      if (error) fail(503, '請管理員先設定審題器密碼。');
      return { verified: data === true, storage: 'legacy' };
    }
    const candidate = (await derive(body.password, record.salt, 64)).toString('hex');
    if (!same(candidate, record.hash)) return { verified: false };
    const auth = getCookie(event, 'teacher_auth') || '';
    let teacher = {};
    try { teacher = JSON.parse(auth); } catch { /* legacy admin login */ }
    const owner = digest(admin ? 'reviewer:superadmin' : `reviewer:teacher:${teacher.name || 'unknown'}`).toString('hex');
    const deadline = now + sessionSeconds;
    signedCookie(event, ACCESS, `${deadline}.${owner}.${sign(blobKey, `reviewer-access:${deadline}:${owner}:${record.hash}`)}`);
    return { verified: true, storage: 'private' };
  }

  if (!blobKey) fail(503, '私人儲存暫時無法使用。');
  if (!verified) fail(403, '請回後台登入頁，以總管理員帳號重新登入。');
  if (!valid(body.password)) fail(400, '請輸入至少 8 字元、且不超過 72 位元組的新密碼。');
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(body.password, salt, 64)).toString('hex');
  try { await save(secretPath, { salt, hash }); } catch { fail(503, '目前無法寫入私人儲存，請稍後再試。'); }
  return { saved: true, verified: true };
});
