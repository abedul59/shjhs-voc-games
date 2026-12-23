import sanitizeHtml from 'sanitize-html';
import { decodeHTML } from 'entities';
import { Marked } from 'marked';

const PLAIN_NOTES_PREFIX = 'law-notes:v1\n';
const RICH_NOTES_PREFIX = 'law-notes:v2\n';
const color = /^(?:#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d.,%\s]+\)|hsla?\([\d.,%\s]+\))$/i;
const length = /^(?:0|\d+(?:\.\d+)?(?:px|pt|em|rem|%|cm|mm|in))$/i;

const formatting = {
  allowedTags: [
    'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'sub', 'sup', 'mark', 'font',
    'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'table', 'caption',
    'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col'
  ],
  allowedAttributes: {
    '*': ['style', 'dir'],
    a: ['href', 'title', 'rel'],
    font: ['color', 'face', 'size'],
    ol: ['start', 'reversed', 'type'],
    ul: ['type'],
    li: ['value'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan', 'scope'],
    col: ['span']
  },
  allowedStyles: {
    '*': {
      color: [color],
      'background-color': [color],
      'font-family': [/^[\p{L}\d ,.\-'"_]+$/u],
      'font-size': [length, /^(?:x{0,2}-small|small|medium|large|x{1,2}-large)$/],
      'font-weight': [/^(?:normal|bold|bolder|lighter|[1-9]00)$/],
      'font-style': [/^(?:normal|italic|oblique)$/],
      'text-decoration': [/^(?:none|underline|line-through|underline line-through)$/],
      'text-align': [/^(?:left|right|center|justify|start|end)$/],
      'white-space': [/^(?:normal|pre|pre-wrap|pre-line|break-spaces)$/],
      'vertical-align': [/^(?:top|middle|bottom|baseline|sub|super)$/],
      'list-style-type': [/^[a-z-]+$/],
      'line-height': [length, /^\d+(?:\.\d+)?$/],
      'margin-left': [length],
      'padding-left': [length],
      'text-indent': [length]
    }
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }) }
};

export function sanitizeLawNote(html) {
  return sanitizeHtml(html, formatting);
}

export function plainLawNoteHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/\r\n?|\n/g, '<br />');
}

const markdown = new Marked({
  gfm: true,
  breaks: true,
  tokenizer: {
    // 中文標點緊鄰 ** 時，標準 Markdown 不視為粗體，因此直接配對成對的 **。
    emStrong(src) {
      const match = /^\*\*(?=\S)([^\n]*?\S)\*\*(?!\*)/.exec(src);
      return match ? { type: 'strong', raw: match[0], text: match[1], tokens: this.lexer.inlineTokens(match[1]) } : false;
    },
    // 縮排段落、底線分隔與「1~3 條」都是一般文字，不套用程式碼、標題或刪除線。
    code() {},
    lheading() {},
    del(src) { return src.startsWith('~~') ? false : undefined; }
  },
  renderer: {
    html({ text }) { return /^<br\s*\/?>$/i.test(text.trim()) ? '<br />' : plainLawNoteHtml(text); }
  }
});

export function looksLikeMarkdown(text) {
  return /^\s*\|?\s*:?-{3,}:?\s*\|[\s|:-]*$/m.test(text)
    || /\*\*(?=\S)[^\n]*?\S\*\*/.test(text)
    || /^ {0,3}(?:#{1,6}\s+\S|```)/m.test(text)
    || /\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/.test(text)
    || (text.match(/^\s*[-*+]\s+\S/gm) || []).length > 1;
}

export function markdownLawNoteHtml(text) {
  const html = markdown.parse(text.replace(/\r\n?/g, '\n'));
  // 筆記以 pre-wrap 顯示，移除標籤間的排版換行，只保留程式碼區塊內的換行。
  return sanitizeLawNote(html.split(/(<pre>[\s\S]*?<\/pre>)/)
    .map(part => part.startsWith('<pre>') ? part : part.replace(/\n/g, '')).join(''));
}

// 有實際排版的網頁內容優先；只有 Markdown 原始碼時（例如 AI 的複製按鈕）轉成格式。
export function pastedLawNoteHtml(rich, plain) {
  const formatted = rich ? sanitizeLawNote(rich) : '';
  if (/<(?:table|ul|ol|h[1-6]|strong|b)\b/i.test(formatted)) return formatted;
  if (looksLikeMarkdown(plain)) return markdownLawNoteHtml(plain);
  return formatted || plainLawNoteHtml(plain);
}

function parseNoteList(value) {
  try {
    const notes = JSON.parse(value);
    if (Array.isArray(notes) && notes.every(note => typeof note === 'string')) return notes;
  } catch {
    // A legacy note may look like JSON while still being ordinary text.
  }
  return null;
}

export function readLawNotes(value, legacyRich = false) {
  if (!value) return [];
  if (value.startsWith(RICH_NOTES_PREFIX)) {
    const notes = parseNoteList(value.slice(RICH_NOTES_PREFIX.length));
    if (notes) return notes.map(sanitizeLawNote);
  }
  if (value.startsWith(PLAIN_NOTES_PREFIX)) {
    const notes = parseNoteList(value.slice(PLAIN_NOTES_PREFIX.length));
    if (notes) return notes.map(plainLawNoteHtml);
  }
  if (legacyRich) {
    const notes = parseNoteList(value);
    if (notes) return notes.map(sanitizeLawNote);
  }
  return [plainLawNoteHtml(value)];
}

function noteText(html) {
  const separated = html.replace(/<br\s*\/?\s*>|<\/(?:p|div|li|tr|td|th|blockquote|h[1-6])>/gi, ' ');
  return decodeHTML(sanitizeHtml(separated, { allowedTags: [], allowedAttributes: {} }));
}

export function writeLawNotes(notes) {
  const filled = notes.filter(note => noteText(note).trim());
  return filled.length ? RICH_NOTES_PREFIX + JSON.stringify(filled) : '';
}

export function displayLawNotes(value) {
  return readLawNotes(value).map(noteText).join('\n\n');
}
