import Papa from 'papaparse';
import sanitizeHtml from 'sanitize-html';
import { decodeHTML } from 'entities';
import { Marked } from 'marked';
import { extractMarkdownQuiz, matchQuestionsToLectures, readQuizQuestions } from './customNoteQuiz.js';
import { looksLikeMarkdown, plainLawNoteHtml, sanitizeLawNote } from './lawNotes.js';

export const CUSTOM_NOTE_LINKS = [
  { key: 'class_video_link', icon: '▶️', label: '影片' },
  { key: 'notebook_audio_link', icon: '🎧', label: '聲音' },
  { key: 'document_link', icon: '📄', label: '簡報' },
  { key: 'notebook_infographic_link', icon: '📊', label: '圖表' },
  { key: 'notebook_quiz_link', icon: '📝', label: '測驗' },
  { key: 'notebook_flashcard_link', icon: '📇', label: '學習卡' },
  { key: 'notebook_overall_link', icon: '📁', label: '整體資源' }
];

const HTML_TAG = /<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/i;
const URL_IN_TEXT = /https?:\/\/[^\s<>"'，。、；）」』】]+/g;

const markdown = new Marked({
  gfm: true,
  breaks: true,
  tokenizer: {
    // 與法條筆記相同：中文標點緊鄰 ** 仍視為粗體，縮排與底線不當成程式碼或標題。
    emStrong(src) {
      const match = /^\*\*(?=\S)([^\n]*?\S)\*\*(?!\*)/.exec(src);
      return match ? { type: 'strong', raw: match[0], text: match[1], tokens: this.lexer.inlineTokens(match[1]) } : false;
    },
    code() {},
    lheading() {},
    del(src) { return src.startsWith('~~') ? false : undefined; }
  }
});

// Markdown 內嵌的 HTML（表格、清單等）會保留，再統一過濾不安全的標籤與屬性。
export const markdownNoteHtml = text => sanitizeLawNote(markdown.parse(text)).trim();

const plainText = html => decodeHTML(sanitizeHtml(html.replace(/<br\s*\/?>/gi, ' '), { allowedTags: [], allowedAttributes: {} })).replace(/\s+/g, ' ').trim();
const cell = value => (value === null || value === undefined ? '' : String(value).trim());

export function safeNoteUrl(value) {
  try {
    const url = new URL(cell(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export const linkifyText = text => plainLawNoteHtml(text)
  .replace(URL_IN_TEXT, url => {
    // 句尾的英文標點不屬於網址。
    const link = url.replace(/[.,;:!?)]+$/, '');
    return `<a href="${link}" rel="noopener noreferrer">${link}</a>${url.slice(link.length)}`;
  });

// 顯示用：資料庫內容一律重新過濾，連結開新分頁。
export const displayNoteHtml = html => sanitizeLawNote(html || '').replace(/<a /g, '<a target="_blank" ');

function richHtml(value) {
  const text = cell(value);
  if (HTML_TAG.test(text)) return sanitizeLawNote(text);
  return looksLikeMarkdown(text) ? markdownNoteHtml(text) : linkifyText(text);
}

export function readPersonalNotes(value) {
  let notes = value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      notes = Array.isArray(parsed) ? parsed : value;
    } catch {
      // 不是 JSON 時，視為單一區塊的筆記。
    }
  }
  return (Array.isArray(notes) ? notes : [notes]).map(cell).filter(Boolean);
}

function toNote(row) {
  return {
    subject: cell(row.subject),
    topic: cell(row.topic),
    introduction: cell(row.introduction),
    summary: richHtml(row.summary),
    transcript: richHtml(row.transcript),
    personal_notes: JSON.stringify(readPersonalNotes(row.personal_notes).map(richHtml)),
    associated_urls: richHtml(row.associated_urls),
    quiz_questions: readQuizQuestions(row.quiz_questions),
    ...Object.fromEntries(CUSTOM_NOTE_LINKS.map(({ key }) => [key, cell(row[key])]))
  };
}

function fromRows(rows, warnings) {
  const notes = rows.filter(row => row && typeof row === 'object' && cell(row.topic)).map(toNote);
  if (rows.length > notes.length) warnings.push(`已略過 ${rows.length - notes.length} 筆沒有主題（topic）的資料。`);
  if (!notes.length) throw new Error('檔案裡沒有可匯入的筆記。');
  return notes;
}

// 把獨立列出的題目配對到講次；講次若已有自己的題目就不再加入。
function assignQuestions(notes, questions, warnings) {
  const existing = new Set(notes.flatMap(note => note.quiz_questions.map(question => question.question_text)));
  const pending = questions.filter(question => !existing.has(question.question_text));
  if (!pending.length) return;
  const targets = notes.filter(note => !note.quiz_questions.length);
  if (!targets.length) {
    warnings.push(`另有 ${pending.length} 題無法歸入講次（每一講都已有自己的題目），不會匯入。`);
    return;
  }
  matchQuestionsToLectures(pending, targets.map(note => note.topic))
    .forEach((target, index) => targets[target].quiz_questions.push(pending[index]));
  warnings.push(`${pending.length} 題測驗沒有標明講次，已依條號、關鍵字與順序自動配對，請展開核對。`);
}

function checkAnswers(notes, warnings) {
  const missing = notes.flatMap(note => note.quiz_questions).filter(question => !question.answer).length;
  if (missing) warnings.push(`有 ${missing} 題沒有單一正確答案，匯入後請到編輯器補上，否則無法批改。`);
}

function parseJson(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('JSON 格式不正確，無法解析。'); }
  const rows = Array.isArray(data) ? data : data?.course_notes;
  if (!Array.isArray(rows)) throw new Error('JSON 裡找不到 course_notes 陣列。');
  const warnings = [];
  const notes = fromRows(rows, warnings);
  assignQuestions(notes, readQuizQuestions(data.law_exam_questions), warnings);
  return { notes, warnings };
}

function parseCsv(text) {
  const { data, errors, meta } = Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: name => name.trim() });
  const fields = meta.fields || [];
  if (!fields.includes('topic')) {
    if (fields.includes('題目') && fields.includes('正確答案')) throw new Error('這是題庫檔案，不是筆記，無法匯入到筆記專區。');
    throw new Error('CSV 缺少 topic（主題）欄位。');
  }
  const warnings = [];
  const damaged = errors.filter(error => error.type !== 'Delimiter');
  if (damaged.length) warnings.push(`CSV 有 ${damaged.length} 處格式異常（例如引號或欄位數不符），請仔細核對預覽。`);
  const notes = fromRows(data, warnings);
  const broken = data.filter(row => cell(row.topic) && cell(row.quiz_questions) && !readQuizQuestions(row.quiz_questions).length
    && cell(row.quiz_questions) !== '[]').length;
  if (broken) warnings.push(`有 ${broken} 講的 quiz_questions 不是有效的 JSON 陣列，題目不會匯入。`);
  if (!fields.includes('quiz_questions')) warnings.push('這個 CSV 沒有 quiz_questions 欄位，只會匯入講義；更新既有講次時會保留原有題目。');
  return { notes, warnings };
}

