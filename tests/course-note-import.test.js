import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCustomNotes, planNoteImport } from '../utils/customNoteImport.js';
import {
  COURSE_NOTE_COLUMNS, courseNameError, courseNotePath, courseNoteRows, courseNoteStore, courseQuestionRows,
  fetchAllRows, loadLectureQuestions, renameLectureQuestions, updateCustomCourse
} from '../utils/courseNoteImport.js';

/** 最小的 Supabase 替身：單次查詢上限 1000 筆，寫入失敗時整批不變動。 */
function fakeClient(tables, fail = () => null) {
  let nextId = 5000;
  const calls = [];
  const from = table => {
    const store = tables[table] ||= [];
    let action = 'select', payload, range, columns, one = false;
    const filters = [];
    const chain = {
      select(value = '*') { columns = value; return chain; },
      insert(value) { action = 'insert'; payload = [value].flat(); return chain; },
      upsert(value, options) { action = 'upsert'; payload = value; calls.push({ table, rows: value, options }); return chain; },
      update(value) { action = 'update'; payload = value; return chain; },
      delete() { action = 'delete'; return chain; },
      eq(key, value) { filters.push(row => row[key] === value); return chain; },
      in(key, values) { filters.push(row => values.includes(row[key])); return chain; },
      order() { return chain; },
      limit(count) { range = [0, count - 1]; return chain; },
      range(start, end) { range = [start, end]; return chain; },
      single() { one = true; return chain; },
      then(resolve) { resolve(run()); }
    };
    const run = () => {
      const message = fail(table, action, payload);
      if (message) return { data: null, error: { message } };
      const matched = store.filter(row => filters.every(filter => filter(row)));
      if (action === 'select') {
        const [start, end] = range || [0, 999];
        const keys = columns === '*' ? null : columns.split(', ');
        return { data: matched.slice(start, Math.min(end + 1, start + 1000)).map(row => (keys ? Object.fromEntries(keys.map(key => [key, row[key]])) : { ...row })), error: null };
      }
      if (action === 'update') matched.forEach(row => Object.assign(row, payload));
      if (action === 'delete') matched.forEach(row => store.splice(store.indexOf(row), 1));
      if (action === 'insert' || action === 'upsert') {
        const saved = payload.map(row => {
          const old = action === 'upsert' && store.find(item => item.id === row.id);
          if (old) return Object.assign(old, row);
          const added = { ...row, id: row.id ?? nextId++ };
          store.push(added);
          return added;
        });
        return { data: one ? saved[0] : saved, error: null };
      }
      return { data: null, error: null };
    };
    return chain;
  };
  return { from, tables, calls };
}

const question = (text, extra = {}) => ({ exam_year: '113年', question_text: text, opt_a: '甲', opt_b: '乙', opt_c: '', opt_d: '', answer: 'A', ...extra });
const file = (...course_notes) => parseCustomNotes('complete.json', JSON.stringify({ course_notes })).notes;
async function importFile(client, notes, { subject = '法學方法論', mode = 'overwrite', withQuiz = true, isNew = false } = {}) {
  const store = courseNoteStore(client);
  const plan = planNoteImport(notes, await store.loadExisting(subject), mode);
  const items = notes.map((note, index) => ({ note, id: plan[index].id })).filter((_, index) => plan[index].action !== 'skip');
  return store.importNotes({ items, subject, isNew, withQuiz });
}

test('rows contain only existing course_notes columns, never quiz_questions', () => {
  const [note] = file({ subject: '原科目', topic: '第1講', summary: '<h3>要點</h3>', extra: 1, notebook_overall_link: 'https://example.com/a', class_video_link: 'javascript:alert(1)', quiz_questions: [question('1. 甲')] });
  const [added] = courseNoteRows([{ note, id: null }], '政治學', []);
  assert.deepEqual(Object.keys(added).sort(), COURSE_NOTE_COLUMNS.filter(key => key !== 'id').sort());
  assert.equal(added.subject, '政治學');
  assert.equal(added.notebook_overall_link, 'https://example.com/a');
  assert.equal(added.class_video_link || '', '');
  const [updated] = courseNoteRows([{ note, id: 7 }], '政治學', [{ id: 7, topic: '第1講', quiz_questions: [{}], other: 1 }]);
  assert.deepEqual(Object.keys(updated).sort(), [...COURSE_NOTE_COLUMNS].sort());
});

