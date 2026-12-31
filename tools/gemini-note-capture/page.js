// 在 Gemini 分頁內執行。selectors 來自設定，畫面改版時可在控制台修改。
const visible = node => Boolean(node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
const all = (list, root = document) => {
  for (const selector of list) {
    let found = [];
    try { found = [...root.querySelectorAll(selector)]; } catch { /* 使用者填錯的選擇器 */ }
    if (found.length) return found;
  }
  return [];
};
const firstVisible = list => {
  for (const selector of list) {
    let found = [];
    try { found = [...document.querySelectorAll(selector)]; } catch { /* 同上 */ }
    const match = found.filter(visible).at(-1);
    if (match) return match;
  }
  return null;
};
const squash = text => text.replace(/[\s\u200b\ufeff]+/g, '');

const KEEP = new Set(['P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'SUB', 'SUP', 'MARK',
  'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'TABLE', 'CAPTION', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD']);
const VOID = new Set(['BR', 'HR']);
const DROP = new Set(['SCRIPT', 'STYLE', 'BUTTON', 'SVG', 'MAT-ICON', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'INPUT', 'TEXTAREA', 'SELECT',
  'SOURCE-FOOTNOTE', 'SOURCES-CAROUSEL', 'SOURCES-CAROUSEL-INLINE', 'SOURCES-LIST', 'MESSAGE-ACTIONS', 'TTS-CONTROL', 'MODEL-THOUGHTS', 'BARD-AVATAR']);
const DROP_CLASS = /(?:^|\s)(?:cdk-visually-hidden|screen-reader-only|code-block-decoration|table-footer|katex-html)(?:\s|$)/;
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function attributes(node) {
  const result = [];
  if (node.tagName === 'A' && /^https?:/.test(node.href)) {
    let link = node.href;
    const url = new URL(link);
    // Google 轉址連結改為真正的目的網址。
    if (/(^|\.)google\.com$/.test(url.hostname) && url.pathname === '/url') {
      const goal = url.searchParams.get('q') || url.searchParams.get('url') || '';
      if (/^https?:/.test(goal)) link = goal;
    }
    result.push(['href', link]);
  }
  for (const name of { TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'], OL: ['start'] }[node.tagName] || []) {
    if (/^\d+$/.test(node.getAttribute(name) || '')) result.push([name, node.getAttribute(name)]);
  }
  return result.map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join('');
}

// 只留下筆記需要的標籤，移除按鈕、圖示與排版用的外層。
function clean(node, preformatted = false) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = preformatted ? node.data : node.data.replace(/[ \t\r\n]+/g, ' ');
    return escapeHtml(text);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const tag = node.tagName.toUpperCase();
  const className = node.getAttribute('class') || '';
  if (DROP.has(tag) || DROP_CLASS.test(className) || node.hidden) return '';
  const math = node.getAttribute('data-math');
  if (math) return `<code>${escapeHtml(math)}</code>`;
  if (VOID.has(tag)) return `<${tag.toLowerCase()}>`;
  const inner = [...node.childNodes].map(child => clean(child, preformatted || tag === 'PRE')).join('');
  if (!KEEP.has(tag)) return inner;
  if (!inner.trim() && !['TD', 'TH'].includes(tag)) return '';
  const name = tag.toLowerCase();
  return `<${name}${attributes(node)}>${inner}</${name}>`;
}

const BLOCK = 'p|h[1-6]|ul|ol|li|blockquote|pre|table|caption|thead|tbody|tfoot|tr|th|td|hr';
// 筆記頁以 pre-wrap 顯示，標籤之間的空白會變成多餘空行。
const tidy = html => html.split(/(<pre>[\s\S]*?<\/pre>)/).map((part, index) => (index % 2 ? part : part
  .replace(new RegExp(`\\s*(</?(?:${BLOCK})(?: [^>]*)?>)\\s*`, 'g'), '$1'))).join('').trim();

function responses(selectors) { return all(selectors.response); }

// 以網址、輸入框與登入按鈕判斷目前能否操作。
function inspect(selectors) {
  const signIn = [...document.querySelectorAll('a[href*="accounts.google.com"]')].some(node => visible(node) && /ServiceLogin|signin/i.test(node.href));
  const list = responses(selectors);
  const last = list.at(-1);
  const content = last && (all(selectors.content, last)[0] || last);
  const text = content ? content.innerText.trim() : '';
  const editor = firstVisible(selectors.editor);
  return {
    url: location.href,
    host: location.host,
    ready: document.readyState === 'complete',
    signIn: signIn || location.host === 'accounts.google.com',
    verify: /\/sorry\//.test(location.pathname),
    editor: Boolean(editor),
    draft: editor ? editor.innerText.trim() : '',
    send: Boolean(firstVisible(selectors.send)),
    generating: Boolean(firstVisible(selectors.stop)),
    count: list.length,
    length: text.length,
    text: text.slice(0, 300),
    alerts: [...document.querySelectorAll('[role="alert"], [role="status"], simple-snack-bar, .mat-mdc-snack-bar-label')]
      .filter(visible).map(node => node.innerText.trim()).filter(Boolean).join('\n').slice(0, 500)
  };
}

function focusEditor(selectors) {
  const editor = firstVisible(selectors.editor);
  if (!editor) return false;
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

// 填入提示；回傳輸入框內容是否與提示相同（不比較空白）。
function fill(selectors, text) {
  if (!focusEditor(selectors)) return false;
  document.execCommand('insertText', false, text);
  return matches(selectors, text);
}

function matches(selectors, text) {
  const editor = firstVisible(selectors.editor);
  return Boolean(editor) && squash(editor.innerText) === squash(text);
}

function send(selectors) {
  const button = firstVisible(selectors.send);
  if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
  button.click();
  return true;
}

// whole：整個對話的所有回答，否則只取最後一則。
function capture(selectors, whole = false) {
  const contents = responses(selectors).slice(whole ? 0 : -1).map(node => all(selectors.content, node)[0] || node);
  if (!contents.length) return null;
  return {
    url: location.href,
    html: contents.map(node => tidy(clean(node))).filter(Boolean).join('<hr>'),
    text: contents.map(node => node.innerText.trim()).join('\n\n'),
    code: contents.flatMap(content => [...content.querySelectorAll('pre')].map(node => node.textContent.trim()).filter(Boolean))
  };
}

// 捲到最前面，讓較早的回答載入；回傳目前的回答數。
function loadEarlier(selectors) {
  const list = responses(selectors);
  list[0]?.scrollIntoView({ block: 'end' });
  list[0]?.scrollIntoView({ block: 'start' });
  return list.length;
}

// ---- 模型與工具選單 ----

// 可見文字，不含圖示字型的名稱（例如 chevron_right）。
function lines(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const result = [];
  while (walker.nextNode()) {
    const text = walker.currentNode.data.replace(/\s+/g, ' ').trim();
    if (text && !walker.currentNode.parentElement.closest('mat-icon, [class*="google-symbols"], [class*="material-icons"], script, style')) result.push(text);
  }
  return result;
}
const point = node => {
  node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, text: lines(node).join(' ') };
};
const MENU_ITEM = '[role^="menuitem"], [role="option"], [role="menu"] button, .mat-mdc-menu-item, .cdk-overlay-container button, .cdk-overlay-container [role="button"]';
const menuItems = () => [...document.querySelectorAll(MENU_ITEM)].filter(visible)
  .filter((node, _index, list) => !list.some(other => other !== node && node.contains(other)));
// 圖示可能以文字、屬性或 class 表示名稱。
const hasIcon = (node, pattern) => [...node.querySelectorAll('mat-icon, [class*="google-symbols"], [class*="material-icons"], [data-mat-icon-name], [fonticon], svg')].filter(visible)
  .some(icon => pattern.test([icon.textContent, icon.getAttribute('fonticon'), icon.getAttribute('data-mat-icon-name'), icon.getAttribute('aria-label')].join(' ')));
const describe = node => ({
  ...point(node),
  title: lines(node)[0] || '', note: lines(node).slice(1).join(' '),
  locked: hasIcon(node, /\block/i) || node.disabled === true || node.getAttribute('aria-disabled') === 'true',
  selected: ['aria-checked', 'aria-selected', 'aria-current'].some(name => node.getAttribute(name) === 'true') || hasIcon(node, /\bcheck(?:_|\b)/i)
});
const same = (text, names) => names.some(name => text.toLowerCase() === name.toLowerCase());

// 依名稱尋找已展開選單中的項目。
function findItem(names) {
  const item = menuItems().find(node => { const text = lines(node); return same(text.join(' '), names) || text.some(line => same(line, names)) || same(node.getAttribute('aria-label') || '', names); });
  return item ? describe(item) : null;
}
const readItems = () => menuItems().map(describe).filter(item => item.title);

// 輸入區：從輸入框往外找，直到包含兩個以上的按鈕。
function composer(selectors) {
  let node = firstVisible(selectors.editor);
  for (let depth = 0; node && depth < 12; depth += 1, node = node.parentElement) {
    if ([...node.querySelectorAll('button')].filter(visible).length > 1) return node;
  }
  return null;
}
// 可能的工具選單按鈕：設定的選擇器優先，其次為輸入區最左側的按鈕（＋）。
function toolButtons(selectors) {
  const area = composer(selectors);
  const buttons = area ? [...area.querySelectorAll('button')].filter(visible).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left) : [];
  return [...new Set([firstVisible(selectors.tools), buttons[0]].filter(Boolean))].map(point);
}
function modelButton(selectors) {
  const top = [...document.querySelectorAll('button, [role="button"], [aria-haspopup]')]
    .filter(node => visible(node) && node.getBoundingClientRect().top < 120 && /^Gemini(\s|$)/.test(lines(node).join(' ')));
  const button = firstVisible(selectors.model) || top.at(-1);
  return button ? point(button) : null;
}
// 選取工具後，輸入區會出現該工具的名稱。
function toolActive(selectors, names) {
  const area = composer(selectors);
  if (!area) return false;
  const texts = [...lines(area), ...[...area.querySelectorAll('[aria-label], [placeholder], [data-placeholder]')].filter(visible)
    .flatMap(node => ['aria-label', 'placeholder', 'data-placeholder'].map(name => node.getAttribute(name) || ''))];
  return texts.some(text => names.some(name => text.toLowerCase().includes(name.toLowerCase())));
}
