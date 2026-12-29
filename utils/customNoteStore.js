import { customNoteRows, questionBankRows } from './customNoteImport.js';
import { hasAddedLinks, missingLinkWarnings, withoutAddedLinks } from './noteLinks.js';

// 逐頁讀取，避免總題庫超過單次查詢上限時漏掉已存在的題目。
async function bankQuestionTexts(client) {
  const texts = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from('law_exam_questions').select('question_text').order('id').range(from, from + 999);
    if (error) throw error;
    texts.push(...data.map(item => item.question_text));
    if (data.length < 1000) return texts;
  }
}

async function syncQuestions(client, chosen, subject) {
  try {
    const all = chosen.reduce((total, note) => total + note.quiz_questions.length, 0);
    const rows = questionBankRows(chosen, subject, await bankQuestionTexts(client));
    if (rows.length) {
      const { error } = await client.from('law_exam_questions').insert(rows);
      if (error) throw error;
    }
    return `總題庫新增 ${rows.length} 題${all > rows.length ? `，略過已存在的 ${all - rows.length} 題` : ''}。`;
  } catch (error) {
    return `⚠️ 筆記已匯入，但寫入總題庫失敗：${error.message}\n再匯入一次並勾選同步即可補上，不會產生重複講次。`;
  }
}

/** 「我的筆記」匯入視窗使用的資料來源（custom_notes、custom_note_subjects）。 */
export function customNoteStore(client) {
  return {
    title: '📥 匯入我的筆記',
    quizLabel: '同步將測驗題目寫入 law_exam_questions 總題庫',
    quizHint: '題目相同者不會重複新增',
    quizDefault: false,
    overwriteHint: '只更新檔案裡有內容的欄位；個人筆記會合併，不會刪掉你原有的區塊。講義或題目若曾自行修改，會換成檔案的版本。',
    extraWarnings: async notes => (await hasAddedLinks(client, 'custom_notes') ? [] : missingLinkWarnings(notes)),
    async loadSubjects() {
      const { data, error } = await client.from('custom_note_subjects').select('subject').order('sort_order').order('created_at');
      if (error) throw error;
      return data.map(item => item.subject);
    },
    async loadExisting(subject) {
      const { data, error } = await client.from('custom_notes').select('id, topic').eq('subject', subject).order('created_at');
      if (error) throw error;
      return data;
    },
    async importNotes({ items, subject, isNew, withQuiz }) {
      const addedReady = await hasAddedLinks(client, 'custom_notes').catch(error => {
        throw new Error('無法確認連結欄位，沒有匯入任何內容：' + error.message);
      });
      if (isNew) {
        const { data: last } = await client.from('custom_note_subjects').select('sort_order').order('sort_order', { ascending: false }).limit(1).maybeSingle();
        const { error } = await client.from('custom_note_subjects').insert({ subject, sort_order: (last?.sort_order ?? -1) + 1 });
        if (error?.code === '23505') throw new Error(`「${subject}」剛剛已經建立，請核對預覽後再匯入一次。`);
        if (error) throw new Error('建立科目失敗：' + error.message);
      }
      let existingRows = [];
      if (items.some(item => item.id)) {
        const { data, error } = await client.from('custom_notes').select('*').eq('subject', subject);
        if (error) throw new Error('讀取既有筆記失敗：' + error.message);
        existingRows = data;
      }
      const rows = customNoteRows(items, subject, existingRows, () => crypto.randomUUID())
        // 欄位還沒建立時不送出，網站仍可照常匯入。
        .map(row => (addedReady ? row : withoutAddedLinks(row)));
      // 新增與更新在同一次寫入完成：失敗時整批都不會變動。
      const { error } = await client.from('custom_notes').upsert(rows, { onConflict: 'id' });
      if (error) throw new Error('匯入失敗，沒有寫入任何筆記：' + error.message);
      const kept = new Set(existingRows.map(row => row.id));
      const updated = rows.filter(row => kept.has(row.id)).length;
      const chosen = items.map(item => item.note);
      const quizCount = chosen.reduce((total, note) => total + note.quiz_questions.length, 0);
      const messages = [`✅ 「${subject}」新增 ${rows.length - updated} 講、更新 ${updated} 講，共 ${quizCount} 題隨堂測驗。`];
      if (!addedReady) messages.push(...missingLinkWarnings(chosen));
      if (withQuiz && quizCount) messages.push(await syncQuestions(client, chosen, subject));
      return messages.join('\n');
    }
  };
}