test('long lectures and transcripts are stored in full', async () => {
  const transcript = `<p>${'逐字稿全文。'.repeat(60000)}</p>`;
  const client = fakeClient({});
  await importFile(client, file({ topic: '法學方法論01-03 總整理', summary: '<h3>總整理</h3><p>內容</p>', transcript }));
  assert.equal(client.tables.course_notes[0].transcript, transcript);
  assert.equal(client.tables.course_notes[0].topic, '法學方法論01-03 總整理');
});

const seeded = () => ({
  course_notes: [
    { id: 1, subject: '法學方法論', topic: '第1講', introduction: '舊簡介', summary: '<p>舊</p>', transcript: '<p>舊逐字稿</p>', personal_notes: '["我自己的筆記"]', created_at: '2026-01-01T00:00:00.000Z' },
    { id: 2, subject: '政治學', topic: '第1講', summary: '<p>別科</p>' }
  ]
});
const incoming = () => file(
  { topic: '第1講', summary: '<p>新</p>', personal_notes: '["檔案筆記"]' },
  { topic: '第2講', summary: '<p>二</p>' }, { topic: '第3講', summary: '<p>三</p>' }
);

test('overwrite keeps blank fields, personal notes and created_at in one upsert', async () => {
  const client = fakeClient(seeded());
  const message = await importFile(client, incoming());
  assert.match(message, /新增 2 講、更新 1 講/);
  assert.equal(client.calls.length, 1);
  assert.deepEqual(client.calls[0].options, { onConflict: 'id', defaultToNull: false });
  const [first, other, second, third] = client.tables.course_notes;
  assert.equal(first.summary, '<p>新</p>');
  assert.equal(first.introduction, '舊簡介');
  assert.equal(first.transcript, '<p>舊逐字稿</p>');
  assert.equal(first.created_at, '2026-01-01T00:00:00.000Z');
  assert.deepEqual(JSON.parse(first.personal_notes), ['我自己的筆記', '檔案筆記']);
  assert.equal(other.summary, '<p>別科</p>');
  assert.equal(second.topic, '第2講');
  assert.ok(second.created_at < third.created_at);
});

test('skip and add leave the existing lecture untouched', async () => {
  for (const [mode, total] of [['skip', 4], ['add', 5]]) {
    const client = fakeClient(seeded());
    await importFile(client, incoming(), { mode });
    assert.equal(client.tables.course_notes.length, total);
    assert.deepEqual(client.tables.course_notes[0], seeded().course_notes[0]);
  }
});

test('a failed write reports Chinese text, writes nothing and removes the new subject', async () => {
  const client = fakeClient({}, (table, action) => (table === 'course_notes' && action === 'upsert' ? 'timeout' : null));
  await assert.rejects(importFile(client, incoming(), { subject: '社會學', isNew: true }), /匯入失敗，沒有寫入任何講次：timeout/);
  assert.deepEqual(client.tables, { course_notes: [], custom_courses: [] });
});

test('questions use the lecture topic and are only compared inside the same lecture', () => {
  const lectures = [
    { topic: '第1講', quiz_questions: [question('1. 甲'), question('1.  甲'), question('2. 乙')] },
    { topic: '第2講', quiz_questions: [question('2. 乙')] }
  ];
  const rows = courseQuestionRows(lectures, '政治學', [{ exam_year: '第1講', question_text: '1. 甲' }, { exam_year: '113年', question_text: '2. 乙' }]);
  assert.deepEqual(rows.map(row => [row.subject, row.exam_year, row.question_text]), [['政治學', '第1講', '2. 乙'], ['政治學', '第2講', '2. 乙']]);
});

