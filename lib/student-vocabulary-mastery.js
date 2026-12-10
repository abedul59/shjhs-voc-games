import { resolveVocabularyUnits, resolveVocabularyVolumes } from './vocabulary-catalog.js';

const normalizedWord = value => String(value || '').trim().replace(/’/g, "'").replace(/[.!?。！？]+$/u, '').replace(/\s+/g, ' ').toLocaleLowerCase('en');
const englishWord = value => {
  const word = normalizedWord(value);
  return /[a-z]/i.test(word) && !/[\u3400-\u9fff]|[|:：=]/u.test(word) ? word : '';
};
const answerWords = value => (Array.isArray(value) ? value : String(value || '').split(','))
  .map(englishWord).filter(Boolean);
const gameName = value => String(value || '單字方塊消消樂').trim() || '單字方塊消消樂';
const isVocabularyRecord = record => !/動詞變化|文法|會考/.test(gameName(record.game_type));

export function buildStudentVocabularyMastery(records, vocabulary) {
  const dictionary = new Map();
  for (const row of vocabulary || []) {
    const word = englishWord(row.en_us);
    if (!word || !row.version || !row.volume || !row.unit) continue;
    const key = `${row.version}\u0000${word}`;
    if (!dictionary.has(key)) dictionary.set(key, []);
    dictionary.get(key).push(row);
  }
  const stats = new Map();
  for (const record of records || []) {
    if (!isVocabularyRecord(record) || !record.version) continue;
    const volumes = resolveVocabularyVolumes(record.volume || '');
    const units = resolveVocabularyUnits(record.unit_played || '');
    for (const [field, outcome] of [['correct_words', 'correct'], ['wrong_words', 'wrong']]) {
      for (const word of new Set(answerWords(record[field]))) {
        const candidates = (dictionary.get(`${record.version}\u0000${word}`) || [])
          .filter(row => volumes.includes(row.volume) && units.includes(row.unit));
        if (!candidates.length) continue;
        const row = candidates.find(item => item.volume === record.volume && item.unit === record.unit_played) || candidates[0];
        const key = `${row.version}\u0000${row.volume}\u0000${row.unit}\u0000${word}`;
        if (!stats.has(key)) stats.set(key, { key, version: row.version, volume: row.volume, unit: row.unit,
          word: row.en_us, chinese: row.zh_tw || '', correct: 0, wrong: 0, games: {} });
        const stat = stats.get(key);
        stat[outcome]++;
        const game = gameName(record.game_type);
        if (!stat.games[game]) stat.games[game] = { correct: 0, wrong: 0 };
        stat.games[game][outcome]++;
      }
    }
  }
  return [...stats.values()].map(stat => ({ ...stat, attempts: stat.correct + stat.wrong,
    accuracy: Math.round(stat.correct / (stat.correct + stat.wrong) * 100) }));
}

export function masteryRankings(rows, limit = 10) {
  const attempted = rows.filter(row => row.attempts >= 2);
  const candidates = attempted.length ? attempted : rows;
  const confidence = row => (row.correct + 1) / (row.attempts + 2);
  return {
    strongest: [...candidates].sort((a, b) => confidence(b) - confidence(a) || b.attempts - a.attempts || a.word.localeCompare(b.word)).slice(0, limit),
    weakest: [...candidates].sort((a, b) => confidence(a) - confidence(b) || b.attempts - a.attempts || a.word.localeCompare(b.word)).slice(0, limit)
  };
}

export function masteryTree(rows) {
  const versions = new Map();
  for (const row of rows) {
    if (!versions.has(row.version)) versions.set(row.version, new Map());
    const books = versions.get(row.version);
    if (!books.has(row.volume)) books.set(row.volume, new Map());
    const units = books.get(row.volume);
    if (!units.has(row.unit)) units.set(row.unit, []);
    units.get(row.unit).push(row);
  }
  const sort = (a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true });
  return [...versions].sort(([a], [b]) => sort(a, b)).map(([version, books]) => ({ version,
    books: [...books].sort(([a], [b]) => sort(a, b)).map(([volume, units]) => ({ volume,
      units: [...units].sort(([a], [b]) => sort(a, b)).map(([unit, words]) => ({ unit, words: words.sort((a, b) => b.attempts - a.attempts || sort(a.word, b.word)) }))
    }))
  }));
}
