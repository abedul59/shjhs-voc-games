import test from 'node:test';
import assert from 'node:assert/strict';
import { averageHolidayAllocation, generateHolidayHomework, holidayAnswerGroups, holidayGradeBooks, holidayItems, holidayQuestionPools } from '../lib/holiday-homework.js';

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
  assert.deepEqual(holidayItems(result).map(item => item.number), [1, 2, 3, 4, 5]);
});

test('even and custom lesson counts use the requested number from each lesson', () => {
  const words = Array.from({ length: 8 }, (_, index) => ({ ...vocabulary[0], id: index + 20,
    unit: index < 4 ? 'U1' : 'U2', en_us: `target${index}`, zh_tw: `中文${index}` }));
  const pool = holidayQuestionPools(words, [], '翰林115', '7', ['B1|U1', 'B1|U2']);
  const average = averageHolidayAllocation(['B1|U1', 'B1|U2'], { writing: 3, vocabulary: 1, grammar: 0 });
  assert.deepEqual([average['B1|U1'].writing, average['B1|U2'].writing], [2, 1]);
  const capacityAware = averageHolidayAllocation(['B1|U1', 'B1|U2'], { writing: 3, vocabulary: 1, grammar: 0 },
    { words: pool.words.filter(row => row.unit === 'U2'), grammar: [] });
  assert.deepEqual([capacityAware['B1|U1'].writing, capacityAware['B1|U2'].writing], [0, 3]);
  const custom = { 'B1|U1': { writing: 1, vocabulary: 0, grammar: 0 }, 'B1|U2': { writing: 0, vocabulary: 2, grammar: 0 } };
  const result = generateHolidayHomework(pool, { writing: 1, vocabulary: 2, grammar: 0 }, () => 0.5, custom);
  assert.deepEqual(result.writing.map(item => item.lesson), ['B1|U1']);
  assert.deepEqual(result.vocabulary.map(item => item.lesson), ['B1|U2', 'B1|U2']);
});

test('insufficient bank is reported before generating a partial worksheet', () => {
  const pools = holidayQuestionPools(vocabulary, grammar, '翰林115', '7', ['B1|U1']);
  assert.throws(() => generateHolidayHomework(pools, { writing: 5, vocabulary: 2, grammar: 0 }), /只有 6 個不重複單字/);
  assert.throws(() => generateHolidayHomework(pools, { writing: 0, vocabulary: 0, grammar: 4 }), /只有 3 題可用文法題/);
});

test('section headings follow nonempty sections and answer groups stay in order', () => {
  const items = holidayItems({ writing: [], vocabulary: Array.from({ length: 7 }, (_, index) => ({ id: index, type: 'vocabulary', answerIndex: index % 4 })), grammar: [{ id: 10, type: 'grammar', answerIndex: 2 }] });
  assert.deepEqual(items.filter(item => item.sectionLabel).map(item => item.sectionLabel), ['一、字彙選擇', '二、文法選擇']);
  assert.deepEqual(holidayAnswerGroups(items, 5).map(group => group.map(item => item.number)), [[1, 2, 3, 4, 5], [6, 7, 8]]);
  assert.deepEqual(holidayAnswerGroups(items, 10).map(group => group.length), [8]);
});
