/**
 * 外語教材的純文字格式。每課以 `=== 課號 | 標題 | 副標題` 開始，之後用 @ 標記分段：
 *   @goal  每行一個目標
 *   @g 標題        文法說明；`> 外語 | 中文` 是可朗讀的例句
 *   @t 標題        表格；第一行是欄名，欄位以 | 分隔
 *   @x             常見錯誤：錯誤 | 正確 | 原因
 *   @v             詞彙：詞條 | 中文 | 詞性 | 變化或提示 | 例句 | 例句中文
 *   @d 情境        對話：說話者 | 外語 | 中文
 *   @r 標題        短文：外語 | 中文（每行一句）
 *   @q             練習，見 EXERCISES
 *   @w 任務 | 參考寫法（可續行）
 */
const cells = line => line.split('|').map(cell => cell.trim());

const hash = text => [...text].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7);

/** 依固定種子洗牌：答案位置分散，但每次載入都相同。 */
export function seededShuffle(list, seed) {
  const result = [...list];
  let state = hash(seed) || 1;
  for (let index = result.length - 1; index > 0; index--) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
    const target = state % (index + 1);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function choiceExercise(id, question, answer, wrong, explanation) {
  const choices = seededShuffle([answer, ...wrong], `${id}:${question}`);
  return { id, type: 'choice', question, choices, answer: choices.indexOf(answer), explanation };
}

const EXERCISES = {
  // c | 題目 | 正解 | 誘答 | 誘答 | 誘答 | 說明
  c: (id, [question, answer, ...rest]) => choiceExercise(id, question, answer, rest.slice(0, -1), rest.at(-1)),
  // f | 含 ___ 的句子 | 答案（可用 / 分隔） | 中文 | 說明
  f: (id, [question, answer, zh, explanation]) => ({ id, type: 'fill', question, accept: cells(answer.replaceAll(' / ', '|')), zh, explanation }),
  // o | 完整句子（語序可變時用 / 分隔） | 中文 | 說明（可省略）
  o: (id, [answers, zh, explanation = '']) => {
    const accept = cells(answers.replaceAll(' / ', '|'));
    const answer = accept[0];
    const tokens = answer.replace(/[.,;:!?¡¿"«»“”]/g, '').trim().split(/\s+/);
    let shuffled = seededShuffle(tokens, id + answer);
    if (shuffled.join(' ') === tokens.join(' ')) shuffled = [...tokens].reverse();
    return { id, type: 'order', question: zh, tokens: shuffled, accept, explanation };
  },
  // t | 中文 | 外語答案（可用 / 分隔） | 說明
  t: (id, [question, answer, explanation]) => ({ id, type: 'translate', question, accept: cells(answer.replaceAll(' / ', '|')), explanation }),
  // l | 外語句子 | 中文
  l: (id, [answer, zh]) => ({ id, type: 'dictation', question: '聽句子，把聽到的內容寫下來。', accept: [answer], zh, explanation: zh })
};

const need = (ok, message) => { if (!ok) throw new Error(message); };

function parseLesson(block) {
  const [head, ...lines] = block.trim().split('\n');
  const [order, title, subtitle] = cells(head);
  const where = `第 ${order} 課`;
  const lesson = { order: Number(order), title, subtitle, objectives: [], grammar: [], traps: [], vocabulary: [], dialogue: null, reading: null, exercises: [], practice: null };
  let section = '';
  let target = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    if (line.startsWith('@')) {
      const space = line.indexOf(' ');
      section = space < 0 ? line.slice(1) : line.slice(1, space);
      const label = space < 0 ? '' : line.slice(space + 1).trim();
      if (section === 'g') lesson.grammar.push(target = { type: 'text', title: label, lines: [] });
      else if (section === 't') lesson.grammar.push(target = { type: 'table', title: label, head: null, rows: [] });
      else if (section === 'd') lesson.dialogue = { title: label, lines: [] };
      else if (section === 'r') lesson.reading = { title: label, lines: [] };
      else if (section === 'w') { const [prompt, model] = cells(label); lesson.practice = { prompt, model, required: [] }; }
      else need(['goal', 'x', 'v', 'q'].includes(section), `${where}：未知標記 @${section}`);
      continue;
    }
    if (section === 'goal') lesson.objectives.push(line.trim());
    else if (section === 'g') {
      if (line.startsWith('>')) { const [text, zh] = cells(line.slice(1)); need(zh, `${where}：例句缺中文 ${line}`); target.lines.push({ text, zh }); }
      else target.lines.push({ body: line.trim() });
    } else if (section === 't') {
      const row = cells(line);
      if (!target.head) target.head = row;
      else { need(row.length === target.head.length, `${where}：表格欄數不符 ${line}`); target.rows.push(row); }
    } else if (section === 'x') {
      const row = cells(line); need(row.length === 3, `${where}：常見錯誤欄數不符 ${line}`);
      lesson.traps.push({ wrong: row[0], right: row[1], why: row[2] });
    } else if (section === 'v') {
      const row = cells(line); need(row.length === 6, `${where}：詞彙欄數不符 ${line}`);
      const [term, zh, pos, forms, ex, exZh] = row;
      lesson.vocabulary.push({ term, zh, pos, forms, ex, exZh });
    } else if (section === 'd') {
      const row = cells(line); need(row.length === 3, `${where}：對話欄數不符 ${line}`);
      lesson.dialogue.lines.push({ who: row[0], text: row[1], zh: row[2] });
    } else if (section === 'r') {
      const row = cells(line); need(row.length === 2, `${where}：短文欄數不符 ${line}`);
      lesson.reading.lines.push({ text: row[0], zh: row[1] });
    } else if (section === 'q') {
      const [type, ...rest] = cells(line);
      need(EXERCISES[type], `${where}：未知題型 ${line}`);
      lesson.exercises.push(EXERCISES[type](`${order}-${lesson.exercises.length + 1}`, rest));
    } else if (section === 'w') {
      lesson.practice.model += `\n${line.trim()}`; // 參考寫法可以有多行
    }
  }
  return lesson;
}

export function parseLessons(text) {
  return text.split(/^=== /m).slice(1).map(parseLesson);
}
