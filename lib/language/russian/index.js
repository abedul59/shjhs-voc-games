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
  { id: 'russian-stage-1', number: '01', icon: '🌱', title: 'A1 生存入門', subtitle: '西里爾字母、重音、問候與名詞性別', color: '#2563eb', from: 1 },
  { id: 'russian-stage-2', number: '02', icon: '🏠', title: 'A1 核心生活', subtitle: '現在式、複數、前置格與第四格', color: '#dc2626', from: 11 },
  { id: 'russian-stage-3', number: '03', icon: '🧭', title: 'A2 日常溝通', subtitle: '運動動詞、第二格、飲食、購物與過去式', color: '#2563eb', from: 21 },
  { id: 'russian-stage-4', number: '04', icon: '💬', title: 'A2 進階橋梁', subtitle: '未來、第三格、第五格與動詞體', color: '#dc2626', from: 31 },
  { id: 'russian-stage-5', number: '05', icon: '🗺️', title: 'B1 獨立使用', subtitle: '複數變格、前綴運動動詞、條件與轉述', color: '#2563eb', from: 41 },
  { id: 'russian-stage-6', number: '06', icon: '🎙️', title: 'B2 流暢表達', subtitle: '形動詞、副動詞、論證與語氣詞', color: '#dc2626', from: 61 },
  { id: 'russian-stage-7', number: '07', icon: '📚', title: 'C1 高階精準', subtitle: '公文體、語序、語域與修辭', color: '#2563eb', from: 81 },
  { id: 'russian-stage-8', number: '08', icon: '🏆', title: 'C2 深度掌握', subtitle: '細讀、翻譯、演說與總整', color: '#dc2626', from: 93 }
];
const levels = [{ level: 'A1', from: 1 }, { level: 'A2', from: 21 }, { level: 'B1', from: 41 }, { level: 'B2', from: 61 }, { level: 'C1', from: 81 }, { level: 'C2', from: 93 }];
const GENDER = { '陽': 'm', '陰': 'f', '中': 'n' };

/** 教材以 U+0301 標重音；拼字、朗讀與比對都用沒有重音符號的寫法。 */
const unstressed = text => text.replaceAll('\u0301', '');
const LABEL = /^(?:(?:複|二|三|四|五|六|過去|命令|短尾|比較)\s+)?(?:(?:я|ты|он|она|оно|мы|вы|они)\s+)?/;
const list = text => text.split(' ');
const NOUN = list('й а я у ю ом ем ём ой ей ёй е и ы о ь ам ям ами ями ах ях ов ев ёв');
const ADJECTIVE = list('ый ий ой ая яя ое ее ые ие ого его ому ему ым им ом ем ую юю ых их ыми ими о е а ы и ей');
const VERB = list('ю у ешь ёшь ет ёт ем ём ете ёте ют ут ишь ит им ите ят ат л ла ло ли й йте и ь ьте');

/** 規則變化自動補上；子音交替、母音脫落等不規則字形由教材的「變化」欄提供。 */
function regularForms(term, pos) {
  if (term.includes(' ')) return [];
  if (GENDER[pos] || pos === '複') return NOUN.concat('').map(end => term.replace(/[аяоеёьйыи]$/, '') + end);
  if (pos === 'adj.') return ADJECTIVE.map(end => term.replace(/(?:ый|ий|ой)$/, '') + end);
  if (!pos.startsWith('v.')) return [];
  const tail = /ся$|сь$/.test(term);
  const base = term.replace(/с[яь]$/, '').replace(/т[ьи]$/, '');
  return [base, base.replace(/[аяеиоу]$/, ''), base.replace(/ова$/, 'у').replace(/ева$/, 'ю')]
    .flatMap(stem => VERB.map(end => stem + end)).flatMap(form => tail ? [`${form}ся`, `${form}сь`] : [form]);
}

/** 由教材列出的「я」變化形推出其餘人稱，例如 живу → живёте。 */
function presentForms(first, pos) {
  const [, stem, tail] = /^(.+)[ую](сь)?$/.exec((pos.startsWith('v.') && first) || '') || [];
  return stem ? VERB.flatMap(end => (tail ? [`${stem}${end}ся`, `${stem}${end}сь`] : [stem + end])) : [];
}

function describeWord(word) {
  const term = unstressed(word.term);
  const listed = unstressed(word.forms).split('·').map(form => form.trim().replace(LABEL, '')).filter(form => /^[\p{Script=Cyrillic} -]+$/u.test(form));
  return { term, display: word.term, gender: GENDER[word.pos] || '', bare: term, inflected: [...new Set([...listed, ...regularForms(term, word.pos), ...presentForms(listed[0], word.pos)])] };
}

export const russianCourse = assembleCourse({
  parts: [part001, part011, part021, part031, part041, part051, part061, part071, part081, part093], levels, stages, prefix: 'ru', describeWord,
  slug: 'russian', name: '俄語', nativeName: 'Русский', flag: '🇷🇺', logo: 'РУ', accent: '#2563eb', secondary: '#dc2626',
  font: 'Arial', // Inter 會把 я́ 的重音符號排到字母右邊
  tagline: 'Слушать · Говорить · Читать · Писать', speech: { engine: 'espeak', voice: 'ru', lang: 'ru-RU', primeText: 'готово' },
  letters: [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'], genders: [{ id: 'm', label: 'мой' }, { id: 'f', label: 'моя' }, { id: 'n', label: 'моё' }], genderHint: '選出能搭配的「我的」',
  learnerProfile: null
});
