import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVocabularyRows, normalizeFixedVocabularyRows, parseVocabularyText, compareVocabularyLists, compareVocabularyByUnit, normalizeHeadword } from '../lib/vocabulary-version-diff.js';

test('parses book, unit, English and Chinese columns', () => {
  const result = normalizeVocabularyRows([
    ['Book', 'Unit', 'English', 'Chinese'],
    ['B1', 'U1', 'apple', '蘋果'],
    ['B1', 'U2', 'ice cream', '冰淇淋']
  ]);
  assert.deepEqual(result.words, [
    { volume: 'B1', unit: 'U1', en_us: 'apple', zh_tw: '蘋果' },
    { volume: 'B1', unit: 'U2', en_us: 'ice cream', zh_tw: '冰淇淋' }
  ]);
});

test('parses text with book and unit headings', () => {
  const result = parseVocabularyText('B2\nUnit 1\napple 蘋果\nbanana 香蕉');
  assert.equal(result.words.length, 2);
  assert.equal(result.words[1].unit, 'U1');
});

test('parses the publisher table when PDF text splits English and Chinese into adjacent lines', () => {
  const result = parseVocabularyText('單字  詞性  解釋  冊次單元  字彙分類\nhandsome  (adj.)  1-1\n英俊的  應用字彙\nyear(s) old  1-1\n…歲  應用字彙\nabove  1-2\n(prep.)  ；  (adv.)  在…上方；在上方  應用字彙\nmoon  2-CF\n月亮  認識字彙');
  assert.deepEqual(result.words, [
    { volume: 'B1', unit: 'U1', en_us: 'handsome', zh_tw: '英俊的' },
    { volume: 'B1', unit: 'U1', en_us: 'year(s) old', zh_tw: '…歲' },
    { volume: 'B1', unit: 'U2', en_us: 'above', zh_tw: '在…上方；在上方' },
    { volume: 'B2', unit: 'CF', en_us: 'moon', zh_tw: '月亮' }
  ]);
  assert.equal(result.skipped.length, 0);
});

test('fixed format detects duplicates and incomplete rows before comparison', () => {
  const result = normalizeFixedVocabularyRows([
    ['volume', 'unit', 'en_us', 'zh_tw'],
    ['B1', 'U1', 'ice cream', '冰淇淋'],
    ['B1', 'U1', 'ice cream', '冰'],
    ['B1', 'U2', '', '空白']
  ]);
  assert.equal(result.words.length, 1);
  assert.equal(result.errors.length, 2);
});

test('reports additions, missing entries, translation changes and moves', () => {
  const before = [
    { volume: 'B1', unit: 'U1', en_us: 'apple', zh_tw: '蘋果' },
    { volume: 'B1', unit: 'U1', en_us: 'banana', zh_tw: '香蕉' },
    { volume: 'B1', unit: 'U1', en_us: 'cat', zh_tw: '貓' },
    { volume: 'B1', unit: 'U1', en_us: 'dog', zh_tw: '狗' }
  ];
  const after = [
    { volume: 'B1', unit: 'U1', en_us: 'apple', zh_tw: '蘋果；蘋果樹' },
    { volume: 'B1', unit: 'U2', en_us: 'banana', zh_tw: '香蕉' },
    { volume: 'B1', unit: 'U1', en_us: 'cat', zh_tw: '貓' },
    { volume: 'B1', unit: 'U1', en_us: 'egg', zh_tw: '蛋' }
  ];
  assert.deepEqual(compareVocabularyLists(after, before).map(row => row.type).sort(), ['總表新增', '課次異動', '資料庫獨有', '釋義變更'].sort());
});

test('unit comparison ignores punctuation and translation, then counts actual word changes', () => {
  const oldWords = [
    { volume: 'B1', unit: 'U1', en_us: 'I see', zh_tw: '知道了' },
    { volume: 'B1', unit: 'U1', en_us: 'year(s) old', zh_tw: '歲' },
    { volume: 'B1', unit: 'U1', en_us: 'apple', zh_tw: '蘋果' },
    { volume: 'B1', unit: 'U1', en_us: 'cat', zh_tw: '貓' }
  ];
  const newWords = [
    { volume: 'B1', unit: 'U1', en_us: 'I see.', zh_tw: '我知道了。' },
    { volume: 'B1', unit: 'U1', en_us: 'years old', zh_tw: '歲數' },
    { volume: 'B1', unit: 'U2', en_us: 'apple', zh_tw: '蘋果' },
    { volume: 'B1', unit: 'U1', en_us: 'dog', zh_tw: '狗' }
  ];
  const result = compareVocabularyByUnit(newWords, oldWords);
  assert.deepEqual([result.addedWords, result.removedWords, result.movedWords, result.totalChanged], [1, 1, 1, 3]);
  assert.equal(result.units[0].rows.filter(row => row.status === 'same').length, 2);
  assert.equal(result.units[1].rows.find(row => row.new?.en_us === 'apple').status, 'moved-in');
});

test('word comparison keeps meaningful word boundaries', () => {
  assert.equal(normalizeHeadword('Nice to meet you.'), normalizeHeadword('nice to meet you'));
  assert.equal(normalizeHeadword('year(s) old'), normalizeHeadword('years old'));
  assert.notEqual(normalizeHeadword('every day'), normalizeHeadword('everyday'));
});

test('counts a removed extra lesson as a lesson distribution change', () => {
  const word = unit => ({ volume: 'B1', unit, en_us: 'apple', zh_tw: '蘋果' });
  const result = compareVocabularyByUnit([word('U1')], [word('U1'), word('U2')]);
  assert.deepEqual([result.oldCount, result.newCount, result.addedWords, result.removedWords, result.movedWords], [1, 1, 0, 0, 1]);
  assert.equal(result.units.find(group => group.unit === 'U2').rows[0].status, 'moved-out');
});
