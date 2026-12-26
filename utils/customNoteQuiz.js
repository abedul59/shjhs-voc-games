export const QUIZ_LETTERS = ['a', 'b', 'c', 'd'];

const text = value => (value === null || value === undefined ? '' : String(value).trim());
const SOURCE_NAMES = {
  exam_year: '年份', question_text: '題目', answer: '正確答案',
  ...Object.fromEntries(QUIZ_LETTERS.flatMap(letter => {
    const upper = letter.toUpperCase();
    return [[`opt_${letter}`, `選項${upper}`], [`exp_${letter}_text`, `詳解${upper}文字`], [`exp_${letter}_url`, `詳解${upper}網址`]];
  }))
};

export const emptyQuizQuestion = () => Object.fromEntries(Object.keys(SOURCE_NAMES).map(key => [key, '']));

// 只接受單一答案；「送分」或複選無法自動批改，留空由使用者補上。
function singleAnswer(value) {
  const letters = text(value).toUpperCase().match(/[A-D]/g) || [];
  return letters.length === 1 ? letters[0] : '';
}

// 同時支援資料庫欄位名稱與題庫匯出的中文欄位名稱。
export function readQuizQuestions(value) {
  let list = value;
  if (typeof value === 'string') {
    try { list = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(list)) return [];
  return list.filter(item => item && typeof item === 'object').map(item => {
    const question = Object.fromEntries(Object.entries(SOURCE_NAMES).map(([key, name]) => [key, text(item[key] ?? item[name])]));
    return { ...question, answer: singleAnswer(question.answer) };
  }).filter(question => question.question_text);
}

// 題號會依所在講次重新編排，因此顯示時移除原本的題號。
export const questionStem = question => question.question_text.replace(/^\s*\d+\s*[.．、)）]\s*/, '');

const HEADING = /^#{1,3}[ \t]+/;
const QUESTION_HEADING = /^###[ \t]+(\d+\s*[.．、)）].*?)(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const OPTION = /^[（(]?([A-D])[)）.．、:：]\s*(.*)$/;
const ANSWER = /^(?:正確)?(?:答案|解答)\s*[:：]\s*(.*)$/;
const EXPLANATION = /^(?:解析|詳解)\s*[（(]?([A-D])?[）)]?\s*[:：]\s*(.*)$/;

function parseQuestionBlock(title, lines, toPlain) {
  const raw = { question_text: [title] };
  let field = 'question_text';
  const start = (key, value) => { field = key; raw[key] = [value]; };
  for (const line of lines) {
    const content = line.replace(/\*\*|__/g, '').replace(/^\s*[-*+]\s+/, '').trim();
    const option = OPTION.exec(content);
    const answer = ANSWER.exec(content);
    const explanation = EXPLANATION.exec(content);
    if (answer) start('answer', answer[1]);
    else if (explanation) start(explanation[1] ? `exp_${explanation[1].toLowerCase()}_text` : 'general', explanation[2]);
    else if (option && !raw[`opt_${option[1].toLowerCase()}`] && !field.startsWith('exp_') && field !== 'general') start(`opt_${option[1].toLowerCase()}`, option[2]);
    else raw[field].push(line.trim());
  }
  if (!raw.opt_a || !raw.opt_b) return null;
  const question = emptyQuizQuestion();
  const answer = singleAnswer((raw.answer || []).join(' '));
  if (raw.general) {
    const key = `exp_${(answer || 'A').toLowerCase()}_text`;
    raw[key] = [...(raw[key] || []), ...raw.general];
  }
  for (const key of Object.keys(question)) {
    const source = (raw[key] || []).join('\n').trim();
    if (key.startsWith('exp_') && key.endsWith('_text')) {
      const link = /\[[^\]\n]*\]\((https?:\/\/[^)\s]+)\)/.exec(source);
      if (link) question[key.replace('_text', '_url')] = link[1];
    }
    if (!key.endsWith('_url')) question[key] = source.split('\n').map(toPlain).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return { ...question, answer };
}

