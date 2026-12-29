import { customNoteRows } from './customNoteImport.js';
import { readQuizQuestions } from './customNoteQuiz.js';
import { NOTE_LINKS, hasAddedLinks, missingLinkWarnings, withoutAddedLinks } from './noteLinks.js';

/** 高空大校外班的固定科目，各有自己的頁面。 */
export const FIXED_COURSES = ['法學方法論', '政治學'];

export function courseNotePath(subject) {
  const folder = { 法學方法論: 'legal-methodology-course', 政治學: 'political-science-course' }[subject];
  return `/admin/law-exam/${folder || `custom-course/${encodeURIComponent(subject)}`}`;
}

// 其他專區也把筆記存在 course_notes；自訂科目若同名，兩邊的筆記會混在一起。
const OTHER_COURSES = [
  '民法', '刑法', '行政法', '民事訴訟法', '刑事訴訟法', '商事法', '智慧財產權法',
  '土地登記規則', '土地法規', '土地稅法', '民法與信託法'
];

export const COURSE_NOTE_COLUMNS = [
  'id', 'subject', 'topic', 'introduction', 'summary', 'transcript', 'personal_notes', 'associated_urls',
  ...NOTE_LINKS.map(({ key }) => key), 'created_at'
];

const PAGE_SIZE = 1000;
const normalize = value => (value || '').replace(/\s+/g, ' ').trim();
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

