import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  customNoteRows, decodeNoteFile, displayNoteHtml, findDuplicateTopics, linkifyText,
  parseCustomNotes, readPersonalNotes, safeNoteUrl, sortNotesByLecture
} from '../utils/customNoteImport.js';

const table = '<table><thead><tr><th>項目</th></tr></thead><tbody><tr><td colspan="2"><strong>要件</strong></td></tr></tbody></table>';

test('JSON imports course_notes only and reports skipped questions', () => {
  const { notes, warnings } = parseCustomNotes('all.json', JSON.stringify({
    course_notes: [{ subject: '民法', topic: '第1講', introduction: '簡介', summary: table, personal_notes: '["\\u53e3\\u8a23"]', unknown: 1 }, { topic: ' ' }],
    law_exam_questions: [{}, {}]
  }));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].summary, table);
  assert.deepEqual(JSON.parse(notes[0].personal_notes), ['口訣']);
  assert.equal('unknown' in notes[0], false);
  assert.equal(warnings.length, 2);
  assert.match(warnings[1], /2 題/);
});

test('CSV ignores extra columns, reads multi-line HTML and rejects question banks', () => {
  const csv = '\uFEFFsubject,topic,extra,summary,personal_notes\n民法,第1講,忽略,"<p>甲</p>\n<p colspan=""2"">乙</p>",一般文字\n';
  const { notes, warnings } = parseCustomNotes('a.CSV', csv);
  assert.equal(notes[0].summary, '<p>甲</p>\n<p>乙</p>');
  assert.deepEqual(JSON.parse(notes[0].personal_notes), ['一般文字']);
  assert.equal('extra' in notes[0], false);
  assert.deepEqual(warnings, []);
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
  assert.deepEqual(findDuplicateTopics(notes, ['甲 ']), [true, false, true]);
  const rows = customNoteRows(notes, '憲法', 0);
  assert.deepEqual(rows.map(row => row.created_at.slice(-5)), ['.000Z', '.001Z', '.002Z']);
  assert.ok(rows.every(row => row.subject === '憲法' && !('optional' in row)));
  assert.equal(decodeNoteFile(new Uint8Array([0xa5, 0xc1, 0xaa, 0x6b])), '民法');
  assert.deepEqual(sortNotesByLecture(['附錄', '第十二講', '第2講', '第二十講', '第1講'].map(topic => ({ topic }))).map(note => note.topic),
    ['第1講', '第2講', '第十二講', '第二十講', '附錄']);
});
