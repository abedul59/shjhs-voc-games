import test from 'node:test';
import assert from 'node:assert/strict';
import { readHiddenGrammarVersions, writeHiddenGrammarVersions } from '../lib/grammar-version-menu.js';

test('grammar menu choices persist without removing unit locks or vocabulary settings', () => {
  const existing = ['翰林|B1|U1', '@vocabulary-catalog:{"schemaVersion":2}', '@grammar-version-menu:["舊選項"]'];
  const saved = writeHiddenGrammarVersions(existing, ['翰林113版本單字', '翰林113版本單字']);
  assert.deepEqual(readHiddenGrammarVersions(saved), ['翰林113版本單字']);
  assert.equal(saved[0], existing[0]);
  assert.equal(saved[1], existing[1]);
});
