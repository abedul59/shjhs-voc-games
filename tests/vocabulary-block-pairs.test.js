import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vocabularyBlockPairs, vocabularyBrickQuestions } from '../lib/vocabulary-block-pairs.js';

const vocabulary = [
  { id: 1, en_us: 'apple', zh_tw: '蘋果' },
  { id: 2, en_us: ' Apple ', zh_tw: '蘋果樹' },
  { id: 3, en_us: 'apple tree', zh_tw: '蘋果樹、蘋果' },
  { id: 4, en_us: 'grape', zh_tw: '葡萄' },
  { id: 5, en_us: 'pear', zh_tw: '梨子' },
  { id: 6, en_us: 'lemon', zh_tw: '檸檬' },
  { id: 7, en_us: 'missing', zh_tw: ' ' }
];

test('vocabulary bricks offer one correct gloss and three distinct wrong glosses', () => {
  const questions = vocabularyBrickQuestions(vocabulary, options => options.reverse(), 8);
  const apple = questions[0];
  assert.equal(apple.gap.before, 'apple — ');
  assert.deepEqual(apple.options.map(option => option.text), ['檸檬', '梨子', '葡萄', '蘋果']);
  assert.equal(apple.options.filter(option => option.correct).length, 1);
  assert.equal(questions.filter(question => question.en_us.trim().toLowerCase() === 'apple').length, 1);
  assert.ok(questions.every(question => question.options.length === 4));
  assert.deepEqual(vocabularyBrickQuestions(vocabulary.slice(0, 3), options => options, 8), []);
});

test('the bilingual book filters incomplete and indistinguishable cards', () => {
  const rows = [...vocabulary, { id: 8, en_us: 'a lemon', zh_tw: '檸 檬' }];
  assert.deepEqual(vocabularyBlockPairs(rows).map(row => row.id), [1, 3, 4, 5, 6]);
});
