import test from 'node:test';
import assert from 'node:assert/strict';
import { averageMakeupCounts, bankQuestions, blankExample, generateMakeupExam, makeQuestionBankOrder } from '../lib/makeup-exam.js';
import { canTeacherUseAdminPath } from '../lib/admin-feature-permissions.js';

test('teachers with vocabulary exam access can open the makeup generator', () => {
  assert.equal(canTeacherUseAdminPath('/admin/makeup-exam-generator', ['vocab-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath('/admin/makeup-exam-generator', []), false);
});

test('only a complete target word or phrase is blanked in the example', () => {
  assert.equal(blankExample('I play basketball after school.', 'basketball'), 'I play ________ after school.');
  assert.equal(blankExample('I like apples.', 'apple'), '');
  assert.equal(blankExample('I know word10.', 'word1'), '');
  assert.equal(blankExample('We take a break after school.', 'take a break'), 'We ________ after school.');
  assert.equal(blankExample('He plays, and she plays.', 'plays'), 'He ________, and she ________.');
});

test('twenty questions are shared by the paper, answer sheet and shuffled answer bank', () => {
  const rows = Array.from({ length: 24 }, (_, index) => ({
    id: index + 1, version: 'Hanlin', volume: 'B1', unit: `U${Math.floor(index / 8) + 1}`,
    en_us: `word${index + 1}`, zh_tw: `中文${index + 1}`,
    example_en: `We use word${index + 1} at school.`
  }));
  const keys = ['Hanlin|B1|U1', 'Hanlin|B1|U2', 'Hanlin|B1|U3'];
  assert.deepEqual(Object.values(averageMakeupCounts(keys)), [7, 7, 6]);
  const questions = generateMakeupExam(rows, keys, () => 0.4);
  assert.equal(questions.length, 20);
  assert.deepEqual(keys.map(key => questions.filter(question => question.lesson === key).length), [7, 7, 6]);
  for (const question of questions) {
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.equal(question.options[question.answerIndex], question.word);
    assert.ok(question.prompt.includes('________'));
  }
  const bank = bankQuestions(questions, makeQuestionBankOrder(questions, () => 0.4));
  assert.notDeepEqual(bank.map(question => question.id), questions.map(question => question.id));
  assert.deepEqual(new Set(bank.map(question => question.id)), new Set(questions.map(question => question.id)));
  for (const question of bank) {
    const original = questions.find(item => item.id === question.id);
    assert.equal(question.prompt, original.prompt);
    assert.deepEqual(new Set(question.options), new Set(original.options));
    assert.equal(question.options[question.answerIndex], original.word);
    assert.notDeepEqual(question.options, original.options);
  }
});

test('a lesson without enough matching examples reports its quota', () => {
  const rows = [{ id: 1, version: 'Hanlin', volume: 'B1', unit: 'U1', en_us: 'apple', example_en: 'I eat an apple.' }];
  assert.throws(() => generateMakeupExam(rows, ['Hanlin|B1|U1'], () => 0.5), /只有 1 個/);
});
