export const SENTENCE_BLOCK_PAIRS = 8;

// Only offer sentences in which the target word can actually be hidden.
export function sentenceBlockPairs(vocabulary) {
  const words = new Set();
  const prompts = new Set();
  const pairs = [];
  for (const row of vocabulary) {
    const word = row.en_us?.trim();
    const sentence = row.example_en?.trim().replace(/\s+/g, ' ');
    if (!word || !sentence) continue;
    const wordKey = word.toLowerCase().replace(/\s+/g, ' ');
    const escaped = wordKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
    const pattern = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
    const match = sentence.matchAll(pattern).next().value;
    if (!match) continue;
    const prompt = sentence.replace(pattern, '＿＿＿');
    const promptKey = prompt.toLowerCase();
    if (prompt === sentence || words.has(wordKey) || prompts.has(promptKey)) continue;
    words.add(wordKey);
    prompts.add(promptKey);
    pairs.push({ ...row, en_us: word, sentence, prompt, gap: { before: sentence.slice(0, match.index), answer: match[0], after: sentence.slice(match.index + match[0].length) } });
  }
  return pairs;
}


export function sentenceBrickOptions(pair, vocabulary, shuffle) {
  const correct = pair.gap.answer;
  const key = text => text.trim().toLowerCase().replace(/\s+/g, ' ');
  const seen = new Set([key(correct), key(pair.en_us)]);
  const alternatives = [];
  for (const row of shuffle(vocabulary)) {
    const text = row.en_us?.trim();
    const normalized = text && key(text);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    alternatives.push({ text, correct: false });
    if (alternatives.length === 3) break;
  }
  return shuffle([{ text: correct, correct: true }, ...alternatives]);
}
