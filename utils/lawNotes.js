import sanitizeHtml from 'sanitize-html';
import { decodeHTML } from 'entities';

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