// 從一段 Markdown 取出「### 1.」題目；沒有選項的編號標題仍視為講義內容。
export function extractMarkdownQuiz(lines, toPlain) {
  const rest = [];
  const questions = [];
  let fence = false;
  const keep = line => {
    if (/^ {0,3}(?:```|~~~)/.test(line)) fence = !fence;
    // 題目抽走後，前後兩條分隔線只留一條。
    if (!fence && RULE.test(line) && RULE.test(rest.findLast(item => item.trim()) || '')) return;
    rest.push(line);
  };
  for (let index = 0; index < lines.length; index += 1) {
    const heading = !fence && QUESTION_HEADING.exec(lines[index]);
    if (!heading) { keep(lines[index]); continue; }
    let end = index + 1;
    while (end < lines.length && !HEADING.test(lines[end]) && !RULE.test(lines[end])) end += 1;
    const question = parseQuestionBlock(heading[1], lines.slice(index + 1, end), toPlain);
    if (!question) { keep(lines[index]); continue; }
    questions.push(question);
    index = end - 1;
  }
  if (questions.length) {
    // 移除題目抽走後只剩標題的「隨堂測驗」小節。
    const isBlank = line => !line.trim() || RULE.test(line);
    for (;;) {
      while (rest.length && isBlank(rest.at(-1))) rest.pop();
      if (!/^#{3,6}\s.*(?:測驗|題庫|練習題)/.test(rest.at(-1) || '')) break;
      rest.pop();
    }
  }
  return { rest, questions };
}

// 「第775條至第786條」展開為每一條；「799條之5」同時保留 799 作為較弱的線索。
function articles(value) {
  const found = [];
  const source = value.replace(/\s+/g, '');
  for (const match of source.matchAll(/(\d+)條?(?:之(\d+))?[至～~-]第?(\d+)條/g)) {
    const [from, to] = [Number(match[1]), Number(match[3])];
    for (let number = from; number <= to && to - from <= 100; number += 1) found.push(String(number));
  }
  for (const match of source.matchAll(/(\d+)條(?:之(\d+))?/g)) found.push(match[2] ? `${match[1]}-${match[2]}` : match[1]);
  return new Set(found);
}

const bigrams = value => new Set((value.match(/[\p{Script=Han}]{2,}/gu) || [])
  .flatMap(word => [...word].slice(1).map((char, index) => word[index] + char)));

function overlap(sourceArticles, lectureArticles) {
  let score = 0;
  for (const article of sourceArticles) {
    if (lectureArticles.has(article)) score += 3;
    else if ([...lectureArticles].some(item => item.split('-')[0] === article.split('-')[0])) score += 1;
  }
  return score;
}

/**
 * 將沒有標明講次的題目配對到講次，傳回每題的講次索引。
 * 依條號與標題關鍵字計分；線索不足（例如「承上題」）時跟著相鄰題目；完全沒有線索則依順序平均分配。
 */
export function matchQuestionsToLectures(questions, topics) {
  if (!topics.length) return [];
  const lectures = topics.map(topic => ({ articles: articles(topic), words: bigrams(topic) }));
  const unique = lectures.map(({ words }, index) => [...words]
    .filter(word => lectures.every((lecture, other) => other === index || !lecture.words.has(word))));
  const scores = questions.map(question => {
    const label = articles(question.exam_year);
    const stem = articles(question.question_text);
    const details = articles(QUIZ_LETTERS.map(letter => `${question[`opt_${letter}`]} ${question[`exp_${letter}_text`]}`).join(' '));
    const words = `${question.exam_year} ${question.question_text}`;
    return lectures.map((lecture, index) => overlap(label, lecture.articles) * 5
      + overlap(stem, lecture.articles) + overlap(details, lecture.articles) * 0.3
      + Math.min(2, unique[index].filter(word => words.includes(word)).length * 0.25));
  });
  if (!scores.flat().some(Boolean)) {
    const size = Math.ceil(questions.length / topics.length);
    return questions.map((_, index) => Math.floor(index / size));
  }
  // 動態規劃：總分最高，但每次換講次要付出代價，讓連續的題目傾向留在同一講。
  const switchCost = 2;
  const paths = [];
  let totals = topics.map(() => 0);
  for (const row of scores) {
    const best = totals.indexOf(Math.max(...totals));
    paths.push(totals.map((total, index) => (total > totals[best] - switchCost ? index : best)));
    totals = totals.map((total, index) => Math.max(total, totals[best] - switchCost) + row[index]);
  }
  const result = [];
  let current = totals.indexOf(Math.max(...totals));
  for (let index = questions.length - 1; index >= 0; index -= 1) {
    result[index] = current;
    current = paths[index][current];
  }
  return result;
}
