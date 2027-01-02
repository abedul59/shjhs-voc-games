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
  // 以圖片呈現的 Emoji 保留為文字。
  if (tag === 'IMG') return /\p{Extended_Pictographic}/u.test(node.alt || '') && node.alt.length <= 12 ? escapeHtml(node.alt) : '';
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

// 回答完成後，下方才會出現讚、分享、複製等按鈕（程式碼區塊內的複製按鈕不算）。
function hasActions(response, content) {
  const label = /複製|讚|喜歡|良好|不佳|分享|重新產生|重做|copy|good response|bad response|share|redo/i;
  return [...response.querySelectorAll('message-actions button, button')].some(node => visible(node) && !content.contains(node)
    && (node.closest('message-actions') || label.test(node.getAttribute('aria-label') || '') || /thumb_|content_copy/.test(node.textContent)));
}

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
    finished: Boolean(last) && hasActions(last, content),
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
// 項目左側的圖示；名稱無法辨識時回傳 unknown。
function leadingIcon(node) {
  const left = node.getBoundingClientRect().left + node.getBoundingClientRect().width * 0.3;
  const icon = [...node.querySelectorAll('mat-icon, svg, img, i, [class*="google-symbols"], [class*="material-icons"]')]
    .find(item => visible(item) && item.getBoundingClientRect().width > 4 && item.getBoundingClientRect().left < left && getComputedStyle(item).opacity !== '0');
  if (!icon) return '';
  const holder = icon.closest('mat-icon') || icon;
  const name = [holder.textContent, ...['fonticon', 'data-mat-icon-name', 'aria-label', 'name', 'src', 'class'].map(key => holder.getAttribute(key) || '')].join(' ');
  return /lock/i.test(name.replace(/\b\w*(?:b|c)lock\w*/gi, word => (/^lock/i.test(word) ? word : ''))) ? 'lock' : /check|done/i.test(name) ? 'check' : 'unknown';
}
const describe = node => ({
  ...point(node),
  title: lines(node)[0] || '', note: lines(node).slice(1).join(' '), icon: leadingIcon(node),
  locked: leadingIcon(node) === 'lock' || node.disabled === true || node.getAttribute('aria-disabled') === 'true',
  selected: ['aria-checked', 'aria-selected', 'aria-current'].some(name => node.getAttribute(name) === 'true') || leadingIcon(node) === 'check' || hasIcon(node, /\bcheck(?:_|\b)/i)
});
const same = (text, names) => names.some(name => text.toLowerCase() === name.toLowerCase());

