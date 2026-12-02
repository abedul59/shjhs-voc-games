import test from 'node:test';
import assert from 'node:assert/strict';
import { loadVocabularyMenu } from '../lib/vocabulary-menu.js';

test('版本清單跨過資料庫分頁限制且去除重複課次', async () => {
  const rows = Array.from({ length: 1000 }, () => ({ version: '翰林', volume: 'B1', unit: 'U1' }));
  rows.push({ version: '翰林113舊版', volume: 'B1', unit: 'U2' });
  const supabase = { from: () => ({ select: () => ({ order: () => ({ range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }) }) }) }) };
  assert.deepEqual(await loadVocabularyMenu(supabase), [rows[0], rows[1000]]);
});
