import { privateLanguageFoundationLessons, taiwaneseLearnerProfile } from '../../language-foundations.js';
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
import part091 from './lessons-091.js';
const stages = [
  { id: 'korean-stage-1', number: '01', icon: '🌱', title: 'A1 生存入門', subtitle: '韓文字母、收音、音變、問候與數字', color: '#2563eb', from: 1 },
  { id: 'korean-stage-2', number: '02', icon: '🏠', title: 'A1 核心生活', subtitle: '助詞、存在、現在式、時間與地點', color: '#be123c', from: 11 },
  { id: 'korean-stage-3', number: '03', icon: '🧭', title: 'A2 日常溝通', subtitle: '敬語、不規則變化、過去式、點餐與購物', color: '#0f766e', from: 21 },
  { id: 'korean-stage-4', number: '04', icon: '💬', title: 'A2 進階橋梁', subtitle: '交通、旅行、健康、能力、請求與比較', color: '#7c3aed', from: 31 },
  { id: 'korean-stage-5', number: '05', icon: '🗺️', title: 'B1 獨立使用', subtitle: '經驗、原因、冠形子句、被動與轉述', color: '#c2410c', from: 41 },
  { id: 'korean-stage-6', number: '06', icon: '🎙️', title: 'B2 流暢表達', subtitle: '推測、職場、新聞、議論與敬語體系', color: '#b91c1c', from: 61 },
  { id: 'korean-stage-7', number: '07', icon: '📚', title: 'C1 高階精準', subtitle: '近義、修辭、辯論、翻譯與弦外之音', color: '#4338ca', from: 81 },
  { id: 'korean-stage-8', number: '08', icon: '🏆', title: 'C2 深度掌握', subtitle: '編輯、協商、研究發表、檢定與總整', color: '#0f172a', from: 93 }
];
const levels = [{ level: 'A1', from: 1 }, { level: 'A2', from: 21 }, { level: 'B1', from: 41 }, { level: 'B2', from: 61 }, { level: 'C1', from: 81 }, { level: 'C2', from: 93 }];

// 「하다」類規則一致，常見變化不必逐字列出。
const HA_ENDINGS = ['해요', '했어요', '합니다', '했습니다', '하고', '하지', '하기', '하는', '한', '할', '하면', '하세요', '하게', '해서', '했다', '한다', '해야', '해', '하며', '하여', '하였다', '할게요', '하겠습니다'];
const haForms = term => term.endsWith('하다') ? HA_ENDINGS.map(ending => term.slice(0, -2) + ending) : [];

export const koreanCourse = assembleCourse({
  parts: [part001, part011, part021, part031, part041, part051, part061, part071, part081, part091], levels, stages, foundation: privateLanguageFoundationLessons.korean, prefix: 'ko',
  // 動詞與形容詞的變化形列在「變化或提示」欄，以 · 分隔，例句挖空時使用。
  describeWord: word => ({ inflected: [...word.forms.split('·').map(form => form.trim()).filter(Boolean), ...haForms(word.term)] }),
  slug: 'korean', name: '韓語', nativeName: '한국어', flag: '🇰🇷', logo: '한', accent: '#2563eb', secondary: '#e11d48', button: '#1d4ed8',
  tagline: '듣기 · 말하기 · 읽기 · 쓰기', speech: { engine: 'espeak', voice: 'ko', lang: 'ko-KR', primeText: '준비' },
  learnerProfile: taiwaneseLearnerProfile
});
