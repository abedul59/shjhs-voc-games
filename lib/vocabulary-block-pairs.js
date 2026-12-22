const wordKey = text => text.trim().toLowerCase().replace(/\s+/g, ' ');
const meaningKey = text => text.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

export function vocabularyBlockPairs(rows) {
  const words = new Set();
  const meanings = new Set();
  return rows.filter(row => {
    const word = wordKey(row.en_us ?? '');
    const meaning = meaningKey(row.zh_tw ?? '');
    if (!word || !meaning || words.has(word) || meanings.has(meaning)) return false;
    words.add(word);
    meanings.add(meaning);
    return true;
  });
}

function meaningKeys(text) {
  const parts = text.normalize('NFKC').split(/[、,;\/\n]+/u).map(meaningKey).filter(Boolean);
  return new Set([meaningKey(text), ...parts]);
}

export function vocabularyBrickQuestions(rows, orderOptions, limit) {
  if (rows.length < 4) return [];

  const entries = rows.filter(row => row.en_us?.trim() && row.zh_tw?.trim()).map(row => ({
    row,
    word: wordKey(row.en_us),
    meanings: meaningKeys(row.zh_tw)
  }));
  const meaningsByWord = new Map();
  for (const { word, meanings } of entries) {
    if (!meaningsByWord.has(word)) meaningsByWord.set(word, new Set());
    for (const meaning of meanings) meaningsByWord.get(word).add(meaning);
  }

  const questions = [];
  const usedWords = new Set();
  for (const entry of entries) {
    if (usedWords.has(entry.word)) continue;
    usedWords.add(entry.word);
    const alternatives = [];
    const usedMeanings = new Set(meaningsByWord.get(entry.word));
    for (const candidate of entries) {
      if (candidate.word === entry.word || [...candidate.meanings].some(meaning => usedMeanings.has(meaning))) continue;
      alternatives.push({ text: candidate.row.zh_tw.trim(), correct: false });
      for (const meaning of candidate.meanings) usedMeanings.add(meaning);
      if (alternatives.length === 3) break;
    }
    if (alternatives.length < 3) continue;
    const answer = entry.row.zh_tw.trim();
    questions.push({
      ...entry.row,
      gap: { before: entry.row.en_us.trim() + ' — ', answer, after: '' },
      options: orderOptions([{ text: answer, correct: true }, ...alternatives])
    });
    if (questions.length >= limit) break;
  }
  return questions;
}
