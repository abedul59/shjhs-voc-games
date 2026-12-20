const numerals = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];

export const sectionOrdinal = index => numerals[index] || String(index + 1);
export const stripSectionOrdinal = title => String(title || '').replace(/^(?:[一二三四五六七八九十]+|\d+)[、.．]\s*/, '').replace(/^非選擇題[：:]\s*/, '');
export const groupTitle = (group, index, groups = [], offset = 4) => {
  const base = stripSectionOrdinal(group.title).replace(/[（(]\s*匯入\s*\d+\s*[）)]/g, '').replace(/[（(]\s*題組\s*\d+\s*[）)]/g, '').replace(/[（(]\s*新增題組\s*[）)]/g, '').trim() || (group.type === 'cloze' ? '克漏字選擇' : '閱讀測驗');
  const number = groups.slice(0, index).filter(item => item.type === group.type).length + 1;
  if (number > 1) return `題組 ${number}`;
  const precedingTypes = new Set(groups.slice(0, index).map(item => item.type));
  return `${sectionOrdinal(offset + precedingTypes.size - Number(precedingTypes.has(group.type)))}、${base}（題組 ${number}）`;
};
export const orderExamGroups = groups => [...groups].sort((left, right) => (left.type === 'cloze' ? 0 : 1) - (right.type === 'cloze' ? 0 : 1));
export const writtenTitle = (title, groups, index, offset = 4) => `${sectionOrdinal(offset + (Array.isArray(groups) ? new Set(groups.map(group => group.type)).size : groups) + index)}、${stripSectionOrdinal(title)}`;

export const scoreSlots = (groups, nonChoice) => [
  'image', 'basic', 'comprehension', 'grammar',
  ...groups.map((_, index) => `group:${index}`),
  'vocabulary', ...nonChoice.sections.map((_, index) => `written:${index}`)
];