function splitMarkdown(text) {
  const sections = [{ level: 0, title: '', lines: [] }];
  let fence = '';
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (mark && !fence) fence = mark[1];
    else if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = '';
    const heading = !fence && /^(#{1,2})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
    if (heading) sections.push({ level: heading[1].length, title: plainText(markdown.parseInline(heading[2])), lines: [] });
    else sections.at(-1).lines.push(line);
  }
  return sections;
}

function sectionNote({ level, title, lines: source }) {
  const { rest: lines, questions } = extractMarkdownQuiz(source, line => plainText(markdown.parseInline(line)));
  const isEdge = line => !line.trim() || /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
  const body = [...lines];
  while (body.length && isEdge(body[0])) body.shift();
  while (body.length && isEdge(body.at(-1))) body.pop();
  // 標題下最前面的引用區塊是簡介；內文中間的引用仍留在摘要。
  const quote = [];
  while (body.length && /^ {0,3}>/.test(body[0])) quote.push(body.shift().replace(/^ {0,3}> ?/, ''));
  const introduction = quote.join('\n').split(/\n\s*\n/)
    .map(part => plainText(markdown.parse(part))).filter(Boolean).join('\n');
  return {
    ...toNote({ topic: title, introduction, quiz_questions: questions }),
    summary: markdownNoteHtml(body.join('\n')), optional: level === 1
  };
}

function parseMarkdown(text) {
  const sections = splitMarkdown(text);
  const first = sections.findIndex(section => section.level === 2);
  if (first < 0) throw new Error('找不到「## 」標題，無法切分講次。');
  const warnings = [];
  const hasBody = section => section.lines.some(line => line.trim());
  if (sections.slice(0, first).some(hasBody)) warnings.push('第一個「## 」標題之前的內容不會匯入。');
  const parsed = sections.slice(first)
    .filter(section => section.level === 2 || hasBody(section)).map(sectionNote);
  // 「# 隨堂測驗題庫」這類只有題目的段落不是講次，題目改配對到各講。
  const isQuizOnly = note => note.quiz_questions.length && !note.summary && !note.introduction
    && (note.optional || /測驗|題庫|練習題/.test(note.topic));
  const notes = parsed.filter(note => !isQuizOnly(note));
  const lectures = notes.filter(note => !note.optional);
  const separate = parsed.filter(isQuizOnly);
  if (!lectures.length) return { notes: parsed, warnings };
  assignQuestions(lectures, separate.flatMap(note => note.quiz_questions), warnings);
  if (notes.some(note => note.optional)) warnings.push('以「# 」開頭的大標題不是講次，已獨立列出並預設不勾選。');
  return { notes, warnings };
}

