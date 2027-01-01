/** 比對外語答案：忽略大小寫、標點、引號與多餘空白，重音符號另外判斷。 */
const PUNCTUATION = /[\p{P}\p{S}]/gu;

export function normalizeAnswer(value) {
  return String(value ?? '').normalize('NFC').toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'").replace(PUNCTUATION, ' ').replace(/\s+/g, ' ').trim();
}

/** 去掉重音符號；ñ、й 是獨立字母，不可簡化。 */
function withoutAccents(value) {
  return value.replace(/ß/g, 'ss').replace(/ñ/g, '\u0001').replace(/й/g, '\u0002')
    .normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

/** @returns {'exact'|'accent'|'wrong'} accent 表示拼字正確，只差重音或變音符號。 */
export function compareAnswer(input, accepted) {
  const answer = normalizeAnswer(input);
  if (!answer) return 'wrong';
  const list = (Array.isArray(accepted) ? accepted : [accepted]).map(normalizeAnswer);
  if (list.includes(answer)) return 'exact';
  return list.some(item => withoutAccents(item) === withoutAccents(answer)) ? 'accent' : 'wrong';
}

/** 朗讀前移除「A：」「Ana:」這類說話者標示，以及填空底線。 */
export function speakableText(text) {
  return String(text ?? '').split('\n').map(line => line.replace(/^\s*[\p{L}. ]{1,16}：\s*/u, '').trim())
    .join('\n').replace(/_{2,}/g, ' ').replace(/\s*·\s*/g, ', ').trim();
}

/** 例句挖空：找到單字本身（或詞條去掉冠詞後的部分）才回傳，否則回傳 null。 */
export function makeCloze(word) {
  if (!word?.ex) return null;
  const escaped = word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/…/g, '');
  const match = new RegExp(`(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`, 'iu').exec(word.ex);
  if (!match) return null;
  return { sentence: `${word.ex.slice(0, match.index)}____${word.ex.slice(match.index + match[0].length)}`, answer: match[0] };
}
