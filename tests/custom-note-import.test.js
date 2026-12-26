import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  customNoteRows, decodeNoteFile, displayNoteHtml, linkifyText, parseCustomNotes,
  planNoteImport, questionBankRows, readPersonalNotes, safeNoteUrl, sortNotesByLecture
} from '../utils/customNoteImport.js';
import { questionStem, readQuizQuestions } from '../utils/customNoteQuiz.js';

const table = '<table><thead><tr><th>項目</th></tr></thead><tbody><tr><td colspan="2"><strong>要件</strong></td></tr></tbody></table>';

test('JSON imports course_notes and ignores unusable rows', () => {
  const { notes, warnings } = parseCustomNotes('all.json', JSON.stringify({
    course_notes: [{ subject: '民法', topic: '第1講', introduction: '簡介', summary: table, personal_notes: '["\\u53e3\\u8a23"]', unknown: 1 }, { topic: ' ' }],
    law_exam_questions: [{}, {}]
  }));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].summary, table);
  assert.deepEqual(JSON.parse(notes[0].personal_notes), ['口訣']);
  assert.equal('unknown' in notes[0], false);
  assert.equal(warnings.length, 1);
});

test('CSV ignores extra columns, reads multi-line HTML and rejects question banks', () => {
  const csv = '\uFEFFsubject,topic,extra,summary,personal_notes\n民法,第1講,忽略,"<p>甲</p>\n<p colspan=""2"">乙</p>",一般文字\n';
  const { notes, warnings } = parseCustomNotes('a.CSV', csv);
  assert.equal(notes[0].summary, '<p>甲</p>\n<p>乙</p>');
  assert.deepEqual(JSON.parse(notes[0].personal_notes), ['一般文字']);
  assert.equal('extra' in notes[0], false);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /沒有 quiz_questions/);
  assert.throws(() => parseCustomNotes('q.csv', '科目,題目,正確答案\n民法,題,A'), /題庫/);
  assert.throws(() => parseCustomNotes('q.csv', 'a,b\n1,2'), /topic/);
});

