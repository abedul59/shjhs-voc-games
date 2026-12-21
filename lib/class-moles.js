export const CLASS_MOLES = 'class-moles';
export const MOLE_MODES = { listening: '聽力例句', reading: '閱讀例句' };

const escapeWord = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const inSentence = word => new RegExp(`\\b${escapeWord(word)}(?:s|es|ed|ing)?\\b`, 'i');

export function makeMoleQuestions(rows, count, mode, shuffle) {
  const words = new Map();
  for (const row of rows) {
    const word = row.en_us?.trim();
    if (word && word.length <= 70) {
      if (!words.has(word.toLowerCase()) || row.example_en?.trim()) words.set(word.toLowerCase(), { ...row, en_us: word });
    }
  }
  const pool = [...words.values()];
  if (pool.length < 4) return [];
  const questions = [];
  const seenPrompts = new Set();
  for (const row of shuffle(pool)) {
    const sentence = row.example_en?.trim().replace(/\s+/g, ' ');
    if (!sentence || sentence.length > 200) continue;
    const pattern = new RegExp(inSentence(row.en_us).source, 'gi');
    const answer = sentence.match(pattern)?.[0];
    if (!answer) continue;
    const prompt = sentence.replace(pattern, '＿＿＿');
    const key = (mode === 'reading' ? prompt : sentence).toLowerCase();
    if (seenPrompts.has(key)) continue;
    const choices = shuffle(pool.filter(item => item !== row && !inSentence(item.en_us).test(sentence)))
      .slice(0, 3).map(item => item.en_us);
    if (choices.length < 3) continue;
    seenPrompts.add(key);
    questions.push({ format: 'choice', word: answer, answer, choices: shuffle([answer, ...choices]),
      ...(mode === 'reading' ? { prompt } : { prompt: '', audio: sentence }) });
    if (questions.length === count) break;
  }
  return questions;
}