export function parseCustomNotes(filename, text) {
  const extension = filename.split('.').pop().toLowerCase();
  const parser = { json: parseJson, csv: parseCsv, md: parseMarkdown, markdown: parseMarkdown }[extension];
  if (!parser) throw new Error('只支援 .json、.csv 與 .md 檔案。');
  const result = parser(text.replace(/^\uFEFF/, ''));
  checkAnswers(result.notes, result.warnings);
  return result;
}

// Excel 在繁體中文 Windows 另存的 CSV 常是 Big5。
export function decodeNoteFile(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('big5').decode(buffer);
  }
}

const topicKey = topic => (topic || '').replace(/\s+/g, ' ').trim();

/**
 * 決定每筆筆記的處理方式。existing 需依建立時間排序；同名講次有多份時更新最早的一份。
 * mode：overwrite 覆蓋更新、skip 略過、add 另存新的一份。
 */
export function planNoteImport(notes, existing, mode = 'overwrite') {
  const current = new Map();
  for (const { id, topic } of existing) if (!current.has(topicKey(topic))) current.set(topicKey(topic), id);
  const seen = new Set();
  return notes.map(({ topic }) => {
    const key = topicKey(topic);
    const repeated = seen.has(key);
    seen.add(key);
    // 檔案內第二次出現的標題不可再覆蓋同一講。
    const id = repeated ? undefined : current.get(key);
    if (!id || mode === 'add') return { action: 'insert', id: null, duplicate: Boolean(id), repeated };
    return { action: mode === 'skip' ? 'skip' : 'update', id, duplicate: true, repeated };
  });
}

function mergePersonalNotes(current, incoming) {
  const kept = readPersonalNotes(current);
  const seen = new Set(kept.map(plainText));
  const added = readPersonalNotes(incoming).filter(note => !seen.has(plainText(note)));
  return added.length ? JSON.stringify([...kept, ...added]) : current;
}

const isEmpty = value => !value || value === '[]' || (Array.isArray(value) && !value.length);

/**
 * 產生可一次 upsert 的完整資料列。更新時只換掉檔案有提供的欄位，空白欄位保留原有內容；
 * 個人筆記則合併，避免覆蓋使用者自己寫的區塊。
 * 新筆記逐筆錯開 1 毫秒以保留檔案順序。
 */
export function customNoteRows(items, subject, existingRows, newId, startedAt = Date.now()) {
  const rows = new Map(existingRows.map(row => [row.id, row]));
  return items.map(({ note: { optional, subject: source, ...note }, id }, index) => {
    const old = rows.get(id);
    if (!old) return { ...note, id: newId(), subject, created_at: new Date(startedAt + index).toISOString() };
    const updated = { ...old, ...Object.fromEntries(Object.entries(note).filter(([, value]) => !isEmpty(value))) };
    return { ...updated, personal_notes: mergePersonalNotes(old.personal_notes, note.personal_notes) };
  });
}

// 同步到總題庫的資料；已存在相同題幹的題目不重複新增。
export function questionBankRows(notes, subject, existingTexts) {
  const seen = new Set(existingTexts.map(topicKey));
  return notes.flatMap(note => note.quiz_questions.map(question => ({
    ...question, subject, exam_year: question.exam_year || note.topic
  }))).filter(({ question_text }) => {
    const key = topicKey(question_text);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function lectureNumber(topic) {
  const match = /第\s*([\d零〇一二兩三四五六七八九十百]+)\s*[講堂課章回]/.exec(topic || '');
  if (!match) return Infinity;
  if (/^\d+$/.test(match[1])) return Number(match[1]);
  let total = 0;
  let digit = 0;
  for (const char of match[1]) {
    const unit = { 十: 10, 百: 100 }[char];
    if (unit) { total += (digit || 1) * unit; digit = 0; }
    else digit = '〇一二三四五六七八九'.indexOf(char === '零' ? '〇' : char === '兩' ? '二' : char);
  }
  return total + digit;
}

// 沒有講次的筆記排在後面，並維持原本的建立順序。
export function sortNotesByLecture(notes) {
  return notes.map(note => ({ note, number: lectureNumber(note.topic) }))
    .sort((a, b) => (a.number === b.number ? 0 : a.number - b.number)).map(({ note }) => note);
}
