import { serverSupabaseClient } from '#supabase/server';
import { setSpellSession, verifyBackofficeCredentials } from '../lib/class-spell-auth';

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'no-store');
  // Switching to a legacy account must not keep a previously verified role.
  deleteCookie(event, 'verified_backoffice', { path: '/api' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return { verified: false };
  const { password } = await readBody(event) || {};
  const account = await verifyBackofficeCredentials(await serverSupabaseClient(event), password);
  if (!account) return { verified: false };
  setSpellSession(event, 'teacher', account);
  const { name, admin, classes, features } = account;
  return { verified: true, name, admin, classes, features };
});
