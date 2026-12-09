import test from 'node:test';
import assert from 'node:assert/strict';
import { isVerbGrade, needsPastParticiple, verbGradeLabel, verbQuestionPoints } from '../lib/verb-grade-mode.js';

test('eighth grade asks only for past tense while ninth grade asks for both forms', () => {
  assert.equal(isVerbGrade(7), false);
  assert.equal(isVerbGrade(8), true);
  assert.equal(isVerbGrade(9), true);
  assert.equal(needsPastParticiple(8), false);
  assert.equal(needsPastParticiple(9), true);
  assert.equal(verbQuestionPoints(8, true, false), 10);
  assert.equal(verbQuestionPoints(8, false, true), 0);
  assert.equal(verbQuestionPoints(9, true, false), 5);
  assert.equal(verbQuestionPoints(9, true, true), 10);
  assert.match(verbGradeLabel(8), /八年級/);
  assert.match(verbGradeLabel(9), /九年級/);
});
