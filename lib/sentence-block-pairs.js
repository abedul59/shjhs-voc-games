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
    const prompt = sentence.replace(pattern, '＿＿＿');
    const promptKey = prompt.toLowerCase();
    if (prompt === sentence || words.has(wordKey) || prompts.has(promptKey)) continue;
    words.add(wordKey);
    prompts.add(promptKey);
    pairs.push({ ...row, en_us: word, sentence, prompt });
  }
  return pairs;
}
