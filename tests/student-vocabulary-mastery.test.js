import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentVocabularyMastery, masteryRankings, masteryTree } from '../lib/student-vocabulary-mastery.js';

const words = [
  { version: '翰林', volume: 'B1', unit: 'U1', en_us: 'apple', zh_tw: '蘋果' },
  { version: '翰林', volume: 'B1', unit: 'U1', en_us: 'take a look', zh_tw: '看一看' },
  { version: '翰林', volume: 'B1', unit: 'U2', en_us: 'book', zh_tw: '書' },
  { version: '翰林', volume: 'B2', unit: 'U1', en_us: 'book', zh_tw: '書' },
  { version: '翰林', volume: 'B2', unit: 'U1', en_us: 'year(s) old', zh_tw: '歲' }
];

test('student mastery counts matched English words across games and ignores Chinese status text', () => {
  const records = [
    { version: '翰林', volume: 'B1', unit_played: 'U1', game_type: null, correct_words: 'apple,take a look', wrong_words: '蘋果,apple' },
    { version: '翰林', volume: 'B1', unit_played: 'U1', game_type: '單字選選樂', correct_words: 'apple,結果: 勝', wrong_words: 'take a look' },
    { version: '翰林', volume: 'B1', unit_played: 'U2', game_type: '單字選選樂', correct_words: 'book', wrong_words: '' },
    { version: '翰林', volume: 'B1', unit_played: 'U1', game_type: '動詞變化大師', correct_words: 'apple', wrong_words: '' }
  ];
  const stats = buildStudentVocabularyMastery(records, words);
  const apple = stats.find(row => row.word === 'apple');
  assert.deepEqual([apple.correct, apple.wrong, apple.accuracy], [2, 1, 67]);
  assert.deepEqual(apple.games['單字方塊消消樂'], { correct: 1, wrong: 1 });
  assert.equal(stats.filter(row => row.word === 'book').length, 1);
  assert.equal(masteryTree(stats)[0].books[0].units.length, 2);
});

test('whole-book records match the right book and rankings discount single guesses', () => {
  const records = [
    { version: '翰林', volume: 'B1', unit_played: 'B1全冊', game_type: '單字神移動', correct_words: 'book', wrong_words: '' },
    { version: '翰林', volume: 'B2', unit_played: 'U1', game_type: '單字神移動', correct_words: 'year(s) old', wrong_words: 'book' }
  ];
  const stats = buildStudentVocabularyMastery(records, words);
  assert.equal(stats.length, 3);
  assert.deepEqual(stats.map(row => row.volume), ['B1', 'B2', 'B2']);
  const rankings = masteryRankings([
    { word: 'one guess', correct: 1, wrong: 0, attempts: 1 },
    { word: 'practiced', correct: 4, wrong: 1, attempts: 5 },
    { word: 'needs review', correct: 1, wrong: 4, attempts: 5 }
  ]);
  assert.equal(rankings.strongest[0].word, 'practiced');
  assert.equal(rankings.weakest[0].word, 'needs review');
});
