/** 間隔複習：單字與課程共用，答對就拉長間隔，答錯立刻回到待複習。 */
const DAY = 86400000;
export const WORD_INTERVALS = [0, 1, 3, 7, 14, 30, 60];
export const LESSON_INTERVALS = [1, 3, 7, 16, 35, 70];

const at = (now, days) => new Date(now + days * DAY).toISOString();

/** words 以目標語詞條為鍵：{ b: 階段, d: 下次複習, r: 答對, w: 答錯, m: 是否在錯題本 } */
export function recordWord(words, term, correct, now = Date.now()) {
  const old = words[term] || { b: 0, r: 0, w: 0 };
  // 同一天重複答對不再拉長間隔，避免一次練習就跳到一個月後。
  const early = old.d && Date.parse(old.d) > now;
  const box = correct ? (early ? old.b : Math.min(WORD_INTERVALS.length - 1, old.b + 1)) : 0;
  words[term] = {
    b: box,
    d: correct && early ? old.d : at(now, WORD_INTERVALS[box]),
    r: old.r + (correct ? 1 : 0),
    w: old.w + (correct ? 0 : 1),
    m: correct ? Boolean(old.m) && box < 2 : true
  };
  return words[term];
}

export const isMistake = (words, term) => Boolean(words?.[term]?.m);
export const isDue = (words, term, now = Date.now()) => Boolean(words?.[term]) && Date.parse(words[term].d) <= now;

/** 標記已掌握（或完成一次複習）後安排下一次；標記待複習則立即到期。 */
export function scheduleLesson(entry = {}, status, now = Date.now()) {
  if (status === 'completed') {
    const stage = entry.reviewStage === undefined ? 0 : Math.min(LESSON_INTERVALS.length - 1, entry.reviewStage + 1);
    return { ...entry, status, reviewStage: stage, reviewAt: at(now, LESSON_INTERVALS[stage]) };
  }
  if (status === 'review') return { ...entry, status, reviewStage: -1, reviewAt: at(now, 0) };
  return { ...entry, status };
}

export const isLessonDue = (entry, now = Date.now()) => Boolean(entry) && (
  entry.reviewAt ? Date.parse(entry.reviewAt) <= now : entry.status === 'review'
);
