import { assembleCourse } from '../assemble.js';
import part001 from './lessons-001.js';
import part011 from './lessons-011.js';
import part021 from './lessons-021.js';
import part031 from './lessons-031.js';
import part041 from './lessons-041.js';
import part051 from './lessons-051.js';
import part061 from './lessons-061.js';
import part071 from './lessons-071.js';
import part081 from './lessons-081.js';
import part093 from './lessons-093.js';

const stages = [
  { id: 'german-stage-1', number: '01', icon: '🌱', title: 'A1 生存入門', subtitle: '發音、問候、性別與第四格', color: '#dc2626', from: 1 },
  { id: 'german-stage-2', number: '02', icon: '🏠', title: 'A1 核心生活', subtitle: '現在式、動詞第二位、可分與情態動詞', color: '#a16207', from: 11 },
  { id: 'german-stage-3', number: '03', icon: '🧭', title: 'A2 日常溝通', subtitle: '第三格、方位、飲食、購物與交通', color: '#dc2626', from: 21 },
  { id: 'german-stage-4', number: '04', icon: '💬', title: 'A2 進階橋梁', subtitle: '完成式、從屬子句與比較', color: '#a16207', from: 31 },
  { id: 'german-stage-5', number: '05', icon: '🗺️', title: 'B1 獨立使用', subtitle: '敘事、關係子句、虛擬式與被動', color: '#dc2626', from: 41 },
  { id: 'german-stage-6', number: '06', icon: '🎙️', title: 'B2 流暢表達', subtitle: '論證、新聞、職場與語氣詞', color: '#a16207', from: 61 },
  { id: 'german-stage-7', number: '07', icon: '📚', title: 'C1 高階精準', subtitle: '名詞化、語域、修辭與學術寫作', color: '#dc2626', from: 81 },
  { id: 'german-stage-8', number: '08', icon: '🏆', title: 'C2 深度掌握', subtitle: '文本分析、翻譯、演說與總整', color: '#a16207', from: 93 }
];
const levels = [{ level: 'A1', from: 1 }, { level: 'A2', from: 21 }, { level: 'B1', from: 41 }, { level: 'B2', from: 61 }, { level: 'C1', from: 81 }, { level: 'C2', from: 93 }];
const GENDER = { der: 'm', die: 'f', das: 'n' };

/** 「變化」欄以 · 分隔；去掉人稱、助動詞與標示，留下例句中實際出現的字形。 */
const LABEL = /^(?:(?:pl|f|Komp|Sup|Prät|Imp|Konj|Dat|Gen|Akk)\.\s+)?(?:(?:ich|du|er|sie|es|wir|ihr|man|hat|ist|am)\s+)?/;
const SEPARABLE = /^(?:zurück|zusammen|herunter|vorbei|weiter|statt|teil|nach|fest|fern|kennen|los|weg|auf|aus|ein|mit|vor|her|hin|um|ab|an|bei|zu)(?=\p{L}{2})/u;
const ENDINGS = { noun: ['s', 'es', 'n', 'en', 'e', 'er'], adj: ['e', 'en', 'er', 'es', 'em'], verb: ['e', 'st', 'est', 't', 'et', 'en', 'n', 'te', 'ten', 'ete'] };

/** 規則變化自動補上；不規則的字形由教材的「變化」欄提供。 */
function regularForms(term, pos) {
  if (/\s/.test(term)) return [];
  if (pos === 'v.') {
    const stem = term.replace(/e?n$/, '');
    const bare = stem.replace(SEPARABLE, '');
    return [...new Set([stem, bare])].flatMap(base => [...ENDINGS.verb.map(end => base + end), base]);
  }
  return (ENDINGS[GENDER[pos] ? 'noun' : pos === 'adj.' ? 'adj' : ''] || []).map(end => term + end);
}

function describeWord(word) {
  const listed = word.forms.split('·').map(form => form.trim().replace(LABEL, '')).filter(form => form && /^[\p{Script=Latin}' -]+$/u.test(form));
  const bare = word.term.replace(/^sich /, '');
  return { gender: GENDER[word.pos] || '', bare: word.term, inflected: [...new Set([bare, ...listed, ...regularForms(bare, word.pos)])] };
}

export const germanCourse = assembleCourse({
  parts: [part001, part011, part021, part031, part041, part051, part061, part071, part081, part093], levels, stages, prefix: 'de', describeWord,
  slug: 'german', name: '德語', nativeName: 'Deutsch', flag: '🇩🇪', logo: 'DE', accent: '#dc2626', secondary: '#ca8a04',
  tagline: 'Hören · Sprechen · Lesen · Schreiben', speech: { engine: 'embedded', voice: 'de', lang: 'de-DE' },
  letters: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'], genders: [{ id: 'm', label: 'der' }, { id: 'f', label: 'die' }, { id: 'n', label: 'das' }],
  learnerProfile: null
});
