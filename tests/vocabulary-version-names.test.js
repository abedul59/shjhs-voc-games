import test from 'node:test';
import assert from 'node:assert/strict';
import { namedVocabularyVersion, isNamedVocabularyVersion, vocabularyVersionLabel } from '../lib/vocabulary-version-names.js';

test('named vocabulary copies remain distinguishable from playable publisher versions', () => {
  const saved = namedVocabularyVersion('翰林 115 新版');
  assert.equal(isNamedVocabularyVersion(saved), true);
  assert.equal(isNamedVocabularyVersion('翰林'), false);
  assert.equal(vocabularyVersionLabel(saved), '翰林 115 新版（命名版本）');
});
