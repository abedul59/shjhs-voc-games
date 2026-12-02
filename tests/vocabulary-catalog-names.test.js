import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogVocabularyVersionLabel, readVocabularyCatalog, writeVocabularyCatalog } from '../lib/vocabulary-catalog.js';

test('student-facing version name follows the vocabulary version despite older display aliases', () => {
  const saved = writeVocabularyCatalog([], { versions: ['翰林國小銜接'], ranges: [], names: { 翰林國小銜接: '國小常見單字' } });
  const catalog = readVocabularyCatalog(saved);
  assert.equal(catalogVocabularyVersionLabel('翰林國小銜接', catalog), '翰林國小銜接');
  assert.deepEqual(catalog.versions, ['翰林國小銜接']);
});

test('named version shows its editor name on the homepage even with a saved alias', () => {
  const version = '版本庫｜翰林115版本單字';
  const catalog = readVocabularyCatalog(writeVocabularyCatalog([], {
    versions: [version], ranges: [], names: { [version]: '舊的首頁名稱' },
  }));
  assert.equal(catalogVocabularyVersionLabel(version, catalog), '翰林115版本單字');
});
