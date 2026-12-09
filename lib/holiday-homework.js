import { blankExample } from './makeup-exam.js';
import { sharesGrammarBank } from './vocabulary-version-family.js';

export const holidayGradeBooks = { '7': ['B1', 'B2'], '8': ['B3', 'B4'], '9': ['B5', 'B6'] };
export const holidayLessonKey = row => `${row.volume}|${row.unit}`;
const clean = value => String(value || '').trim();
const wordKey = value => clean(value).toLocaleLowerCase('en');
const shuffle = (items, random) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export function holidayQuestionPools(vocabulary, grammar, version, grade, lessonKeys) {
  const books = new Set(holidayGradeBooks[String(grade)] || []);
  const lessons = new Set(lessonKeys);
  const words = new Map();
  for (const row of vocabulary || []) {
    if (row.version !== version || !books.has(row.volume) || !lessons.has(holidayLessonKey(row))) continue;
    const word = clean(row.en_us);
    if (!word || !clean(row.zh_tw) || words.has(wordKey(word))) continue;
    words.set(wordKey(word), row);
  }
  const grammarItems = new Map();
  for (const row of grammar || []) {
    if (!sharesGrammarBank(version, row.version) || !books.has(row.volume) || !lessons.has(holidayLessonKey(row))) continue;
    const options = [row.option_1, row.option_2, row.option_3, row.option_4].map(clean);
    const answerIndex = Number(row.answer) - 1;
    if (!clean(row.question_text) || options.some(option => !option) || answerIndex < 0 || answerIndex > 3) continue;
    const key = `${row.volume}|${row.unit}|${clean(row.question_text)}|${options.join('|')}`;
    if (!grammarItems.has(key)) grammarItems.set(key, row);
  }
  return { words: [...words.values()], grammar: [...grammarItems.values()] };
}

export function generateHolidayHomework(pools, counts, random = Math.random) {
  const amounts = ['writing', 'vocabulary', 'grammar'].map(key => Number(counts[key]));
  if (amounts.some(value => !Number.isInteger(value) || value < 0 || value > 200) || amounts.every(value => value === 0)) {
    throw new Error('每種題型請填 0～200 題，總題數至少 1 題。');
  }
  const [writingCount, vocabularyCount, grammarCount] = amounts;
  const words = shuffle(pools.words || [], random);
  if (words.length < writingCount + vocabularyCount) throw new Error(`選定範圍只有 ${words.length} 個不重複單字，單字填寫與字彙選擇共需 ${writingCount + vocabularyCount} 個。`);
  if (vocabularyCount && words.length < 4) throw new Error('字彙選擇需要至少 4 個不同單字才能產生選項。');
  if ((pools.grammar || []).length < grammarCount) throw new Error(`選定範圍只有 ${pools.grammar?.length || 0} 題可用文法題，需要 ${grammarCount} 題。`);
  const writing = words.slice(0, writingCount).map((row, index) => ({
    id: `w-${row.id ?? index}`, type: 'writing', prompt: clean(row.zh_tw), answer: clean(row.en_us), lesson: holidayLessonKey(row)
  }));
  const vocabulary = words.slice(writingCount, writingCount + vocabularyCount).map((row, index) => {
    const answer = clean(row.en_us);
    const distractors = words.filter(candidate => wordKey(candidate.en_us) !== wordKey(answer));
    const options = shuffle([answer, ...shuffle(distractors, random).slice(0, 3).map(item => clean(item.en_us))], random);
    return { id: `v-${row.id ?? index}`, type: 'vocabulary', prompt: blankExample(row.example_en, answer) || `「${clean(row.zh_tw)}」的英文是？`,
      options, answerIndex: options.indexOf(answer), lesson: holidayLessonKey(row) };
  });
  const grammar = shuffle(pools.grammar || [], random).slice(0, grammarCount).map((row, index) => {
    const original = [row.option_1, row.option_2, row.option_3, row.option_4].map(clean);
    const order = shuffle([0, 1, 2, 3], random);
    const options = order.map(optionIndex => original[optionIndex]);
    return { id: `g-${row.id ?? index}`, type: 'grammar', prompt: clean(row.question_text), options,
      answerIndex: order.indexOf(Number(row.answer) - 1), lesson: holidayLessonKey(row) };
  });
  return { writing, vocabulary, grammar };
}

export function holidayPages(sections) {
  const pages = [];
  let page = [];
  let weight = 0;
  for (const [type, label, items, itemWeight] of [
    ['writing', '一、單字填寫', sections.writing || [], 1],
    ['vocabulary', '二、字彙選擇', sections.vocabulary || [], 2.2],
    ['grammar', '三、文法選擇', sections.grammar || [], 2.4]
  ]) {
    for (const item of items) {
      if (weight + itemWeight > 19 && page.length) { pages.push(page); page = []; weight = 0; }
      page.push({ ...item, sectionLabel: page.some(entry => entry.type === type) ? '' : label });
      weight += itemWeight;
    }
  }
  if (page.length) pages.push(page);
  return pages;
}