/** 逐頁讀取全部資料。query 每頁都會重新建立，且須有固定排序。 */
export async function fetchAllRows(query) {
  const rows = [];
  for (;;) {
    const { data, error } = await query().range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** 傳回不能使用這個名稱的原因；可以使用時傳回空字串。 */
export function courseNameError(value, customSubjects) {
  const name = value.trim();
  if (!name) return '請輸入科目名稱！';
  if (/[/\\?#%]/.test(name)) return '科目名稱不可包含 / \\ ? # % 符號，否則網址無法開啟。';
  if (FIXED_COURSES.includes(name)) return `「${name}」是固定科目，請改用其他名稱。`;
  if (OTHER_COURSES.includes(name)) return `「${name}」已由其他筆記專區使用，請改用其他名稱，例如「${name}（校外班）」。`;
  if (customSubjects.some(subject => subject.trim() === name)) return `「${name}」這個科目已經存在，請改用其他名稱。`;
  return '';
}

/**
 * 產生只含 course_notes 既有欄位的資料列。新講次不帶 id，由資料庫產生；
 * 更新時沿用原標題，讓既有測驗題（以標題對應）仍然找得到。
 */
export function courseNoteRows(items, subject, existingRows, startedAt) {
  const existing = new Map(existingRows.map(row => [row.id, row]));
  return customNoteRows(items, subject, existingRows, () => undefined, startedAt).map(row => {
    const topic = existing.get(row.id)?.topic || row.topic;
    return Object.fromEntries(COURSE_NOTE_COLUMNS
      .filter(key => key !== 'id' || row.id !== undefined)
      .map(key => [key, key === 'topic' ? topic : row[key] ?? null]));
  });
}

const questionKey = (year, text) => JSON.stringify([year, normalize(text)]);

/** 測驗題的 exam_year 一律為講次標題；只在同一講次內比對重複，existing 為同科目的題目。 */
export function courseQuestionRows(lectures, subject, existing) {
  const seen = new Set(existing.map(item => questionKey(item.exam_year, item.question_text)));
  return lectures.flatMap(({ topic, quiz_questions }) => quiz_questions.map(question => ({ ...question, subject, exam_year: topic })))
    .filter(question => {
      const key = questionKey(question.exam_year, question.question_text);
      return !seen.has(key) && seen.add(key);
    });
}

const subjectQuestions = (client, subject, columns = 'id, exam_year, question_text') => fetchAllRows(() => client
  .from('law_exam_questions').select(columns).eq('subject', subject).order('id'));

/** 讀取一講的測驗題，依題號排列；題目都屬於同一講，不另外顯示 exam_year。 */
export async function loadLectureQuestions(client, subject, topic) {
  if (!subject || !topic) return [];
  const rows = await fetchAllRows(() => client.from('law_exam_questions').select('*').eq('subject', subject).eq('exam_year', topic).order('id'));
  const number = ({ question_text }) => Number(/^\s*(\d+)\s*[.．、)）]/.exec(question_text)?.[1] ?? Infinity);
  return readQuizQuestions(rows).map(question => ({ ...question, exam_year: '' }))
    .sort((a, b) => (number(a) === number(b) ? 0 : number(a) - number(b)));
}

async function addQuestions(client, lectures, subject) {
  const total = lectures.reduce((sum, { quiz_questions }) => sum + quiz_questions.length, 0);
  if (!total) return '';
  try {
    const rows = courseQuestionRows(lectures, subject, await subjectQuestions(client, subject));
    if (rows.length) {
      const { error } = await client.from('law_exam_questions').insert(rows);
      if (error) throw error;
    }
    return `測驗題新增 ${rows.length} 題${total > rows.length ? `，略過已存在的 ${total - rows.length} 題` : ''}。`;
  } catch (error) {
    return `⚠️ 講義已匯入成功，但測驗題寫入失敗，這次沒有新增任何題目：${error.message}\n`
      + '請用同一個檔案再匯入一次，並選「覆蓋更新」，即可補上題目，不會產生重複的講次或題目。';
  }
}

async function createCourse(client, subject) {
  const { data, error } = await client.from('custom_courses')
    .insert({ subject, icon: '📖', theme_color: '#3b82f6' }).select('id').single();
  if (error?.code === '23505') throw new Error(`「${subject}」這個科目已經存在，請從選單選取。`);
  if (error) throw new Error('建立科目失敗，沒有匯入任何內容：' + error.message);
  return data.id;
}

/** 匯入視窗使用的資料來源（course_notes、custom_courses、law_exam_questions）。 */
export function courseNoteStore(client) {
  const loadCustom = async () => (await fetchAllRows(() => client
    .from('custom_courses').select('id, subject').order('created_at').order('id'))).map(({ subject }) => subject);

  return {
    title: '📥 匯入筆記到高空大校外班',
    detailed: true,
    // 只移除專區入口的科目仍保有筆記，重建同名科目時也要比對。
    checkNewSubject: true,
    quizLabel: '同時匯入測驗題',
    quizHint: '匯入後可在閱讀頁的「🎯 測驗」作答；同一講已有的題目不會重複新增，也不會刪除舊題目',
    quizDefault: true,
    overwriteHint: '只更新檔案裡有內容的欄位，空白欄位保留原內容；個人筆記會合併，不會刪掉你自己寫的筆記。講義若曾自行修改，會換成檔案的版本。',
    loadSubjects: async () => [...FIXED_COURSES, ...await loadCustom()],
    subjectError: (name, subjects) => courseNameError(name, subjects.filter(subject => !FIXED_COURSES.includes(subject))),
    extraWarnings: async notes => (await hasAddedLinks(client, 'course_notes') ? [] : missingLinkWarnings(notes)),
    loadExisting: subject => fetchAllRows(() => client
      .from('course_notes').select('id, topic').eq('subject', subject).order('created_at').order('id')),
    async importNotes({ items, subject, isNew, withQuiz }) {
      const addedReady = await hasAddedLinks(client, 'course_notes').catch(error => {
        throw new Error('無法確認連結欄位，沒有匯入任何內容：' + error.message);
      });
      // 欄位還沒建立時不讀取也不送出，網站仍可照常匯入。
      const columns = addedReady ? COURSE_NOTE_COLUMNS : Object.keys(withoutAddedLinks(Object.fromEntries(COURSE_NOTE_COLUMNS.map(key => [key]))));
      let existing = [];
      if (items.some(item => item.id)) {
        try {
          existing = await fetchAllRows(() => client.from('course_notes')
            .select(columns.join(', ')).eq('subject', subject).order('id'));
        } catch (error) {
          throw new Error('讀取既有筆記失敗，沒有匯入任何內容：' + error.message);
        }
        const ids = new Set(existing.map(row => row.id));
        if (items.some(item => item.id && !ids.has(item.id))) throw new Error('要覆蓋的講次剛剛已被刪除，請重新選擇檔案再匯入。');
      }
      const rows = courseNoteRows(items, subject, existing).map(row => (addedReady ? row : withoutAddedLinks(row)));
      const courseId = isNew ? await createCourse(client, subject) : null;
      // 一次寫入：失敗時整批都不變動。defaultToNull 關閉後，沒有 id 的新講次才會由資料庫產生 id。
      const { error } = await client.from('course_notes').upsert(rows, { onConflict: 'id', defaultToNull: false });
      if (error) {
        if (isNew) await client.from('custom_courses').delete().eq('id', courseId);
        throw new Error('匯入失敗，沒有寫入任何講次：' + error.message);
      }
      const updated = rows.filter(row => row.id !== undefined).length;
      const messages = [`✅ 「${subject}」新增 ${rows.length - updated} 講、更新 ${updated} 講。`];
      if (!addedReady) messages.push(...missingLinkWarnings(items.map(({ note }) => note)));
      if (withQuiz) {
        const lectures = rows.map(({ topic }, index) => ({ topic, quiz_questions: items[index].note.quiz_questions }));
        messages.push(await addQuestions(client, lectures, subject));
      }
      return messages.filter(Boolean).join('\n');
    }
  };
}

async function updateByIds(client, table, ids, values) {
  for (const group of chunks(ids, 100)) {
    const { error } = await client.from(table).update(values).in('id', group);
    if (error) throw error;
  }
}

/** 講次改名後，把對應的測驗題移到新標題。若還有同名講次共用題目，則複製一份，兩邊都保留。 */
export async function renameLectureQuestions(client, subject, oldTopic, newTopic) {
  if (!oldTopic || oldTopic === newTopic) return;
  const questions = (await subjectQuestions(client, subject, '*')).filter(({ exam_year }) => exam_year === oldTopic || exam_year === newTopic);
  const moving = questions.filter(({ exam_year }) => exam_year === oldTopic);
  if (!moving.length) return;
  const { data: siblings, error } = await client.from('course_notes').select('id').eq('subject', subject).eq('topic', oldTopic).limit(1);
  if (error) throw error;
  if (!siblings.length) return updateByIds(client, 'law_exam_questions', moving.map(({ id }) => id), { exam_year: newTopic });
  const copies = courseQuestionRows([{ topic: newTopic, quiz_questions: moving }], subject, questions)
    .map(({ id, created_at, updated_at, ...question }) => question);
  if (!copies.length) return;
  const { error: insertError } = await client.from('law_exam_questions').insert(copies);
  if (insertError) throw insertError;
}

/**
 * 儲存自訂科目設定。改名時一併更新講次與對應的測驗題；
 * 任何一步失敗就把已完成的步驟改回來，避免筆記或測驗與科目脫節。
 */
export async function updateCustomCourse(client, course, values) {
  const oldSubject = course.subject;
  const settings = { icon: values.icon, theme_color: values.theme_color, subject: values.subject.trim() };
  const newSubject = settings.subject;
  if (newSubject === oldSubject) {
    const { error } = await client.from('custom_courses').update(settings).eq('id', course.id);
    if (error) throw new Error('更新失敗：' + error.message);
    return;
  }

  const undo = [];
  try {
    const others = await fetchAllRows(() => client.from('custom_courses').select('id, subject').order('id'));
    const invalid = courseNameError(newSubject, others.filter(({ id }) => id !== course.id).map(({ subject }) => subject));
    if (invalid) throw new Error(invalid);
    const notes = await fetchAllRows(() => client.from('course_notes').select('id, topic').eq('subject', oldSubject).order('id'));
    const topics = new Set(notes.map(({ topic }) => topic));
    // 歷屆試題的 exam_year 是年份，不等於任何講次標題，因此不會被選到。
    const questionIds = (await subjectQuestions(client, oldSubject)).filter(({ exam_year }) => exam_year && topics.has(exam_year)).map(({ id }) => id);

    const previous = { icon: course.icon, theme_color: course.theme_color, subject: oldSubject };
    undo.push(() => updateByIds(client, 'custom_courses', [course.id], previous));
    await updateByIds(client, 'custom_courses', [course.id], settings);
    const noteIds = notes.map(({ id }) => id);
    undo.push(() => updateByIds(client, 'course_notes', noteIds, { subject: oldSubject }));
    await updateByIds(client, 'course_notes', noteIds, { subject: newSubject });
    undo.push(() => updateByIds(client, 'law_exam_questions', questionIds, { subject: oldSubject }));
    await updateByIds(client, 'law_exam_questions', questionIds, { subject: newSubject });
  } catch (error) {
    let restored = true;
    for (const step of undo.reverse()) {
      try { await step(); } catch { restored = false; }
    }
    throw new Error('更新失敗：' + error.message + (restored ? '' : '\n⚠️ 部分資料可能已改成新名稱，請確認網路後再儲存一次。'));
  }
}