// 依名稱尋找已展開選單中的項目。
const itemNode = names => menuItems().find(node => { const text = lines(node); return same(text.join(' '), names) || text.some(line => same(line, names)) || same(node.getAttribute('aria-label') || '', names); });
function findItem(names) {
  const item = itemNode(names);
  return item ? describe(item) : null;
}
// 滑鼠點擊沒有作用時的替代方式。
function pressItem(names) {
  const item = itemNode(names);
  item?.click();
  return Boolean(item);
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
// 可能的模型按鈕。文字會隨設定改變，例如「Gemini Hydrogen」或「Hydrogen 中等」，因此也嘗試上方其他選單按鈕。
function modelButtons(selectors) {
  const label = node => lines(node).join(' ');
  const top = [...document.querySelectorAll('button, [role="button"], [aria-haspopup]')]
    .filter(node => visible(node) && node.getBoundingClientRect().top < 120 && label(node) && !node.closest('a[href]') && !/@|帳戶|Account/.test(node.getAttribute('aria-label') || ''));
  const popup = top.filter(node => node.matches('[aria-haspopup]') || node.querySelector('[aria-haspopup]'));
  return [...new Set([firstVisible(selectors.model), ...top.filter(node => /^Gemini(\s|$)/.test(label(node))),
    ...top.filter(node => /(低|中等?|高|Low|Medium|High)$/.test(label(node))), ...popup].filter(Boolean))].slice(0, 5).map(point);
}
// 整個輸入框，包含上方的工具標籤；往外找到高度仍像輸入框的最外層。
function inputBox(selectors) {
  let node = composer(selectors);
  while (node?.parentElement && node.parentElement !== document.body && node.parentElement.getBoundingClientRect().height <= 360) node = node.parentElement;
  return node;
}
// 工具是否啟用的線索。strong：提示文字或取消按鈕；count：與標籤同名的文字數，用來比較按下前後。
function toolEvidence(selectors, names, chips, hints) {
  const box = inputBox(selectors);
  if (!box) return { strong: false, count: 0 };
  const labels = [...box.querySelectorAll('[aria-label], [placeholder], [data-placeholder]')].filter(visible)
    .flatMap(node => ['aria-label', 'placeholder', 'data-placeholder'].map(name => node.getAttribute(name) || ''));
  const texts = lines(box);
  return {
    strong: [...labels, ...texts].some(text => hints.some(hint => text.toLowerCase().includes(hint.toLowerCase())))
      || labels.some(text => /取消|移除|關閉|deselect|remove/i.test(text) && names.some(name => text.toLowerCase().includes(name.toLowerCase()))),
    count: texts.filter(text => same(text, [...names, ...chips])).length
  };
}

const address = () => location.href;
// 右上角帳號按鈕的說明，例如「Google 帳戶：王小明 (name@gmail.com)」。
function accountEmail() {
  const text = [...document.querySelectorAll('[aria-label*="@"]')].filter(visible).map(node => node.getAttribute('aria-label')).find(label => /Google/.test(label));
  return /[^\s@()（）：:]+@[^\s@()（）]+/.exec(text || '')?.[0] || '';
}
function pressStop(selectors) {
  const button = firstVisible(selectors.stop);
  button?.click();
  return Boolean(button);
}

// 最後一則回答附帶的建議選項：「是」按鈕與寫著問題的文字方塊。排除讚、複製、來源等功能按鈕。
const FUNCTION_LABEL = /^(?:複製|分享|匯出|下載|編輯|重試|重做|重新產生|更多選項|顯示思|隱藏|收合|展開|朗讀|聆聽|收聽|來源|資料來源|意見|回報|檢舉|升級|試用|登入|取消|停止|新對話|前往|開啟|捲動|copy|share|export|download|edit|retry|redo|show|hide|expand|collapse|listen|sources?|report|upgrade|sign in|cancel|stop|scroll|open)/i;
function optionButtons(selectors) {
  const last = responses(selectors).at(-1);
  const box = inputBox(selectors);
  if (!last) return [];
  return [...document.querySelectorAll('button, [role="button"]')].filter(node => {
    const text = lines(node).join(' ');
    return visible(node) && !node.disabled && text && !box?.contains(node)
      && (last.contains(node) || last.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
      && !node.matches('[aria-haspopup], [aria-expanded]')
      && !node.closest('message-actions, model-thoughts, code-block, table-block, table, pre, sources-list, source-footnote, sources-carousel-inline, .cdk-overlay-container, [role="menu"], [role="dialog"], nav, header')
      && !FUNCTION_LABEL.test(text) && !FUNCTION_LABEL.test(node.getAttribute('aria-label') || '');
  });
}
const readOptions = selectors => [...new Set(optionButtons(selectors).map(node => lines(node).join(' ')))];
function pressOption(selectors, text) {
  const button = optionButtons(selectors).filter(node => lines(node).join(' ') === text).at(-1);
  if (!button) return false;
  button.scrollIntoView({ block: 'center' });
  button.click();
  return true;
}

// ---- 測驗面板 ----
// 依畫面文字與結構辨識（A. B. C. D. 選項、「第 1 題」或「1/4」、「繼續」），不依賴 class 名稱。
const NEXT_LABEL = /^(?:繼續|下一題|下一步|完成|提交|送出答案|檢查答案|查看結果|顯示結果|continue|next|finish|submit|check|see results)$/i;
const RESULT_LABEL = /^(?:參加其他測驗|再測驗一次|重新測驗|重新作答|take another quiz|retake quiz|try again)$/i;
const buttonText = node => lines(node).join(' ');
const visibleTexts = (root, before = null) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const result = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (before && (before.contains(node) || before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
    if (node.data.trim() && visible(node.parentElement) && !node.parentElement.closest('mat-icon, [class*="google-symbols"], [class*="material-icons"], script, style')) result.push(node.data.replace(/\s+/g, ' '));
  }
  return result;
};
// 往外找到不含輸入框與其他回答的最外層，即測驗面板本身。
function quizRoot(selectors, node) {
  const outside = [...selectors.editor, ...selectors.response].flatMap(selector => { try { return [...document.querySelectorAll(selector)]; } catch { return []; } });
  let root = node;
  while (root.parentElement && root.parentElement !== document.body && !outside.some(item => root.parentElement.contains(item))) root = root.parentElement;
  return root;
}
function findQuiz(selectors) {
  const buttons = [...document.querySelectorAll('button, [role="button"]')].filter(visible);
  const result = buttons.find(node => RESULT_LABEL.test(buttonText(node)));
  if (result) return { root: quizRoot(selectors, result), options: [], result: true };
  for (const next of buttons.filter(node => NEXT_LABEL.test(buttonText(node)))) {
    const root = quizRoot(selectors, next);
    const marks = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const match = /^\s*([A-F])\s*[.．、)）](?:\s|$)/.exec(walker.currentNode.data);
      const node = walker.currentNode.parentElement;
      if (match && match[1] === 'ABCDEF'[marks.length] && visible(node)) marks.push({ letter: match[1], node });
    }
    if (marks.length < 2 || !/第\s*\d+\s*題|question\s*\d+|\d+\s*\/\s*\d+/i.test(visibleTexts(root).join(' '))) continue;
    // 每個選項取「只包含自己標號」的最外層。
    const options = marks.map(({ letter, node }) => {
      let box = node;
      while (box.parentElement && box.parentElement !== root && !marks.some(other => other.node !== node && box.parentElement.contains(other.node)) && !box.parentElement.contains(next)) box = box.parentElement;
      return { letter, node, box };
    });
    return { root, options, next, result: false };
  }
  return null;
}
function quizPanel(selectors) {
  const quiz = findQuiz(selectors);
  if (!quiz) return null;
  return {
    result: quiz.result,
    html: quiz.result ? tidy(clean(quiz.root)) : '',
    heading: quiz.result ? '' : visibleTexts(quiz.root, quiz.options[0].box).join(''),
    options: quiz.options.map(({ letter, box }) => ({ letter, texts: visibleTexts(box) }))
  };
}
// 第一次以網頁事件點擊；mouse 為真時回傳位置，改由滑鼠點擊。
function quizOption(selectors, index, mouse = false) {
  const option = findQuiz(selectors)?.options[index];
  if (!option) return null;
  if (mouse) return point(option.node);
  option.node.scrollIntoView({ block: 'center' });
  option.node.click();
  return true;
}
function quizNext(selectors, mouse = false) {
  const next = findQuiz(selectors)?.next;
  if (!next) return null;
  if (mouse) return point(next);
  next.click();
  return true;
}
function closeQuiz(selectors) {
  const quiz = findQuiz(selectors);
  if (!quiz) return false;
  const label = node => [buttonText(node), ...['aria-label', 'mattooltip', 'title'].map(name => node.getAttribute(name) || ''),
    ...(node.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean).map(id => document.getElementById(id)?.textContent || '')].join(' ');
  const buttons = [...quiz.root.querySelectorAll('button, [role="button"]')].filter(visible);
  const button = buttons.find(node => /關閉面板|close panel/i.test(label(node))) || buttons.find(node => /關閉|close/i.test(label(node)))
    || buttons.find(node => !buttonText(node) && !/分享|share/i.test(label(node)));
  button?.click();
  return Boolean(button);
}

