import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewExamVocabulary } from '../lib/regular-exam-vocabulary.js';
import { cumulativeLessonKeys, cumulativeReviewLessonKeys, lessonKey } from '../lib/regular-exam-scope.js';
import { canTeacherUseAdminPath } from '../lib/admin-feature-permissions.js';

test('reviewer uses the existing exam feature permission', () => {
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-scope-reviewer', ['regular-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-scope-reviewer', []), false);
});

test('review scope includes elementary words from the same publisher before junior lessons', () => {
  const vocabulary = [
    { version: '翰林國小銜接', volume: 'E1', unit: 'Get Ready', en_us: 'rabbit', zh_tw: '兔子' },
    { version: '康軒國小', volume: 'E1', unit: 'U1', en_us: 'tiger', zh_tw: '老虎' },
    { version: '版本庫｜翰林115版本單字', volume: 'B1', unit: 'U1', en_us: 'school', zh_tw: '學校' },
    { version: '版本庫｜翰林115版本單字', volume: 'B2', unit: 'U1', en_us: 'river', zh_tw: '河流' },
    { version: '版本庫｜翰林115版本單字', volume: 'B3', unit: 'U1', en_us: 'mountain', zh_tw: '山' }
  ];
  const lessons = vocabulary.map(item => ({ ...item, key: lessonKey(item) }));
  const keys = cumulativeReviewLessonKeys(lessons, [lessonKey(vocabulary[3])]);
  assert.deepEqual(keys, [lessonKey(vocabulary[0]), lessonKey(vocabulary[2]), lessonKey(vocabulary[3])]);
  const result = reviewExamVocabulary([{ label: '文章', text: 'The rabbit sees a tiger near the mountain.' }], vocabulary, keys, lessonKey);
  assert.equal(result.some(item => item.normalized === 'rabbit'), false);
  assert.equal(result.some(item => item.normalized === 'tiger'), true);
  assert.equal(result.some(item => item.normalized === 'mountain'), true);
});

test('reviewer checks article, stems and choices against cumulative lessons', () => {
  const vocabulary = [
    { version: '康軒', volume: 'B1', unit: 'U1', en_us: 'forest', zh_tw: '森林' },
    { version: '康軒', volume: 'B2', unit: 'U1', en_us: 'river', zh_tw: '河流' },
    { version: '康軒', volume: 'B3', unit: 'U1', en_us: 'mountain', zh_tw: '山' }
  ];
  const lessons = vocabulary.map(item => ({ ...item, key: lessonKey(item) }));
  const scope = cumulativeLessonKeys(lessons, lessonKey(vocabulary[1]));
  const results = reviewExamVocabulary([
    { label: '文章', text: 'The forest is near the mountain.' },
    { label: '題幹', text: 'Which mountain is higher?' },
    { label: '選項', text: '(A) river (B) mountain (C) forest (D) mountain' }
  ], vocabulary, scope, lessonKey);
  const mountain = results.find(item => item.normalized === 'mountain');
  assert.deepEqual(mountain.locations, ['文章', '題幹', '選項']);
  assert.equal(mountain.meaning, '山');
  assert.equal(results.some(item => item.normalized === 'forest' || item.normalized === 'river'), false);
  assert.equal(results.some(item => ['b', 'c', 'd'].includes(item.normalized)), false);
});
