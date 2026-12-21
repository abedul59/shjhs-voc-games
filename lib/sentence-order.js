export const SENTENCE_ORDER_NAME = '單字例句排列組合';
export const SENTENCE_ORDER_SETTINGS_PREFIX = '@sentence-order:';
export const sentenceOrderFields = [
  { key: 'fullScore', label: '起始分數', value: 100, min: 1, max: 100 },
  { key: 'fullScoreSeconds', label: '滿分秒數', value: 20, min: 1, max: 180 },
  { key: 'stepSeconds', label: '每段扣分間隔（秒）', value: 5, min: 1, max: 180 },
  { key: 'stepPenalty', label: '每段扣分', value: 5, min: 0, max: 100 },
  { key: 'hintPenalty', label: '中文提示扣分', value: 10, min: 0, max: 100 }
];

const validField = (settings, field) => Number.isInteger(settings?.[field.key]) &&
  settings[field.key] >= field.min && settings[field.key] <= field.max;

export const validSentenceOrderSettings = settings => sentenceOrderFields.every(field => validField(settings, field));

export function readSentenceOrderSettings(units) {
  let settings;
  try {
    const marker = units?.find(value => typeof value === 'string' && value.startsWith(SENTENCE_ORDER_SETTINGS_PREFIX));
    if (marker) settings = JSON.parse(marker.slice(SENTENCE_ORDER_SETTINGS_PREFIX.length));
  } catch { /* Fall back to defaults. */ }
  return Object.fromEntries(sentenceOrderFields.map(field => [field.key, validField(settings, field) ? settings[field.key] : field.value]));
}

export function writeSentenceOrderSettings(units, settings) {
  return [...(units || []).filter(value => !String(value).startsWith(SENTENCE_ORDER_SETTINGS_PREFIX)), SENTENCE_ORDER_SETTINGS_PREFIX + JSON.stringify(settings)];
}

export function sentenceOrderScore(elapsedMs, hintUsed, settings) {
  const overtime = Math.max(0, elapsedMs - settings.fullScoreSeconds * 1000);
  return Math.max(0, settings.fullScore - Math.ceil(overtime / (settings.stepSeconds * 1000)) * settings.stepPenalty
    - (hintUsed ? settings.hintPenalty : 0));
}

export function sentenceOrderQuestions(rows) {
  const unique = new Map();
  for (const row of rows) {
    const sentence = row.example_en?.trim().replace(/\s+/g, ' ');
    if (!sentence) continue;
    // Keep punctuation on its word tile instead of creating punctuation-only tiles.
    const words = sentence.match(/[\p{L}\p{N}][^\s]*|[^\s]*[\p{L}\p{N}][^\s]*/gu) || [];
    if (words.length < 2 || words.every(word => word === words[0])) continue;
    const key = words.join(' ').toLowerCase();
    const previous = unique.get(key);
    if (!previous || (!previous.example_zh && row.example_zh)) unique.set(key, { ...row, sentence, words });
  }
  return [...unique.values()];
}
