export const guirenListeningSections = [
  { id: 'words', title: '一、選出聽到的單字', count: 5, points: 10 },
  { id: 'image', title: '二、辨識句意', instructions: '根據聽到的內容，選出符合描述的圖片或符合圖片的描述。', count: 10, points: 30 },
  { id: 'basic', title: '三、基本問答', instructions: '根據聽到的內容，選出一個最適合的回應或問句。', count: 10, points: 30 },
  { id: 'comprehension', title: '四、言談理解', instructions: '根據聽到的內容，選出一個最適合的答案。', count: 10, points: 30 }
];

export const guirenExamTitle = (data, suffix) => {
  const { schoolName, schoolYear, semester, grade, examNumber } = data.metadata;
  const year = { 7: '一', 8: '二', 9: '三' }[grade] || grade;
  return `${schoolName}${schoolYear}學年度第${semester}學期第${examNumber}次段考${year}年級英語科 ${data.part === 'listening' ? '英聽' : '閱讀書寫'} ${suffix}`;
};

export const guirenListeningHeading = (section, count, points, answerMode = false) => {
  const instruction = section.instructions ? `：${section.instructions}` : '。';
  if (answerMode) return section.title + instruction;
  const even = count && Math.round(points * 100) % count === 0;
  return `${section.title}${instruction}${even ? `每題 ${points / count} 分，` : ''}共 ${points} 分`;
};

export const guirenListeningAnswer = question => {
  const choice = question.choices?.[question.answer];
  if (question.answer < 0 || question.answer > 2 || choice == null) return '未設定';
  const text = typeof choice === 'string' ? choice.trim() : choice.text?.trim();
  return `(${'ABC'[question.answer]})${text ? ` ${text}` : ''}`;
};

const lines = (value, width) => String(value || '').split('\n')
  .reduce((count, line) => count + Math.max(1, Math.ceil(line.length / width)), 0);

export function guirenListeningPages(listening, answerMode) {
  const pages = [[]];
  let used = 5;
  let segment;
  for (const section of guirenListeningSections) {
    const items = listening[section.id] || [];
    let started = false;
    segment = null;
    for (const item of items) {
      const itemSize = answerMode
        ? 2 + (item.script ? lines(item.script, 90) : 0) + (item.explanation ? lines(item.explanation, 42) : 0)
        : section.id === 'image' ? 8 + lines(item.stem, 70)
          : section.id === 'words' ? 2 + lines(item.stem, 70)
            : 2 + lines(item.stem, 70) + item.choices.reduce((sum, choice) => sum + lines(choice, 78), 0);
      if (used + itemSize + (segment ? 0 : 3) > 48 && pages.at(-1).length) {
        pages.push([]);
        used = 0;
        segment = null;
      }
      if (!segment) {
        segment = { ...section, continued: started, total: items.length, items: [] };
        pages.at(-1).push(segment);
        started = true;
        used += 3;
      }
      segment.items.push(item);
      used += itemSize;
    }
  }
  return pages;
}