test('Markdown splits lectures, keeps embedded HTML and separates top-level sections', () => {
  const { notes, warnings } = parseCustomNotes('n.md', [
    '# 總匯', '', '## 第1講：**甲**', '', '> 簡介一', '> 續行', '', '<h3>要點</h3>', table, '',
    '內文**「重點」**說明', '', '> 內文引用', '', '```', '## 不是標題', '# 也不是', '```', '', '---', '',
    '## 第2講 ##', '| a | b |', '|---|---|', '| 1 | 2 |', '', '---', '', '# 題庫', '### 1. 題目', '- A'
  ].join('\r\n'));
  assert.deepEqual(notes.map(note => [note.topic, note.optional]), [['第1講：甲', false], ['第2講', false], ['題庫', true]]);
  assert.equal(notes[0].introduction, '簡介一 續行');
  assert.match(notes[0].summary, /<h3>要點<\/h3>/);
  assert.ok(notes[0].summary.includes(table));
  assert.match(notes[0].summary, /<strong>「重點」<\/strong>/);
  assert.match(notes[0].summary, /<blockquote>/);
  assert.match(notes[0].summary, /## 不是標題/);
  assert.doesNotMatch(notes[0].summary, /<hr/);
  assert.match(notes[1].summary, /<table>/);
  assert.match(notes[2].summary, /<h3>1\. 題目<\/h3>/);
  assert.equal(warnings.length, 1);
  assert.match(parseCustomNotes('n.md', '前言\n## 甲\n內容').warnings[0], /不會匯入/);
  assert.throws(() => parseCustomNotes('n.md', '沒有標題'), /##/);
});

test('imported and stored HTML cannot run scripts', () => {
  const attack = '<img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)" onclick="x()">連結</a>';
  for (const note of [
    ...parseCustomNotes('a.md', `## 甲\n${attack}`).notes,
    ...parseCustomNotes('a.json', JSON.stringify([{ topic: '甲', summary: attack }])).notes
  ]) assert.doesNotMatch(note.summary, /script|onerror|onclick|<img/);
  assert.equal(displayNoteHtml('<a href="https://a.test/">x</a>'), '<a target="_blank" href="https://a.test/" rel="noopener noreferrer">x</a>');
  assert.equal(safeNoteUrl('javascript:alert(1)'), '');
  assert.equal(safeNoteUrl(' https://a.test/x '), 'https://a.test/x');
});

test('plain URLs become links without trailing punctuation', () => {
  assert.equal(linkifyText('見 https://a.test/?a=1&b=2。<b>'),
    '見 <a href="https://a.test/?a=1&amp;b=2" rel="noopener noreferrer">https://a.test/?a=1&amp;b=2</a>。&lt;b&gt;');
});

test('personal notes accept arrays, JSON strings and older plain text', () => {
  assert.deepEqual(readPersonalNotes(['甲', '', null]), ['甲']);
  assert.deepEqual(readPersonalNotes('{"a":1}'), ['{"a":1}']);
  assert.deepEqual(readPersonalNotes(null), []);
});

test('duplicates, order and encodings are handled before writing', () => {
  const notes = [{ topic: '甲' }, { topic: '乙 一' }, { topic: '乙  一', optional: true }];
  const existing = [{ id: 1, topic: '甲 ' }, { id: 2, topic: '甲' }];
  assert.deepEqual(planNoteImport(notes, existing).map(item => [item.action, item.id, item.repeated]),
    [['update', 1, false], ['insert', null, false], ['insert', null, true]]);
  assert.equal(planNoteImport(notes, existing, 'skip')[0].action, 'skip');
  assert.deepEqual(planNoteImport(notes, existing, 'add')[0], { action: 'insert', id: null, duplicate: true, repeated: false });
  let id = 10;
  const rows = customNoteRows([
    { note: { subject: '原科目', topic: '甲', summary: '新', personal_notes: '[]', quiz_questions: [], optional: false }, id: 1 },
    { note: { topic: '乙' }, id: null }, { note: { topic: '丙' }, id: 99 }
  ], '憲法', [{ id: 1, subject: '憲法', topic: '甲 ', summary: '舊', personal_notes: '["保留"]', quiz_questions: [{}], created_at: 'old' }], () => id++, 0);
  assert.deepEqual(rows[0], { id: 1, subject: '憲法', topic: '甲', summary: '新', personal_notes: '["保留"]', quiz_questions: [{}], created_at: 'old' });
  const merge = (old, incoming) => customNoteRows([{ note: { topic: '甲', personal_notes: incoming }, id: 1 }], '憲法', [{ id: 1, personal_notes: old }])[0].personal_notes;
  assert.equal(merge('["我的"]', '["<p>我的</p>","口訣"]'), '["我的","口訣"]');
  assert.equal(merge(null, '["口訣"]'), '["口訣"]');
  assert.equal(merge('["<b>口訣</b>"]', '["口訣"]'), '["<b>口訣</b>"]');
  assert.deepEqual(rows.slice(1).map(row => [row.id, row.subject, row.created_at.slice(-5)]), [[10, '憲法', '.001Z'], [11, '憲法', '.002Z']]);
  assert.equal(decodeNoteFile(new Uint8Array([0xa5, 0xc1, 0xaa, 0x6b])), '民法');
  assert.deepEqual(sortNotesByLecture(['附錄', '第十二講', '第2講', '第二十講', '第1講'].map(topic => ({ topic }))).map(note => note.topic),
    ['第1講', '第2講', '第十二講', '第二十講', '附錄']);
});

const source = (number, stem, year) => ({ 年份: year, 題目: `${number}. ${stem}`, 選項A: '甲', 選項B: '乙', 正確答案: 'A' });
const stems = notes => notes.map(note => note.quiz_questions.map(questionStem));

test('top-level questions are matched to lectures by article, neighbours or order', () => {
  const topics = ['第1講：共有（民法第817條）', '第2講：地上權（第838條之1）', '第3講：相鄰關係（第775條至第786條）'];
  const parse = (questions, names = topics) => parseCustomNotes('a.json', JSON.stringify({
    course_notes: names.map(topic => ({ topic })), law_exam_questions: questions
  }));
  const { notes, warnings } = parse([
    source(1, '依第838條之1規定', ''), source(2, '承上題，期間為何', ''), source(3, '甲乙共有', '專題-817條'),
    source(4, '依第838條之1，並比較', '專題-838條之1'), source(5, '依第779條過水', '')
  ]);
  assert.deepEqual(stems(notes), [['甲乙共有'], ['依第838條之1規定', '承上題，期間為何', '依第838條之1，並比較'], ['依第779條過水']]);
  assert.match(warnings[0], /5 題/);
  assert.deepEqual(stems(parse([1, 2, 3, 4].map(n => source(n, `Q${n}`, '')), ['A', 'B']).notes), [['Q1', 'Q2'], ['Q3', 'Q4']]);
});

test('questions inside a lecture are kept and not matched again', () => {
  const { notes, warnings } = parseCustomNotes('a.json', JSON.stringify({
    course_notes: [{ topic: '甲', quiz_questions: [{ question_text: '1. 題', opt_a: '是', answer: 'b' }] }, { topic: '乙' }],
    law_exam_questions: [source(1, '題', ''), source(2, '新題', '')]
  }));
  assert.deepEqual(stems(notes), [['題'], ['新題']]);
  assert.equal(notes[0].quiz_questions[0].answer, 'B');
  assert.equal(Object.keys(notes[0].quiz_questions[0]).length, 15);
  assert.equal(warnings.length, 1);
});

test('CSV quiz_questions JSON is parsed and invalid JSON is reported', () => {
  const quiz = JSON.stringify([{ question_text: '題', answer: 'AB' }]).replaceAll('"', '""');
  const { notes, warnings } = parseCustomNotes('a.csv', `topic,quiz_questions\n甲,"${quiz}"\n乙,壞掉\n丙,[]\n`);
  assert.deepEqual(notes.map(note => note.quiz_questions.length), [1, 0, 0]);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /有 1 講/);
  assert.match(warnings[1], /1 題沒有單一正確答案/);
});

test('Markdown quizzes inside lectures become questions and leave the lecture intact', () => {
  const { notes, warnings } = parseCustomNotes('n.md', `## 第1講
### 1. 一般小標
內文
### 隨堂測驗
### 1. 題幹**重點**
第二行
- **A.** 選項甲
- **B.** 選項乙
- **C.** 丙
- **D.** 丁

**正確答案：** B

- 解析 A：錯誤。
  補充說明
- 解析 B：正確，見 [法條](https://law.test/1)。

---

### 2. 另一題
(A) 是
(B) 否
答案：(A)
解析：總說明

---
## 第2講
> 簡介
內容`);
  const [first, second] = notes[0].quiz_questions;
  assert.equal(first.question_text, '1. 題幹重點\n第二行');
  assert.deepEqual([first.opt_a, first.opt_b, first.opt_d, first.answer], ['選項甲', '選項乙', '丁', 'B']);
  assert.equal(first.exp_a_text, '錯誤。\n補充說明');
  assert.equal(first.exp_b_text, '正確，見 法條。');
  assert.equal(first.exp_b_url, 'https://law.test/1');
  assert.deepEqual([second.opt_b, second.answer, second.exp_a_text], ['否', 'A', '總說明']);
  assert.match(notes[0].summary, /<h3>1\. 一般小標<\/h3><p>內文|<h3>1\. 一般小標<\/h3>\n<p>內文/);
  assert.doesNotMatch(notes[0].summary, /隨堂測驗|選項|<hr/);
  assert.equal(notes[1].quiz_questions.length, 0);
  assert.deepEqual(warnings, []);
});

test('question bank rows skip questions that already exist', () => {
  const quiz_questions = readQuizQuestions([source(1, '甲', '113年'), source(2, '乙', ''), source(2, '乙', '')]);
  const rows = questionBankRows([{ topic: '第1講', quiz_questions }], '民法', ['1. 甲']);
  assert.deepEqual(rows.map(row => [row.question_text, row.subject, row.exam_year]), [['2. 乙', '民法', '第1講']]);
});
