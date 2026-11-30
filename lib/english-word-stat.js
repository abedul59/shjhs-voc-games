export function isEnglishVocabularyStat(value) {
  return /^[A-Za-z]+(?:[\s'’\-][A-Za-z]+)*$/.test(String(value || '').trim());
}
