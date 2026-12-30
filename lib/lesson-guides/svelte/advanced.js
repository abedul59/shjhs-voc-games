import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  'derived-effects': {
    why: '$derived 用來「計算」，$effect 用來「與外界同步」。能由現有資料算出的值，例如篩選結果、總數與驗證訊息，都應該使用 $derived；它會自動追蹤讀過的狀態，只有依賴改變而且有人使用時才重新計算。較長的邏輯可以寫成 $derived.by(() => { … })。\n\n$effect 在畫面更新後執行，適合操作 canvas、訂閱外部事件、更新文件標題或連接第三方函式庫。它同樣會自動追蹤「同步執行期間」讀取的狀態；await 或 setTimeout 之後讀取的內容不會被追蹤。回傳的函式會在下次執行前與元件移除時呼叫，用來清理計時器與訂閱。\n\n最常見的誤用，是在 $effect 中把一個狀態複製到另一個狀態。這會多更新一次，也容易形成無限迴圈。先問自己：能不能改用 $derived，或直接放在事件處理函式？需要讀取但不想追蹤的值，使用 untrack。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { untrack } from 'svelte';

  let query = $state('');
  let user = $state('小美');
  let open = $state(true);
  const courses = ['Svelte', 'SvelteKit', 'Rust'];

  const results = $derived(courses.filter(c => c.toLowerCase().includes(query.toLowerCase())));
  const summary = $derived.by(() => {
    if (results.length === 0) return '沒有結果';
    return ´找到 §{results.length} 門：§{results.join('、')}´;
  });

  // 記錄到畫面以外的地方；這裡以一般元素代表外部系統
  let log;
  const write = text => { log.textContent += text + ' '; };

  $effect(() => {
    if (!open) return;
    const name = untrack(() => user);         // 讀取但不追蹤
    write(´[連線 §{query || '全部'}/§{name}]´);
    return () => write('[中斷]');              // 下次執行前，或移除時清理
  });
</script>

<label>搜尋 <input bind:value={query} /></label>
<button onclick={() => (user = '小明')}>換人</button>
<button onclick={() => (open = !open)}>切換連線</button>
<p>{summary}</p>
<p bind:this={log}></p>`,
    out: '搜尋 換人 切換連線\n找到 3 門：Svelte、SvelteKit、Rust\n[連線 全部/小美]\n▶ 在「搜尋」輸入「kit」\n搜尋 換人 切換連線\n找到 1 門：SvelteKit\n[連線 全部/小美] [中斷] [連線 kit/小美]\n▶ 按「換人」\n搜尋 換人 切換連線\n找到 1 門：SvelteKit\n[連線 全部/小美] [中斷] [連線 kit/小美]\n▶ 按「切換連線」\n搜尋 換人 切換連線\n找到 1 門：SvelteKit\n[連線 全部/小美] [中斷] [連線 kit/小美] [中斷]',
    walk: ['輸入文字後 results 與 summary 一起更新，沒有手動同步。', 'query 改變時，先執行清理（中斷），再重新連線。', 'user 以 untrack 讀取，因此換人不會重新連線。', 'open 為 false 時只執行清理，沒有建立新連線。'],
    traps: [['出現 effect_update_depth_exceeded', 'effect 修改了自己讀取的狀態，形成迴圈。改用 $derived，或把修改移到事件中。'], ['await 之後使用的狀態改變，effect 沒有重新執行', '只追蹤同步讀取的狀態。在 await 之前先讀取並存成變數。']],
    task: ['完成 Total.svelte：接收 items（含 price、count），以 $derived 計算 total；再以 $effect 將 document.title 設為「共 N 元」，並顯示 total。', c`<script>
  let { items } = $props();
  const total = $derived(items.reduce((sum, item) => sum + item.price * item.count, 0));

  $effect(() => {
    document.title = ´共 §{total} 元´;
  });
</script>

<p>{total}</p>`, ['$derived(', 'items.reduce', '$effect(() => {', 'document.title', '{total}'], '總額是計算，標題是外部系統，因此分別使用不同的 rune。'],
    quiz: ['fullName 由 first 與 last 組成，應該怎麼寫？', ['const fullName = $derived(first + last)', '在 $effect 中設定 fullName', '每次輸入時手動更新', '存入 localStorage'], 0, '可以計算的值不需要另外保存，$derived 會自動保持一致。'],
    test: { cases: ['來源改變後，衍生值與外部系統都應更新。', '沒有符合的資料時顯示說明。', '元件移除後必須停止計時器。'], code: t`<!-- 檔案：Clock.svelte -->
<script>
  let { items, ontick } = $props();
  const text = $derived(items.length ? items.join('、') : '沒有結果');
  $effect(() => {
    const id = setInterval(() => ontick(items.length), 1000);
    return () => clearInterval(id);
  });
</script>

<p>{text}</p>
// 檔案：Clock.test.js
import Clock from './Clock.svelte';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('來源改變後使用新的值', async () => {
  const ontick = vi.fn();
  const { rerender } = render(Clock, { items: ['A'], ontick });
  await rerender({ items: ['A', 'B'] });
  vi.advanceTimersByTime(1000);
  expect(screen.getByText('A、B')).toBeTruthy();
  expect(ontick.mock.calls).toEqual([[2]]);
});

test('沒有資料', () => {
  render(Clock, { items: [], ontick: () => {} });
  expect(screen.getByText('沒有結果')).toBeTruthy();
});

test('移除後停止計時', () => {
  const ontick = vi.fn();
  render(Clock, { items: [], ontick }).unmount();
  vi.advanceTimersByTime(5000);
  expect(ontick).not.toHaveBeenCalled();
});`, debug: '不知道 effect 為什麼執行時，在其中加入 $inspect.trace()，主控台會列出觸發它的狀態。\n\n測試中修改狀態後要等待更新：以 await rerender(…)、await tick() 或 flushSync() 完成後再檢查。', quiz: ['$effect 回傳的函式何時執行？', ['只在頁面關閉時', '每次渲染之前', '下次執行 effect 之前，以及元件移除時', '永遠不會執行'], 2, '清理函式讓舊的訂閱或計時器結束，避免重複與記憶體洩漏。'] }
  },
  'snippets-render': {
    why: 'snippet 是可以重複使用、也能當成參數傳遞的一段畫面。以 {#snippet name(參數)} 定義，以 {@render name(值)} 顯示。它取代了舊版的 slot，並且可以接收資料，用一般的函式規則就能理解。\n\n第一種用途是在同一個檔案中避免重複；只在這裡使用的小片段不必獨立成元件。第二種用途是讓元件開放版面：Card 決定外框，內容由使用者提供。寫在元件標籤之間的 snippet 會自動成為同名的 prop，其餘內容則成為 children。\n\n元件可以把資料交給 snippet，例如 Table 負責迴圈，每一列的外觀由使用者決定。未提供的 snippet 是 undefined，因此以 {@render footer?.()} 或 {#if footer} 處理。需要自己的狀態與生命週期時才獨立成元件；snippet 只是畫面，仍使用定義所在位置的變數。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import Table from './Table.svelte';
  const courses = [{ id: 1, title: 'Svelte', minutes: 90 }, { id: 2, title: 'Rust', minutes: 0 }];
  let unit = $state('分');
</script>

{#snippet duration(minutes)}
  {#if minutes}{unit === '分' ? minutes : minutes / 60} {unit}{:else}未定{/if}
{/snippet}

<Table rows={courses}>
  {#snippet header()}<th>課程</th><th>時間</th>{/snippet}
  {#snippet row(course, index)}
    <td>{index + 1}. {course.title}</td><td>{@render duration(course.minutes)}</td>
  {/snippet}
  <p>共 {courses.length} 門</p>
</Table>

<Table rows={[]}>
  {#snippet row(course)}<td>{course.title}</td>{/snippet}
</Table>
<button onclick={() => (unit = '小時')}>改用小時</button>
<!-- 檔案：src/Table.svelte -->
<script>
  let { rows, row, header, children } = $props();
</script>

<table>
  {#if header}<thead><tr>{@render header()}</tr></thead>{/if}
  <tbody>
    {#each rows as item, index (item.id)}
      <tr>{@render row(item, index)}</tr>
    {:else}
      <tr><td>沒有資料</td></tr>
    {/each}
  </tbody>
</table>
{@render children?.()}`,
    out: '課程 時間\n1. Svelte 90 分\n2. Rust 未定\n共 2 門\n沒有資料\n改用小時\n▶ 按「改用小時」\n課程 時間\n1. Svelte 1.5 小時\n2. Rust 未定\n共 2 門\n沒有資料\n改用小時',
    walk: ['duration 在同一檔案重複使用，並能讀取外面的 unit。', 'header 與 row 寫在 Table 標籤中，自動成為 props。', 'Table 把 item 與 index 交給 row，外觀由使用者決定。', '第二個 Table 沒有 header 與 children，仍能正常顯示。'],
    traps: [['出現 invalid_snippet 或 render 不是函式', 'snippet 沒有提供。以 {@render name?.()} 處理可省略的內容。'], ['為每個小片段都建立一個元件檔', '只在一處重複、沒有自己的狀態時，使用同檔案的 snippet 即可。']],
    task: ['完成 Card.svelte：接收 title、children 與可省略的 footer；顯示 h2、內容，並只在提供 footer 時以 <footer> 顯示。', c`<script>
  let { title, children, footer } = $props();
</script>

<article>
  <h2>{title}</h2>
  {@render children?.()}
  {#if footer}
    <footer>{@render footer()}</footer>
  {/if}
</article>`, ['title, children, footer', '{@render children?.()}', '{#if footer}', '{@render footer()}'], '以 {#if} 包住 footer，就不會留下空的外框。'],
    quiz: ['Svelte 5 中，元件標籤之間沒有包在 snippet 的內容，會放在哪個 prop？', ['slot', 'content', 'default', 'children'], 3, '以 {@render children?.()} 顯示，取代舊版的 <slot />。'],
    test: { cases: ['傳入的 snippet 應取得正確資料。', '沒有資料時顯示空狀態。', '沒有提供可省略的內容時，不應留下空元素。'], code: t`<!-- 檔案：List.svelte -->
<script>
  let { items, item, footer } = $props();
</script>

<ul>{#each items as value (value)}<li>{@render item(value)}</li>{:else}<li>沒有資料</li>{/each}</ul>
{#if footer}<footer>{@render footer()}</footer>{/if}
<!-- 檔案：Demo.svelte -->
<script>
  import List from './List.svelte';
  let { items, showFooter = false } = $props();
</script>

{#snippet end()}共 {items.length} 項{/snippet}
<List {items} footer={showFooter ? end : undefined}>
  {#snippet item(value)}<b>{value}</b>{/snippet}
</List>
// 檔案：List.test.js
import Demo from './Demo.svelte';

test('以 snippet 顯示每一項', () => {
  render(Demo, { items: ['A', 'B'], showFooter: true });
  expect(screen.getAllByRole('listitem').map(li => li.innerHTML.replaceAll('<!---->', ''))).toEqual(['<b>A</b>', '<b>B</b>']);
  expect(screen.getByText('共 2 項')).toBeTruthy();
});

test('空清單', () => {
  render(Demo, { items: [] });
  expect(screen.getByRole('listitem').textContent).toBe('沒有資料');
});

test('沒有頁尾時不留下外框', () => {
  const { container } = render(Demo, { items: ['A'] });
  expect(container.querySelector('footer')).toBeNull();
});`, debug: '測試 snippet 時，最清楚的方法是建立一個示範元件（如 Demo.svelte）；簡單內容也可使用 createRawSnippet。\n\n畫面空白卻沒有錯誤時，檢查 snippet 是否只有定義，卻沒有 {@render}。', quiz: ['何時應建立獨立元件，而不是 snippet？', ['需要自己的狀態與生命週期時', '內容超過一行時', '需要接收參數時', '需要使用 if 時'], 0, 'snippet 也能接收參數與使用邏輯，但沒有自己的狀態與生命週期。'] }
  },
  context: {
    why: 'context 讓上層把資料提供給任意深度的後代，不必一層一層傳遞 props。它適合主題、語言、目前使用者，以及一組互相合作的元件（例如 Tabs 與 Tab）。如果只有一兩層，直接使用 props 更容易看出資料來源。\n\nSvelte 提供 createContext，回傳取得、設定與檢查是否存在的函式。每組 context 各自獨立，不會有名稱衝突，搭配 TypeScript 也能保留型別。沒有提供者就取得時會拋出清楚的錯誤，比默默得到 undefined 更容易除錯。\n\ncontext 本身不會響應更新，要傳入的是響應式物件：設定 { get name() { return name; } } 或一個 $state 物件；若直接傳入 name，後代只會得到當時的值。setContext 必須在元件初始化時呼叫，不能放在事件或 await 之後。它也適合伺服器渲染，因為每次請求各有一份，不會像模組變數那樣洩漏給其他使用者。',
    code: c`// 檔案：src/tabs.js
import { createContext } from 'svelte';

export const [getTabs, setTabs] = createContext();
<!-- 檔案：src/Tabs.svelte -->
<script>
  import { setTabs } from './tabs.js';
  let { initial, children } = $props();
  let active = $state(initial);
  setTabs({
    get active() { return active; },          // getter 讓後代取得最新的值
    snapshot: active,                          // 只有初始值，不會更新
    select(id) { active = id; }
  });
</script>

<div>{@render children()}</div>
<!-- 檔案：src/Tab.svelte -->
<script>
  import { getTabs } from './tabs.js';
  let { id, children } = $props();
  const tabs = getTabs();
</script>

<button aria-pressed={tabs.active === id} onclick={() => tabs.select(id)}>{@render children()}</button>
{#if tabs.active === id}<span>◀ 目前（初始值 {tabs.snapshot}）</span>{/if}
<!-- 檔案：src/App.svelte -->
<script>
  import Tabs from './Tabs.svelte';
  import Tab from './Tab.svelte';
</script>

<Tabs initial="a">
  <section><Tab id="a">課程</Tab><Tab id="b">筆記</Tab></section>
</Tabs>
<Tabs initial="x"><Tab id="x">設定</Tab><Tab id="y">帳號</Tab></Tabs>`,
    out: '課程 ◀ 目前（初始值 a）筆記\n設定 ◀ 目前（初始值 x）帳號\n▶ 按「筆記」\n課程 筆記 ◀ 目前（初始值 a）\n設定 ◀ 目前（初始值 x）帳號\n▶ 按「帳號」\n課程 筆記 ◀ 目前（初始值 a）\n設定 帳號 ◀ 目前（初始值 x）',
    walk: ['Tab 之間隔著 section，仍能直接取得 Tabs 提供的資料。', '兩組 Tabs 各有自己的狀態，不會互相影響。', 'active 使用 getter，因此會更新；snapshot 始終是初始值。', '後代只能透過 select 改變狀態，修改規則集中在 Tabs。'],
    traps: [['後代取得的值不會更新', '傳入的是當下的值。改用 getter 或 $state 物件。'], ['在按鈕事件中呼叫 setContext，出現 lifecycle_outside_component', '只能在元件初始化時呼叫。先設定物件，再於事件中修改其內容。']],
    task: ['在 theme.js 中以 createContext 建立並匯出 getTheme 與 setTheme。', c`import { createContext } from 'svelte';

export const [getTheme, setTheme] = createContext();`, ["from 'svelte'", 'export const [getTheme, setTheme]', 'createContext()'], '回傳的陣列依序是取得與設定函式。'],
    quiz: ['為什麼與使用者有關的狀態應放在 context，而不是伺服器共用的模組變數？', ['context 的速度較快', 'context 會自動存入資料庫', '模組變數不能保存物件', '伺服器的模組由所有請求共用，會洩漏資料'], 3, 'context 屬於某次渲染的元件樹，不同請求互不相干。'],
    test: { cases: ['後代應取得更新後的值。', '兩個提供者的狀態必須互相獨立。', '缺少提供者時，應立即失敗。'], code: t`// 檔案：counter.js
import { createContext } from 'svelte';
export const [getCounter, setCounter] = createContext();
<!-- 檔案：Child.svelte -->
<script>
  import { getCounter } from './counter.js';
  const counter = getCounter();
</script>

<button onclick={counter.add}>{counter.value}</button>
<!-- 檔案：Provider.svelte -->
<script>
  import { setCounter } from './counter.js';
  import Child from './Child.svelte';
  let value = $state(0);
  setCounter({ get value() { return value; }, add() { value += 1; } });
</script>

<Child /><Child />
// 檔案：context.test.js
import Provider from './Provider.svelte';
import Child from './Child.svelte';
const values = () => screen.getAllByRole('button').map(b => b.textContent);

test('同一提供者下的後代一起更新', async () => {
  render(Provider);
  await userEvent.click(screen.getAllByRole('button')[0]);
  expect(values()).toEqual(['1', '1']);
});

test('不同提供者互相獨立', async () => {
  render(Provider);
  render(Provider);
  await userEvent.click(screen.getAllByRole('button')[0]);
  expect(values()).toEqual(['1', '1', '0', '0']);
});

test('缺少提供者', () => {
  expect(() => render(Child)).toThrow(/context/i);
});`, debug: '出現 missing_context 時，檢查提供者是否真的包在外層，以及兩邊是否匯入同一個檔案。\n\n值不更新時，在提供者中搜尋傳入 context 的物件，確認使用 getter 或 $state 物件。', quiz: ['測試使用 context 的元件，最好怎麼準備？', ['修改元件原始碼', '以提供者元件包住它再渲染', '跳過測試', '把 context 改成全域變數'], 1, '以實際的提供者渲染，能同時確認兩者的契約。'] }
  },
  'actions-transitions': {
    why: '有些功能需要直接操作 DOM，例如自動聚焦、偵測點擊外部、連接圖表函式庫。附加函式（attachment）就是「元素加入頁面時執行的函式」，寫成 {@attach fn}，回傳的函式在元素移除時清理。它會追蹤讀取的狀態，改變時先清理再重新執行。較舊的 use:action 仍可使用，新程式優先採用 {@attach}。\n\ntransition: 讓元素進場與離場時播放動畫，in: 與 out: 可以分開設定；animate:flip 則讓清單重新排序時平順移動，只能用在有 key 的 {#each}。Svelte 會等離場動畫結束後才移除 DOM，不需要自己計時。\n\n動畫應短而有目的，一般 150 至 300 毫秒。部分使用者對大幅移動感到不適，應尊重 prefers-reduced-motion；Svelte 提供的 prefersReducedMotion.current 可用來把時間設為 0。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { fade, fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { prefersReducedMotion } from 'svelte/motion';

  let open = $state(false);
  let color = $state('紅');
  let items = $state(['甲', '乙', '丙']);
  let log = $state([]);
  const duration = $derived(prefersReducedMotion.current ? 0 : 150);

  const autofocus = node => { node.focus(); };

  function outside(onclose) {                      // 可傳入設定的附加函式
    return node => {
      const handle = event => { if (!node.contains(event.target)) onclose(); };
      const id = setTimeout(() => document.addEventListener('click', handle));
      return () => { clearTimeout(id); document.removeEventListener('click', handle); };
    };
  }
</script>

<button onclick={() => (open = true)}>開啟</button>
<button onclick={() => (color = '藍')}>換色</button>
<button onclick={() => (items = items.toReversed())}>反轉</button>
<p data-color={color} {@attach node => { node.textContent = ´塗上§{color}色´; }}></p>

{#if open}
  <div {@attach outside(() => (open = false))} transition:fly={{ y: 20, duration }}
    onoutroend={() => log.push('動畫結束後移除')}>
    <input aria-label="搜尋" {@attach autofocus} onfocus={() => log.push('已聚焦')} />
    面板
  </div>
{/if}
<ul>{#each items as item (item)}<li animate:flip={{ duration }} out:fade={{ duration }}>{item}</li>{/each}</ul>
<p>{log.join('；')}</p>`,
    out: '開啟 換色 反轉\n塗上紅色\n甲\n乙\n丙\n▶ 按「換色」\n開啟 換色 反轉\n塗上藍色\n甲\n乙\n丙\n▶ 按「開啟」\n開啟 換色 反轉\n塗上藍色\n面板\n甲\n乙\n丙\n已聚焦\n▶ 按「反轉」\n開啟 換色 反轉\n塗上藍色\n丙\n乙\n甲\n已聚焦；動畫結束後移除',
    walk: ['附加函式讀取 color，狀態改變時自動重新執行。', '輸入框加入頁面後立即取得焦點。', '點擊面板外的「反轉」會關閉面板，並等離場動畫結束才移除。', 'flip 需要 key，才知道每一項從哪裡移動到哪裡。'],
    traps: [['元素消失後事件仍持續觸發', '附加函式沒有回傳清理函式。回傳並移除監聽器。'], ['清單排序沒有動畫，或出現 animation_missing_key', '{#each} 必須有 key，而且 animate: 要放在它的直接子元素。']],
    task: ['寫出附加函式 selectOnFocus(node)：聚焦時執行 node.select()，並回傳移除監聽器的清理函式。', c`export function selectOnFocus(node) {
  const select = () => node.select();
  node.addEventListener('focus', select);
  return () => node.removeEventListener('focus', select);
}`, ["addEventListener('focus'", 'node.select()', 'return () =>', "removeEventListener('focus'"], '新增與移除必須使用同一個函式。'],
    quiz: ['{@attach fn} 中 fn 回傳的函式用途是什麼？', ['設定動畫時間', '在元素移除或重新執行前清理', '取得元素大小', '回傳新的 HTML'], 1, '監聽器、計時器與第三方物件都要在這裡釋放。'],
    test: { cases: ['點擊外部應關閉，點擊內部則保留。', '重新渲染後，仍只觸發一次。', '元素移除後，不再處理事件。'], code: t`// 檔案：outside.js
export const outside = onclose => node => {
  const handle = event => { if (!node.contains(event.target)) onclose(); };
  document.addEventListener('click', handle);
  return () => document.removeEventListener('click', handle);
};
<!-- 檔案：Panel.svelte -->
<script>
  import { outside } from './outside.js';
  let { onclose, label = '面板' } = $props();
</script>

<div {@attach outside(() => onclose())}><button>{label}</button></div>
// 檔案：Panel.test.js
import Panel from './Panel.svelte';

test('分辨內部與外部', async () => {
  const onclose = vi.fn();
  render(Panel, { onclose });
  await userEvent.click(screen.getByRole('button'));
  expect(onclose).not.toHaveBeenCalled();
  await userEvent.click(document.body);
  expect(onclose).toHaveBeenCalledTimes(1);
});

test('更新後不會重複註冊', async () => {
  const onclose = vi.fn();
  const { rerender } = render(Panel, { onclose });
  await rerender({ label: '新名稱' });
  await userEvent.click(document.body);
  expect(onclose).toHaveBeenCalledTimes(1);
});

test('移除後停止處理', async () => {
  const onclose = vi.fn();
  render(Panel, { onclose }).unmount();
  await userEvent.click(document.body);
  expect(onclose).not.toHaveBeenCalled();
});`, debug: 'jsdom 沒有實作動畫 API，元件使用 transition 時可能出現 element.animate is not a function；動畫交給瀏覽器測試，或在測試中替換 Element.prototype.animate。\n\n附加函式太常重新執行時，檢查它讀取了哪些狀態，並把不需要追蹤的部分移到內層 $effect。', quiz: ['使用者開啟「減少動態效果」時，網站應如何處理？', ['停用所有功能', '顯示警告', '移除或縮短非必要的動畫，保留功能', '播放得更慢'], 2, '內容與操作維持不變，只減少可能造成不適的移動。'] }
  },
  lifecycle: {
    why: '元件建立時會執行一次 <script>，加入頁面後執行 onMount，移除時執行清理。Svelte 5 只有這兩個主要時機，中間的更新由各個 $effect 負責，不再需要舊版的 beforeUpdate 與 afterUpdate。\n\nonMount 只在瀏覽器執行，因此 SvelteKit 伺服器渲染時也安全，適合讀取 localStorage、量測尺寸或初始化只支援瀏覽器的函式庫。它同步回傳的函式會在移除時執行；若把 onMount 寫成 async，回傳的是 Promise，清理函式就不會被執行。\n\n修改狀態後，DOM 不會立即更新，而是把同一輪的修改集中處理。需要讀取更新後的 DOM，例如捲動到新訊息，先 await tick()。非同步工作還要考慮元件已移除，或較舊的請求較晚完成；以 AbortController 取消，便能同時處理這兩種情況。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import Search from './Search.svelte';
  let show = $state(true);
  let log = $state([]);
</script>

<button onclick={() => (show = !show)}>切換</button>
{#if show}<Search note={text => log.push(text)} />{/if}
<p>{log.join(' → ')}</p>
<!-- 檔案：src/Search.svelte -->
<script>
  import { onMount, tick } from 'svelte';
  let { note } = $props();
  let query = $state('A');
  let result = $state('');
  let list = $state(['第一則']);
  let box;

  const search = (text, signal) => new Promise((resolve, reject) => {   // 模擬 API：A 較慢
    const id = setTimeout(() => resolve('結果' + text), text === 'A' ? 400 : 50);
    signal.onabort = () => { clearTimeout(id); reject(signal.reason); };
  });

  onMount(() => {
    note('掛載');
    return () => note('移除');
  });

  $effect(() => {
    const controller = new AbortController();
    search(query, controller.signal)
      .then(text => { result = text; })
      .catch(error => { if (error.name !== 'AbortError') throw error; });
    return () => controller.abort();          // 查詢改變或移除時取消
  });

  async function add() {
    list.push('新訊息');
    const before = box.children.length;
    await tick();
    note(´更新前 §{before}、更新後 §{box.children.length}´);
  }
</script>

<button onclick={() => (query = 'B')}>搜尋 B</button>
<button onclick={add}>新增</button>
<p>{query}：{result || '載入中'}</p>
<div bind:this={box}>{#each list as text, i (i)}<div>{text}</div>{/each}</div>`,
    out: '切換 搜尋 B 新增\nA：載入中\n第一則\n掛載\n▶ 按「搜尋 B」\n切換 搜尋 B 新增\nB：結果B\n第一則\n掛載\n▶ 等待 0.5 秒\n切換 搜尋 B 新增\nB：結果B\n第一則\n掛載\n▶ 按「新增」\n切換 搜尋 B 新增\nB：結果B\n第一則\n新訊息\n掛載 → 更新前 1、更新後 2\n▶ 按「切換」\n切換\n掛載 → 更新前 1、更新後 2 → 移除',
    walk: ['較慢的 A 已被取消，0.5 秒後也不會覆蓋 B 的結果。', '狀態改變後 DOM 仍是舊的，await tick() 之後才是新的。', '移除元件時，onMount 回傳的函式執行。', '取消造成的 AbortError 是正常情況，其他錯誤仍要處理。'],
    traps: [['onMount(async () => { … return cleanup; }) 沒有清理', 'async 函式回傳 Promise。把非同步工作寫成內部函式，並同步回傳清理函式。'], ['伺服器渲染時出現 localStorage is not defined', '在 <script> 頂層讀取瀏覽器 API。移到 onMount 或 $effect。']],
    task: ['完成 Online.svelte：online 以 $state(true) 保存；在 onMount 中設定為 navigator¤.onLine，並監聽 window 的 online／offline 事件更新，移除時清理；顯示「連線中」或「離線」。', c`<script>
  import { onMount } from 'svelte';
  let online = $state(true);

  onMount(() => {
    const update = () => { online = navigator¤.onLine; };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  });
</script>

<p>{online ? '連線中' : '離線'}</p>`, ['onMount(() => {', "addEventListener('online'", "addEventListener('offline'", 'return () => {', "removeEventListener('online'"], '實際專案也可以使用 svelte/reactivity/window 提供的 online。'],
    quiz: ['修改狀態後，要讀取更新後的 DOM 尺寸，應該怎麼做？', ['先 await tick()', '直接讀取', '等待固定的 1 秒', '重新建立元件'], 0, 'tick 會等待目前的狀態變更套用到 DOM。'],
    test: { cases: ['應顯示最新查詢的結果。', '較舊的請求晚完成時，不能覆蓋新結果。', '移除元件時應取消尚未完成的請求。'], code: t`<!-- 檔案：Search.svelte -->
<script>
  let { query, search } = $props();
  let result = $state('載入中');
  $effect(() => {
    const controller = new AbortController();
    search(query, controller.signal).then(value => { if (!controller.signal.aborted) result = value; });
    return () => controller.abort();
  });
</script>

<p role="status">{result}</p>
// 檔案：Search.test.js
import Search from './Search.svelte';
function fakeSearch() {
  const calls = {};
  const search = (query, signal) => new Promise(resolve => { calls[query] = { resolve, signal }; });
  return { calls, search };
}

test('顯示結果', async () => {
  render(Search, { query: 'A', search: async query => '結果' + query });
  expect(await screen.findByText('結果A')).toBeTruthy();
});

test('忽略過期的結果', async () => {
  const { calls, search } = fakeSearch();
  const { rerender } = render(Search, { query: 'A', search });
  await rerender({ query: 'B' });
  calls.B.resolve('新');
  await screen.findByText(/新|載入中/);
  calls.A.resolve('舊');
  expect(await screen.findByText('新')).toBeTruthy();
});

test('移除時取消', () => {
  const { calls, search } = fakeSearch();
  render(Search, { query: 'A', search }).unmount();
  expect(calls.A.signal.aborted).toBe(true);
});`, debug: '結果偶爾錯誤時，讓較早的請求故意變慢，就能穩定重現競爭問題。\n\n元件切換多次後變慢，常是監聽器或計時器沒有清理；檢查每個 $effect 與 onMount 是否回傳清理函式。', quiz: ['onMount 在哪裡執行？', ['伺服器與瀏覽器各一次', '每次狀態改變後', '只在瀏覽器，元件加入頁面後', '只在伺服器'], 2, '伺服器渲染不會執行 onMount，因此可以安全使用瀏覽器 API。'] }
  },
  'dynamic-components': {
    why: '有時要到執行時才知道該顯示哪個元件，例如依照資料中的 type 顯示文字、圖片或測驗。元件在 Svelte 5 就是一般變數，以大寫變數名稱 <Block /> 使用即可；變數改變時會自動換成新元件，不再需要 <svelte:component>。HTML 標籤名稱要動態決定時，使用 <svelte:element this={tag}>。\n\n以對照表列出允許的元件，並為未知類型提供替代畫面；絕對不要用外部資料直接組成檔案路徑或標籤名稱。資料來自使用者時，標籤也要限制在允許清單，否則可能插入 script。\n\n樹狀資料（留言回覆、章節目錄）適合遞迴：元件匯入自己的檔案並顯示下一層。務必有停止條件，並限制最大深度，避免循環資料讓頁面當掉。只有少數頁面需要的大型元件，可以用 await import() 在需要時才下載。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import Text from './Text.svelte';
  import Tree from './Tree.svelte';

  const registry = { text: Text, quiz: () => import('./Quiz.svelte') };
  const blocks = [{ id: 1, type: 'text', body: '先讀說明' }, { id: 2, type: 'video', body: '影片' }];
  const headings = { 1: 'h1', 2: 'h2' };
  let showQuiz = $state(false);
  let level = $state(1);

  const chapters = [{ id: 'a', title: '第一章', children: [{ id: 'b', title: '第一節', children: [{ id: 'c', title: '重點' }] }] }, { id: 'd', title: '第二章' }];
</script>

{#each blocks as block (block.id)}
  {@const Block = registry[block.type]}
  {#if Block}<Block body={block.body} />{:else}<p>不支援的內容：{block.type}</p>{/if}
{/each}

<svelte:element this={headings[level] ?? 'p'}>標題（{headings[level] ?? 'p'}）</svelte:element>
<button onclick={() => (level += 1)}>下一級</button>

<Tree nodes={chapters} maxDepth={2} />

<button onclick={() => (showQuiz = true)}>開始測驗</button>
{#if showQuiz}
  {#await registry.quiz() then { default: Quiz }}<Quiz body="第一題" />{:catch}<p>無法載入測驗</p>{/await}
{/if}
<!-- 檔案：src/Text.svelte -->
<script>let { body } = $props();</script>
<p>文字：{body}</p>
<!-- 檔案：src/Quiz.svelte -->
<script>let { body } = $props();</script>
<p>測驗：{body}</p>
<!-- 檔案：src/Tree.svelte -->
<script>
  import Tree from './Tree.svelte';                 // 匯入自己
  let { nodes, depth = 1, maxDepth = 5 } = $props();
</script>

<ul>
  {#each nodes as node (node.id)}
    <li>{node.title}
      {#if node.children?.length}
        {#if depth < maxDepth}<Tree nodes={node.children} depth={depth + 1} {maxDepth} />{:else}（另有 {node.children.length} 項）{/if}
      {/if}
    </li>
  {/each}
</ul>`,
    out: '文字：先讀說明\n不支援的內容：video\n標題（h1）\n下一級\n第一章\n第一節（另有 1 項）\n第二章\n開始測驗\n▶ 按「下一級」\n文字：先讀說明\n不支援的內容：video\n標題（h2）\n下一級\n第一章\n第一節（另有 1 項）\n第二章\n開始測驗\n▶ 按「開始測驗」\n文字：先讀說明\n不支援的內容：video\n標題（h2）\n下一級\n第一章\n第一節（另有 1 項）\n第二章\n開始測驗\n測驗：第一題',
    walk: ['{@const Block = …} 以大寫命名，才能當成元件使用。', 'video 不在對照表，顯示替代說明而不是整頁錯誤。', 'Tree 匯入自己，並以 maxDepth 停止遞迴。', '測驗元件在按下按鈕後才下載，{:catch} 處理下載失敗。'],
    traps: [['<block> 顯示成未知的 HTML 標籤', '元件變數名稱必須以大寫開頭，或寫成 <item.component />。'], ['直接以資料中的 tag 當成 svelte:element 的名稱', '可能插入危險標籤。以對照表限制可用的值。']],
    task: ['完成 BlockView.svelte：接收 block 與 registry，以 $derived 取得 registry[block.type]，有對應元件時以 {...block} 顯示，否則顯示「不支援的內容」。', c`<script>
  let { block, registry } = $props();
  const Block = $derived(registry[block.type]);
</script>

{#if Block}
  <Block {...block} />
{:else}
  <p>不支援的內容</p>
{/if}`, ['const Block = $derived(registry[block.type])', '{#if Block}', '<Block {...block} />', '不支援的內容'], '使用 $derived，block 改變時才會更新元件。'],
    quiz: ['遞迴元件一定要具備什麼？', ['全域狀態', '動畫', '停止條件', '資料庫'], 2, '沒有停止條件或遇到循環資料時會無限建立元件。'],
    test: { cases: ['依類型顯示對應的元件，並能切換。', '超過最大深度時停止。', '未知類型應顯示替代內容。'], code: t`<!-- 檔案：Text.svelte -->
<script>let { body } = $props();</script>
<p>文字：{body}</p>
<!-- 檔案：Note.svelte -->
<script>let { body } = $props();</script>
<p>筆記：{body}</p>
<!-- 檔案：View.svelte -->
<script>
  import Text from './Text.svelte';
  import Note from './Note.svelte';
  const registry = new Map([['text', Text], ['note', Note]]);
  let { type, body } = $props();
  const Block = $derived(registry.get(type));
</script>
{#if Block}<Block {body} />{:else}<p>不支援</p>{/if}
<!-- 檔案：Tree.svelte -->
<script>
  import Tree from './Tree.svelte';
  let { node, depth = 1, max = 3 } = $props();
</script>
<div data-depth={depth}>{#if node.next && depth < max}<Tree node={node.next} depth={depth + 1} {max} />{/if}</div>
// 檔案：View.test.js
import View from './View.svelte';
import Tree from './Tree.svelte';

test('切換元件', async () => {
  const { rerender } = render(View, { type: 'text', body: 'A' });
  expect(screen.getByText('文字：A')).toBeTruthy();
  await rerender({ type: 'note' });
  expect(screen.getByText('筆記：A')).toBeTruthy();
});

test('循環資料會停止', () => {
  const node = {};
  node.next = node;
  const { container } = render(Tree, { node });
  expect(container.querySelectorAll('[data-depth]').length).toBe(3);
});

test('未知類型', () => {
  render(View, { type: 'constructor', body: '' });
  expect(screen.getByText('不支援')).toBeTruthy();
});`, debug: '頁面停住或出現 Maximum call stack size exceeded，先檢查資料是否循環以及深度限制。\n\n以一般物件當對照表時，constructor 等內建名稱也會取得值；使用 Map 或 Object.hasOwn 檢查。', quiz: ['用 Map 而不是一般物件保存元件對照表，有什麼好處？', ['檔案較小', '會自動載入元件', '可以省略 key', '不會誤取 constructor 等內建屬性'], 3, '一般物件會繼承內建屬性，外部資料可能剛好使用那些名稱。'] }
  },
  'runes-deep-dive': {
    why: '$state 預設會把物件與陣列包裝成深層代理，每次讀寫都會經過追蹤。對一般畫面沒有問題，但是一次取代整份的大型資料，使用 $state.raw 較省資源；它只追蹤「重新指定」，直接修改內容不會更新畫面。\n\n代理物件不能直接交給部分外部 API，例如 structuredClone、postMessage 或某些圖表函式庫。以 $state.snapshot(value) 取得一般物件的複本。比較物件時也要注意：$state 陣列中的項目是代理，與原始物件用 === 比較會得到 false，因此應比較 id。\n\n類別也能使用 rune，欄位寫成 count = $state(0)，衍生值寫成 double = $derived(this.count * 2)。方法作為事件處理函式時會遺失 this，可以改用箭頭函式欄位。$effect 還有幾個變化：$effect.pre 在更新 DOM 前執行，$effect.root 用於元件外並由自己負責清理。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { Timer } from './timer.svelte.js';

  const original = { id: 1, title: 'Svelte' };
  let deep = $state([original]);
  let raw = $state.raw([{ id: 1, title: 'Svelte' }]);
  const timer = new Timer(2);
  let message = $state('');

  function check() {
    let clone = '成功';
    try { structuredClone(deep); } catch (error) { clone = error.name; }
    message = [
      ´同一物件 §{deep[0] === original}´,
      ´直接複製 §{clone}´,
      ´快照後複製 §{structuredClone($state.snapshot(deep)).length} 筆´
    ].join('；');
  }
</script>

<p>深層 {deep[0].title}／raw {raw[0].title}</p>
<button onclick={() => (deep[0].title += '!')}>改深層</button>
<button onclick={() => { raw[0].title += '!'; }}>直接改 raw</button>
<button onclick={() => (raw = raw.map(r => ({ ...r, title: '整份取代' })))}>取代 raw</button>

<p>{timer.count}，兩倍 {timer.double}</p>
<button onclick={timer.add}>計時</button>
<button onclick={check}>檢查</button>
<p>{message}</p>
// 檔案：src/timer.svelte.js
export class Timer {
  #step = 1;
  count = $state(0);
  double = $derived(this.count * 2);

  constructor(count) { this.count = count; }

  add = () => { this.count += this.#step; };       // 箭頭函式保留 this
}`,
    out: '深層 Svelte／raw Svelte\n改深層 直接改 raw 取代 raw\n2，兩倍 4\n計時 檢查\n▶ 按「直接改 raw」\n深層 Svelte／raw Svelte\n改深層 直接改 raw 取代 raw\n2，兩倍 4\n計時 檢查\n▶ 按「取代 raw」\n深層 Svelte／raw 整份取代\n改深層 直接改 raw 取代 raw\n2，兩倍 4\n計時 檢查\n▶ 按「計時」\n深層 Svelte／raw 整份取代\n改深層 直接改 raw 取代 raw\n3，兩倍 6\n計時 檢查\n▶ 按「檢查」\n深層 Svelte／raw 整份取代\n改深層 直接改 raw 取代 raw\n3，兩倍 6\n計時 檢查\n同一物件 false；直接複製 DataCloneError；快照後複製 1 筆\n▶ 按「改深層」\n深層 Svelte!／raw 整份取代\n改深層 直接改 raw 取代 raw\n3，兩倍 6\n計時 檢查\n同一物件 false；直接複製 DataCloneError；快照後複製 1 筆',
    walk: ['直接修改 raw 的內容沒有更新畫面，整份取代才會。', '代理與原物件不是同一個，因此以 id 比較較可靠。', 'structuredClone 無法處理代理，先取得快照。', 'timer.add 直接當成事件處理函式，箭頭函式仍能使用 this。'],
    traps: [['items.includes(原物件) 一直是 false，並出現 state_proxy_equality_mismatch', '比較的是代理與原物件。改用 items.some(i => i.id === target.id)。'], ['所有資料都改用 $state.raw 以求效能', '直接修改將不再更新。只用在整份取代的大型資料。']],
    task: ['在 counter.svelte.js 匯出 class Counter：count 以 $state(0) 保存，isEven 以 $derived 計算，並提供箭頭函式 increment。', c`export class Counter {
  count = $state(0);
  isEven = $derived(this.count % 2 === 0);

  increment = () => {
    this.count += 1;
  };
}`, ['export class Counter', 'count = $state(0)', '$derived(this.count % 2 === 0)', 'increment = () =>'], '欄位可以直接使用 rune，不需要自行寫 getter。'],
    quiz: ['let data = $state.raw(list)，下列何者會更新畫面？', ['data.push(1)', 'data[0].name = "A"', 'data = [...data, 1]', 'data.length = 0'], 2, 'raw 只追蹤變數重新指定，不追蹤內容修改。'],
    test: { cases: ['類別欄位的衍生值應同步更新。', 'raw 狀態只在重新指定時通知。', '快照必須與之後的修改脫離。'], code: t`// 檔案：state.svelte.js
import { flushSync } from 'svelte';
export class Cart {
  items = $state([]);
  total = $derived(this.items.reduce((sum, i) => sum + i.price, 0));
  add = item => { this.items.push(item); };
  snapshot() { return $state.snapshot(this.items); }
}
export function watchRaw() {
  let list = $state.raw([1]);
  const seen = [];
  const stop = $effect.root(() => { $effect(() => { seen.push(list.length); }); });
  flushSync();
  return {
    mutate() { list.push(2); flushSync(); },
    replace() { list = [...list, 3]; flushSync(); },
    seen, stop
  };
}
// 檔案：state.svelte.test.js
import { Cart, watchRaw } from './state.svelte.js';

test('衍生值與方法', () => {
  const { add, ...rest } = new Cart();
  add({ price: 30 });
  expect(rest).toBeDefined();
  const cart = new Cart();
  cart.add({ price: 30 });
  cart.add({ price: 12 });
  expect(cart.total).toBe(42);
});

test('raw 只追蹤重新指定', () => {
  const watcher = watchRaw();
  watcher.mutate();
  expect(watcher.seen).toEqual([1]);
  watcher.replace();
  expect(watcher.seen).toEqual([1, 3]);
  watcher.stop();
});

test('快照與原狀態獨立', () => {
  const cart = new Cart();
  cart.add({ price: 1 });
  const saved = cart.snapshot();
  cart.items[0].price = 99;
  expect(saved).toEqual([{ price: 1 }]);
});`, debug: '在元件外使用 $effect 會出現 effect_orphan；測試中以 $effect.root 建立，並記得呼叫回傳的停止函式。\n\nflushSync() 可在測試中立即套用更新，正式程式則通常使用 await tick()。', quiz: ['把 $state 物件傳給 Web Worker 之前，應該先做什麼？', ['使用 $state.snapshot', '使用 $derived', '加上 key', '使用 bind:this'], 0, '代理無法被結構化複製，快照會產生一般資料。'] }
  },
  'reactive-builtins': {
    why: '$state 只會深入包裝一般物件與陣列。Map、Set、Date 與 URL 有自己的內部資料，因此 $state(new Map()) 呼叫 set 後畫面不會更新。svelte/reactivity 提供 SvelteMap、SvelteSet、SvelteDate、SvelteURL 與 SvelteURLSearchParams，用法與原本相同，但會通知更新。\n\nSvelteSet 適合「已選取的 id」，新增、刪除與查詢都很快，也能避免重複；SvelteMap 適合以 id 查詢資料。要注意放進 Map 的「值」不會自動成為深層響應式，修改值的內部欄位時，要重新 set，或放入以 $state 建立的物件。\n\n另外兩個實用工具是 MediaQuery，可依畫面條件調整行為；以及 svelte/reactivity/window 的 innerWidth、online 等現成狀態。單純的外觀變化仍應優先使用 CSS，只有行為需要改變時才在 JavaScript 判斷。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { SvelteDate, SvelteMap, SvelteSet, SvelteURLSearchParams, MediaQuery } from 'svelte/reactivity';

  const lessons = [{ id: 'a', title: 'Runes' }, { id: 'b', title: 'Props' }, { id: 'c', title: 'Store' }];
  const selected = new SvelteSet(['a']);
  const plain = $state(new Set());                    // 不會追蹤
  const scores = new SvelteMap([['a', { value: 80 }]]);
  const due = new SvelteDate('2026-01-30T00:00:00Z');
  const params = new SvelteURLSearchParams('page=1');
  const wide = new MediaQuery('min-width: 600px');

  const names = $derived(lessons.filter(l => selected.has(l.id)).map(l => l.title));
  function toggle(id) { if (!selected.delete(id)) selected.add(id); }
</script>

{#each lessons as lesson (lesson.id)}
  <button onclick={() => toggle(lesson.id)}>{lesson.title}</button>
{/each}
<p>選取 {selected.size}：{names.join('、') || '無'}</p>

<button onclick={() => plain.add(Math.random())}>加入一般 Set</button>
<p>一般 Set：{plain.size}</p>

<button onclick={() => { scores.get('a').value += 5; }}>改內部</button>
<button onclick={() => scores.set('a', { value: 95 })}>重新 set</button>
<p>分數 {scores.get('a').value}</p>

<button onclick={() => { due.setUTCDate(due.getUTCDate() + 7); params.set('page', '2'); }}>延後一週</button>
<p>{due.toISOString().slice(0, 10)}？{params.toString()}／{wide.current ? '寬' : '窄'}</p>`,
    out: 'Runes Props Store\n選取 1：Runes\n加入一般 Set\n一般 Set：0\n改內部 重新 set\n分數 80\n延後一週\n2026-01-30？page=1／寬\n▶ 按「Store」\nRunes Props Store\n選取 2：Runes、Store\n加入一般 Set\n一般 Set：0\n改內部 重新 set\n分數 80\n延後一週\n2026-01-30？page=1／寬\n▶ 按「加入一般 Set」\nRunes Props Store\n選取 2：Runes、Store\n加入一般 Set\n一般 Set：0\n改內部 重新 set\n分數 80\n延後一週\n2026-01-30？page=1／寬\n▶ 按「改內部」\nRunes Props Store\n選取 2：Runes、Store\n加入一般 Set\n一般 Set：0\n改內部 重新 set\n分數 80\n延後一週\n2026-01-30？page=1／寬\n▶ 按「重新 set」\nRunes Props Store\n選取 2：Runes、Store\n加入一般 Set\n一般 Set：1\n改內部 重新 set\n分數 95\n延後一週\n2026-01-30？page=1／寬\n▶ 按「延後一週」\nRunes Props Store\n選取 2：Runes、Store\n加入一般 Set\n一般 Set：1\n改內部 重新 set\n分數 95\n延後一週\n2026-02-06？page=2／寬',
    walk: ['Set.delete 回傳是否真的刪除，因此 toggle 只需一行。', '一般 Set 改變時畫面沒有更新，之後因分數更新才碰巧一起出現，這種時機不能依賴。', '修改 Map 值的內部欄位不會通知，重新 set 才會。', '日期加上 7 天會自動跨月，成為 2 月 6 日。'],
    traps: [['$state(new Map()) 的畫面不更新', '改用 SvelteMap，而且不需要再包一層 $state。'], ['每次勾選都建立新的 Set', '一般 Set 才需要。SvelteSet 可以直接 add 與 delete。']],
    task: ['在 selection.svelte.js 寫出 createSelection()：以 SvelteSet 保存 id，回傳 toggle(id)、has(id) 與 count getter。', c`import { SvelteSet } from 'svelte/reactivity';

export function createSelection() {
  const ids = new SvelteSet();
  return {
    toggle(id) {
      if (!ids.delete(id)) ids.add(id);
    },
    has: id => ids.has(id),
    get count() { return ids.size; }
  };
}`, ["from 'svelte/reactivity'", 'new SvelteSet()', 'ids.delete(id)', 'ids.add(id)', 'get count()'], 'count 使用 getter，讀取時才能追蹤最新的 size。'],
    quiz: ['為什麼 $state(new Set()) 不會因 add 而更新畫面？', ['Set 不能放文字', '必須先呼叫 tick', 'Set 只能在伺服器使用', '$state 只包裝一般物件與陣列'], 3, '內建類別有自己的內部資料，應使用 svelte/reactivity 提供的版本。'],
    test: { cases: ['切換選取後，數量與內容應更新。', '重複加入同一個 id 不應增加數量。', '修改 Map 值的內部欄位，不應被誤認為會更新。'], code: t`<!-- 檔案：Picker.svelte -->
<script>
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  let { ids } = $props();
  const selected = new SvelteSet();
  const scores = new SvelteMap([['a', { value: 1 }]]);
</script>

{#each ids as id, index (index)}
  <button onclick={() => selected.has(id) ? selected.delete(id) : selected.add(id)}>切換{index}</button>
{/each}
<button onclick={() => ids.forEach(id => selected.add(id))}>全選</button>
<button onclick={() => { scores.get('a').value = 2; }}>改內部</button>
<button onclick={() => scores.set('a', { value: 3 })}>取代</button>
<p role="status">{[...selected].join(',')}|{selected.size}|{scores.get('a').value}</p>
// 檔案：Picker.test.js
import Picker from './Picker.svelte';
const press = name => userEvent.click(screen.getByRole('button', { name }));
const status = () => screen.getByRole('status').textContent;

test('切換選取', async () => {
  render(Picker, { ids: ['x', 'y'] });
  await press('切換1');
  expect(status()).toBe('y|1|1');
  await press('切換1');
  expect(status()).toBe('|0|1');
});

test('重複的 id', async () => {
  render(Picker, { ids: ['x', 'x', 'y'] });
  await press('全選');
  expect(status()).toBe('x,y|2|1');
});

test('Map 的值需要重新 set', async () => {
  render(Picker, { ids: [] });
  await press('改內部');
  expect(status()).toBe('|0|1');
  await press('取代');
  expect(status()).toBe('|0|3');
});`, debug: '集合沒有更新時，先檢查匯入的是 SvelteSet 還是一般 Set，兩者在主控台看起來很相似。\n\nMap 與 Set 不能直接 JSON.stringify，儲存前以 [...map] 轉成陣列，還原時再 new SvelteMap(陣列)。', quiz: ['要保存「已勾選的學生 id」並經常查詢，哪個最合適？', ['SvelteSet', 'SvelteDate', '字串', '巢狀陣列'], 0, 'Set 不會重複，而且查詢是否存在很快。'] }
  }
};
