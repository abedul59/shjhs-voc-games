import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVocabularyRows, parseVocabularyText, compareVocabularyLists } from '../lib/vocabulary-version-diff.js';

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