// 上方模型按鈕目前的文字；設定的選擇器可能失效，因此取所有候選按鈕。
const modelLabel = () => [...document.querySelectorAll('button, [role="button"], [aria-haspopup]')]
  .filter(node => visible(node) && node.getBoundingClientRect().top < 120).map(node => lines(node).join(' ')).filter(text => text.length < 60).join(' ');

// 診斷用：只收集上方按鈕、輸入區、已展開選單與測驗面板的結構，不含對話內容、側邊欄與帳號。
function outline(selectors) {
  const secret = /[^\s@]+@[^\s@]+/g;
  const dump = (node, depth = 0) => {
    if (node.nodeType === Node.TEXT_NODE) return node.data.trim() ? '  '.repeat(depth) + JSON.stringify(node.data.trim().slice(0, 60).replace(secret, '（略）')) + '\n' : '';
    if (node.nodeType !== Node.ELEMENT_NODE || depth > 24) return '';
    if (/帳戶|Account/i.test(node.getAttribute('aria-label') || '') || ['STYLE', 'SCRIPT', 'PATH'].includes(node.tagName.toUpperCase())) return '';
    const names = ['id', 'class', 'role', 'aria-label', 'aria-haspopup', 'aria-expanded', 'aria-checked', 'aria-selected', 'aria-disabled', 'disabled', 'data-test-id', 'fonticon', 'data-mat-icon-name', 'placeholder', 'data-placeholder'];
    const text = names.filter(name => node.hasAttribute(name)).map(name => ` ${name}="${node.getAttribute(name).slice(0, 120).replace(secret, '（略）')}"`).join('');
    const own = `${'  '.repeat(depth)}<${node.tagName.toLowerCase()}${text}${visible(node) ? '' : ' [隱藏]'}>\n`;
    if (node.matches('.ql-editor')) return own;
    return own + [...node.childNodes].map(child => dump(child, depth + 1)).join('');
  };
  const top = [...document.querySelectorAll('button, [role="button"], [aria-haspopup]')].filter(node => visible(node) && node.getBoundingClientRect().top < 120);
  const menus = [...document.querySelectorAll('.cdk-overlay-container, [role="menu"], [role="listbox"], [popover], dialog')].filter(node => !node.parentElement.closest('.cdk-overlay-container, [role="menu"], [role="listbox"], [popover], dialog'));
  const quiz = findQuiz(selectors);
  const panels = quiz ? [quiz.root] : [...document.querySelectorAll('immersive-panel, [class*="immersive"], [class*="quiz"]')].filter((node, _index, list) => visible(node) && !list.some(other => other !== node && other.contains(node)));
  const area = composer(selectors);
  return ['【上方按鈕】', ...top.map(node => dump(node)), '【輸入區】', area ? dump(area) : '找不到', '【選單】', ...menus.map(node => dump(node)),
    '【測驗面板】', ...panels.map(node => dump(node))].join('\n').slice(0, 200000);
}