test('a failed quiz import can be repeated without duplicates', async () => {
  let broken = true;
  const tables = { law_exam_questions: [{ id: 1, subject: '政治學', exam_year: '第1講', question_text: '1. 甲' }] };
  const client = fakeClient(tables, (table, action) => (broken && table === 'law_exam_questions' && action === 'insert' ? '連線中斷' : null));
  const notes = file({ topic: '第1講', summary: '<p>一</p>', quiz_questions: [question('1. 甲'), question('2. 乙')] });
  assert.match(await importFile(client, notes), /講義已匯入成功，但測驗題寫入失敗.*連線中斷/);
  broken = false;
  assert.match(await importFile(client, notes), /測驗題新增 2 題/);
  assert.match(await importFile(client, notes), /測驗題新增 0 題，略過已存在的 2 題/);
  assert.equal(tables.course_notes.length, 1);
  assert.equal(tables.law_exam_questions.length, 3);
  assert.equal((await loadLectureQuestions(client, '法學方法論', '第1講')).length, 2);
  assert.deepEqual(await loadLectureQuestions(client, '法學方法論', '第9講'), []);
});

test('reads continue past the 1000 row limit', async () => {
  const client = fakeClient({ law_exam_questions: Array.from({ length: 2345 }, (_, id) => ({ id })) });
  assert.equal((await fetchAllRows(() => client.from('law_exam_questions').select('id'))).length, 2345);
});

test('subject names cannot repeat fixed, shared or existing subjects', () => {
  for (const name of [' ', '政治學', ' 法學方法論 ', '民法', '社會學 ', '甲/乙']) assert.notEqual(courseNameError(name, ['社會學']), '', name);
  assert.equal(courseNameError(' 經濟學 ', ['社會學']), '');
  assert.equal(courseNotePath('政治學'), '/admin/law-exam/political-science-course');
  assert.equal(courseNotePath('社會學'), `/admin/law-exam/custom-course/${encodeURIComponent('社會學')}`);
});

const bank = () => [
  { id: 1, subject: '社會學', exam_year: '第1講', question_text: '1. 甲' },
  { id: 2, subject: '社會學', exam_year: '113年', question_text: '1. 甲' },
  { id: 3, subject: '政治學', exam_year: '第1講', question_text: '1. 甲' }
];

test('renaming a lecture moves only its own questions', async () => {
  const client = fakeClient({ course_notes: [{ id: 1, subject: '社會學', topic: '緒論' }], law_exam_questions: bank() });
  await renameLectureQuestions(client, '社會學', '第1講', '緒論');
  assert.deepEqual(client.tables.law_exam_questions.map(row => row.exam_year), ['緒論', '113年', '第1講']);
});

test('renaming one of two same-named lectures keeps questions on both', async () => {
  const client = fakeClient({ course_notes: [{ id: 1, subject: '社會學', topic: '緒論' }, { id: 2, subject: '社會學', topic: '第1講' }], law_exam_questions: bank() });
  await renameLectureQuestions(client, '社會學', '第1講', '緒論');
  await renameLectureQuestions(client, '社會學', '第1講', '緒論');
  assert.deepEqual(client.tables.law_exam_questions.map(row => row.exam_year), ['第1講', '113年', '第1講', '緒論']);
});

const course = { id: 9, subject: '社會學', icon: '📖', theme_color: '#111111' };
const courseTables = () => ({
  custom_courses: [{ ...course }, { id: 10, subject: '經濟學' }],
  course_notes: [{ id: 1, subject: '社會學', topic: '第1講' }, { id: 2, subject: '政治學', topic: '第1講' }],
  law_exam_questions: bank()
});

test('renaming a subject moves its lectures and their questions but not past exams', async () => {
  const client = fakeClient(courseTables());
  await updateCustomCourse(client, course, { ...course, subject: ' 社會學概論 ', icon: '🧑' });
  assert.deepEqual(client.tables.custom_courses[0], { ...course, subject: '社會學概論', icon: '🧑' });
  assert.deepEqual(client.tables.course_notes.map(row => row.subject), ['社會學概論', '政治學']);
  assert.deepEqual(client.tables.law_exam_questions.map(row => row.subject), ['社會學概論', '社會學', '政治學']);
  await assert.rejects(updateCustomCourse(client, { ...course, subject: '社會學概論' }, { ...course, subject: '經濟學' }), /已經存在/);
});

test('a failed subject rename is rolled back', async () => {
  const client = fakeClient(courseTables(), (table, action, payload) => (table === 'law_exam_questions' && action === 'update' && payload.subject !== '社會學' ? 'timeout' : null));
  await assert.rejects(updateCustomCourse(client, course, { ...course, subject: '新名' }), /更新失敗：timeout$/);
  assert.deepEqual(client.tables, courseTables());
});
