/** 比對外語答案：忽略大小寫、標點、引號與多餘空白，重音符號另外判斷。 */
const PUNCTUATION = /[\p{P}\p{S}]/gu;
const HANGUL = /\p{Script=Hangul}/u;

export function normalizeAnswer(value) {
  return String(value ?? '').normalize('NFC').replace(/(?<=\p{Script=Cyrillic})\u0301/gu, '').toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'").replace(PUNCTUATION, ' ').replace(/\s+/g, ' ').trim();
}

/** 去掉重音符號（ё 可用 е 輸入）；ñ、й 是獨立字母，不可簡化。 */
function withoutAccents(value) {
  return value.replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ñ/g, '\u0001').replace(/й/g, '\u0002')
    .normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

/** 沒有德文鍵盤時的標準替代拼法：ä→ae、ö→oe、ü→ue、ß→ss。 */
const germanFallback = value => value.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** @returns {'exact'|'accent'|'spacing'|'wrong'} accent：只差重音或變音符號；spacing：韓文字母全對，只差分寫。 */
export function compareAnswer(input, accepted) {
  const answer = normalizeAnswer(input);
  if (!answer) return 'wrong';
  const list = (Array.isArray(accepted) ? accepted : [accepted]).map(normalizeAnswer);
  if (list.includes(answer)) return 'exact';
  if (HANGUL.test(answer) && list.some(item => item.replaceAll(' ', '') === answer.replaceAll(' ', ''))) return 'spacing';
  return list.some(item => withoutAccents(item) === withoutAccents(answer) || germanFallback(item) === germanFallback(answer)) ? 'accent' : 'wrong';
}

export const RESULT_TEXT = {
  exact: '✓ 答對了。', accent: '✓ 拼字正確，但重音或變音符號不同，請看正確寫法。',
  spacing: '✓ 字都對，但分寫（空格）不同，請看正確寫法。', wrong: '✗ 還不對。'
};

/** 朗讀前移除「A：」「Ana:」這類說話者標示、填空底線與俄語重音符號。 */
export function speakableText(text) {
  return String(text ?? '').split('\n').map(line => line.replace(/^\s*[\p{L}. ]{1,16}：\s*/u, '').trim())
    .join('\n').replace(/_{2,}/g, ' ').replaceAll('\u0301', '').replace(/\s*·\s*/g, ', ').trim();
}

/** 韓語助詞直接黏在名詞後面，挖空時要留在句子裡。 */
const PARTICLES = '(?:이?에요|예요|입니다|입니까|이었어요|였어요|이었다|였다|이다|으로|로|에서|에게서|에게|한테서|한테|께서|께|부터|까지|처럼|만큼|보다|마다|밖에|조차|마저|이라도|라도|이라는|라는|이라고|라고|이란|란|이나|나|이랑|랑|하고|은|는|이|가|을|를|에|의|도|만|와|과|들|요|뿐|대로|이며|이고|인|일|이지만|지만|야말로|이야말로)';
const BOUNDARY = '(?![\\p{L}\\p{M}])';

/** 例句挖空：找到單字本身（或課程列出的變化形）才回傳，否則回傳 null。 */
export function makeCloze(word) {
  if (!word?.ex) return null;
  for (const form of [word.term, ...(word.inflected || [])]) {
    const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/…/g, '');
    const tail = HANGUL.test(form) ? `(?=${PARTICLES}{0,3}${BOUNDARY})` : BOUNDARY;
    const match = new RegExp(`(?<![\\p{L}\\p{M}])${escaped}${tail}`, 'iu').exec(word.ex);
    if (match) return { sentence: `${word.ex.slice(0, match.index)}____${word.ex.slice(match.index + match[0].length)}`, answer: match[0] };
  }
  return null;
}
