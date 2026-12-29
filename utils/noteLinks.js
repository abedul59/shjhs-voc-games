import { decodeHTML } from 'entities';

/**
 * 講次的資源連結：名稱、圖示與順序都以此為準，匯入、編輯頁與閱讀頁共用。
 * added 表示 20261229_note_resource_links.sql 新增的欄位，資料庫可能還沒有。
 */
export const NOTE_LINKS = [
  { key: 'class_video_link', icon: '▶️', label: '影片' },
  { key: 'notebook_audio_link', icon: '🎧', label: '聲音' },
  { key: 'document_link', icon: '📄', label: '簡報' },
  { key: 'notebook_infographic_link', icon: '📊', label: '圖表' },
  { key: 'notebook_quiz_link', icon: '📝', label: '測驗' },
  { key: 'notebook_flashcard_link', icon: '📇', label: '學習卡' },
  { key: 'notebook_overall_link', icon: '📁', label: '整體資源' },
  { key: 'report_link', icon: '📑', label: '報告', added: true },
  { key: 'mindmap_link', icon: '🧠', label: '心智圖', added: true },
  { key: 'comic_link', icon: '💬', label: '漫畫', added: true },
  { key: 'website_link', icon: '🌐', label: '網站', added: true },
  { key: 'slides_file_link', icon: '📽️', label: '簡報檔（PowerPoint）', added: true },
  { key: 'merged_document_link', icon: '📚', label: '整合文件', added: true },
  { key: 'ebook_link', icon: '📱', label: '電子書（EPUB）', added: true }
];
const ADDED_KEYS = NOTE_LINKS.filter(link => link.added).map(({ key }) => key);

export function safeNoteUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export const emptyNoteLinks = () => Object.fromEntries(NOTE_LINKS.map(({ key }) => [key, '']));
export const noteLinkCount = note => NOTE_LINKS.filter(({ key }) => safeNoteUrl(note[key])).length;
export const withoutAddedLinks = row => Object.fromEntries(Object.entries(row).filter(([key]) => !ADDED_KEYS.includes(key)));

/** 儲存前檢查網址；有錯時傳回提示文字。 */
export function noteLinkError(form) {
  const wrong = NOTE_LINKS.filter(({ key }) => String(form[key] ?? '').trim() && !safeNoteUrl(form[key]));
  return wrong.length ? `「${wrong.map(({ label }) => label).join('、')}」的網址格式不正確，請填入 http:// 或 https:// 開頭的完整網址。` : '';
}

/** 資料表是否已有新增的連結欄位。只有確定缺少欄位時才傳回 false，其他錯誤照常丟出。 */
export async function hasAddedLinks(client, table) {
  const { error } = await client.from(table).select(ADDED_KEYS.join(', ')).limit(1);
  if (!error) return true;
  if (['42703', 'PGRST204'].includes(error.code)) return false;
  throw error;
}

const ANCHOR = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>[\s\S]*?<\/a>/gi;
const anchorUrl = (double, single) => safeNoteUrl(decodeHTML(double ?? single ?? ''));

/** 欄位尚未建立時的提示；另指出「網址」分頁也沒有收錄、因而不會匯入的連結。 */
export function missingLinkWarnings(notes) {
  let total = 0;
  let lost = 0;
  for (const note of notes) {
    const listed = new Set([...(note.associated_urls || '').matchAll(ANCHOR)].map(match => anchorUrl(match[1], match[2])));
    const urls = ADDED_KEYS.map(key => safeNoteUrl(note[key])).filter(Boolean);
    total += urls.length;
    lost += urls.filter(url => !listed.has(url)).length;
  }
  const warnings = total ? ['資料庫尚未建立新的連結欄位，報告、心智圖等連結暫時顯示在「網址」分頁。'] : [];
  if (lost) warnings.push(`其中 ${lost} 個連結沒有列在檔案的「網址」內容裡，這次不會匯入。`);
  return warnings;
}

const MARK = '\uE000';
const BLOCK_TAG = /(<\/?(?:p|div|li|ul|ol|br|hr|h[1-6]|blockquote|table|thead|tbody|tr|td|th)\b[^>]*>)/i;
const EMPTY_BLOCK = /<(p|div|li|ul|ol|blockquote|span|strong|b|em|i|u)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/gi;
const letters = text => text.replace(/[^\p{L}]/gu, '');
const LABELS = new Set(NOTE_LINKS.map(({ label }) => letters(label)));
// 移除連結後只剩編號、符號或「報告：」這類標籤。
const isOnlyLabel = text => !letters(text) || LABELS.has(letters(text)) || /^[^。！？\n]{1,30}[：:]\s*$/.test(text.trim());

/** 「網址」分頁顯示用：隱藏已有資源按鈕的連結。只影響畫面，不改資料庫內容。 */
export function urlsWithoutButtons(html, note) {
  const buttons = new Set(NOTE_LINKS.map(({ key }) => safeNoteUrl(note?.[key])).filter(Boolean));
  const marked = (html || '').replace(ANCHOR, (anchor, double, single) => (buttons.has(anchorUrl(double, single)) ? MARK : anchor));
  if (!marked.includes(MARK)) return html || '';
  const parts = marked.split(BLOCK_TAG);
  parts.forEach((part, index) => {
    if (!part.includes(MARK)) return;
    const text = decodeHTML(part.replace(/<[^>]*>/g, '').replaceAll(MARK, ''));
    if (/<a\b/i.test(part) || !isOnlyLabel(text)) {
      parts[index] = part.replaceAll(MARK, '');
      return;
    }
    parts[index] = (part.match(/<[^>]*>/g) || []).join('');
    if (/^<br/i.test(parts[index + 1] || '')) parts[index + 1] = '';
  });
  let result = parts.join('');
  for (let previous; previous !== result;) {
    previous = result;
    result = result.replace(EMPTY_BLOCK, '');
  }
  return result.trim();
}
