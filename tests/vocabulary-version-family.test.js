import test from 'node:test';
import assert from 'node:assert/strict';
import { vocabularyPublisher, isJuniorGrammarVersion, sharesGrammarBank } from '../lib/vocabulary-version-family.js';

test('翰林各年版本共用文法題庫', () => {
  assert.equal(vocabularyPublisher('版本庫｜翰林115版本單字'), '翰林');
  assert.equal(sharesGrammarBank('版本庫｜翰林115版本單字', '翰林'), true);
  assert.equal(sharesGrammarBank('翰林113版本單字', '翰林115版本單字'), true);
  assert.equal(sharesGrammarBank('翰林115版本單字', '康軒'), false);
  assert.equal(sharesGrammarBank('自訂教材A', '自訂教材A'), true);
  assert.equal(sharesGrammarBank('自訂教材A', '自訂教材B'), false);
  assert.equal(isJuniorGrammarVersion('翰林國小銜接', 'B1'), false);
  assert.equal(isJuniorGrammarVersion('翰林', 'E1'), false);
  assert.equal(sharesGrammarBank('翰林國小銜接', '翰林'), false);
});
