export const guirenListeningSections = [
  { id: 'words', title: '一、選出聽到的單字或句子', count: 5 },
  { id: 'image', title: '二、辨識句意', count: 10 },
  { id: 'basic', title: '三、基本問答', count: 10 },
  { id: 'comprehension', title: '四、言談理解', count: 10 }
];

export const guirenExamTitle = (data, suffix) => {
  const { schoolName, schoolYear, semester, grade, examNumber } = data.metadata;
  const year = { 7: '一', 8: '二', 9: '三' }[grade] || grade;
  return `${schoolName}${schoolYear}學年度第${semester}學期第${examNumber}次段考${year}年級英語科 ${data.part === 'listening' ? '英聽' : '閱讀書寫'} ${suffix}`;
};

export const guirenListeningPages = (listening, answerMode) => guirenListeningSections.flatMap(section => {
  const items = listening[section.id] || [];
  const size = answerMode || section.id === 'image' ? 5 : 10;
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => ({
    ...section, continued: index > 0, items: items.slice(index * size, (index + 1) * size)
  }));
});
