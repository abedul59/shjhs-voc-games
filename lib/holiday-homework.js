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

export function averageHolidayAllocation(lessonKeys, counts, pools = null) {
  if (!lessonKeys.length) return {};
  const allocation = Object.fromEntries(lessonKeys.map(key => [key, { writing: 0, vocabulary: 0, grammar: 0 }]));
  const wordCapacity = Object.fromEntries(lessonKeys.map(key => [key, pools ? pools.words.filter(row => holidayLessonKey(row) === key).length : Infinity]));
  const grammarCapacity = Object.fromEntries(lessonKeys.map(key => [key, pools ? pools.grammar.filter(row => holidayLessonKey(row) === key).length : Infinity]));
  for (const type of ['writing', 'vocabulary', 'grammar']) {
    const capacity = type === 'grammar' ? grammarCapacity : wordCapacity;
    for (let index = 0; index < Number(counts[type]); index++) {
      const available = lessonKeys.filter(key => capacity[key] > 0);
      if (!available.length) break;
      const key = available.reduce((best, candidate) => allocation[candidate][type] < allocation[best][type] ? candidate : best, available[0]);
      allocation[key][type]++;
      capacity[key]--;
    }
  }
  return allocation;
}

export function generateHolidayHomework(pools, counts, random = Math.random, allocation = null) {
  const amounts = ['writing', 'vocabulary', 'grammar'].map(key => Number(counts[key]));
  if (amounts.some(value => !Number.isInteger(value) || value < 0 || value > 200) || amounts.every(value => value === 0)) {
    throw new Error('每種題型請填 0～200 題，總題數至少 1 題。');
  }
  const [writingCount, vocabularyCount, grammarCount] = amounts;
  const words = shuffle(pools.words || [], random);
  if (words.length < writingCount + vocabularyCount) throw new Error(`選定範圍只有 ${words.length} 個不重複單字，單字填寫與字彙選擇共需 ${writingCount + vocabularyCount} 個。`);
  if (vocabularyCount && words.length < 4) throw new Error('字彙選擇需要至少 4 個不同單字才能產生選項。');
  if ((pools.grammar || []).length < grammarCount) throw new Error(`選定範圍只有 ${pools.grammar?.length || 0} 題可用文法題，需要 ${grammarCount} 題。`);
  const selectByAllocation = (items, type, count) => {
    if (!allocation) return shuffle(items, random).slice(0, count);
    const requested = Object.entries(allocation).map(([lesson, quotas]) => [lesson, Number(quotas[type])]);
    if (requested.some(([, value]) => !Number.isInteger(value) || value < 0) || requested.reduce((sum, [, value]) => sum + value, 0) !== count) {
      throw new Error(`${type === 'writing' ? '單字填寫' : type === 'vocabulary' ? '字彙選擇' : '文法選擇'}的各課題數與總題數不一致。`);
    }
    return requested.flatMap(([lesson, value]) => {
      const available = shuffle(items.filter(item => holidayLessonKey(item) === lesson), random);
      if (available.length < value) throw new Error(`${lesson.replace('|', ' ')}的${type === 'writing' ? '單字填寫' : type === 'vocabulary' ? '字彙選擇' : '文法選擇'}只有 ${available.length} 題，設定了 ${value} 題。`);
      return available.slice(0, value);
    });
  };
  const writingRows = selectByAllocation(words, 'writing', writingCount);
  const writingIds = new Set(writingRows.map(row => row.id));
  const vocabularyRows = selectByAllocation(words.filter(row => !writingIds.has(row.id)), 'vocabulary', vocabularyCount);
  const grammarRows = selectByAllocation(pools.grammar || [], 'grammar', grammarCount);
  const writing = writingRows.map((row, index) => ({
    id: `w-${row.id ?? index}`, type: 'writing', prompt: clean(row.zh_tw), answer: clean(row.en_us), lesson: holidayLessonKey(row)
  }));
  const vocabulary = vocabularyRows.map((row, index) => {
    const answer = clean(row.en_us);
    const distractors = words.filter(candidate => wordKey(candidate.en_us) !== wordKey(answer));
    const options = shuffle([answer, ...shuffle(distractors, random).slice(0, 3).map(item => clean(item.en_us))], random);
    return { id: `v-${row.id ?? index}`, type: 'vocabulary', prompt: blankExample(row.example_en, answer) || `「${clean(row.zh_tw)}」的英文是？`,
      options, answerIndex: options.indexOf(answer), lesson: holidayLessonKey(row) };
  });
  const grammar = grammarRows.map((row, index) => {
    const original = [row.option_1, row.option_2, row.option_3, row.option_4].map(clean);
    const order = shuffle([0, 1, 2, 3], random);
    const options = order.map(optionIndex => original[optionIndex]);
    return { id: `g-${row.id ?? index}`, type: 'grammar', prompt: clean(row.question_text), options,
      answerIndex: order.indexOf(Number(row.answer) - 1), lesson: holidayLessonKey(row) };
  });
  return { writing, vocabulary, grammar };
}

export function holidayItems(sections) {
  const result = [];
  const numerals = ['一', '二', '三'];
  let sectionNumber = 0;
  for (const [name, items] of [
    ['單字填寫', sections.writing || []],
    ['字彙選擇', sections.vocabulary || []],
    ['文法選擇', sections.grammar || []]
  ]) {
    if (!items.length) continue;
    const label = `${numerals[sectionNumber++] ?? sectionNumber}、${name}`;
    items.forEach((item, index) => result.push({ ...item, number: result.length + 1, sectionLabel: index === 0 ? label : '' }));
  }
  return result;
}

export function holidayAnswerGroups(items, groupSize = 5) {
  const size = groupSize === 10 ? 10 : 5;
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}
