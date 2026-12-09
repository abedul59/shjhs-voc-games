import test from 'node:test';
import assert from 'node:assert/strict';
import { generateHolidayHomework, holidayGradeBooks, holidayPages, holidayQuestionPools } from '../lib/holiday-homework.js';

const vocabulary = Array.from({ length: 8 }, (_, index) => ({
  id: index + 1, version: '翰林115', volume: index < 6 ? 'B1' : 'B3', unit: 'U1',
  en_us: `word${index}`, zh_tw: `中文${index}`, example_en: `I know word${index}.`
}));
const grammar = Array.from({ length: 3 }, (_, index) => ({ id: index + 1, version: '翰林113', volume: 'B1', unit: 'U1',
  question_text: `Question ${index}?`, option_1: 'one', option_2: 'two', option_3: 'three', option_4: 'four', answer: index + 1 }));

test('three grades use separate book pairs and grammar shares the publisher bank', () => {
  assert.deepEqual(holidayGradeBooks['7'], ['B1', 'B2']);
  assert.deepEqual(holidayGradeBooks['8'], ['B3', 'B4']);
  assert.deepEqual(holidayGradeBooks['9'], ['B5', 'B6']);
  const pools = holidayQuestionPools(vocabulary, grammar, '翰林115', '7', ['B1|U1']);
  assert.equal(pools.words.length, 6);
  assert.equal(pools.grammar.length, 3);
});

test('custom question counts keep answers and avoid reusing vocabulary words', () => {
  const pools = holidayQuestionPools(vocabulary, grammar, '翰林115', '7', ['B1|U1']);
  const result = generateHolidayHomework(pools, { writing: 2, vocabulary: 2, grammar: 1 }, () => 0.5);
  assert.deepEqual([result.writing.length, result.vocabulary.length, result.grammar.length], [2, 2, 1]);
  assert.equal(new Set([...result.writing.map(row => row.answer), ...result.vocabulary.map(row => row.options[row.answerIndex])]).size, 4);
  assert.equal(result.vocabulary.every(row => row.options.length === 4), true);
  assert.equal(result.grammar[0].options[result.grammar[0].answerIndex], 'one');
  assert.equal(holidayPages(result).flat().length, 5);
});

test('insufficient bank is reported before generating a partial worksheet', () => {
  const pools = holidayQuestionPools(vocabulary, grammar, '翰林115', '7', ['B1|U1']);
  assert.throws(() => generateHolidayHomework(pools, { writing: 5, vocabulary: 2, grammar: 0 }), /只有 6 個不重複單字/);
  assert.throws(() => generateHolidayHomework(pools, { writing: 0, vocabulary: 0, grammar: 4 }), /只有 3 題可用文法題/);
});
