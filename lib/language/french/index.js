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
  { id: 'french-stage-1', number: '01', icon: '🌱', title: 'A1 生存入門', subtitle: '拼讀、鼻母音、問候與自我介紹', color: '#2563eb', from: 1 },
  { id: 'french-stage-2', number: '02', icon: '🏠', title: 'A1 核心生活', subtitle: '現在式、否定、提問、家庭與時間', color: '#be123c', from: 11 },
  { id: 'french-stage-3', number: '03', icon: '🧭', title: 'A2 日常溝通', subtitle: '飲食、購物、問路與交通', color: '#2563eb', from: 21 },
  { id: 'french-stage-4', number: '04', icon: '💬', title: 'A2 進階橋梁', subtitle: '反身動詞、複合過去式與代名詞', color: '#be123c', from: 31 },
  { id: 'french-stage-5', number: '05', icon: '🗺️', title: 'B1 獨立使用', subtitle: '過去敘事、未來、條件與虛擬式', color: '#2563eb', from: 41 },
  { id: 'french-stage-6', number: '06', icon: '🎙️', title: 'B2 流暢表達', subtitle: '論證、新聞、職場與社會議題', color: '#be123c', from: 61 },
  { id: 'french-stage-7', number: '07', icon: '📚', title: 'C1 高階精準', subtitle: '語域、修辭、文學與學術寫作', color: '#2563eb', from: 81 },
  { id: 'french-stage-8', number: '08', icon: '🏆', title: 'C2 深度掌握', subtitle: '文本分析、翻譯、演說與總整', color: '#be123c', from: 93 }
];
const levels = [{ level: 'A1', from: 1 }, { level: 'A2', from: 21 }, { level: 'B1', from: 41 }, { level: 'B2', from: 61 }, { level: 'C1', from: 81 }, { level: 'C2', from: 93 }];
const GENDER = { 'm.': 'm', 'f.': 'f' };

/** 「變化」欄以 · 分隔；去掉人稱代名詞與標示，留下例句中實際出現的字形。 */
const LABEL = /^(?:複數\s+)?(?:(?:f|m|pl|p\.p|imp|fut|subj|cond|imparf)\.\s+)?(?:(?:je|tu|il|elle|on|nous|vous|ils|elles|ça)\s+|j')?(?:(?:me|te|se|nous|vous)\s+|[mts]')?/;
function describeWord(word) {
  const inflected = word.forms.split('·').map(form => form.trim().replace(LABEL, '')).filter(form => form && /^[\p{Script=Latin}' -]+$/u.test(form));
  if (/^[a-zà-ÿœ'-]+$/.test(word.term)) inflected.push(`${word.term}s`); // 例句用複數時也能挖空
  return { gender: GENDER[word.pos] || '', bare: word.term, inflected };
}

/** 法文的 ? ! : ; 與引號內側要空一格；改用不斷行的窄空格，避免標點掉到下一行開頭。 */
const typeset = text => text.replace(/ ([?!:;»])/g, '\u202f$1').replace(/« /g, '«\u202f');

export const frenchCourse = assembleCourse({
  parts: [part001, part011, part021, part031, part041, part051, part061, part071, part081, part093].map(typeset), levels, stages, prefix: 'fr', describeWord,
  slug: 'french', name: '法語', nativeName: 'Français', flag: '🇫🇷', logo: 'FR', accent: '#2563eb', secondary: '#be123c',
  tagline: 'Écouter · Parler · Lire · Écrire', speech: { engine: 'embedded', voice: 'fr', lang: 'fr-FR' },
  letters: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'ù', 'û', 'œ'], genders: [{ id: 'm', label: 'un' }, { id: 'f', label: 'une' }],
  learnerProfile: null
});
