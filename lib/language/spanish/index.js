import { spanishFoundationLessons, taiwaneseLearnerProfile } from '../../language-foundations.js';
import { parseLessons } from '../parse.js';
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
  { id: 'a1-start', number: '01', icon: '🌱', title: 'A1 生存入門', subtitle: '發音、問候、身分與基本需求', color: '#16a34a', from: 1 },
  { id: 'a1-core', number: '02', icon: '🏠', title: 'A1 核心生活', subtitle: '家庭、時間、飲食、城市與現在式', color: '#0284c7', from: 11 },
  { id: 'a2-daily', number: '03', icon: '🧭', title: 'A2 日常溝通', subtitle: '作息、飲食、購物與城市生活', color: '#7c3aed', from: 26 },
  { id: 'a2-bridge', number: '04', icon: '💬', title: 'A2 進階橋梁', subtitle: '過去式、命令式與故事敘述', color: '#c026d3', from: 41 },
  { id: 'b1-independent', number: '05', icon: '🗺️', title: 'B1 獨立使用', subtitle: '意見、條件、虛擬式與完整互動', color: '#ea580c', from: 51 },
  { id: 'b2-fluency', number: '06', icon: '🎙️', title: 'B2 流暢表達', subtitle: '辯論、新聞、職場、學術與語域', color: '#dc2626', from: 66 },
  { id: 'c1-advanced', number: '07', icon: '📚', title: 'C1 高階精準', subtitle: '修辭、文學、專業寫作與跨文化', color: '#4338ca', from: 81 },
  { id: 'c2-mastery', number: '08', icon: '🏆', title: 'C2 深度掌握', subtitle: '細微語意、即席表達、翻譯與總整', color: '#0f172a', from: 93 }
];
const LEVEL_STARTS = [['C2', 93], ['C1', 81], ['B2', 66], ['B1', 51], ['A2', 26], ['A1', 1]];
const levelFor = order => LEVEL_STARTS.find(([, from]) => order >= from)[0];
const GENDER = { 'm.': 'm', 'f.': 'f' };

const lessons = [part001, part011, part021, part031, part041, part051, part061, part071, part081, part091].flatMap(parseLessons).map(lesson => {
  const level = levelFor(lesson.order);
  return {
    ...lesson, level, id: `lesson-${String(lesson.order).padStart(3, '0')}`, subtitle: `${level} · ${lesson.subtitle}`,
    stage: stages.findLast(item => lesson.order >= item.from).id, duration: lesson.order % 10 === 0 ? 75 : 50,
    sections: spanishFoundationLessons[lesson.order]?.sections || [],
    vocabulary: lesson.vocabulary.map((word, index) => ({ ...word, id: `es-${lesson.order}-${index + 1}`, level, lesson: lesson.order, theme: lesson.title, gender: GENDER[word.pos] || '', bare: word.term }))
  };
});

export const spanishCourse = {
  slug: 'spanish', name: '西班牙語', nativeName: 'Español', flag: '🇪🇸', logo: 'ES', accent: '#fbbf24', secondary: '#9a3412', button: '#9a3412',
  tagline: 'Escucha · Habla · Lee · Escribe', speech: { engine: 'embedded', voice: 'es', lang: 'es-ES' }, complete: true,
  letters: ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'], genders: [{ id: 'm', label: 'el' }, { id: 'f', label: 'la' }],
  learnerProfile: taiwaneseLearnerProfile, base: '/admin/law-exam/spanish',
  storageKey: 'private-spanish-academy-v1', ownerKey: 'private-spanish-owner',
  stages, lessons, vocabulary: lessons.flatMap(lesson => lesson.vocabulary),
  createDefault: () => ({ lessons: {}, words: {}, games: { played: 0, correct: 0, best: 0, history: [] }, lastLesson: 'lesson-001', startedAt: new Date().toISOString() })
};
