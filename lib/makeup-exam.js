export const MAKEUP_QUESTION_COUNT = 20;
export const lessonKey = item => `${item.version}|${item.volume}|${item.unit}`;

const normalized = value => String(value || '').trim().toLocaleLowerCase('en').replace(/’/g, "'");
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const shuffle = (items, random) => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
};

export function blankExample(example, word) {
  const source = String(example || '').trim();
  const answer = String(word || '').trim();
  if (!source || !answer) return '';
  const escaped = escapeRegExp(answer.replace(/’/g, "'")).replace(/\s+/g, '\\s+').replace(/'/g, "['’]");
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');
  if (!pattern.test(source)) return '';
  return source.replace(pattern, '________');
}

export function eligibleMakeupWords(rows) {
  const seen = new Set();
  return (rows || []).flatMap(item => {
    const word = String(item.en_us || '').trim();
    const sentence = String(item.example_en || '').trim();
    const prompt = blankExample(sentence, word);
    const key = normalized(word);
    if (!key || !prompt || seen.has(key) || !item.version || !item.unit) return [];
    seen.add(key);
    return [{ id: item.id, word, meaning: String(item.zh_tw || '').trim(), sentence, prompt, lesson: lessonKey(item) }];
  });
}

export function averageMakeupCounts(lessonKeys, count = MAKEUP_QUESTION_COUNT) {
  const base = Math.floor(count / lessonKeys.length);
  const remainder = count % lessonKeys.length;
  return Object.fromEntries(lessonKeys.map((key, index) => [key, base + Number(index < remainder)]));
}

export function generateMakeupExam(rows, lessonKeys, random = Math.random) {
  if (!lessonKeys.length) throw new Error('請先選擇課次。');
  if (lessonKeys.length > MAKEUP_QUESTION_COUNT) throw new Error('最多選擇 20 課，才能每課至少分配 1 題。');
  const eligible = eligibleMakeupWords((rows || []).filter(item => lessonKeys.includes(lessonKey(item))));
  const counts = averageMakeupCounts(lessonKeys);
  const selected = [];
  const usedWords = new Set();
  const usedSentences = new Set();
  for (const key of lessonKeys) {
    const candidates = shuffle(eligible.filter(item => item.lesson === key), random).filter(item =>
      !usedWords.has(normalized(item.word)) && !usedSentences.has(normalized(item.sentence))
    );
    if (candidates.length < counts[key]) {
      throw new Error(`${key.replaceAll('|', ' ')}需要 ${counts[key]} 題，但只有 ${candidates.length} 個不重複且含目標單字的英文例句。請補充例句或改選課次。`);
    }
    for (const item of candidates.slice(0, counts[key])) {
      selected.push(item);
      usedWords.add(normalized(item.word));
      usedSentences.add(normalized(item.sentence));
    }
  }
  const questions = shuffle(selected, random).map((item, index) => {
    const distractors = shuffle(eligible.filter(candidate =>
      normalized(candidate.word) !== normalized(item.word)
      && (!candidate.meaning || !item.meaning || normalized(candidate.meaning) !== normalized(item.meaning))
      && !blankExample(item.prompt, candidate.word)
    ), random);
    const distinct = [];
    const seen = new Set([normalized(item.word)]);
    for (const candidate of distractors) {
      const key = normalized(candidate.word);
      if (seen.has(key)) continue;
      seen.add(key);
      distinct.push(candidate.word);
      if (distinct.length === 3) break;
    }
    if (distinct.length < 3) throw new Error('可用的干擾選項不足 3 個，請多選幾課或補充單字庫。');
    const options = shuffle([item.word, ...distinct], random);
    return { id: String(item.id ?? index), lesson: item.lesson, word: item.word, sentence: item.sentence,
      prompt: item.prompt, options, answerIndex: options.indexOf(item.word) };
  });
  return questions;
}

export function makeQuestionBankOrder(questions, random = Math.random) {
  const order = questions.map(question => {
    const optionOrder = shuffle([0, 1, 2, 3], random);
    if (optionOrder.every((value, index) => value === index)) optionOrder.push(optionOrder.shift());
    return { id: question.id, optionOrder };
  });
  const shuffled = shuffle(order, random);
  if (shuffled.length > 1 && shuffled.every((item, index) => item.id === order[index].id)) shuffled.push(shuffled.shift());
  return shuffled;
}

export function bankQuestions(questions, order) {
  const byId = new Map(questions.map(question => [question.id, question]));
  return order.flatMap(({ id, optionOrder }) => {
    const question = byId.get(id);
    if (!question) return [];
    return [{ ...question, options: optionOrder.map(index => question.options[index]),
      answerIndex: optionOrder.indexOf(Number(question.answerIndex)) }];
  });
}
