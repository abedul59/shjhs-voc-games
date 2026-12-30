import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  'foundation-project': {
    why: '這個專案把前面的基礎組合成可以實際使用的學習清單：新增、完成、篩選、刪除後復原，並在重新整理後保留資料。先決定資料模型，再寫邏輯，最後才處理畫面，會比邊做邊改容易。\n\n資料只保存一份 items；剩餘數量、篩選結果都以 $derived 計算。所有規則放在 todos.svelte.js，元件只負責呼叫操作與顯示，因此可以不渲染畫面就測試。儲存在 localStorage 的資料必須先檢查，因為它可能損壞或來自舊版本。\n\n刪除採用「先刪除、可復原」，通常比每次都跳出確認視窗更順手。復原要放回原來的位置，而不是加到最後。完成後的檢查項目包括：只用鍵盤操作、手機寬度、空清單、很長的名稱，以及儲存空間不可用時仍能運作。',
    code: c`// 檔案：src/todos.svelte.js
const KEY = 'todos:v1';
const valid = item => typeof item?.id === 'string' && typeof item.title === 'string' && typeof item.done === 'boolean';

export class Todos {
  items = $state([]);
  filter = $state('all');
  removed = $state.raw(null);
  left = $derived(this.items.filter(i => !i.done).length);
  shown = $derived(this.items.filter(i => this.filter === 'all' || i.done === (this.filter === 'done')));
  #storage;

  constructor(storage) {
    this.#storage = storage;
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      if (Array.isArray(saved)) this.items = saved.filter(valid);          // 忽略損壞的項目
    } catch { /* 使用空清單 */ }
  }
  #save() {
    try { this.#storage.setItem(KEY, JSON.stringify(this.items)); } catch { /* 空間不足仍可繼續使用 */ }
  }
  add(title) {
    const text = title.trim();
    if (!text) return '請輸入內容';
    if (this.items.some(i => i.title === text)) return '已有相同項目';
    this.items.push({ id: crypto.randomUUID(), title: text, done: false });
    this.#save();
    return '';
  }
  toggle(id) {
    const item = this.items.find(i => i.id === id);
    if (item) { item.done = !item.done; this.#save(); }
  }
  remove(id) {
    const index = this.items.findIndex(i => i.id === id);
    if (index < 0) return;
    this.removed = { item: $state.snapshot(this.items[index]), index };
    this.items.splice(index, 1);
    this.#save();
  }
  undo() {
    if (!this.removed) return;
    this.items.splice(this.removed.index, 0, this.removed.item);           // 放回原位置
    this.removed = null;
    this.#save();
  }
}
<!-- 檔案：src/App.svelte -->
<script>
  import { Todos } from './todos.svelte.js';
  const todos = new Todos(localStorage);
  let title = $state('');
  let error = $state('');

  function submit(event) {
    event.preventDefault();
    error = todos.add(title);
    if (!error) title = '';
  }
</script>

<h1>學習清單</h1>
<form onsubmit={submit}><label>項目 <input bind:value={title} /></label><button>新增</button></form>
{#if error}<p role="alert">{error}</p>{/if}

{#each [['all', '全部'], ['open', '未完成'], ['done', '已完成']] as [key, label] (key)}
  <button aria-pressed={todos.filter === key} onclick={() => (todos.filter = key)}>{label}</button>
{/each}
<ul>
  {#each todos.shown as item (item.id)}
    <li>
      <label><input type="checkbox" checked={item.done} onchange={() => todos.toggle(item.id)} /> {item.title}</label>
      <button aria-label="刪除 {item.title}" onclick={() => todos.remove(item.id)}>刪除</button>
    </li>
  {:else}<li>沒有項目</li>{/each}
</ul>
<p>剩下 {todos.left} 項</p>
{#if todos.removed}<p role="status">已刪除 {todos.removed.item.title} <button onclick={() => todos.undo()}>復原</button></p>{/if}`,
    out: '學習清單\n項目 新增\n全部 未完成 已完成\n沒有項目\n剩下 0 項\n▶ 在「項目」輸入「Runes」\n學習清單\n項目 新增\n全部 未完成 已完成\n沒有項目\n剩下 0 項\n▶ 按「新增」\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\n剩下 1 項\n▶ 在「項目」輸入「Props」\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\n剩下 1 項\n▶ 按鍵 Enter\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\nProps 刪除\n剩下 2 項\n▶ 按「Runes」\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\nProps 刪除\n剩下 1 項\n▶ 按「刪除 Runes」\n學習清單\n項目 新增\n全部 未完成 已完成\nProps 刪除\n剩下 1 項\n已刪除 Runes 復原\n▶ 按「復原」\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\nProps 刪除\n剩下 1 項\n▶ 按「已完成」\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\n剩下 1 項\n▶ 開啟 /\n學習清單\n項目 新增\n全部 未完成 已完成\nRunes 刪除\nProps 刪除\n剩下 1 項',
    walk: ['復原後 Runes 回到第一個位置，完成狀態也保留。', '重新開啟頁面後資料仍在，篩選則回到預設。', '輸入錯誤時保留文字，成功後才清空。', 'Todos 接收 storage 參數，測試時可以使用假的儲存空間。'],
    traps: [['從儲存空間讀取後直接使用', '舊版或損壞的資料會讓畫面出錯。逐筆檢查格式。'], ['把篩選後的清單另外存成 $state', '修改後容易不同步。使用 $derived 計算。']],
    task: ['寫出 removeAt(items, id)：回傳 { items, removed }，items 為刪除後的新陣列，removed 為 { item, index }；找不到時 removed 為 null，並回傳原陣列。', c`export function removeAt(items, id) {
  const index = items.findIndex(item => item.id === id);
  if (index < 0) return { items, removed: null };
  return {
    items: items.toSpliced(index, 1),
    removed: { item: items[index], index }
  };
}`, ['items.findIndex', 'index < 0', 'items.toSpliced(index, 1)', 'removed: { item: items[index], index }'], 'toSpliced 不會修改原陣列，並回傳新的陣列。'],
    quiz: ['「剩下幾項」應該如何取得？', ['另外存一個數字，並在每次操作時更新', '由 items 以 $derived 計算', '存入 localStorage', '向伺服器查詢'], 1, '由唯一的資料來源計算，永遠不會與清單不一致。'],
    test: { cases: ['新增、完成後重新建立，資料應保留。', '刪除第一項後復原，要回到原位。', '損壞的儲存內容與空白輸入不能造成錯誤。'], code: t`// 檔案：todos.svelte.js
export class Todos {
  items = $state([]);
  left = $derived(this.items.filter(i => !i.done).length);
  #removed = null;
  #storage;
  constructor(storage) {
    this.#storage = storage;
    try { const saved = JSON.parse(storage.getItem('todos')); if (Array.isArray(saved)) this.items = saved.filter(i => typeof i?.title === 'string'); } catch { /* 空清單 */ }
  }
  #save() { this.#storage.setItem('todos', JSON.stringify(this.items)); }
  add(title) {
    if (!title.trim()) return '請輸入內容';
    this.items.push({ id: crypto.randomUUID(), title: title.trim(), done: false });
    this.#save();
    return '';
  }
  toggle(index) { this.items[index].done = !this.items[index].done; this.#save(); }
  remove(index) { this.#removed = { item: $state.snapshot(this.items[index]), index }; this.items.splice(index, 1); this.#save(); }
  undo() { if (this.#removed) this.items.splice(this.#removed.index, 0, this.#removed.item); this.#removed = null; this.#save(); }
}
// 檔案：todos.svelte.test.js
import { Todos } from './todos.svelte.js';
const memory = (todos = null) => ({ todos, getItem() { return this.todos; }, setItem(_, value) { this.todos = value; } });

test('保存並重新載入', () => {
  const storage = memory();
  const todos = new Todos(storage);
  todos.add(' Runes ');
  todos.add('Props');
  todos.toggle(0);
  const again = new Todos(storage);
  expect(again.items.map(i => [i.title, i.done])).toEqual([['Runes', true], ['Props', false]]);
  expect(again.left).toBe(1);
});

test('復原到原位置', () => {
  const todos = new Todos(memory());
  ['A', 'B', 'C'].forEach(title => todos.add(title));
  todos.remove(0);
  todos.undo();
  todos.undo();
  expect(todos.items.map(i => i.title)).toEqual(['A', 'B', 'C']);
});

test('不合法的內容', () => {
  expect(new Todos(memory('{壞掉')).items.length).toBe(0);
  expect(new Todos(memory('[null,{"title":1},{"title":"A","done":false}]')).items.length).toBe(1);
  expect(new Todos(memory()).add('   ')).toBe('請輸入內容');
});`, debug: '畫面與儲存內容不同時，在 #save 中印出內容，確認每個操作都有呼叫它。\n\n修改資料格式後，先將舊資料放入 localStorage 測試；必要時更換 KEY 的版本並撰寫轉換。', quiz: ['把規則放在 todos.svelte.js 而不是元件中，最大的好處是什麼？', ['不需要渲染畫面就能測試', '檔案數量變少', '自動取得雲端備份', '可以省略 key'], 0, '邏輯與畫面分離，測試更快，也能在不同畫面重複使用。'] }
  },
  'component-library-project': {
    why: '元件庫的使用者是其他開發者，因此「介面」比外觀更重要。先決定元件負責什麼、哪些可以自訂，並保持命名一致，例如所有元件都使用 value、onchange 與 children。介面一旦公開，改名就會影響所有使用者。\n\n顏色與間距以 CSS 自訂屬性提供，使用者只要改變變數就能更換主題，不必覆寫內部 class。元件樣式限定在自己的範圍內，因此內部 class 可以自由調整。鍵盤操作與 ARIA 由元件庫統一處理，例如分頁籤要支援方向鍵、Home 與 End，並且只有目前項目可用 Tab 進入。\n\n以 npx sv create 選擇 library 樣板，src/lib 是套件內容，src/routes 是展示網站；svelte-package 會產生 dist 與型別檔。Svelte 應列為 peerDependencies，避免安裝兩份。發布前以 npm pack --dry-run 檢查檔案，並依語意化版本：修正為 patch、相容的新功能為 minor、破壞相容則為 major。',
    code: c`<!-- 檔案：src/lib/Tabs.svelte -->
<script>
  /** @type {{ tabs: { id: string, label: string, disabled?: boolean }[], value?: string, label: string, onchange?: (id: string) => void, panel: import('svelte').Snippet<[string]> }} */
  let { tabs, value = $bindable(), label, onchange, panel } = $props();
  const uid = $props.id();
  const enabled = $derived(tabs.filter(tab => !tab.disabled));
  const active = $derived(enabled.find(tab => tab.id === value)?.id ?? enabled[0]?.id);
  const buttons = $state({});

  function select(id) {
    if (id !== active) { value = id; onchange?.(id); }
    buttons[id].focus();
  }
  function onkeydown(event) {
    const index = enabled.findIndex(tab => tab.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: enabled.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(enabled.at(next % enabled.length).id);                 // 在兩端循環，-1 代表最後一個
  }
</script>

<div role="tablist" aria-label={label} tabindex="-1" {onkeydown}>
  {#each tabs as tab (tab.id)}
    <button bind:this={buttons[tab.id]} role="tab" id="{uid}-{tab.id}" disabled={tab.disabled}
      aria-selected={tab.id === active} aria-controls="{uid}-panel" tabindex={tab.id === active ? 0 : -1}
      onclick={() => select(tab.id)}>{tab.label}</button>
  {/each}
</div>
<div role="tabpanel" id="{uid}-panel" aria-labelledby="{uid}-{active}" tabindex="0">{@render panel(active)}</div>

<style>
  [role='tab'] { padding: 0.5rem 1rem; border: 0; border-bottom: 2px solid transparent; background: none; font: inherit; }
  [aria-selected='true'] { border-color: var(--tabs-accent, #2563eb); color: var(--tabs-accent, #2563eb); }
</style>
// 檔案：src/lib/index.js
export { default as Tabs } from './Tabs.svelte';
<!-- 檔案：src/App.svelte -->
<script>
  import { Tabs } from './lib/index.js';
  let current = $state('intro');
  let changes = $state([]);
  const tabs = [{ id: 'intro', label: '概述' }, { id: 'old', label: '停用', disabled: true }, { id: 'code', label: '程式' }, { id: 'test', label: '測試' }];
</script>

<div style="--tabs-accent: seagreen">
  <Tabs {tabs} label="課程內容" bind:value={current} onchange={id => changes.push(id)}>
    {#snippet panel(id)}<p>內容：{id}</p>{/snippet}
  </Tabs>
</div>
<p>選擇：{current}；變更：{changes.join('、') || '無'}</p>`,
    out: '概述 停用 程式 測試\n內容：intro\n選擇：intro；變更：無\n▶ 按鍵 Tab\n概述 停用 程式 測試\n內容：intro\n選擇：intro；變更：無\n▶ 按鍵 ArrowRight\n概述 停用 程式 測試\n內容：code\n選擇：code；變更：code\n▶ 按鍵 End\n概述 停用 程式 測試\n內容：test\n選擇：test；變更：code、test\n▶ 按鍵 ArrowRight\n概述 停用 程式 測試\n內容：intro\n選擇：intro；變更：code、test、intro\n▶ 按鍵 ArrowLeft\n概述 停用 程式 測試\n內容：test\n選擇：test；變更：code、test、intro、test',
    walk: ['方向鍵略過停用的項目，並在兩端循環。', '只有目前分頁的 tabindex 為 0，按一次 Tab 就能離開分頁列。', '同時支援 bind:value 與 onchange，使用者可以選擇。', '主題色由外層的 --tabs-accent 決定，不需要修改元件。'],
    traps: [['把 svelte 放在 dependencies', '使用者可能安裝兩份 Svelte 而出現 context 或狀態問題。改放 peerDependencies。'], ['為每種外觀增加一個布林 prop', '很快會出現互相衝突的組合。改用單一 variant，或提供 CSS 變數與 snippet。']],
    task: ['寫出 nextIndex(key, index, count)：ArrowRight 加一、ArrowLeft 減一並循環，Home 回傳 0，End 回傳最後一個，其他按鍵回傳 null。', c`export function nextIndex(key, index, count) {
  switch (key) {
    case 'ArrowRight': return (index + 1) % count;
    case 'ArrowLeft': return (index - 1 + count) % count;
    case 'Home': return 0;
    case 'End': return count - 1;
    default: return null;
  }
}`, ['(index + 1) % count', '(index - 1 + count) % count', 'return count - 1', 'return null'], '減一前先加上 count，避免得到負數。'],
    quiz: ['把 prop 名稱 onselect 改成 onchange，依語意化版本應如何發布？', ['patch', 'minor', '不必改版本', 'major'], 3, '既有使用者的程式會失效，屬於破壞相容的變更。'],
    test: { cases: ['以方向鍵選擇，並略過停用項目。', '目前值不存在時，應使用第一個可用項目。', '再次選擇目前項目時，不應重複通知。'], code: t`<!-- 檔案：Tabs.svelte -->
<script>
  let { tabs, value = $bindable(), onchange } = $props();
  const enabled = $derived(tabs.filter(tab => !tab.disabled));
  const active = $derived(enabled.find(tab => tab.id === value)?.id ?? enabled[0]?.id);
  function select(id) { if (id !== active) { value = id; onchange?.(id); } }
  function onkeydown({ key }) {
    const index = enabled.findIndex(tab => tab.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1 }[key];
    if (next !== undefined) select(enabled.at(next % enabled.length).id);
  }
</script>
<div role="tablist" tabindex="-1" {onkeydown}>
  {#each tabs as tab (tab.id)}
    <button role="tab" disabled={tab.disabled} aria-selected={tab.id === active} tabindex={tab.id === active ? 0 : -1} onclick={() => select(tab.id)}>{tab.id}</button>
  {/each}
</div>
// 檔案：Tabs.svelte.test.js
import Tabs from './Tabs.svelte';
const tabs = [{ id: 'a' }, { id: 'b', disabled: true }, { id: 'c' }];
const selected = () => screen.getByRole('tab', { selected: true }).textContent;

test('方向鍵操作', async () => {
  render(Tabs, { tabs });
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}');
  expect(selected()).toBe('c');
  await userEvent.keyboard('{ArrowRight}');
  expect(selected()).toBe('a');
  await userEvent.keyboard('{ArrowLeft}');
  expect(selected()).toBe('c');
});

test('目前值不存在或已停用', () => {
  render(Tabs, { tabs, value: 'b' });
  expect(selected()).toBe('a');
});

test('不重複通知', async () => {
  const onchange = vi.fn();
  render(Tabs, { tabs, value: 'a', onchange });
  await userEvent.click(screen.getByRole('tab', { name: 'a' }));
  expect(onchange).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('tab', { name: 'c' }));
  expect(onchange.mock.calls).toEqual([['c']]);
});`, debug: '在另一個空白專案以 npm pack 產生的檔案安裝並試用，能發現漏掉的檔案與錯誤的 exports。\n\n主題沒有生效時，在開發工具查看 CSS 變數的計算值，確認它設定在元件的上層元素。', quiz: ['讓使用者更換元件顏色，較穩定的方式是什麼？', ['要求覆寫內部 class', '公開 CSS 自訂屬性', '複製元件原始碼', '每種顏色建立一個元件'], 1, 'CSS 變數是明確的公開介面，內部結構改變時仍可運作。'] }
  },
  'content-project': {
    why: '內容平台把 Markdown 檔案變成網站：檔案開頭的 frontmatter 保存標題、日期與發布狀態，其餘是內文。內容與程式一起版本控制，修改歷史清楚，也能在建置時產生靜態頁面，速度快且不需要資料庫。\n\nVite 的 import¤.meta.glob 能在建置時讀取整個資料夾。讀取後立即驗證欄位，缺少標題或日期就讓建置失敗，問題才不會到上線後才出現。未發布的草稿必須在伺服器端排除，清單、內文、搜尋、sitemap 與 RSS 都要套用相同規則，最好只由一個函式提供。\n\n範例的簡易轉換器先跳脫所有 HTML，再處理少量語法，用來理解原理；正式專案可採用 mdsvex 或 marked，並對不可信任的內容使用 sanitize-html。文章固定不變時使用 export const prerender = true，並由 entries 列出所有網址。',
    code: c`<!-- 檔案：content/runes.md -->
---
title: 認識 Runes
date: 2026-08-02
published: true
---
# 開始

使用 **$state** 保存狀態，<script>alert(1)</script> 只會顯示成文字。

- 簡單
- 清楚
<!-- 檔案：content/kit.md -->
---
title: SvelteKit 路由
date: 2026-08-05
published: true
---
每個資料夾對應 **一個網址**。
<!-- 檔案：content/draft.md -->
---
title: 尚未完成
date: 2026-08-09
published: false
---
草稿
// 檔案：src/lib/server/markdown.js
export function parse(source, name) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(´§{name} 缺少 frontmatter´);
  const meta = Object.fromEntries(match[1].split('\n').map(line => {
    const at = line.indexOf(':');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  if (!meta.title || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(´§{name} 需要 title 與 date´);
  return { title: meta.title, date: meta.date, published: meta.published === 'true', body: match[2].trim() };
}
const escape = text => text.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const inline = text => escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');     // 先跳脫，再加入標籤
export const render = body => body.split(/\n{2,}/).map(block => {
  if (block.startsWith('# ')) return ´<h2>§{inline(block.slice(2))}</h2>´;
  if (block.startsWith('- ')) return ´<ul>§{block.split('\n').map(l => ´<li>§{inline(l.slice(2))}</li>´).join('')}</ul>´;
  return ´<p>§{inline(block)}</p>´;
}).join('');
// 檔案：src/lib/server/posts.js
import { parse } from './markdown.js';

const files = import¤.meta.glob('/content/*.md', { query: '?raw', import: 'default', eager: true });
const all = Object.entries(files).map(([path, source]) => ({ slug: path.match(/([^/]+)\.md$/)[1], ...parse(source, path) }));

/** 唯一的入口：任何頁面都不會取得草稿。 */
export const posts = all.filter(p => p.published).sort((a, b) => b.date.localeCompare(a.date));
export const search = q => posts.filter(p => ´§{p.title} §{p.body}´.toLowerCase().includes(q.toLowerCase()));
// 檔案：src/routes/+page.server.js
import { search } from '../lib/server/posts.js';
export function load({ url }) {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 50);
  return { q, posts: search(q).map(({ slug, title, date }) => ({ slug, title, date })) };
}
<!-- 檔案：src/routes/+page.svelte -->
<script>let { data } = $props();</script>
<h1>文章</h1>
<form><label>搜尋 <input name="q" value={data.q} /></label><button>查詢</button></form>
{#each data.posts as post (post.slug)}<p>{post.date} <a href="/posts/{post.slug}">{post.title}</a></p>{:else}<p>找不到「{data.q}」</p>{/each}
// 檔案：src/routes/posts/[slug]/+page.server.js
import { error } from '@sveltejs/kit';
import { render } from '../../../lib/server/markdown.js';
import { posts } from '../../../lib/server/posts.js';

export const prerender = true;                                 // 建置時產生靜態頁面
export const entries = () => posts.map(({ slug }) => ({ slug }));
export function load({ params }) {
  const post = posts.find(p => p.slug === params.slug);
  if (!post) error(404, '找不到文章');
  return { title: post.title, html: render(post.body) };
}
<!-- 檔案：src/routes/posts/[slug]/+page.svelte -->
<script>let { data } = $props();</script>
<svelte:head><title>{data.title}</title></svelte:head>
<h1>{data.title}</h1>
{@html data.html}`,
    out: '▶ 開啟 /\n文章\n搜尋 查詢\n2026-08-05 SvelteKit 路由\n2026-08-02 認識 Runes\n▶ 在「搜尋」輸入「$state」\n文章\n搜尋 查詢\n2026-08-05 SvelteKit 路由\n2026-08-02 認識 Runes\n▶ 按「查詢」\n文章\n搜尋 查詢\n2026-08-02 認識 Runes\n▶ 按「認識 Runes」\n認識 Runes\n開始\n使用 $state 保存狀態，<script>alert(1)</script> 只會顯示成文字。\n簡單\n清楚\n▶ 開啟 /?q=尚未\n文章\n搜尋 查詢\n找不到「尚未」\n▶ 開啟 /posts/draft\n404\nNot Found',
    walk: ['草稿不在清單與搜尋中，直接輸入網址也得到 404。', '搜尋使用一般 GET 表單，沒有 JavaScript 也能運作。', '內文中的 <script> 已跳脫，只顯示成文字。', '標示檔名的註解只供閱讀，不要存入 .md 檔案。'],
    traps: [['只在清單頁隱藏草稿', '直接輸入網址仍可閱讀。由 posts.js 統一排除。'], ['以 {@html} 顯示未處理的 Markdown', '內文可能包含程式。先跳脫或過濾 HTML。']],
    task: ['寫出 publicPosts(posts, today)：只保留 published 為 true 且 date 不晚於 today 的文章，依日期由新到舊排序，不修改原陣列。', c`export function publicPosts(posts, today) {
  return posts
    .filter(post => post.published && post.date <= today)
    .toSorted((a, b) => b.date.localeCompare(a.date));
}`, ['post.published && post.date <= today', '.toSorted(', 'b.date.localeCompare(a.date)'], 'YYYY-MM-DD 格式可以直接以文字比較先後。'],
    quiz: ['為什麼 frontmatter 格式錯誤時，應讓建置失敗？', ['讓網站更小', '在上線前就發現問題', '避免產生 sitemap', '可以省略測試'], 1, '建置失敗會保留目前正常的網站，錯誤內容不會發布。'],
    test: { cases: ['正確解析欄位與內文。', '標題含有冒號時仍要完整保留。', '缺少欄位或包含 HTML 時，必須安全處理。'], code: t`// 檔案：markdown.js
export function parse(source, name) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(name + ' 缺少 frontmatter');
  const meta = Object.fromEntries(match[1].split('\n').map(line => {
    const at = line.indexOf(':');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  if (!meta.title || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(name + ' 需要 title 與 date');
  return { ...meta, body: match[2].trim() };
}
const escape = text => text.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
export const inline = text => escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
// 檔案：markdown.test.js
import { inline, parse } from './markdown.js';
const post = (title, date) => ['---', 'title: ' + title, 'date: ' + date, '---', '內文'].join('\n');

test('解析文章', () => {
  expect(parse(post('Runes', '2026-08-01'), 'a.md')).toEqual({ title: 'Runes', date: '2026-08-01', body: '內文' });
});

test('標題包含冒號', () => {
  expect(parse(post('Svelte 5: 新功能', '2026-08-01'), 'a.md').title).toBe('Svelte 5: 新功能');
});

test('拒絕錯誤格式並跳脫 HTML', () => {
  expect(() => parse('沒有標頭', 'a.md')).toThrow('a.md 缺少 frontmatter');
  expect(() => parse(post('A', '8/1'), 'b.md')).toThrow('b.md 需要 title 與 date');
  expect(inline('**<img src=x>**')).toBe('<strong>&lt;img src=x&gt;</strong>');
});`, debug: '新增的文章沒有出現時，確認 glob 路徑以 / 開頭，並位在專案根目錄的 content 資料夾。\n\n預先產生的頁面不會在每次請求時重新執行 load；內容更新後要重新建置與部署。', quiz: ['搜尋文章時，為什麼也要使用 posts，而不是全部檔案？', ['速度比較慢', 'posts 會翻譯', '避免草稿內容從搜尋結果洩漏', '搜尋只能使用陣列'], 2, '所有對外內容必須經過相同的發布規則。'] }
  },
  'commerce-project': {
    why: '商務網站最重要的是金額與庫存正確。瀏覽器只送出商品編號與數量，價格、折扣與總額一律由伺服器依資料庫計算；任何來自前端的金額都可能被修改。金額以整數（元或分）計算，避免小數誤差。\n\n使用者可能重複按下按鈕，網路也可能重送請求。結帳時附上唯一的冪等鍵（idempotency key），相同鍵只建立一筆訂單。檢查並扣除庫存必須是不可分割的操作，在資料庫中以交易與條件更新完成。訂單應保存當下的商品名稱與價格，之後商品調價不會改變舊訂單。\n\n付款是否成功，以付款平台傳來並通過簽章驗證的 webhook 為準，不是使用者回到「成功頁面」就算完成。Webhook 可能重送或順序顛倒，因此以事件編號去除重複，並只允許合理的狀態轉換。信用卡資料交給付款平台處理，不要經過自己的伺服器。',
    code: c`// 檔案：src/lib/server/shop.js
import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET = 'demo-secret';                                      // 正式專案從 $app/env/private 取得
const products = new Map([[1, { id: 1, name: '筆記本', price: 120, stock: 3 }], [2, { id: 2, name: '原子筆', price: 25, stock: 10 }]]);
const orders = new Map();
const byKey = new Map();
const events = new Set();

export const listProducts = () => [...products.values()];
export const getOrder = id => orders.get(id);

/** items：[{ id, quantity }]，不接受前端的價格。正式環境以資料庫交易執行。 */
export function createOrder(items, key) {
  if (byKey.has(key)) return orders.get(byKey.get(key));              // 重複送出時回傳原訂單
  if (!items.length) throw new Error('購物車是空的');
  const lines = items.map(({ id, quantity }) => {
    const product = products.get(id);
    if (!product || !Number.isInteger(quantity) || quantity < 1) throw new Error('商品或數量不正確');
    if (product.stock < quantity) throw new Error(´§{product.name} 庫存不足´);
    return { id, name: product.name, price: product.price, quantity };  // 保存當下的價格
  });
  for (const line of lines) products.get(line.id).stock -= line.quantity;
  const order = { id: ´o§{orders.size + 1}´, status: 'pending', lines, total: lines.reduce((sum, l) => sum + l.price * l.quantity, 0) };
  orders.set(order.id, order);
  byKey.set(key, order.id);
  return order;
}

export const sign = body => createHmac('sha256', SECRET).update(body).digest('hex');
export function handlePayment(raw, signature) {
  const [given, valid] = [Buffer.from(signature ?? ''), Buffer.from(sign(raw))];
  if (given.length !== valid.length || !timingSafeEqual(given, valid)) return 'invalid';
  const event = JSON.parse(raw);
  if (events.has(event.id)) return 'duplicate';
  events.add(event.id);
  const order = orders.get(event.orderId);
  if (order?.status !== 'pending' || event.amount !== order.total) return 'ignored';
  order.status = 'paid';
  return 'paid';
}
// 檔案：src/routes/api/payments/+server.js
import { handlePayment } from '../../../lib/server/shop.js';
export async function POST({ request }) {
  const result = handlePayment(await request.text(), request.headers.get('x-signature'));
  return new Response(result, { status: result === 'invalid' ? 401 : 200 });
}
// 檔案：src/routes/+page.server.js
import { fail, redirect } from '@sveltejs/kit';
import { createOrder, listProducts } from '../lib/server/shop.js';

export const load = () => ({ products: listProducts(), key: crypto.randomUUID() });
export const actions = {
  default: async ({ request }) => {
    const form = await request.formData();
    const items = listProducts().map(({ id }) => ({ id, quantity: Number(form.get(´quantity-§{id}´) || 0) })).filter(i => i.quantity !== 0);
    let order;
    try { order = createOrder(items, String(form.get('key'))); } catch (error) { return fail(400, { error: error.message }); }
    redirect(303, ´/orders/§{order.id}´);                                // 放在 try 之外
  }
};
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data, form } = $props();
  let quantities = $state({});
  const estimate = $derived(data.products.reduce((sum, p) => sum + p.price * (quantities[p.id] ?? 0), 0));
</script>

<form method="POST" {@attach enhance(() => ({ update }) => update({ reset: false }))}>
  <input type="hidden" name="key" value={data.key} />
  {#each data.products as product (product.id)}
    <p><label>{product.name} <input type="number" min="0" name="quantity-{product.id}" bind:value={quantities[product.id]} /></label> {product.price} 元，庫存 {product.stock}</p>
  {/each}
  <p>預估 {estimate} 元</p>
  <button>結帳</button>
</form>
{#if form?.error}<p role="alert">{form.error}</p>{/if}
// 檔案：src/routes/orders/[id]/+page.server.js
import { error } from '@sveltejs/kit';
import { getOrder, sign } from '../../../lib/server/shop.js';

export function load({ params }) {
  const order = getOrder(params.id);                                   // 正式專案還要檢查訂單擁有者
  if (!order) error(404, '找不到訂單');
  return { order: { ...order } };
}
export const actions = {
  // 模擬付款平台：同一通知重送兩次
  pay: async ({ params, fetch }) => {
    const body = JSON.stringify({ id: ´evt-§{params.id}´, orderId: params.id, amount: getOrder(params.id).total });
    const send = signature => fetch('/api/payments', { method: 'POST', body, headers: { 'x-signature': signature, 'content-type': 'application/json' } }).then(r => r.text());
    return { results: [await send('fake'), await send(sign(body)), await send(sign(body))] };
  }
};
<!-- 檔案：src/routes/orders/[id]/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data, form } = $props();
</script>

<h1>訂單 {data.order.id}：{data.order.status}</h1>
{#each data.order.lines as line (line.id)}<p>{line.name} {line.price} × {line.quantity}</p>{/each}
<p>總計 {data.order.total} 元</p>
<form method="POST" action="?/pay" {@attach enhance()}><button>模擬付款通知</button></form>
{#if form?.results}<p>{form.results.join(' → ')}</p>{/if}`,
    out: '▶ 開啟 /\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 0 元\n結帳\n▶ 按「結帳」\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 0 元\n結帳\n購物車是空的\n▶ 在「筆記本」輸入「5」\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 600 元\n結帳\n購物車是空的\n▶ 按「結帳」\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 600 元\n結帳\n筆記本 庫存不足\n▶ 在「筆記本」輸入「2」\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 240 元\n結帳\n筆記本 庫存不足\n▶ 在「原子筆」輸入「1」\n筆記本 120 元，庫存 3\n原子筆 25 元，庫存 10\n預估 265 元\n結帳\n筆記本 庫存不足\n▶ 按「結帳」\n訂單 o1：pending\n筆記本 120 × 2\n原子筆 25 × 1\n總計 265 元\n模擬付款通知\n▶ 按「模擬付款通知」\n訂單 o1：paid\n筆記本 120 × 2\n原子筆 25 × 1\n總計 265 元\n模擬付款通知\ninvalid → paid → duplicate\n▶ 開啟 /\n筆記本 120 元，庫存 1\n原子筆 25 元，庫存 9\n預估 0 元\n結帳',
    walk: ['預估金額只供參考，訂單總額由伺服器重新計算。', '建立訂單後狀態仍是 pending，收到有效通知才變成 paid。', '偽造的簽章被拒絕，重送的通知不會再次處理。', '所有商品先檢查完成才扣庫存，不會只扣除一部分。'],
    traps: [['把 redirect 寫在 try 中，結帳後顯示錯誤', 'redirect 以拋出例外運作，會被自己的 catch 攔截。移到 try 之外。'], ['使用者回到成功頁面就標記為已付款', '網址可以直接開啟。只相信驗證過的 webhook。']],
    task: ['寫出 orderTotal(items, prices)：items 為 [{ id, quantity }]，prices 為 Map；商品不存在或數量不是正整數時拋出 Error，否則回傳總額。', c`export function orderTotal(items, prices) {
  return items.reduce((sum, { id, quantity }) => {
    const price = prices.get(id);
    if (price === undefined || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('商品或數量不正確');
    }
    return sum + price * quantity;
  }, 0);
}`, ['prices.get(id)', 'Number.isInteger(quantity)', 'quantity < 1', 'sum + price * quantity', 'throw new Error('], '數量必須檢查，否則負數會讓總額減少。'],
    quiz: ['使用者連續按兩次結帳，如何避免產生兩筆訂單？', ['只停用按鈕', '要求使用者小心', '增加動畫', '以相同的冪等鍵辨識重複請求'], 3, '停用按鈕能改善體驗，但只有伺服器檢查才能真正防止重複。'],
    test: { cases: ['總額依伺服器價格計算，並扣除庫存。', '剛好買完庫存可以成功，重送則得到同一筆訂單。', '其中一項不足時，其他商品的庫存不能改變。'], code: u`function createShop(products) {
  const orders = new Map();
  return {
    stock: id => products.get(id).stock,
    order(items, key) {
      if (orders.has(key)) return orders.get(key);
      const lines = items.map(({ id, quantity }) => {
        const product = products.get(id);
        if (!product || !Number.isInteger(quantity) || quantity < 1) throw new Error('商品或數量不正確');
        if (product.stock < quantity) throw new Error('庫存不足');
        return { product, quantity };
      });
      for (const { product, quantity } of lines) product.stock -= quantity;
      const order = { id: orders.size + 1, total: lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0) };
      orders.set(key, order);
      return order;
    }
  };
}
const setup = () => createShop(new Map([[1, { price: 120, stock: 3 }], [2, { price: 25, stock: 1 }]]));

test('忽略前端提供的價格', () => {
  const shop = setup();
  expect(shop.order([{ id: 1, quantity: 2, price: 1 }], 'a').total).toBe(240);
  expect(shop.stock(1)).toBe(1);
});

test('買完庫存與重複送出', () => {
  const shop = setup();
  const first = shop.order([{ id: 1, quantity: 3 }], 'a');
  expect(shop.order([{ id: 1, quantity: 3 }], 'a')).toBe(first);
  expect(shop.stock(1)).toBe(0);
});

test('失敗時不扣除任何庫存', () => {
  const shop = setup();
  expect(() => shop.order([{ id: 1, quantity: 1 }, { id: 2, quantity: 2 }], 'a')).toThrow('庫存不足');
  expect(() => shop.order([{ id: 1, quantity: -1 }], 'b')).toThrow('數量不正確');
  expect([shop.stock(1), shop.stock(2)]).toEqual([3, 1]);
});`, debug: '付款成功但訂單未更新時，先在付款平台查看 webhook 的回應碼，再以事件編號搜尋日誌。\n\n開發時使用付款平台的測試模式與命令列工具轉送 webhook，絕對不要使用真實卡號。', quiz: ['為什麼訂單要保存當時的商品價格？', ['節省資料庫空間', '商品日後調價時，舊訂單仍要正確', '讓網址更短', '避免使用交易'], 1, '訂單是歷史紀錄，不應隨商品目前的資料改變。'] }
  },
  'realtime-project': {
    why: '即時功能先選擇合適的方式。只需要伺服器通知瀏覽器（新留言、進度）時，Server-Sent Events 使用一般 HTTP，瀏覽器的 EventSource 會自動重新連線，最為簡單；雙向且頻繁的互動（游標、遊戲）才使用 WebSocket。SvelteKit 也提供仍屬實驗功能的 query.live。\n\n多人同時編輯時，後送出的內容可能覆蓋別人的修改。樂觀並行控制的做法是：每份資料帶有版本號，儲存時附上自己讀到的版本；若與伺服器不同，就回傳 409 與最新內容，由使用者決定如何合併。\n\n斷線是正常情況。每個事件都附上 id，重新連線時瀏覽器會以 Last-Event-ID 告知最後收到的事件；最簡單可靠的方式是重新送出目前完整狀態。連線結束時必須移除訂閱者。單一伺服器可以把訂閱者放在記憶體，多台伺服器則需要 Redis 等服務轉送。每條連線與每次儲存都要檢查權限。',
    code: c`// 檔案：src/lib/server/document.js
let current = { version: 1, text: '初稿' };
const listeners = new Set();

export const read = () => current;
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const viewers = () => listeners.size;

/** 版本相同才能儲存，避免覆蓋別人的修改。 */
export function save(text, baseVersion) {
  if (baseVersion !== current.version) return { ok: false, current };
  current = { version: current.version + 1, text };
  for (const listener of listeners) listener(current);
  return { ok: true, current };
}
// 檔案：src/routes/api/document/+server.js
import { read, save, subscribe } from '../../../lib/server/document.js';

export function GET() {
  let stop, heartbeat;
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = doc => controller.enqueue(encoder.encode(´id: §{doc.version}\ndata: §{JSON.stringify(doc)}\n\n´));
      send(read());                                                   // 連線或重新連線時，先送出目前狀態
      stop = subscribe(send);
      heartbeat = setInterval(() => controller.enqueue(encoder.encode(': ping\n\n')), 25_000);   // 避免閒置連線被關閉
    },
    cancel() { stop(); clearInterval(heartbeat); }                    // 瀏覽器離開
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
}
export async function PUT({ request }) {
  const { text, version } = await request.json();
  if (typeof text !== 'string' || text.length > 1000) return Response.json({ error: '內容不正確' }, { status: 400 });
  const result = save(text, version);
  return Response.json(result.current, { status: result.ok ? 200 : 409 });
}
<!-- 檔案：src/lib/Editor.svelte -->
<script>
  let { name } = $props();
  let server = $state.raw(null);
  let draft = $state('');
  let base = $state(0);
  let notice = $state('');
  const dirty = $derived(server && draft !== server.text);

  function accept(doc) { server = doc; draft = doc.text; base = doc.version; }

  $effect(() => {
    const source = new EventSource('/api/document');
    source.onmessage = event => {
      const doc = JSON.parse(event.data);
      if (server && doc.version <= base) return;                       // 自己剛儲存的版本，已由回應處理
      if (!server || draft === server.text) { accept(doc); notice = ''; }
      else { server = doc; notice = ´有新版本：§{doc.text}´; }   // 保留尚未儲存的內容
    };
    source.onopen = () => { notice = ''; };
    source.onerror = () => { notice = '連線中斷，正在重試'; };
    return () => source.close();
  });

  async function save(version = base) {
    const response = await fetch('/api/document', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: draft, version }) });
    const doc = await response.json();
    if (response.status === 409) { server = doc; notice = ´§{name}：內容衝突，目前是「§{doc.text}」´; }
    else { accept(doc); notice = ´§{name}：已儲存´; }
  }
</script>

{#if server}
  <p>{name}：第 {base} 版{dirty ? '（未儲存）' : ''}</p>
  <label>{name}的內容 <input bind:value={draft} /></label>
  <button onclick={() => save()}>{name}儲存</button>
  <button onclick={() => save(server.version)}>{name}覆蓋</button>
  <p>{notice}</p>
{:else}<p>{name} 連線中</p>{/if}
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import Editor from '../lib/Editor.svelte';
</script>

<Editor name="甲" />
<Editor name="乙" />`,
    out: '▶ 開啟 /\n甲 連線中\n乙 連線中\n▶ 等待 0.5 秒\n甲：第 1 版\n甲的內容 甲儲存 甲覆蓋\n乙：第 1 版\n乙的內容 乙儲存 乙覆蓋\n▶ 在「乙的內容」輸入「乙的草稿」\n甲：第 1 版\n甲的內容 甲儲存 甲覆蓋\n乙：第 1 版（未儲存）\n乙的內容 乙儲存 乙覆蓋\n▶ 在「甲的內容」輸入「甲的版本」\n甲：第 1 版（未儲存）\n甲的內容 甲儲存 甲覆蓋\n乙：第 1 版（未儲存）\n乙的內容 乙儲存 乙覆蓋\n▶ 按「甲儲存」\n甲：第 2 版\n甲的內容 甲儲存 甲覆蓋\n甲：已儲存\n乙：第 1 版（未儲存）\n乙的內容 乙儲存 乙覆蓋\n有新版本：甲的版本\n▶ 按「乙儲存」\n甲：第 2 版\n甲的內容 甲儲存 甲覆蓋\n甲：已儲存\n乙：第 1 版（未儲存）\n乙的內容 乙儲存 乙覆蓋\n乙：內容衝突，目前是「甲的版本」\n▶ 按「乙覆蓋」\n甲：第 3 版\n甲的內容 甲儲存 甲覆蓋\n乙：第 3 版\n乙的內容 乙儲存 乙覆蓋\n乙：已儲存',
    walk: ['乙尚未儲存，因此收到甲的更新時只提示，不覆蓋草稿。', '乙以舊版本儲存，伺服器回傳 409，雙方內容都沒有遺失。', '乙看過最新內容後，才選擇以新版本覆蓋。', '甲沒有未儲存的內容，因此自動更新到第 3 版。'],
    traps: [['每次更新都直接取代輸入框內容', '正在輸入的文字會消失。有未儲存修改時只顯示提示。'], ['關閉分頁後，伺服器仍持續送出資料', '沒有在 cancel 移除訂閱者。必須清除監聽與計時器。']],
    task: ['寫出 save(document, text, baseVersion)：版本不同時回傳 { ok: false, document }；相同時回傳 { ok: true, document: 新文件 }，新文件版本加一。', c`export function save(document, text, baseVersion) {
  if (baseVersion !== document.version) return { ok: false, document };
  return { ok: true, document: { text, version: document.version + 1 } };
}`, ['baseVersion !== document.version', 'ok: false', 'ok: true', 'document.version + 1'], '衝突時回傳最新文件，畫面才能顯示差異。'],
    quiz: ['只需要由伺服器推送通知，哪種技術最簡單？', ['WebSocket', 'WebRTC', '每秒重新整理頁面', 'Server-Sent Events'], 3, 'SSE 使用一般 HTTP，並內建自動重新連線。'],
    test: { cases: ['儲存後所有訂閱者收到新版本。', '版本落後時不能覆蓋內容。', '取消訂閱後不應再收到通知。'], code: u`function createDocument(text) {
  let current = { version: 1, text };
  const listeners = new Set();
  return {
    read: () => current,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    save(next, base) {
      if (base !== current.version) return { ok: false, current };
      current = { version: current.version + 1, text: next };
      for (const listener of listeners) listener(current);
      return { ok: true, current };
    }
  };
}

test('通知所有人', () => {
  const document = createDocument('初稿');
  const [a, b] = [vi.fn(), vi.fn()];
  document.subscribe(a);
  document.subscribe(b);
  document.save('新稿', 1);
  expect(a).toHaveBeenCalledExactlyOnceWith({ version: 2, text: '新稿' });
  expect(b).toHaveBeenCalledTimes(1);
});

test('兩人使用相同版本儲存', () => {
  const document = createDocument('初稿');
  const results = ['甲', '乙'].map(text => document.save(text, 1).ok);
  expect(results).toEqual([true, false]);
  expect(document.read()).toEqual({ version: 2, text: '甲' });
});

test('取消訂閱', () => {
  const document = createDocument('初稿');
  const listener = vi.fn();
  document.subscribe(listener)();
  document.save('新稿', 1);
  expect(listener).not.toHaveBeenCalled();
});`, debug: '以 curl -N 網址直接觀察事件；若一段時間後才一次出現，表示代理伺服器緩衝了回應，請關閉該路徑的緩衝。\n\n在開發工具中切換離線再恢復，確認能自動重新連線，而且資料不會重複或遺漏。', quiz: ['儲存時附上版本號的目的是什麼？', ['發現內容已被別人修改，避免直接覆蓋', '讓文字更短', '加密內容', '加快連線'], 0, '版本不同就回報衝突，讓使用者決定如何處理。'] }
  },
  'pwa-offline-project': {
    why: 'PWA 讓網站可以安裝，並在沒有網路時繼續使用。需要三個部分：manifest 描述名稱與圖示、service worker 攔截請求並提供快取，以及離線時保存操作、恢復後再同步的機制。必須使用 HTTPS，localhost 則可用於開發。\n\nSvelteKit 會自動打包並註冊 src/service-worker.js，但只在建置後生效。第 3 版從 $app/env 取得 version、從 $app/manifest 取得建置檔案與靜態檔案清單，舊的 $service-worker 已移除。帶有雜湊的檔案可以優先使用快取；頁面優先使用網路，失敗時才用快取。含有登入資料的 API 不應快取，登出時也要清除資料。\n\n離線操作先寫入本機的待送清單，每筆都有唯一編號，伺服器以此忽略重複內容；只有確認成功後才移除。Background Sync 不是所有瀏覽器都支援，因此也要在 online 事件與開啟頁面時嘗試同步。畫面必須清楚顯示「已儲存於此裝置」與「已同步」的差別。',
    code: c`// 檔案：src/service-worker.js
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { resolve } from '$app/paths';
import { self } from '$app/service-worker';

const CACHE = ´app-§{version}´;
const FILES = [...immutable, ...assets].map(file => resolve(file.path));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...FILES, '/'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);   // 清除舊版本
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;  // API 不快取
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (FILES.includes(url.pathname)) { const hit = await cache.match(url.pathname); if (hit) return hit; }
    try {
      const response = await fetch(event.request);
      if (response.ok && !response.headers.get('cache-control')?.includes('no-store')) event.waitUntil(cache.put(event.request, response.clone()));
      return response;
    } catch { return (await cache.match(event.request)) ?? (await cache.match('/')); }
  })());
});
<!-- 檔案：static/manifest.webmanifest -->
{ "name": "離線筆記", "short_name": "筆記", "start_url": "/", "display": "standalone", "theme_color": "#2563eb", "icons": [] }
// 檔案：src/lib/outbox.svelte.js
/** 待送清單：確認成功後才移除；同時只執行一次同步。 */
export function createOutbox(storage, send) {
  let pending = $state(JSON.parse(storage.getItem('outbox') ?? '[]'));
  let running = null;
  const persist = () => storage.setItem('outbox', JSON.stringify(pending));

  async function run() {
    while (pending.length) {
      const item = $state.snapshot(pending[0]);
      try { await send(item); } catch { return; }                       // 保留順序，下次再試
      pending = pending.filter(p => p.id !== item.id);
      persist();
    }
  }
  return {
    get pending() { return pending; },
    add(text) { pending.push({ id: crypto.randomUUID(), text }); persist(); return this.sync(); },
    sync: () => (running ??= run().finally(() => { running = null; }))
  };
}
// 檔案：src/routes/api/notes/+server.js
const notes = new Map();
export const GET = () => Response.json([...notes.values()], { headers: { 'cache-control': 'no-store' } });
export async function PUT({ request }) {
  const { id, text } = await request.json();
  notes.set(id, text);                                               // 相同編號重送不會增加
  return new Response(null, { status: 204 });
}
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { onMount } from 'svelte';
  import { createOutbox } from '../lib/outbox.svelte.js';
  let outbox = $state.raw(null);
  let saved = $state([]);
  let text = $state('');
  let ready = $state(false);

  async function send(item) {
    const response = await fetch('/api/notes', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(item) });
    if (!response.ok) throw new Error(´HTTP §{response.status}´);
    saved = await (await fetch('/api/notes')).json();
  }
  onMount(() => {
    outbox = createOutbox(localStorage, send);
    outbox.sync();
    fetch('/api/notes').then(r => r.json()).then(list => { saved = list; }, () => {});
    navigator¤.serviceWorker.ready.then(() => { ready = true; });
  });
  function add(event) { event.preventDefault(); if (text.trim()) outbox.add(text.trim()); text = ''; }
</script>

<svelte:head><title>離線筆記</title><link rel="manifest" href="/manifest.webmanifest" /></svelte:head>
<svelte:window ononline={() => outbox?.sync()} />
<h1>離線筆記</h1>
<p>{ready ? '可離線使用' : '準備中'}</p>
<form onsubmit={add}><label>筆記 <input bind:value={text} /></label><button>儲存</button></form>
<p>已同步：{saved.join('、') || '無'}</p>
<p>等待同步：{outbox?.pending.map(p => p.text).join('、') || '無'}</p>`,
    out: '▶ 開啟 /\n離線筆記\n可離線使用\n筆記 儲存\n已同步：無\n等待同步：無\n▶ 在「筆記」輸入「第一則」\n離線筆記\n可離線使用\n筆記 儲存\n已同步：無\n等待同步：無\n▶ 按「儲存」\n離線筆記\n可離線使用\n筆記 儲存\n已同步：第一則\n等待同步：無\n▶ 切換離線\n離線筆記\n可離線使用\n筆記 儲存\n已同步：第一則\n等待同步：無\n▶ 在「筆記」輸入「離線寫的」\n離線筆記\n可離線使用\n筆記 儲存\n已同步：第一則\n等待同步：無\n▶ 按「儲存」\n離線筆記\n可離線使用\n筆記 儲存\n已同步：第一則\n等待同步：離線寫的\n▶ 重新整理\n離線筆記\n可離線使用\n筆記 儲存\n已同步：無\n等待同步：離線寫的\n▶ 恢復連線\n離線筆記\n可離線使用\n筆記 儲存\n已同步：第一則、離線寫的\n等待同步：無',
    walk: ['離線時重新整理仍能開啟頁面，內容由 service worker 提供。', '離線時無法得知伺服器資料，因此「已同步」顯示無；可另外保存上次的清單。', '待送內容在重新整理後仍然存在，恢復連線時自動送出。', '伺服器以編號保存，相同內容重送也只有一筆。'],
    traps: [['部署新版後，使用者仍看到舊頁面', '頁面使用了「快取優先」。改為網路優先，並以 version 命名快取及清除舊版本。'], ['送出前就從待送清單移除', '失敗時資料遺失。收到成功回應後才能移除。']],
    task: ['寫出 enqueue(items, item)：相同 id 已存在時以新內容取代並保留位置，否則加到最後；回傳新陣列。', c`export function enqueue(items, item) {
  const index = items.findIndex(existing => existing.id === item.id);
  return index < 0 ? [...items, item] : items.with(index, item);
}`, ['items.findIndex', 'existing.id === item.id', '[...items, item]', 'items.with(index, item)'], 'with 會回傳替換指定位置後的新陣列。'],
    quiz: ['待送的操作為什麼需要唯一編號？', ['方便顯示顏色', '縮小資料', '重送時，伺服器能辨識並忽略重複', '讓快取過期'], 2, '伺服器可能已處理但回應遺失，用戶端仍會重送。'],
    test: { cases: ['依順序送出，成功後清空清單。', '中途失敗時保留尚未送出的項目。', '同時觸發兩次同步，不能重複送出。'], code: t`// 檔案：outbox.js
export function createOutbox(storage, send) {
  let pending = JSON.parse(storage.outbox ?? '[]');
  let running = null;
  const persist = () => { storage.outbox = JSON.stringify(pending); };
  async function run() {
    while (pending.length) {
      const item = pending[0];
      try { await send(item); } catch { return; }
      pending = pending.filter(p => p.id !== item.id);
      persist();
    }
  }
  return {
    get size() { return pending.length; },
    add(item) { pending.push(item); persist(); },
    sync: () => (running ??= run().finally(() => { running = null; }))
  };
}
// 檔案：outbox.test.js
import { createOutbox } from './outbox.js';

test('依序送出', async () => {
  const send = vi.fn(async () => {});
  const outbox = createOutbox({}, send);
  outbox.add({ id: 1 });
  outbox.add({ id: 2 });
  await outbox.sync();
  expect(send.mock.calls.map(([item]) => item.id)).toEqual([1, 2]);
  expect(outbox.size).toBe(0);
});

test('失敗後保留並可重試', async () => {
  const storage = {};
  const send = vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new Error('離線')).mockResolvedValue();
  const outbox = createOutbox(storage, send);
  [1, 2, 3].forEach(id => outbox.add({ id }));
  await outbox.sync();
  expect(JSON.parse(storage.outbox).map(i => i.id)).toEqual([2, 3]);
  const reopened = createOutbox(storage, send);
  await reopened.sync();
  expect(reopened.size).toBe(0);
});

test('同時同步只送一次', async () => {
  const send = vi.fn(async () => {});
  const outbox = createOutbox({}, send);
  outbox.add({ id: 1 });
  await Promise.all([outbox.sync(), outbox.sync()]);
  expect(send).toHaveBeenCalledTimes(1);
});`, debug: '在開發工具的 Application → Service Workers 可以更新、停止或移除；測試時注意，強制重新整理會略過 service worker。\n\nservice worker 只在建置後打包，因此以 npm run build 後的網站測試離線功能，不要使用開發伺服器。', quiz: ['含有個人資料的 API 回應，service worker 應如何處理？', ['永久快取', '不快取，直接使用網路', '存入 manifest', '改成圖片'], 1, '共用裝置上的快取可能讓下一位使用者看到資料。'] }
  },
  'sveltekit-capstone': {
    why: '最後的專案把所有主題組成可以上線的多租戶服務：許多團隊共用一套系統，但彼此的資料必須完全隔離。最重要的規則是，每次查詢都帶上團隊編號，而且這個編號來自伺服器確認過的成員資格，不能直接相信網址或表單。\n\n權限以角色集中定義：檢視者只能閱讀、編輯者可以修改、擁有者能管理成員。所有寫入都經過同一個函式，依序檢查角色、方案限制與輸入，再寫入資料及操作紀錄；如此新增功能時，就不容易遺漏某項檢查。\n\n上線前以 src/env.js 的 defineEnvVars 宣告並驗證環境變數，缺少設定時應用程式會直接拒絕啟動。以 adapter-node 部署到自己的主機，或使用 Vercel、Cloudflare 的 adapter。完成的定義不只是功能正常，還包括：自動測試、資料庫備份與還原演練、健康檢查、錯誤警示、可以快速退回上一版，以及資料匯出與刪除流程。',
    code: c`// 檔案：src/env.js
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
  SESSION_SECRET: {
    schema: value => { if (!value || value.length < 8) throw new Error('SESSION_SECRET 至少 8 個字'); return value; }
  }
});
// 檔案：src/lib/server/teams.js
const members = [{ user: 'amy', team: 'red', role: 'owner' }, { user: 'ben', team: 'red', role: 'viewer' }, { user: 'cat', team: 'blue', role: 'editor' }];
const teams = new Map([['red', { name: '紅隊', limit: 2 }], ['blue', { name: '藍隊', limit: 10 }]]);
const projects = [{ id: 1, team: 'red', name: '官網' }, { id: 2, team: 'blue', name: '機密計畫' }];
const audit = [];
const CAN = { owner: ['read', 'write', 'audit'], editor: ['read', 'write'], viewer: ['read'] };

export class Denied extends Error { constructor(status, message) { super(message); this.status = status; } }

/** 由使用者與團隊取得權限；之後只能透過回傳的函式存取該團隊的資料。 */
export function openTeam(user, team) {
  const member = members.find(m => m.user === user && m.team === team);
  if (!member) throw new Denied(404, '找不到團隊');                       // 不透露團隊是否存在
  const can = action => CAN[member.role].includes(action);
  const need = action => { if (!can(action)) throw new Denied(403, '權限不足'); };
  return {
    name: teams.get(team).name, role: member.role, can,
    list: () => projects.filter(p => p.team === team),
    create(input) {
      need('write');
      const name = String(input ?? '').trim();
      if (name.length < 2) throw new Denied(400, '名稱至少 2 個字');
      if (this.list().length >= teams.get(team).limit) throw new Denied(402, '已達方案上限');
      projects.push({ id: projects.length + 1, team, name });
      audit.push({ team, text: ´§{user} 建立 §{name}´ });
    },
    audit: () => (can('audit') ? audit.filter(a => a.team === team).map(a => a.text) : [])
  };
}
// 檔案：src/lib/server/session.js
import { SESSION_SECRET } from '$app/env/private';
import { createHmac, timingSafeEqual } from 'node:crypto';

const mac = value => createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
export const seal = user => ´§{user}.§{mac(user)}´;
export function open(cookie) {
  const [user, signature = ''] = (cookie ?? '').split('.');
  const [given, valid] = [Buffer.from(signature), Buffer.from(mac(user))];
  return given.length === valid.length && timingSafeEqual(given, valid) ? user : null;
}
// 檔案：src/hooks.server.js
import { redirect } from '@sveltejs/kit';
import { open } from './lib/server/session.js';

export function handle({ event, resolve }) {
  event.locals.user = open(event.cookies.get('session'));
  if (event.route.id?.startsWith('/t/') && !event.locals.user) redirect(303, '/');
  return resolve(event);
}
// 檔案：src/routes/+page.server.js
import { redirect } from '@sveltejs/kit';
import { seal } from '../lib/server/session.js';
export const actions = {
  // 教學用的快速登入；正式專案必須驗證密碼或使用身分提供者
  default: async ({ request, cookies }) => {
    const user = (await request.formData()).get('user');
    cookies.set('session', seal(['amy', 'ben'].includes(user) ? user : 'ben'));
    redirect(303, '/t/red');
  }
};
<!-- 檔案：src/routes/+page.svelte -->
<h1>登入示範</h1>
{#each ['amy', 'ben'] as user (user)}<form method="POST"><button name="user" value={user}>{user}</button></form>{/each}
// 檔案：src/routes/t/[team]/+page.server.js
import { error, fail } from '@sveltejs/kit';
import { Denied, openTeam } from '../../../lib/server/teams.js';

export function load({ params, locals }) {
  try {
    const team = openTeam(locals.user, params.team);
    return { user: locals.user, name: team.name, role: team.role, writable: team.can('write'), projects: team.list(), audit: team.audit() };
  } catch (problem) { if (problem instanceof Denied) error(problem.status, problem.message); throw problem; }
}
export const actions = {
  default: async ({ params, locals, request }) => {
    try { openTeam(locals.user, params.team).create((await request.formData()).get('name')); }
    catch (problem) { if (problem instanceof Denied) return fail(problem.status, { error: problem.message }); throw problem; }
  }
};
<!-- 檔案：src/routes/t/[team]/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data, form } = $props();
</script>

<h1>{data.name}（{data.user}：{data.role}）</h1>
<ul>{#each data.projects as project (project.id)}<li>{project.name}</li>{/each}</ul>
<!-- 示範用：檢視者也顯示表單，以確認伺服器會拒絕 -->
<form method="POST" {@attach enhance()}><label>專案 <input name="name" /></label><button>建立</button></form>
{#if !data.writable}<p>你只有檢視權限</p>{/if}
{#if form?.error}<p role="alert">{form.error}</p>{/if}
{#each data.audit as line, i (i)}<p>紀錄：{line}</p>{/each}
// 檔案：src/routes/health/+server.js
export const GET = () => new Response('ok');`,
    out: '▶ 開啟 /t/red\n登入示範\namy\nben\n▶ 按「ben」\n紅隊（ben：viewer）\n官網\n專案 建立\n你只有檢視權限\n▶ 在「專案」輸入「偷偷新增」\n紅隊（ben：viewer）\n官網\n專案 建立\n你只有檢視權限\n▶ 按「建立」\n紅隊（ben：viewer）\n官網\n專案 建立\n你只有檢視權限\n權限不足\n▶ 開啟 /t/blue\n404\n找不到團隊\n▶ 開啟 /\n登入示範\namy\nben\n▶ 按「amy」\n紅隊（amy：owner）\n官網\n專案 建立\n▶ 在「專案」輸入「行動版」\n紅隊（amy：owner）\n官網\n專案 建立\n▶ 按「建立」\n紅隊（amy：owner）\n官網\n行動版\n專案 建立\n紀錄：amy 建立 行動版\n▶ 在「專案」輸入「第三個」\n紅隊（amy：owner）\n官網\n行動版\n專案 建立\n紀錄：amy 建立 行動版\n▶ 按「建立」\n紅隊（amy：owner）\n官網\n行動版\n專案 建立\n已達方案上限\n紀錄：amy 建立 行動版',
    walk: ['ben 直接送出表單仍被伺服器拒絕，不依賴畫面隱藏。', '藍隊的「機密計畫」不會出現，網址也只回傳 404。', 'openTeam 是唯一入口，list 與 create 都固定使用同一團隊。', 'SESSION_SECRET 過短時，應用程式會拒絕啟動。'],
    traps: [['以表單中的 teamId 決定寫入哪個團隊', '使用者可以修改。先由 openTeam 確認成員資格。'], ['上線後才發現備份無法還原', '備份必須定期實際還原到測試環境，並記錄所需時間。']],
    task: ['寫出 authorize(role, action)：以物件 permissions 定義 owner 可 read、write、manage；editor 可 read、write；viewer 只可 read。未知角色一律回傳 false。', c`const permissions = {
  owner: ['read', 'write', 'manage'],
  editor: ['read', 'write'],
  viewer: ['read']
};

export function authorize(role, action) {
  return Object.hasOwn(permissions, role) && permissions[role].includes(action);
}`, ["owner: ['read', 'write', 'manage']", "viewer: ['read']", 'Object.hasOwn(permissions, role)', 'permissions[role].includes(action)'], '使用 Object.hasOwn，避免 constructor 等內建名稱。'],
    quiz: ['多租戶系統中，查詢專案時最重要的條件是什麼？', ['依名稱排序', '限制為伺服器確認過的團隊', '只顯示十筆', '使用快取'], 1, '遺漏團隊條件，就可能讓一個客戶看到另一個客戶的資料。'],
    test: { cases: ['成員可以建立並看到自己團隊的專案。', '達到方案上限時應停止，而且不增加操作紀錄。', '跨團隊與權限不足的存取都要拒絕。'], code: u`const CAN = { owner: ['write'], viewer: [] };
function createStore() {
  const members = [{ user: 'amy', team: 'red', role: 'owner' }, { user: 'ben', team: 'red', role: 'viewer' }, { user: 'cat', team: 'blue', role: 'owner' }];
  const projects = [];
  const audit = [];
  const openTeam = (user, team) => {
    const member = members.find(m => m.user === user && m.team === team);
    if (!member) throw new Error('404');
    const list = () => projects.filter(p => p.team === team).map(p => p.name);
    return {
      list,
      create(name) {
        if (!CAN[member.role].includes('write')) throw new Error('403');
        if (list().length >= 2) throw new Error('402');
        projects.push({ team, name });
        audit.push(user + ' 建立 ' + name);
      }
    };
  };
  return { openTeam, audit };
}

test('只看到自己的團隊', () => {
  const { openTeam } = createStore();
  openTeam('amy', 'red').create('官網');
  openTeam('cat', 'blue').create('機密');
  expect(openTeam('ben', 'red').list()).toEqual(['官網']);
  expect(openTeam('cat', 'blue').list()).toEqual(['機密']);
});

test('方案上限', () => {
  const { openTeam, audit } = createStore();
  const team = openTeam('amy', 'red');
  team.create('A');
  team.create('B');
  expect(() => team.create('C')).toThrow('402');
  expect(audit.length).toBe(2);
});

test('拒絕越權', () => {
  const { openTeam } = createStore();
  expect(() => openTeam('amy', 'blue')).toThrow('404');
  expect(() => openTeam('ben', 'red').create('X')).toThrow('403');
  expect(openTeam('amy', 'red').list()).toEqual([]);
});`, debug: '上線後先檢查 /health，再以測試帳號走過登入、建立與登出；發現問題時先退回上一版，再調查原因。\n\n為每個資料操作撰寫跨團隊測試：以甲的帳號讀取、修改與刪除乙的資料，全部都應失敗。', quiz: ['缺少必要的環境變數時，應用程式應該怎麼做？', ['使用空字串繼續', '在使用者操作時才失敗', '拒絕啟動並指出缺少的名稱', '隨機產生一個值'], 2, '啟動時失敗能在部署階段發現，不會影響使用者。'] }
  }
};
