import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockDateBounds, blockModeLabel, dateInputValue, filterBlockRecords, insertBlockRecord, loadAllPages, summarizeBlockModes, summarizeBlockRecords } from '../lib/block-match-report.js';

const records = [
  { student_id: 'a', play_mode: 'classic', score: 80, time_taken_seconds: 40, version: 'V', volume: 'B1', unit_played: 'U1', wrong_words: 'apple,pear,蘋果', played_at: '2026-12-01T00:00:00Z' },
  { student_id: 'a', play_mode: 'bricks', score: 100, time_taken_seconds: 20, version: 'V', volume: 'B1', unit_played: 'U2', wrong_words: 'apple, apple', played_at: '2026-12-02T00:00:00Z' },
  { student_id: 'b', score: 90, time_taken_seconds: null, version: 'W', volume: 'B1', unit_played: 'U1', wrong_words: '', played_at: '2026-12-03T00:00:00Z' }
];

test('舊成績標為未記錄模式', () => {
  assert.equal(blockModeLabel(records[2]), '未記錄模式');
  assert.equal(blockModeLabel(records[1]), '消去三磚');
});

test('依模式、教材與班級篩選並排序，缺少耗時者排最後', () => {
  assert.deepEqual(filterBlockRecords(records, { mode: 'unknown' }), [records[2]]);
  assert.deepEqual(filterBlockRecords(records, { version: 'V', volume: 'B1', unit: 'U1' }), [records[0]]);
  assert.deepEqual(filterBlockRecords(records, {}, r => r.student_id === 'b'), [records[2]]);
  assert.deepEqual(filterBlockRecords(records, { sort: 'score-desc' }).map(r => r.score), [100, 90, 80]);
  for (const sort of ['seconds-asc', 'seconds-desc']) assert.equal(filterBlockRecords(records, { sort }).at(-1), records[2]);
});

test('統計摘要每局每字只計一次且略過中文', () => {
  assert.deepEqual(summarizeBlockRecords(records), {
    players: 2, rounds: 3, averageScore: 90, averageSeconds: 30,
    wrongWords: [{ word: 'apple', rounds: 2 }, { word: 'pear', rounds: 1 }]
  });
  assert.equal(summarizeBlockRecords([]).averageScore, null);
});

test('三種模式分開統計，沒有舊成績時不列未記錄模式', () => {
  assert.deepEqual(summarizeBlockModes(records).map(m => [m.label, m.rounds, m.averageScore]),
    [['全部模式', 3, 90], ['經典配對', 1, 80], ['單字魔法書', 0, null], ['消去三磚', 1, 100], ['未記錄模式', 1, 90]]);
  assert.equal(summarizeBlockModes(records.slice(0, 2)).length, 4);
  assert.deepEqual(summarizeBlockModes([records[1]], 'bricks').map(m => m.label), ['消去三磚']);
});

test('日期範圍包含結束日整天', () => {
  const { start, end } = blockDateBounds('2026-12-31', '2026-12-31');
  assert.equal(new Date(end) - new Date(start), 86400000);
  assert.equal(dateInputValue(1, new Date(2027, 0, 1, 12)), '2026-12-31');
});

test('伺服器單頁上限較低時仍讀完', async () => {
  const all = Array.from({ length: 7 }, (_, id) => ({ id }));
  const rows = await loadAllPages(() => ({ range: async (from, to) => ({ data: all.slice(from, Math.min(to + 1, from + 3)) }) }));
  assert.deepEqual(rows, all);
});

test('缺少模式欄位時仍存成績，其他錯誤不重送', async () => {
  const sent = [];
  const missing = await insertBlockRecord(async record => {
    sent.push(record);
    return { error: 'play_mode' in record ? { code: 'PGRST204', message: "Could not find the 'play_mode' column" } : null };
  }, { score: 1, play_mode: 'classic' });
  assert.equal(missing.error, null);
  assert.deepEqual(sent, [{ score: 1, play_mode: 'classic' }, { score: 1 }]);
  let calls = 0;
  await insertBlockRecord(async () => { calls++; return { error: { code: '42501', message: 'denied' } }; }, { play_mode: 'classic' });
  assert.equal(calls, 1);
});
