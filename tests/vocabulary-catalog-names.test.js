import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogVocabularyVersionLabel, readVocabularyCatalog, writeVocabularyCatalog } from '../lib/vocabulary-catalog.js';

test('custom student-facing version name survives catalog storage without changing its database key', () => {
  const saved = writeVocabularyCatalog([], { versions: ['翰林國小銜接'], ranges: [], names: { 翰林國小銜接: '國小常見單字' } });
  const catalog = readVocabularyCatalog(saved);
  assert.equal(catalogVocabularyVersionLabel('翰林國小銜接', catalog), '國小常見單字');
  assert.deepEqual(catalog.versions, ['翰林國小銜接']);
});
