import { parseLessons } from './parse.js';

/** 把教材文字組成頁面使用的課程。levels、stages 都依起始課號由小到大排列。 */
export function assembleCourse({ parts, levels, stages, foundation = {}, prefix, describeWord, ...config }) {
  const at = (list, order) => list.findLast(item => order >= item.from);
  const lessons = parts.flatMap(parseLessons).map(lesson => {
    const { level } = at(levels, lesson.order);
    return {
      ...lesson, level, id: `lesson-${String(lesson.order).padStart(3, '0')}`, subtitle: `${level} · ${lesson.subtitle}`,
      stage: at(stages, lesson.order).id, duration: lesson.order % 10 === 0 ? 75 : 50, sections: foundation[lesson.order]?.sections || [],
      vocabulary: lesson.vocabulary.map((word, index) => ({ ...word, id: `${prefix}-${lesson.order}-${index + 1}`, level, lesson: lesson.order, theme: lesson.title, ...describeWord?.(word) }))
    };
  });
  return {
    ...config, complete: true, stages, lessons, vocabulary: lessons.flatMap(lesson => lesson.vocabulary), base: `/admin/law-exam/${config.slug}`,
    storageKey: `private-${config.slug}-academy-v1`, ownerKey: `private-${config.slug}-owner`,
    createDefault: () => ({ lessons: {}, words: {}, games: { played: 0, correct: 0, best: 0, history: [] }, lastLesson: 'lesson-001', startedAt: new Date().toISOString() })
  };
}
