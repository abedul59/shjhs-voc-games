import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  stores: {
    why: 'store 是一份可以訂閱的資料：任何具有 subscribe 函式、並在每次改變時通知訂閱者的物件都算。Svelte 5 的新程式多半改用 .svelte.js 中的 $state，但 store 仍很重要，因為既有專案與套件大量使用，而且它可以寫在一般 .js 檔案，也適合包裝 WebSocket 等持續到來的資料。\n\nwritable 可讀寫，readable 只能由內部更新，derived 由其他 store 計算。在元件中寫 $count，Svelte 會自動訂閱並在元件移除時取消；在一般 .js 檔案則要自己 subscribe，並保存回傳的取消函式。\n\nwritable 與 readable 的第二個參數，是在出現第一個訂閱者時執行的啟動函式，它回傳的函式在最後一個訂閱者離開時執行。因此連線只會在有人使用時存在。toStore 與 fromStore 可在 store 與 rune 之間轉換，方便逐步遷移。',
    code: c`// 檔案：src/stores.js
import { derived, get, readable, writable } from 'svelte/store';

export const log = writable([]);
export const count = writable(0);
export const doubled = derived(count, $count => $count * 2);

// 第一個訂閱者出現時開始，最後一個離開時停止
export const ticks = readable(0, (set, update) => {
  log.update(items => [...items, '開始']);
  const id = setInterval(() => update(n => n + 1), 200);
  return () => { clearInterval(id); log.update(items => [...items, '停止']); };
});

export const isEven = () => get(count) % 2 === 0;     // 只讀取一次
<!-- 檔案：src/Ticker.svelte -->
<script>import { ticks } from './stores.js';</script>
<p>{$ticks > 0 ? '計時中' : '準備'}</p>
<!-- 檔案：src/App.svelte -->
<script>
  import { fromStore } from 'svelte/store';
  import { count, doubled, isEven, log } from './stores.js';
  import Ticker from './Ticker.svelte';

  let viewers = $state(2);
  const rune = fromStore(count);                       // 以 .current 讀寫
</script>

<p>{$count} × 2 = {$doubled}（rune {rune.current}）</p>
<button onclick={() => ($count += 1)}>加一</button>
<button onclick={() => (rune.current = 10)}>設為 10</button>
<button onclick={() => log.update(items => [...items, isEven() ? '偶數' : '奇數'])}>判斷</button>
<button onclick={() => (viewers -= 1)}>移除計時器</button>
{#each { length: viewers } as _, i (i)}<Ticker />{/each}
<p>{$log.join('、')}</p>`,
    out: '0 × 2 = 0（rune 0）\n加一 設為 10 判斷 移除計時器\n計時中\n計時中\n開始\n▶ 按「加一」\n1 × 2 = 2（rune 1）\n加一 設為 10 判斷 移除計時器\n計時中\n計時中\n開始\n▶ 按「設為 10」\n10 × 2 = 20（rune 10）\n加一 設為 10 判斷 移除計時器\n計時中\n計時中\n開始\n▶ 按「判斷」\n10 × 2 = 20（rune 10）\n加一 設為 10 判斷 移除計時器\n計時中\n計時中\n開始、偶數\n▶ 按 2 次「移除計時器」\n10 × 2 = 20（rune 10）\n加一 設為 10 判斷 移除計時器\n開始、偶數、停止',
    walk: ['$count += 1 會自動轉換成 store 的更新，只能在元件中使用。', '兩個 Ticker 共用一個計時器，因此只出現一次「開始」。', '兩個都移除後才出現「停止」，不會留下計時器。', 'get 會短暫訂閱並讀取一次，適合函式，不適合畫面。'],
    traps: [['在一般 .js 檔案寫 $count，出現未定義', '自動訂閱只在 .svelte 中有效。改用 get(count) 或 subscribe。'], ['手動 subscribe 後沒有取消', '元件移除後仍持續執行。保存回傳的函式，並在清理時呼叫。']],
    task: ['建立並匯出 store：open 為 writable(false)；label 以 derived 顯示「開」或「關」；函式 toggle 以 update 反轉 open。', c`import { derived, writable } from 'svelte/store';

export const open = writable(false);
export const label = derived(open, $open => ($open ? '開' : '關'));
export const toggle = () => open.update(value => !value);`, ['writable(false)', 'derived(open', "'開' : '關'", 'open.update(value => !value)'], 'update 會提供目前的值，並以回傳值更新。'],
    quiz: ['在元件中使用 $count 讀取 store，何時取消訂閱？', ['元件移除時自動取消', '必須手動取消', '永遠不會', '每次渲染之前'], 0, '$ 前綴由編譯器處理訂閱與清理。'],
    test: { cases: ['衍生 store 應跟著來源改變。', '相同的基本值不應重複通知。', '最後一個訂閱者離開後要停止。'], code: u`import { derived, get, readable, writable } from 'svelte/store';

test('衍生值', () => {
  const price = writable(100);
  const taxed = derived(price, $price => $price * 1.05);
  price.set(200);
  expect(get(taxed)).toBe(210);
});

test('相同的值不重複通知', () => {
  const store = writable(1);
  const seen = [];
  const stop = store.subscribe(value => { seen.push(value); });
  store.set(1);
  store.set(2);
  stop();
  store.set(3);
  expect(seen).toEqual([1, 2]);
});

test('沒有訂閱者時停止', () => {
  const stop = vi.fn();
  const start = vi.fn(() => stop);
  const store = readable(0, start);
  const [a, b] = [store.subscribe(() => {}), store.subscribe(() => {})];
  a();
  expect(stop).not.toHaveBeenCalled();
  b();
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});`, debug: '收到過多通知時，檢查 store 保存的是不是物件；物件即使內容相同，每次 set 仍會通知。\n\n懷疑沒有取消訂閱時，在啟動與停止函式各加入一行紀錄，次數應該相同。', quiz: ['在 SvelteKit 伺服器上，把登入使用者存入模組層級的 writable 會有什麼問題？', ['不能存放物件', '不同使用者的請求會共用同一份資料', '速度太慢', '沒有問題'], 1, '伺服器模組只載入一次，必須使用 locals、load 資料或 context。'] }
  },
  'custom-stores': {
    why: '自訂 store 把資料與「允許的操作」放在一起，只公開 subscribe 與具名函式，不公開 set。使用者看到 increment、reset，而不是能任意改寫的資料，規則便集中在一處，例如數量不得小於 0。\n\n使用 rune 時，同樣的設計寫成 .svelte.js 中的函式或類別：以 getter 公開唯讀資料，以方法修改。新程式建議採用 rune 版本；需要在一般 .js 檔案使用，或與既有 store 相容時，再選擇 store 版本。\n\n與 localStorage 同步是常見需求，有三個細節：讀取可能遇到損壞或舊格式的資料，必須能回復預設值；伺服器沒有 localStorage；儲存空間已滿時會拋出錯誤，不應讓畫面停止。把儲存對象作為參數傳入，就能在測試中以假的物件取代。',
    code: c`// 檔案：src/counter.js
import { writable } from 'svelte/store';

export function createCounter(max = 3) {
  const { subscribe, update, set } = writable(0);       // set 不公開
  return {
    subscribe,
    increment: () => update(n => Math.min(max, n + 1)),
    reset: () => set(0)
  };
}
// 檔案：src/persisted.svelte.js
// 與 localStorage 同步的狀態；storage 可在測試時替換
export function persisted(key, fallback, { storage = globalThis.localStorage, valid = () => true } = {}) {
  let value = $state(read());

  function read() {
    try {
      const saved = JSON.parse(storage?.getItem(key) ?? 'null');
      return saved !== null && valid(saved) ? saved : fallback;
    } catch { return fallback; }                          // 內容損壞
  }
  return {
    get current() { return value; },
    set current(next) {
      value = next;
      try { storage?.setItem(key, JSON.stringify(next)); } catch { /* 空間不足時仍可使用 */ }
    }
  };
}
<!-- 檔案：src/App.svelte -->
<script>
  import { createCounter } from './counter.js';
  import { persisted } from './persisted.svelte.js';

  const counter = createCounter(2);
  localStorage.setItem('broken', '{壞掉');
  localStorage.setItem('theme', '"purple"');
  const broken = persisted('broken', '預設值');
  const theme = persisted('theme', 'light', { valid: v => ['light', 'dark'].includes(v) });
  let stored = $state('');
</script>

<p>{$counter}，可以直接 set 嗎：{'set' in counter ? '可以' : '不行'}</p>
<button onclick={counter.increment}>加一</button>
<button onclick={counter.reset}>重設</button>
<p>{broken.current}／{theme.current}</p>
<button onclick={() => { theme.current = 'dark'; stored = localStorage.getItem('theme'); }}>深色</button>
<p>已儲存：{stored || '無'}</p>`,
    out: '0，可以直接 set 嗎：不行\n加一 重設\n預設值／light\n深色\n已儲存：無\n▶ 按 3 次「加一」\n2，可以直接 set 嗎：不行\n加一 重設\n預設值／light\n深色\n已儲存：無\n▶ 按「深色」\n2，可以直接 set 嗎：不行\n加一 重設\n預設值／dark\n深色\n已儲存："dark"\n▶ 按「重設」\n0，可以直接 set 嗎：不行\n加一 重設\n預設值／dark\n深色\n已儲存："dark"',
    walk: ['按三次仍停在 2，上限規則不會被繞過。', '損壞的 JSON 與不允許的 "purple" 都回復預設值。', 'persisted 使用 getter 與 setter，讀寫都像一般屬性。', '儲存失敗只影響保存，畫面狀態仍然更新。'],
    traps: [['為了方便而把 set 一起公開', '任何地方都能跳過規則。只提供具名操作。'], ['讀到舊格式後畫面出錯', '欄位曾經改名。以 valid 檢查，或在 key 加入版本，例如 cart:v2。']],
    task: ['寫出 createToggle(initial = false)：以 writable 保存，只回傳 subscribe、toggle 與 close。', c`import { writable } from 'svelte/store';

export function createToggle(initial = false) {
  const { subscribe, set, update } = writable(initial);
  return {
    subscribe,
    toggle: () => update(value => !value),
    close: () => set(false)
  };
}`, ['writable(initial)', 'subscribe,', 'update(value => !value)', 'set(false)'], '解構後 set 與 update 只留在函式內部。'],
    quiz: ['自訂 store 不公開 set 的主要目的為何？', ['加快速度', '減少檔案大小', '確保所有修改都經過規定的操作', '避免訂閱'], 2, '把規則集中，資料就不會進入不合法的狀態。'],
    test: { cases: ['操作後，數值與儲存內容應一致。', '達到上限後不再增加，損壞資料則回復預設值。', '儲存空間不足時，仍要保持可用。'], code: t`// 檔案：persisted.svelte.js
export function persisted(key, fallback, storage) {
  let value = $state(read());
  function read() {
    try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  return {
    get current() { return value; },
    set current(next) {
      value = next;
      try { storage.setItem(key, JSON.stringify(next)); } catch { /* 忽略空間不足 */ }
    }
  };
}
// 檔案：persisted.svelte.test.js
import { persisted } from './persisted.svelte.js';
const memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem(k, v) { data[k] = v; } });

test('更新後保存', () => {
  const storage = memory();
  const theme = persisted('theme', 'light', storage);
  theme.current = 'dark';
  expect(storage.data).toEqual({ theme: '"dark"' });
  expect(persisted('theme', 'light', storage).current).toBe('dark');
});

test('損壞的資料', () => {
  expect(persisted('a', '預設', memory({ a: '{壞' })).current).toBe('預設');
  expect(persisted('a', '預設', memory()).current).toBe('預設');
});

test('空間不足', () => {
  const storage = memory();
  storage.setItem = () => { throw new DOMException('滿了', 'QuotaExceededError'); };
  const theme = persisted('theme', 'light', storage);
  theme.current = 'dark';
  expect(theme.current).toBe('dark');
});`, debug: '重新整理後資料消失時，到開發工具的 Application → Local Storage 查看 key 與內容。\n\n畫面先出現預設值再閃成儲存值，是因為伺服器無法讀取 localStorage；影響外觀的設定可改存 cookie。', quiz: ['把 storage 當成參數傳入，最大的好處是什麼？', ['資料會加密', '測試時可以換成假的物件，也能模擬失敗', '容量變大', '不需要 JSON'], 1, '相依的外部系統由參數提供，就能測試正常與失敗情況。'] }
  },
  'state-architecture': {
    why: '狀態應放在最接近使用者需要、而且只有一份的位置。先依性質分類：可以由其他資料算出的用 $derived；只有一個元件使用的放元件；希望能分享或按上一頁恢復的（搜尋、分頁、分頁籤）放網址；存在資料庫的由 load 取得，修改後重新載入；登入者與主題等跨頁資料，才放 context。\n\n網址特別容易被忽略。篩選條件放在網址，使用者可以加入書籤、重新整理或分享，伺服器也能直接產生正確內容。網址由使用者控制，因此讀取時必須驗證並限制範圍，而且預設值不寫入網址，保持簡潔。\n\n多個布林值容易組合出不可能的情況，例如 loading 與 error 同時為真；改用單一 status。複雜的操作流程可以把「目前狀態＋事件 → 下一狀態」寫成純函式，不需要畫面就能完整測試。',
    code: c`// 檔案：src/filters.js
const SORTS = ['new', 'title'];

/** 網址由使用者控制：逐一驗證，不合法就使用預設值。 */
export function readFilters(params) {
  const page = Number(params.get('page'));
  return {
    q: (params.get('q') ?? '').trim().slice(0, 50),
    sort: SORTS.includes(params.get('sort')) ? params.get('sort') : 'new',
    page: Number.isInteger(page) && page >= 1 ? page : 1
  };
}

/** 改變條件時回到第 1 頁；預設值不寫入網址。 */
export function writeFilters(current, change) {
  const next = { ...current, ...('page' in change ? {} : { page: 1 }), ...change };
  const params = new URLSearchParams();
  if (next.q) params.set('q', next.q);
  if (next.sort !== 'new') params.set('sort', next.sort);
  if (next.page > 1) params.set('page', next.page);
  return params.size ? '?' + params : '';
}
// 檔案：src/checkout.js
const steps = {
  cart: { next: 'address' },
  address: { back: 'cart', next: 'paying' },
  paying: { success: 'done', failure: 'address' },
  done: {}
};
export const move = (state, event) => steps[state][event] ?? state;     // 不允許的事件不改變狀態
<!-- 檔案：src/App.svelte -->
<script>
  import { SvelteURLSearchParams } from 'svelte/reactivity';
  import { readFilters, writeFilters } from './filters.js';
  import { move } from './checkout.js';

  // SvelteKit 中改用 page.url.searchParams 與 goto；此處只示範資料流
  let search = $state('?q=svelte&page=-3&sort=hack');
  const filters = $derived(readFilters(new SvelteURLSearchParams(search)));
  const change = value => { search = writeFilters(filters, value); };

  let step = $state('cart');
  const send = event => { step = move(step, event); };
</script>

<p>{filters.q}／{filters.sort}／第 {filters.page} 頁</p>
<p>網址：{search || '（無參數）'}</p>
<button onclick={() => change({ page: filters.page + 1 })}>下一頁</button>
<button onclick={() => change({ sort: 'title' })}>依名稱</button>
<p>結帳：{step}</p>
{#each ['next', 'success', 'failure'] as event (event)}<button onclick={() => send(event)}>{event}</button>{/each}`,
    out: 'svelte／new／第 1 頁\n網址：?q=svelte&page=-3&sort=hack\n下一頁 依名稱\n結帳：cart\nnext success failure\n▶ 按「下一頁」\nsvelte／new／第 2 頁\n網址：?q=svelte&page=2\n下一頁 依名稱\n結帳：cart\nnext success failure\n▶ 按「依名稱」\nsvelte／title／第 1 頁\n網址：?q=svelte&sort=title\n下一頁 依名稱\n結帳：cart\nnext success failure\n▶ 按「success」\nsvelte／title／第 1 頁\n網址：?q=svelte&sort=title\n下一頁 依名稱\n結帳：cart\nnext success failure\n▶ 按 2 次「next」\nsvelte／title／第 1 頁\n網址：?q=svelte&sort=title\n下一頁 依名稱\n結帳：paying\nnext success failure\n▶ 按「failure」\nsvelte／title／第 1 頁\n網址：?q=svelte&sort=title\n下一頁 依名稱\n結帳：address\nnext success failure',
    walk: ['不合法的 page 與 sort 不會造成錯誤，而是使用預設值。', '改變排序時自動回到第 1 頁，避免停在不存在的頁碼。', '在購物車收到 success 沒有作用，因為流程表不允許。', '付款失敗回到 address，不會產生「失敗又完成」的組合。'],
    traps: [['把 load 取得的資料再複製到全域 store', '會有兩份資料需要同步。直接使用 data，修改後重新載入。'], ['輸入搜尋時，每個字都新增一筆瀏覽紀錄', '以 goto(url, { replace: true, reset: false }) 取代目前紀錄，並搭配延遲。']],
    task: ['寫出 readPage(url)：從 url.searchParams 讀取 page，不是正整數時回傳 1，最大為 1000。', c`export function readPage(url) {
  const page = Number(url.searchParams.get('page'));
  if (!Number.isInteger(page) || page < 1) return 1;
  return Math.min(page, 1000);
}`, ["url.searchParams.get('page')", 'Number.isInteger(page)', 'page < 1', 'Math.min(page, 1000)'], 'Number(null) 是 0，因此缺少參數也會回傳 1。'],
    quiz: ['商品清單的「篩選條件」最適合放在哪裡？', ['伺服器的模組變數', '全域 store', 'localStorage', '網址查詢參數'], 3, '放在網址可以分享、加入書籤，並支援上一頁與伺服器渲染。'],
    test: { cases: ['讀寫後的條件必須一致。', '不合法與極端的網址使用預設值。', '流程不允許的事件不能改變狀態。'], code: u`const readPage = params => {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page >= 1 ? Math.min(page, 1000) : 1;
};
const steps = { cart: { next: 'paying' }, paying: { success: 'done', failure: 'cart' }, done: {} };
const move = (state, event) => steps[state][event] ?? state;

test('讀取頁碼', () => {
  expect(readPage(new URLSearchParams({ page: '12' }))).toBe(12);
});

test.each([['', 1], ['page=0', 1], ['page=-1', 1], ['page=1.5', 1], ['page=abc', 1], ['page=1e9', 1000]])('網址 %s', (query, page) => {
  expect(readPage(new URLSearchParams(query))).toBe(page);
});

test('只允許規定的流程', () => {
  expect(['next', 'success'].reduce(move, 'cart')).toBe('done');
  expect(move('cart', 'success')).toBe('cart');
  expect(move('done', 'failure')).toBe('done');
});`, debug: '同一資料在兩處顯示不同，表示有兩份來源。找出哪一份才是正式資料，並刪除另一份或改成衍生值。\n\n把狀態轉換印成「狀態 --事件--> 狀態」，通常能立即看出哪個事件不應該發生。', quiz: ['loading、error、success 三個布林值，為什麼改用單一 status？', ['避免出現互相矛盾的組合', '布林值太占空間', 'Svelte 不支援布林值', '可以省略錯誤處理'], 0, '單一欄位一次只能是一種狀態，不可能同時載入中又失敗。'] }
  },
  'advanced-forms': {
    why: '欄位增加、出現巢狀清單後，手寫 if 很容易遺漏。以 Zod 等工具定義 schema，可以集中描述型別、限制與錯誤訊息，並同時產生 TypeScript 型別。前端與伺服器共用同一份 schema，但伺服器一定要重新驗證，因為任何人都能繞過網頁直接送出請求。\n\nsafeParse 不拋出錯誤，而是回傳 success 與 data 或 error。錯誤的 path 指出位置，例如 ["chapters", 0, "title"]；把它轉成以點連接的 key，就能放在對應欄位旁邊。跨欄位規則（結束日期晚於開始日期）寫在 refine，並指定 path。\n\n表單送出的所有值都是文字，數字與日期要以 z.coerce 轉換；空字串會被轉成 0，因此必要時先檢查。動態增減的項目需要固定 id 當 key，否則刪除中間項目時，內容與錯誤會錯置。',
    code: c`// 檔案：src/schema.js
import { z } from 'zod';

export const CourseSchema = z.object({
  title: z.string().trim().min(2, '名稱至少 2 個字').max(50, '名稱最多 50 個字'),
  start: z.iso.date('請選擇開始日期'),
  end: z.iso.date('請選擇結束日期'),
  chapters: z.array(z.object({
    title: z.string().trim().min(1, '請輸入章節名稱'),
    minutes: z.coerce.number('請輸入數字').int('必須是整數').min(1, '至少 1 分鐘')
  })).min(1, '至少需要一章')
}).refine(value => value.end >= value.start, { path: ['end'], message: '結束不得早於開始' });

/** 每個欄位只取第一個錯誤，key 例如 chapters.0.title */
export function fieldErrors(error) {
  const result = {};
  for (const { path, message } of error.issues) result[path.join('.')] ??= message;
  return result;
}
<!-- 檔案：src/App.svelte -->
<script>
  import { CourseSchema, fieldErrors } from './schema.js';

  let nextId = 1;
  const blank = () => ({ id: nextId++, title: '', minutes: '' });
  let form = $state({ title: '', start: '2026-09-01', end: '2026-08-01', chapters: [blank()] });
  let submitted = $state(false);
  let saved = $state('');

  const result = $derived(CourseSchema.safeParse(form));
  const errors = $derived(submitted && !result.success ? fieldErrors(result.error) : {});

  function submit(event) {
    event.preventDefault();
    submitted = true;
    if (result.success) saved = JSON.stringify(result.data.chapters);
  }
</script>

{#snippet message(key)}{#if errors[key]}<em>{errors[key]}</em>{/if}{/snippet}

<form onsubmit={submit} novalidate>
  <label>名稱 <input bind:value={form.title} /></label>{@render message('title')}
  <label>結束 <input bind:value={form.end} /></label>{@render message('end')}
  {#each form.chapters as chapter, i (chapter.id)}
    <div>
      <label>章節{i + 1} <input bind:value={chapter.title} /></label>{@render message(´chapters.§{i}.title´)}
      <label>分鐘{i + 1} <input bind:value={chapter.minutes} /></label>{@render message(´chapters.§{i}.minutes´)}
    </div>
  {/each}
  <button type="button" onclick={() => form.chapters.push(blank())}>增加章節</button>
  <button>儲存</button>
</form>
{#if submitted && !result.success}<p role="alert">有 {Object.keys(errors).length} 個欄位需要修正</p>{/if}
<p>{saved}</p>`,
    out: '名稱 結束\n章節1 分鐘1\n增加章節 儲存\n▶ 按「儲存」\n名稱 名稱至少 2 個字 結束 結束不得早於開始\n章節1 請輸入章節名稱 分鐘1 至少 1 分鐘\n增加章節 儲存\n有 4 個欄位需要修正\n▶ 在「名稱」輸入「Svelte」\n名稱 結束 結束不得早於開始\n章節1 請輸入章節名稱 分鐘1 至少 1 分鐘\n增加章節 儲存\n有 3 個欄位需要修正\n▶ 在「章節1」輸入「Runes」\n名稱 結束 結束不得早於開始\n章節1 分鐘1 至少 1 分鐘\n增加章節 儲存\n有 2 個欄位需要修正\n▶ 在「分鐘1」輸入「30」\n名稱 結束 結束不得早於開始\n章節1 分鐘1\n增加章節 儲存\n有 1 個欄位需要修正\n▶ 在「結束」輸入「2026-10-01」\n名稱 結束\n章節1 分鐘1\n增加章節 儲存\n▶ 按「儲存」\n名稱 結束\n章節1 分鐘1\n增加章節 儲存\n[{"title":"Runes","minutes":30}]',
    walk: ['空字串轉成 0，因此顯示「至少 1 分鐘」。', '日期先後由 refine 檢查，錯誤則依 path 顯示在結束欄位。', '儲存的 minutes 是數字 30，也移除了 schema 沒有定義的 id。', '章節以 id 為 key，錯誤則依目前位置 i 取得。'],
    traps: [['欄位型別錯誤時，跨欄位規則沒有出現', '例如缺少欄位或型別不符時，refine 不會執行。先修正該欄位，規則便會檢查。'], ['只在瀏覽器執行 schema', '請求可以直接送到伺服器。在 form action 或 API 中再次 safeParse。']],
    task: ['以 Zod 定義並匯出 LoginSchema：email 使用 z.email 並附訊息「信箱格式不正確」，password 為至少 8 個字的字串，訊息「密碼至少 8 個字」。', c`import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.email('信箱格式不正確'),
  password: z.string().min(8, '密碼至少 8 個字')
});`, ['z.object({', "z.email('信箱格式不正確')", "z.string().min(8, '密碼至少 8 個字')"], '訊息直接寫在規則中，畫面不需要再判斷。'],
    quiz: ['為什麼前端驗證後，伺服器仍要驗證？', ['讓速度變慢以防攻擊', '前端驗證容易失效', '使用者可以不經過網頁，直接送出任意請求', 'Zod 只支援伺服器'], 2, '前端驗證改善操作體驗，伺服器驗證才是資料安全的保證。'],
    test: { cases: ['正確資料應轉換型別並移除多餘欄位。', '長度與日期剛好在界線上時應通過。', '巢狀錯誤要指出正確位置。'], code: u`import { z } from 'zod';
const Schema = z.object({
  title: z.string().trim().min(2, '太短'),
  start: z.iso.date(),
  end: z.iso.date(),
  chapters: z.array(z.object({ minutes: z.coerce.number().int().min(1, '太少') })).min(1, '沒有章節')
}).refine(v => v.end >= v.start, { path: ['end'], message: '日期錯誤' });
const course = { title: 'Go', start: '2026-01-01', end: '2026-01-01', chapters: [{ minutes: '1' }] };
const errors = input => Schema.safeParse(input).error.issues.map(i => [i.path.join('.'), i.message]);

test('轉換並移除多餘欄位', () => {
  expect(Schema.parse({ ...course, title: ' Svelte ', role: 'admin' })).toEqual({ ...course, title: 'Svelte', chapters: [{ minutes: 1 }] });
});

test('邊界值', () => {
  expect(Schema.safeParse(course).success).toBe(true);
  expect(errors({ ...course, title: 'G' })).toEqual([['title', '太短']]);
  expect(errors({ ...course, end: '2025-12-31' })).toEqual([['end', '日期錯誤']]);
});

test('巢狀錯誤的位置', () => {
  expect(errors({ ...course, chapters: [{ minutes: 1 }, { minutes: '' }] })).toEqual([['chapters.1.minutes', '太少']]);
  expect(errors({ ...course, chapters: [] })).toEqual([['chapters', '沒有章節']]);
});`, debug: '錯誤沒有顯示時，先印出 result.error.issues，比對 path 與畫面使用的 key。\n\n表單值與預期型別不同時，查看送出的 FormData；沒有勾選的核取方塊根本不會出現在資料中。', quiz: ['錯誤 path 為 ["chapters", 2, "title"]，代表哪個欄位？', ['第二章的名稱', '第三章的名稱', '第二個課程', '所有章節'], 1, '陣列索引從 0 開始，2 代表第三個項目。'] }
  },
  'client-data': {
    why: 'SvelteKit 頁面的初始資料應由 load 取得，才能支援伺服器渲染。互動後才需要的資料，例如邊輸入邊搜尋、無限捲動，才在瀏覽器請求。這時需要處理四件事：等待輸入停頓（debounce）、取消舊請求、顯示每一種狀態，以及避免重複下載。\n\n取消不只是節省流量。較早的請求可能較晚回應，沒有取消就會覆蓋新結果。把請求放在 $effect，並在清理函式中取消，查詢改變與元件移除都會自動處理。AbortError 是預期情況，不應顯示成錯誤。\n\n重新載入時，保留舊資料並標示更新中，通常比清空畫面更好。樂觀更新則先顯示結果，再送出請求；失敗時必須還原並告知使用者。需要跨頁快取、背景更新或分頁時，可以考慮 TanStack Query，或 SvelteKit 仍屬實驗功能的 remote functions。',
    code: c`// 檔案：src/api.js
const wait = (ms, signal) => new Promise((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); reject(signal.reason); }, { once: true });
});
export const stats = { search: 0 };
export async function search(query, signal) {            // 模擬 API
  stats.search += 1;
  await wait(100, signal);
  if (query === '錯誤') throw new Error('HTTP 500');
  return ['Svelte', 'SvelteKit', 'Rust'].filter(n => n.toLowerCase().includes(query.toLowerCase()));
}
export async function saveLike(value) { await wait(150); if (value) throw new Error('HTTP 503'); }
<!-- 檔案：src/App.svelte -->
<script>
  import { saveLike, search, stats } from './api.js';

  let query = $state('');
  let state = $state.raw({ status: 'idle', items: [] });
  let requests = $state(0);

  $effect(() => {
    const text = query.trim();
    if (!text) { state = { status: 'idle', items: [] }; return; }
    const controller = new AbortController();
    const id = setTimeout(async () => {                     // 停止輸入 200 毫秒後才查詢
      state = { status: 'loading', items: state.items };         // 保留舊結果
      try {
        state = { status: 'ready', items: await search(text, controller.signal) };
      } catch (error) {
        if (error.name !== 'AbortError') state = { status: 'error', items: [] };
      }
      requests = stats.search;
    }, 200);
    return () => { clearTimeout(id); controller.abort(); };
  });

  let liked = $state(false);
  let notice = $state('');
  async function like() {
    const previous = liked;
    liked = !liked; notice = '';                             // 樂觀更新
    try { await saveLike(liked); } catch { liked = previous; notice = '無法儲存，已還原'; }
  }
</script>

<label>搜尋 <input bind:value={query} /></label>
<p>{state.status}：{state.items.join('、') || '無'}</p>
<p>請求 {requests} 次</p>
<button onclick={like}>{liked ? '♥ 已喜歡' : '♡ 喜歡'}</button>
<p>{notice}</p>`,
    out: '搜尋\nidle：無\n請求 0 次\n♡ 喜歡\n▶ 在「搜尋」輸入「s」\n搜尋\nready：Svelte、SvelteKit、Rust\n請求 1 次\n♡ 喜歡\n▶ 在「搜尋」輸入「kit」\n搜尋\nready：SvelteKit\n請求 2 次\n♡ 喜歡\n▶ 在「搜尋」輸入「錯誤」\n搜尋\nerror：無\n請求 3 次\n♡ 喜歡\n▶ 按「♡ 喜歡」\n搜尋\nerror：無\n請求 3 次\n♥ 已喜歡\n▶ 等待 0.3 秒\n搜尋\nerror：無\n請求 3 次\n♡ 喜歡\n無法儲存，已還原',
    walk: ['每次停止輸入才送出一次請求，不是每個字一次。', '清理函式同時取消計時器與尚未完成的請求。', '伺服器錯誤與沒有結果是兩種不同狀態。', '喜歡先立即顯示，儲存失敗後還原並說明原因。'],
    traps: [['顯示的結果與輸入內容不符', '舊請求較晚完成。以 AbortController 取消。'], ['在 $effect 中更新自己讀取的 state，形成重複執行', '只在計時器與 await 之後讀取，或以 untrack 包住。']],
    task: ['寫出 debounce(fn, ms)：回傳函式，連續呼叫時只在最後一次之後 ms 毫秒執行，並提供 cancel 方法。', c`export function debounce(fn, ms) {
  let id;
  function run(...args) {
    clearTimeout(id);
    id = setTimeout(() => fn(...args), ms);
  }
  run.cancel = () => clearTimeout(id);
  return run;
}`, ['clearTimeout(id)', 'setTimeout(() => fn(...args), ms)', 'run.cancel', 'return run'], '每次呼叫先取消前一個計時器。'],
    quiz: ['樂觀更新送出失敗時，應該怎麼處理？', ['還原原本的狀態並告知使用者', '保留畫面，不說明', '重新整理整個網站', '持續重試直到成功'], 0, '畫面必須反映真正儲存的結果，否則使用者會誤以為完成。'],
    test: { cases: ['連續輸入只查詢最後一次。', '還原的內容必須與更新前相同。', 'HTTP 失敗應進入錯誤狀態。'], code: u`function debounce(fn, ms) {
  let id;
  return (...args) => { clearTimeout(id); id = setTimeout(() => fn(...args), ms); };
}
async function optimistic(state, next, save) {
  const previous = state.value;
  state.value = next;
  try { await save(next); } catch (error) { state.value = previous; state.error = error.message; }
}

test('只執行最後一次', () => {
  vi.useFakeTimers();
  const search = vi.fn();
  const run = debounce(search, 200);
  run('s'); vi.advanceTimersByTime(199); run('sv');
  vi.advanceTimersByTime(199);
  expect(search).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(search.mock.calls).toEqual([['sv']]);
  vi.useRealTimers();
});

test('成功時保留新的值', async () => {
  const state = { value: false };
  await optimistic(state, true, async () => {});
  expect(state).toEqual({ value: true });
});

test('失敗時還原', async () => {
  const state = { value: false };
  await optimistic(state, true, async () => { throw new Error('HTTP 503'); });
  expect(state).toEqual({ value: false, error: 'HTTP 503' });
});`, debug: '在開發工具的 Network 面板將速度設為 Slow 4G，競爭與載入狀態的問題會更容易出現。\n\n已取消的請求顯示為 canceled，這是正常情況；若全部都完成，表示 signal 沒有傳給 fetch。', quiz: ['為什麼搜尋時要使用 debounce？', ['讓結果排序', '避免每輸入一個字就送出請求', '加密查詢內容', '自動快取結果'], 1, '等使用者暫停輸入後再查詢，能減少請求與畫面閃動。'] }
  },
  'typed-components': {
    why: '元件加上 lang="ts" 之後，props 的型別就是它的使用說明。以 interface Props 描述，並寫成 let { … }: Props = $props()，漏傳、拼錯與傳入錯誤型別，都會在編輯器與 svelte-check 中顯示。\n\n包裝 HTML 元素時，以 svelte/elements 的 HTMLButtonAttributes 等型別擴充，使用者就能傳入所有合法屬性。snippet 的型別是 Snippet<[參數型別]>。清單元件可使用 generics="T" 宣告泛型，讓項目、key 與 snippet 參數維持相同型別。\n\n某些 props 的組合不合理，例如同時提供 href 與 onclick 的按鈕。以可辨識聯合描述允許的組合，錯誤用法就無法通過檢查。最後要記得：Vite 只移除型別而不檢查，CI 必須執行 svelte-check；外部資料也仍需在執行時驗證。',
    code: c`<!-- 檔案：src/Action.svelte -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

  type Common = { tone?: 'primary' | 'danger'; children: Snippet };
  // 只能是連結或按鈕，不能同時提供 href 與 onclick
  type LinkProps = Common & Omit<HTMLAnchorAttributes, 'children' | 'onclick'> & { href: string; onclick?: never };
  type ButtonProps = Common & Omit<HTMLButtonAttributes, 'children'> & { href?: never };

  let { tone = 'primary', children, ...rest }: LinkProps | ButtonProps = $props();
</script>

{#if rest.href}
  <a data-tone={tone} {...(rest as HTMLAnchorAttributes)}>{@render children()}</a>
{:else}
  <button type="button" data-tone={tone} {...(rest as HTMLButtonAttributes)}>{@render children()}</button>
{/if}
<!-- 檔案：src/Select.svelte -->
<script lang="ts" generics="T extends { id: string | number }">
  import type { Snippet } from 'svelte';

  interface Props {
    items: readonly T[];
    selected?: T | null;
    option: Snippet<[item: T, active: boolean]>;
    onselect: (item: T) => void;
  }
  let { items, selected = null, option, onselect }: Props = $props();
</script>

{#each items as item (item.id)}
  <button type="button" onclick={() => onselect(item)}>{@render option(item, item.id === selected?.id)}</button>
{/each}
<!-- 檔案：src/App.svelte -->
<script lang="ts">
  import Action from './Action.svelte';
  import Select from './Select.svelte';

  type Course = { id: number; title: string; minutes: number };
  const courses: Course[] = [{ id: 1, title: 'Svelte', minutes: 90 }, { id: 2, title: 'Rust', minutes: 120 }];
  let current = $state<Course | null>(null);
  let removed = $state(false);
</script>

<Select items={courses} selected={current} onselect={course => (current = course)}>
  {#snippet option(course, active)}{course.title}{active ? '✓' : ''}{/snippet}
</Select>
<p>{current ? ´§{current.title}：§{current.minutes.toFixed(0)} 分´ : '尚未選擇'}</p>
<Action href="#help">說明</Action>
<Action tone="danger" disabled={!current} onclick={() => (removed = true)}>刪除</Action>
<p>{removed ? '已刪除' : ''}</p>`,
    out: 'Svelte Rust\n尚未選擇\n說明 刪除\n▶ 按「Rust」\nSvelte Rust✓\nRust：120 分\n說明 刪除\n▶ 按「刪除」\nSvelte Rust✓\nRust：120 分\n說明 刪除\n已刪除',
    walk: ['泛型讓 onselect 與 option 的 course 自動推論為 Course。', '寫錯成 course.titel，svelte-check 會指出錯誤位置。', '同時傳入 href 與 onclick 的 Action 無法通過型別檢查。', '$state<Course | null>(null) 明確表示之後會放入課程。'],
    traps: [['執行正常，但型別錯誤沒有被發現', 'Vite 不檢查型別。在 CI 加入 npx svelte-check。'], ['直接擴充 HTMLButtonAttributes 後 children 型別衝突', '原本的 children 是可省略的。先以 Omit 移除，再重新定義。']],
    task: ['完成 Rating.svelte（lang="ts"）：Props 介面包含 value: number、可省略的 max: number 與 onchange: (value: number) => void，max 預設 5；按鈕點擊時呼叫 onchange，值不超過 max。', c`<script lang="ts">
  interface Props {
    value: number;
    max?: number;
    onchange: (value: number) => void;
  }
  let { value, max = 5, onchange }: Props = $props();
</script>

<button type="button" onclick={() => onchange(Math.min(max, value + 1))}>{value} / {max}</button>`, ['lang="ts"', 'max?: number', 'onchange: (value: number) => void', '}: Props = $props()', 'Math.min(max, value + 1)'], '先定義介面，再標註整個解構結果。'],
    quiz: ['接收一個 Course 參數的 snippet，型別怎麼寫？', ['Snippet', 'Course[]', '(course: Course) => string', 'Snippet<[Course]>'], 3, '參數型別以元組表示，沒有參數時才寫 Snippet。'],
    test: { cases: ['泛型函式應保留項目的型別。', '可省略的欄位要處理 undefined。', '錯誤的組合必須在編譯時被拒絕。'], code: u`type LinkProps = { href: string; onclick?: never };
type ButtonProps = { href?: never; onclick: () => void };
type ActionProps = LinkProps | ButtonProps;
const kind = (props: ActionProps) => (props.href === undefined ? 'button' : 'link');
function pick<T extends { id: number }>(items: readonly T[], id: number): T | undefined {
  return items.find(item => item.id === id);
}

test('保留項目型別', () => {
  const course = pick([{ id: 1, title: 'Svelte' }], 1);
  expectTypeOf(course).toEqualTypeOf<{ id: number; title: string } | undefined>();
  expect(course?.title).toBe('Svelte');
});

test('找不到時回傳 undefined', () => {
  expect(pick([], 1)).toBeUndefined();
});

test('連結與按鈕只能擇一', () => {
  expect(kind({ href: '/' })).toBe('link');
  expect(kind({ onclick: () => {} })).toBe('button');
  // @ts-expect-error 不能同時提供 href 與 onclick
  const wrong: ActionProps = { href: '/', onclick: () => {} };
  expect(wrong).toBeDefined();
});`, debug: '以 // @ts-expect-error 標示「應該失敗」的寫法；如果它意外通過，型別檢查就會反過來報錯。\n\n畫面中的型別錯誤有時指向整個元件標籤，把滑鼠移到各個 prop 上，即可看出是哪一個不符。', quiz: ['在 CI 檢查 .svelte 檔案的型別，應執行什麼？', ['vite build', 'svelte-check', 'npm start', 'prettier'], 1, 'svelte-check 能理解元件語法，並檢查畫面中的表達式。'] }
  }
};
