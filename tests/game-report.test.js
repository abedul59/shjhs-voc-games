import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REPORT_GAMES, filterGameType, needsLesson, recordOutcome, recordWords, reportGame } from '../lib/game-report.js';
import { withVocabularyRanges } from '../lib/vocabulary-menu.js';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const root = new URL('../pages/', import.meta.url);
const gamePages = fs.readdirSync(root).filter(name => name.startsWith('game-') && fs.existsSync(new URL(`${name}/index.vue`, root)));

test('every game type written by a game page is in the report list', () => {
  const known = new Set(REPORT_GAMES.map(item => item.type));
  const missing = [];
  let checked = 0;
  for (const name of gamePages) {
    const source = read(`pages/${name}/index.vue`);
    for (const [block] of source.matchAll(/from\('game_records'\)\s*\.insert\(\[?\{[\s\S]*?\}\]?\)/g)) {
      const type = block.match(/game_type:\s*'([^']+)'/)?.[1];
      if (!type) continue;
      checked++;
      if (!known.has(type)) missing.push(`${name}: ${type}`);
    }
  }
  assert.ok(checked > 30);
  assert.deepEqual(missing, []);
  assert.equal(known.size, REPORT_GAMES.length);
});

test('games do not send columns that game_records lacks', () => {
  const bad = gamePages.filter(name => [...read(`pages/${name}/index.vue`).matchAll(/from\('game_records'\)\s*\.insert\(\[?\{[\s\S]*?\}\]?\)/g)]
    .some(([block]) => /\b(real_name|class_name|is_anon|browser_id):/.test(block)));
  assert.deepEqual(bad, []);
});

test('admin and student result pages share the list', () => {
  for (const page of ['admin/records', 'admin/leaderboard', 'admin/stats', 'leaderboard', 'history']) {
    const source = read(`pages/${page}.vue`);
    assert.match(source, /v-for="item in REPORT_GAMES"/);
    assert.doesNotMatch(source, /limit\(10000\)/);
  }
});

test('aliases and untyped block records stay visible', () => {
  const query = { in: (...args) => ['in', ...args], eq: (...args) => ['eq', ...args], or: text => ['or', text] };
  assert.deepEqual(filterGameType(query, '單人塔羅21點'), ['in', 'game_type', ['單人塔羅21點', '單字塔羅21點(單人)']]);
  assert.deepEqual(filterGameType(query, '單字填一填'), ['eq', 'game_type', '單字填一填']);
  assert.match(filterGameType(query, '單字方塊消消樂')[1], /game_type\.is\.null/);
  assert.equal(needsLesson('英語口說學霸2'), false);
  assert.equal(needsLesson('單字填一填'), true);
  assert.equal(reportGame('單字方塊陣').words, false);
});

test('duel results are read in new and old formats', () => {
  const outcome = correct_words => recordOutcome({ correct_words });
  assert.equal(outcome('勝:小明'), '勝');
  assert.equal(outcome('敗:小明'), '敗');
  assert.equal(outcome('【勝】對手: 小明'), '勝');
  assert.equal(outcome('結果: 敗, 剩餘血量: 0'), '敗');
  assert.equal(outcome('對手逃跑'), '逃');
  assert.equal(outcome('【平】'), '平');
  assert.equal(outcome('apple, banana'), '');
});

test('status text is not counted as a word', () => {
  assert.deepEqual(recordWords({ correct_words: '完成單字數: 10, apple', wrong_words: 'banana' }), { correct: ['apple'], wrong: ['banana'] });
  assert.deepEqual(recordWords({ correct_words: '跳躍總數: 35' }).correct, []);
  assert.deepEqual(recordWords({ correct_words: '【勝】對手: A, apple' }).correct, ['apple']);
  assert.deepEqual(recordWords({ correct_words: null, wrong_words: null }), { correct: [], wrong: [] });
});

test('speaking records are split into words', () => {
  const correct_words = `SPEAKING_V2:${JSON.stringify({ sentences: [{ target: 'I like the red cat.', missedWords: ['red'] }] })}`;
  assert.deepEqual(recordWords({ correct_words, wrong_words: '第1句：red' }), { correct: ['i', 'like', 'the', 'cat'], wrong: ['red'] });
  assert.deepEqual(recordWords({ correct_words: 'SPEAKING_V2:{bad' }), { correct: [], wrong: [] });
});

test('combined ranges appear only when their units exist', () => {
  const rows = [['B1', 'U1'], ['B1', 'U2'], ['B1', 'U3'], ['B2', 'U1'], ['B2', 'CF']].map(([volume, unit]) => ({ version: 'V', volume, unit }));
  const added = withVocabularyRanges(rows).slice(rows.length).map(item => `${item.volume}/${item.unit}`);
  assert.deepEqual(added, ['B1/U1+U2', 'B1/B1全冊', 'B2/B2全冊', 'B1+B2/全冊']);
});
