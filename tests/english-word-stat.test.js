import test from 'node:test';
import assert from 'node:assert/strict';
import { isEnglishVocabularyStat } from '../lib/english-word-stat.js';

test('block game statistics include English words and phrases only', () => {
  for (const word of ['weekend', 'ice cream', "don't", 'good-looking']) assert.equal(isEnglishVocabularyStat(word), true);
  for (const word of ['週末', '準備好的', 'day 日；天', '結果:勝利', '']) assert.equal(isEnglishVocabularyStat(word), false);
});
