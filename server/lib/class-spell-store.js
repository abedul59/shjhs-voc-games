import { BlobNotFoundError, get, list, put } from '@vercel/blob';

const options = { access: 'private', addRandomSuffix: false, contentType: 'application/json', ttlDays: 7 };
export const spellRoomPath = code => `class-spell/${code}/`;
export const spellStatePath = code => `${spellRoomPath(code)}state.json`;
export const spellPlayersPath = code => `${spellRoomPath(code)}players/`;
export const spellAnswersPath = (code, index) => `${spellRoomPath(code)}answers/${index}/`;

export async function readSpellBlob(path) {
  try {
    const result = await get(path, { access: 'private', useCache: false });
    if (result?.statusCode !== 200) return null;
    return { value: await new Response(result.stream).json(), etag: result.blob.etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

export function putSpellBlob(path, value, writeOptions = {}) {
  return put(path, JSON.stringify(value), { ...options, ...writeOptions });
}

export async function listSpellBlobs(prefix) {
  const { blobs } = await list({ prefix, limit: 150 });
  return blobs.map(blob => ({ key: blob.pathname.slice(prefix.length), path: blob.pathname, uploadedAt: blob.uploadedAt }));
}

export async function readSpellAnswers(code, index, closedAt) {
  const entries = await listSpellBlobs(spellAnswersPath(code, index));
  const records = await Promise.all(entries.map(async entry => {
    const record = await readSpellBlob(entry.path);
    if (!record || record.value.receivedAt > closedAt) return null;
    return { key: entry.key, answer: record.value.answer };
  }));
  return records.filter(Boolean);
}
