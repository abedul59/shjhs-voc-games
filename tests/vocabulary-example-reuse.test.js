import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVocabularyExampleReusePreview } from '../lib/vocabulary-example-reuse.js';

const source = (id, word, meaning, english, chinese, volume = 'B1', unit = 'U1') => ({
  id, en_us: word, zh_tw: meaning, example_en: english, example_zh: chinese, volume, unit
});
const target = (id, word, meaning, volume = 'B2', unit = 'U2') => source(id, word, meaning, '', '', volume, unit);

test('same word and meaning may reuse an example across lessons', () => {
  const result = buildVocabularyExampleReusePreview(
    [source(1, 'apple', '蘋果', 'I ate an apple.', '我吃了一顆蘋果。')],
    [target(2, 'Apple', '蘋果')]
  );
  assert.equal(result.counts.ready, 1);
  assert.equal(result.rows[0].sourceId, 1);
  assert.equal(result.rows[0].selected, true);
});

test('different meanings and conflicting source sentences require review', () => {
  const differentMeaning = buildVocabularyExampleReusePreview(
    [source(1, 'bank', '銀行', 'The bank is open.', '銀行開門了。')],
    [target(2, 'bank', '河岸')]
  );
  assert.equal(differentMeaning.counts.review, 1);
  assert.equal(differentMeaning.rows[0].selected, false);

  const conflicts = buildVocabularyExampleReusePreview([
    source(1, 'like', '喜歡', 'I like music.', '我喜歡音樂。'),
    source(3, 'like', '喜歡', 'We like English.', '我們喜歡英語。')
  ], [target(2, 'like', '喜歡')]);
  assert.equal(conflicts.rows[0].options.length, 2);
  assert.equal(conflicts.rows[0].selected, false);
});

test('existing and partial target examples are never selected for replacement', () => {
  const old = [source(1, 'book', '書', 'This is a book.', '這是一本書。')];
  const complete = source(2, 'book', '書', 'I read a book.', '我讀一本書。');
  const partial = source(3, 'book', '書', 'I read a book.', '');
  const result = buildVocabularyExampleReusePreview(old, [complete, partial, target(4, 'book', '書')]);
  assert.equal(result.counts.existing, 1);
  assert.equal(result.counts.partial, 1);
  assert.equal(result.rows.length, 1);
});
