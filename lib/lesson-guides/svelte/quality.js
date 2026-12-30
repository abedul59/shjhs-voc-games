import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  accessibility: {
    why: '無障礙設計讓使用鍵盤、螢幕閱讀器、放大畫面或語音控制的人也能完成操作。最有效的方法是使用正確的 HTML：按鈕用 <button>，換頁用 <a>，欄位配上 <label>，標題依層級使用。這些元素已內建焦點、鍵盤操作與語意，用 <div onclick> 則全部要自己補上。Svelte 編譯器會主動提出 a11y 警告，不要直接忽略。\n\n對話框優先使用原生 <dialog> 的 showModal()：它會把焦點留在視窗內、支援 Escape，並在關閉後把焦點還給原本的按鈕。畫面局部更新時，螢幕閱讀器不會自動知道，因此以 role="status" 提供簡短說明；錯誤則使用 role="alert"。\n\nSvelteKit 換頁時會自動宣告新頁面標題，所以每頁都要有不同的 <title>；app.html 的 lang 也要正確。自動工具大約只能找到一部分問題，最後仍要拔掉滑鼠，只用鍵盤完整操作一次。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  let courses = $state(['Svelte', 'Rust']);
  let dialog;
  let status = $state('');
  let focused = $state('');
  const uid = $props.id();                       // 伺服器與瀏覽器一致的唯一編號

  function submit(event) {
    const title = new FormData(event.target).get('title').trim();
    courses.push(title);
    status = ´已新增 §{title}，共 §{courses.length} 門´;
    event.target.reset();                        // method="dialog" 會自動關閉視窗
  }
</script>

<svelte:document onfocusin={event => (focused = event.target.textContent.trim() || event.target.name)} />

<h1>我的課程</h1>
<ul>{#each courses as course (course)}<li>{course}</li>{/each}</ul>
<button onclick={() => dialog.showModal()}>新增課程</button>

<dialog bind:this={dialog} aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">新增</h2>
  <form method="dialog" onsubmit={submit}>
    <label for="{uid}-name">名稱</label>
    <input id="{uid}-name" name="title" required aria-describedby="{uid}-hint" />
    <small id="{uid}-hint">最多 50 個字</small>
    <button>儲存</button>
  </form>
</dialog>

<p role="status">{status}</p>
<p>焦點：{focused}</p>`,
    out: '我的課程\nSvelte\nRust\n新增課程\n焦點：\n▶ 按「新增課程」\n我的課程\nSvelte\nRust\n新增課程\n新增\n名稱 最多 50 個字 儲存\n焦點：title\n▶ 按鍵 Escape\n我的課程\nSvelte\nRust\n新增課程\n焦點：新增課程\n▶ 按鍵 Enter\n我的課程\nSvelte\nRust\n新增課程\n新增\n名稱 最多 50 個字 儲存\n焦點：title\n▶ 在「名稱」輸入「Go」\n我的課程\nSvelte\nRust\n新增課程\n新增\n名稱 最多 50 個字 儲存\n焦點：title\n▶ 按鍵 Enter\n我的課程\nSvelte\nRust\nGo\n新增課程\n已新增 Go，共 3 門\n焦點：新增課程',
    walk: ['開啟後焦點自動移到輸入框，按 Escape 後回到「新增課程」。', '按 Enter 可再次開啟與送出，全程不需要滑鼠。', 'role="status" 讓螢幕閱讀器讀出新增結果。', '$props.id() 產生唯一編號，同一頁使用多次也不會重複。'],
    traps: [['以 <div onclick> 製作按鈕，鍵盤無法操作', '改用 <button>。編譯器的 a11y_click_events_have_key_events 警告正是提醒這件事。'], ['只以紅色表示錯誤', '部分使用者無法分辨顏色。同時提供文字或圖示。']],
    task: ['完成 Field.svelte：接收 label、error，以 $props.id() 產生 uid；label 與 input 以 uid 連結，有錯誤時設定 aria-invalid 與 aria-describedby，並顯示 role="alert" 的訊息。', c`<script>
  let { label, error } = $props();
  const uid = $props.id();
</script>

<label for={uid}>{label}</label>
<input id={uid} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? ´§{uid}-error´ : undefined} />
{#if error}
  <p id="{uid}-error" role="alert">{error}</p>
{/if}`, ['$props.id()', 'for={uid}', 'aria-invalid', 'aria-describedby', 'role="alert"'], 'aria-describedby 的值必須是錯誤訊息的 id。'],
    quiz: ['關閉對話框後，焦點應該移到哪裡？', ['頁面最上方', '開啟對話框的按鈕', '網址列', '不需要處理'], 1, '回到原位置，鍵盤使用者才能從離開的地方繼續。'],
    test: { cases: ['欄位可由標籤找到。', '沒有錯誤時，不應留下無效的說明連結。', '錯誤訊息必須與欄位連結。'], code: t`<!-- 檔案：Field.svelte -->
<script>
  let { label, error } = $props();
  const uid = $props.id();
</script>

<label for={uid}>{label}</label>
<input id={uid} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? ´§{uid}-error´ : undefined} />
{#if error}<p id="{uid}-error" role="alert">{error}</p>{/if}
// 檔案：Field.test.js
import Field from './Field.svelte';

test('以標籤找到欄位，並可用鍵盤操作', async () => {
  render(Field, { label: '名稱' });
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByLabelText('名稱'));
});

test('沒有錯誤', () => {
  render(Field, { label: '名稱' });
  const input = screen.getByRole('textbox');
  expect([input.getAttribute('aria-invalid'), input.getAttribute('aria-describedby')]).toEqual([null, null]);
});

test('連結錯誤訊息', () => {
  render(Field, { label: '名稱', error: '必填' });
  render(Field, { label: '信箱', error: '格式錯誤' });
  const id = screen.getByLabelText('信箱').getAttribute('aria-describedby');
  expect(document.getElementById(id).textContent).toBe('格式錯誤');
});`, debug: '在瀏覽器開發工具的 Accessibility 面板，可以查看每個元素的名稱、角色與狀態，也就是螢幕閱讀器取得的內容。\n\n測試中以 getByRole 找不到元素，往往代表輔助科技也找不到，應先修正畫面，而不是改用 class 查詢。', quiz: ['哪一種做法最能確認鍵盤操作沒有問題？', ['檢查 CSS 檔案大小', '只看截圖', '不用滑鼠，實際完成一次流程', '增加動畫'], 2, '自動檢查無法發現焦點順序不合理或操作卡住等問題。'] }
  },
  'unit-testing': {
    why: '單元測試驗證一小段邏輯：給定輸入，應該得到什麼結果。它執行很快，適合測試計算、驗證規則與狀態模組。把這些邏輯從 .svelte 移到一般 .js 或 .svelte.js，就不需要渲染畫面，也更容易重複使用。\n\n好的測試描述行為，而不是內部做法，名稱讀起來像規格。每個測試涵蓋正常情況、邊界（空值、0、剛好達到上限）與失敗情況。test.each 可以把多組資料列成表格。時間、亂數與網路以參數或 vi.useFakeTimers 控制，結果才會穩定。\n\n測試使用 rune 的模組時，測試檔名也要包含 .svelte，例如 cart.svelte.test.js，才能在測試中使用 $state 與 $effect。Svelte 在伺服器環境不執行 $effect，因此這類測試需要 jsdom 並使用瀏覽器條件；$effect 放在 $effect.root 中，再以 flushSync() 立即套用更新。',
    code: t`// 檔案：price.js
/** 金額以「分」為單位計算，避免小數誤差。 */
export function finalPrice(cents, { percent = 0, coupon = 0 } = {}) {
  if (!Number.isInteger(cents) || cents < 0) throw new RangeError('金額必須是非負整數');
  return Math.max(0, Math.round((cents * (100 - percent)) / 100) - coupon);
}
// 檔案：timer.svelte.js
export class Countdown {
  left = $state(0);
  done = $derived(this.left === 0);
  constructor(seconds) { this.left = seconds; }
  start() {
    const id = setInterval(() => { if (--this.left <= 0) clearInterval(id); }, 1000);
    return () => clearInterval(id);
  }
}
// 檔案：unit.svelte.test.js
import { flushSync } from 'svelte';
import { finalPrice } from './price.js';
import { Countdown } from './timer.svelte.js';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test.each([
  [1000, {}, 1000],
  [999, { percent: 15 }, 849],
  [1000, { percent: 100 }, 0],
  [300, { coupon: 500 }, 0]
])('金額 %i 搭配 %o 應為 %i', (cents, options, expected) => {
  expect(finalPrice(cents, options)).toBe(expected);
});

test('拒絕不合法的金額', () => {
  expect(() => finalPrice(-1)).toThrow(RangeError);
  expect(() => finalPrice(1.5)).toThrow('非負整數');
});

test('倒數到 0 後停止', () => {
  const timer = new Countdown(2);
  timer.start();
  vi.advanceTimersByTime(5000);
  expect([timer.left, timer.done, vi.getTimerCount()]).toEqual([0, true, 0]);
});

test('狀態改變時通知 effect', () => {
  const timer = new Countdown(2);
  const seen = [];
  const stop = $effect.root(() => { $effect(() => { seen.push(timer.left); }); });
  flushSync();
  timer.left = 1;
  flushSync();
  stop();
  expect(seen).toEqual([2, 1]);
});`,
    out: '✓ 金額 1000 搭配 {} 應為 1000\n✓ 金額 999 搭配 { percent: 15 } 應為 849\n✓ 金額 1000 搭配 { percent: 100 } 應為 0\n✓ 金額 300 搭配 { coupon: 500 } 應為 0\n✓ 拒絕不合法的金額\n✓ 倒數到 0 後停止\n✓ 狀態改變時通知 effect',
    walk: ['test.each 逐列執行，失敗時能直接看出是哪一組資料。', '折扣超過金額時結果是 0，不會變成負數。', '假時間讓五秒的行為立即完成，也能確認計時器已清除。', 'flushSync 使 effect 立即執行，因此可以依序檢查。'],
    traps: [['$effect 在測試中完全沒有執行', '使用了伺服器版本。加入 svelteTesting() 外掛，並在檔案第一行指定 jsdom 環境。'], ['測試單獨執行會過，一起執行卻失敗', '測試之間共用狀態。在 beforeEach 重新建立資料，並還原假時間與替身。']],
    task: ['寫出三項檢查：finalPrice(1000, { percent: 10 }) 為 900；finalPrice(100, { coupon: 200 }) 為 0；finalPrice(-1) 拋出 RangeError。', c`test('計算與限制', () => {
  expect(finalPrice(1000, { percent: 10 })).toBe(900);
  expect(finalPrice(100, { coupon: 200 })).toBe(0);
  expect(() => finalPrice(-1)).toThrow(RangeError);
});`, ['.toBe(900)', '.toBe(0)', '() => finalPrice(-1)', '.toThrow(RangeError)'], '檢查例外時，要傳入函式，不能直接呼叫。'],
    quiz: ['如何測試「30 分鐘後過期」的功能？', ['實際等待 30 分鐘', '不測試', '把時間改成 1 秒後上線', '使用假時間，或以參數傳入目前時間'], 3, '控制時間能快速且穩定地檢查到期前、到期當下與到期後。'],
    test: { cases: ['一般金額的折扣計算。', '四捨五入、免費與折扣超過金額。', '不合法的輸入必須拒絕。'], code: u`function finalPrice(cents, { percent = 0, coupon = 0 } = {}) {
  if (!Number.isInteger(cents) || cents < 0) throw new RangeError('金額必須是非負整數');
  return Math.max(0, Math.round((cents * (100 - percent)) / 100) - coupon);
}

test('套用折扣後再扣除折價券', () => {
  expect(finalPrice(1000, { percent: 10, coupon: 50 })).toBe(850);
});

test('邊界值', () => {
  expect(finalPrice(0)).toBe(0);
  expect(finalPrice(5, { percent: 50 })).toBe(3);
  expect(finalPrice(100, { coupon: 101 })).toBe(0);
});

test.each([-1, 0.5, NaN, '100'])('拒絕 %s', value => {
  expect(() => finalPrice(value)).toThrow(RangeError);
});`, debug: '以 npx vitest run -t "名稱" 只執行特定測試；加上 test.only 後記得移除，避免 CI 漏掉其他測試。\n\n修正程式錯誤前，先寫出能重現問題的測試，看到它失敗，再修改程式使它通過。', quiz: ['哪一項最適合用單元測試？', ['折扣計算函式', '完整的付款流程', '瀏覽器的動畫是否順暢', '伺服器硬體'], 0, '輸入與輸出明確的純邏輯，最適合快速的單元測試。'] }
  },
  'component-testing': {
    why: '元件測試確認使用者看得到什麼、操作後會發生什麼。以 Testing Library 渲染元件，用 getByRole、getByLabelText 等接近使用者的方法找到元素，再以 user-event 模擬真實的點擊與輸入。不要檢查內部變數或 class，否則重構後即使功能正常，測試也會失敗。\n\n查詢有三種：getBy 找不到就失敗；queryBy 找不到時回傳 null，用來確認「不存在」；findBy 會等待一段時間，用於非同步內容。優先順序是角色與名稱、標籤、文字，最後才是 data-testid。\n\n元件測試與伺服器測試需要不同環境。元件要以瀏覽器條件載入 Svelte，load 與 hooks 則使用 Node；在 vite.config.js 分成兩個 project 最清楚。新專案也可以選擇 vitest-browser-svelte，在真正的瀏覽器中執行，避免 jsdom 缺少版面、動畫與部分 API 的限制。',
    code: t`// 檔案：vite.config.js
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { plugins: [sveltekit()], test: { name: 'server', include: ['src/**/*.test.js'], exclude: ['src/**/*.svelte.test.js'] } },
      { plugins: [sveltekit(), svelteTesting()], test: { name: 'client', environment: 'jsdom', include: ['src/**/*.svelte.test.js'] } }
    ]
  }
});
<!-- 檔案：SignupForm.svelte -->
<script>
  let { signup } = $props();
  let email = $state('');
  let status = $state('idle');
  const valid = $derived(/^\S+@\S+\.\S+$/.test(email));

  async function submit(event) {
    event.preventDefault();
    status = 'saving';
    try { await signup(email); status = 'done'; } catch { status = 'failed'; }
  }
</script>

{#if status === 'done'}
  <p role="status">已寄出確認信到 {email}</p>
{:else}
  <form onsubmit={submit}>
    <label>信箱 <input type="email" bind:value={email} /></label>
    <button disabled={!valid || status === 'saving'}>註冊</button>
    {#if status === 'failed'}<p role="alert">註冊失敗，請再試一次</p>{/if}
  </form>
{/if}
// 檔案：SignupForm.svelte.test.js
import SignupForm from './SignupForm.svelte';

test('輸入有效信箱後可以註冊', async () => {
  const signup = vi.fn(async () => {});
  render(SignupForm, { signup });
  const button = screen.getByRole('button', { name: '註冊' });
  expect(button.disabled).toBe(true);

  await userEvent.type(screen.getByLabelText('信箱'), 'amy@example.com');
  await userEvent.click(button);

  expect(await screen.findByText('已寄出確認信到 amy@example.com')).toBeTruthy();
  expect(signup).toHaveBeenCalledExactlyOnceWith('amy@example.com');
  expect(screen.queryByRole('button')).toBeNull();
});

test('儲存期間不能重複送出', async () => {
  let finish;
  const signup = vi.fn(() => new Promise(resolve => { finish = resolve; }));
  render(SignupForm, { signup });
  await userEvent.type(screen.getByLabelText('信箱'), 'a@b.tw{Enter}{Enter}');
  expect(signup).toHaveBeenCalledTimes(1);
  finish();
  await screen.findByRole('status');
});

test('失敗後保留輸入', async () => {
  render(SignupForm, { signup: async () => { throw new Error('503'); } });
  await userEvent.type(screen.getByLabelText('信箱'), 'a@b.tw{Enter}');
  expect((await screen.findByRole('alert')).textContent).toContain('註冊失敗');
  expect(screen.getByLabelText('信箱').value).toBe('a@b.tw');
});`,
    out: '✓ 輸入有效信箱後可以註冊\n✓ 儲存期間不能重複送出\n✓ 失敗後保留輸入',
    walk: ['伺服器與元件測試使用不同 project，各有正確的環境。', '外部服務以 signup 傳入，測試便能控制成功、等待與失敗。', 'findBy 等待非同步內容，queryBy 用來確認元素不存在。', '按兩次 Enter 只呼叫一次，確認重複送出已被阻止。'],
    traps: [['出現 lifecycle_function_unavailable 或 mount 不能在伺服器使用', '載入了伺服器版 Svelte。在該 project 加入 svelteTesting()。'], ['點擊後立即檢查非同步內容而失敗', '改用 await screen.findByText(…)。不要加入固定秒數的等待。']],
    task: ['測試 Counter 元件：渲染後以角色找到按鈕，點擊一次，檢查文字為「1」。', c`test('點擊後加一', async () => {
  render(Counter);
  const button = screen.getByRole('button');
  await userEvent.click(button);
  expect(button.textContent).toBe('1');
});`, ['render(Counter)', "getByRole('button')", 'await userEvent.click(button)', "toBe('1')"], 'userEvent 的操作是非同步，前面要加 await。'],
    quiz: ['要確認錯誤訊息「沒有出現」，應使用哪個查詢？', ['queryByRole', 'getByRole', 'findByRole', 'getAllByRole'], 0, 'getBy 找不到會直接拋出錯誤；queryBy 則回傳 null，可以檢查。'],
    test: { cases: ['篩選後只顯示符合的項目。', '沒有結果時應提供說明。', '載入失敗後可以重試。'], code: t`<!-- 檔案：Courses.svelte -->
<script>
  let { load } = $props();
  let query = $state('');
  let request = $state.raw(null);
  const start = () => { request = load(); };
  start();
</script>

<label>篩選 <input bind:value={query} /></label>
{#await request}
  <p>載入中</p>
{:then items}
  {@const shown = items.filter(i => i.includes(query))}
  {#each shown as item (item)}<li>{item}</li>{:else}<p>沒有符合的課程</p>{/each}
{:catch}
  <p role="alert">載入失敗</p><button onclick={start}>重試</button>
{/await}
// 檔案：Courses.svelte.test.js
import Courses from './Courses.svelte';

test('篩選', async () => {
  render(Courses, { load: async () => ['Svelte', 'Rust'] });
  await screen.findByText('Rust');
  await userEvent.type(screen.getByLabelText('篩選'), 'Sv');
  expect(screen.getAllByRole('listitem').map(i => i.textContent)).toEqual(['Svelte']);
});

test('沒有結果', async () => {
  render(Courses, { load: async () => [] });
  expect(await screen.findByText('沒有符合的課程')).toBeTruthy();
});

test('重試', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(['Go']);
  render(Courses, { load });
  await userEvent.click(await screen.findByRole('button', { name: '重試' }));
  expect(await screen.findByText('Go')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});`, debug: '找不到元素時，呼叫 screen.debug() 印出目前的 DOM；錯誤訊息也會列出可用的角色與名稱。\n\n每個測試會自動移除元件；若沒有啟用 svelteTesting()，就要在 afterEach 自行呼叫 cleanup()。', quiz: ['為什麼不建議以 container.querySelector(".btn-primary") 找按鈕？', ['速度很慢', 'jsdom 不支援 class', '會修改畫面', 'class 屬於樣式細節，改名就會讓測試失敗'], 3, '以角色與名稱尋找，接近使用者操作，也能檢查無障礙名稱。'] }
  },
  playwright: {
    why: 'Playwright 在真正的瀏覽器中操作完整網站，能發現單元測試看不到的問題：路由、cookie、版面、實際網路與建置結果。它執行較慢，因此集中在最重要的流程，例如登入、建立資料與付款，細節交給較小的測試。\n\n定位元素以 getByRole 和 getByLabel 為主。Playwright 會自動等待元素可操作，expect(locator).toBeVisible() 也會持續重試，所以不需要固定等待秒數；固定等待會讓測試變慢又不穩定。\n\n每個測試都有獨立的瀏覽器環境，但資料庫是共用的，所以要建立自己的資料並使用不重複的名稱。SvelteKit 專案在設定檔的 webServer 啟動建置後的網站，更接近正式環境。無法控制的第三方服務可用 page.route 攔截；自己的伺服器則應實際測試。失敗時以 trace 查看每一步的畫面與請求。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  let items = $state(JSON.parse(localStorage.getItem('notes') ?? '[]'));
  let text = $state('');
  let status = $state('');

  function add(event) {
    event.preventDefault();
    if (!text.trim()) { status = '請輸入內容'; return; }
    items.push({ id: crypto.randomUUID(), text: text.trim() });
    localStorage.setItem('notes', JSON.stringify(items));
    text = ''; status = '已儲存';
  }
</script>

<h1>筆記</h1>
<form onsubmit={add}>
  <label>內容 <input bind:value={text} /></label>
  <button>新增</button>
</form>
<p role="status">{status}</p>
<ul>{#each items as item (item.id)}<li>{item.text}</li>{/each}</ul>`,
    out: '筆記\n內容 新增\n▶ 按「新增」\n筆記\n內容 新增\n請輸入內容\n▶ 在「內容」輸入「學習 Svelte」\n筆記\n內容 新增\n請輸入內容\n▶ 按「新增」\n筆記\n內容 新增\n已儲存\n學習 Svelte\n▶ 開啟 /\n筆記\n內容 新增\n學習 Svelte',
    walk: ['這是接下來要測試的完整小型應用程式。', '欄位有標籤、按鈕有名稱，測試與輔助科技都能找到。', 'role="status" 提供穩定的完成訊息，測試不必猜測等待時間。', '重新開啟後仍有筆記，這種行為適合以瀏覽器測試確認。'],
    traps: [['使用 page.waitForTimeout(3000) 讓測試通過', '時間不足會失敗，過長則浪費。改以 expect 等待實際結果。'], ['在本機通過，CI 卻因資料重複失敗', '測試使用固定名稱。以時間或亂數產生名稱，並在結束後清除。']],
    task: ['寫出測試：前往 "/"，在「內容」輸入「第一則」，按「新增」，檢查清單項目「第一則」可見。', c`test('新增筆記', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('內容').fill('第一則');
  await page.getByRole('button', { name: '新增' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '第一則' })).toBeVisible();
});`, ["page.goto('/')", "getByLabel('內容').fill('第一則')", "getByRole('button', { name: '新增' }).click()", 'toBeVisible()'], '每個操作與 expect 都要加 await。'],
    quiz: ['Playwright 的 expect(locator).toHaveText(…) 為什麼不需要先等待？', ['它會自動重試，直到成立或逾時', '它只檢查 HTML 原始碼', '瀏覽器沒有非同步工作', '它會略過失敗'], 0, '自動重試讓測試在內容出現時立即繼續。'],
    test: { cases: ['建立的筆記重新整理後仍存在。', '空白內容不能新增。', '清單可以只用鍵盤操作。'], code: c`import { expect, test } from '@playwright/test';

test('重新整理後保留筆記', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('內容').fill('學習 Svelte');
  await page.getByRole('button', { name: '新增' }).click();
  await expect(page.getByRole('status')).toHaveText('已儲存');
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveText(['學習 Svelte']);
});

test('拒絕空白內容', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('內容').fill('   ');
  await page.getByRole('button', { name: '新增' }).click();
  await expect(page.getByRole('status')).toHaveText('請輸入內容');
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('以鍵盤新增', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('內容').focus();
  await page.keyboard.type('鍵盤筆記');
  await page.keyboard.press('Enter');
  await expect(page.getByText('鍵盤筆記')).toBeVisible();
  await expect(page.getByLabel('內容')).toHaveValue('');
});`, debug: '以 npx playwright test --ui 逐步查看每個操作；CI 設定 trace: "on-first-retry"，失敗後可下載完整紀錄。\n\n測試偶爾失敗時，不要只增加重試次數；先找出共用資料、動畫或過早檢查等原因。', quiz: ['哪些內容最值得寫成 E2E 測試？', ['每個函式的所有輸入', '最重要的使用者流程', '所有 CSS 顏色', '第三方網站的內容'], 1, 'E2E 較慢，應保護登入、建立資料與付款等關鍵流程。'] }
  },
  performance: {
    why: '先測量，再改善。以 Lighthouse 與瀏覽器 Performance 面板找出真正的瓶頸，並用正式建置測試，因為開發模式較慢。常見的三類問題是：下載太多 JavaScript 與圖片、伺服器或資料請求太慢，以及一次更新太多 DOM。\n\nSvelte 只更新受影響的位置，因此多數情況不需要額外最佳化。大型套件可用 await import() 在需要時才載入；大量資料整份取代時使用 $state.raw；清單上千列時，改成分頁或只渲染可見範圍（虛擬清單）。較簡單的方法是對區塊加上 content-visibility: auto，讓瀏覽器略過畫面外的繪製。\n\n圖片要設定寬高避免版面跳動，並使用適當尺寸；首屏主圖加上 fetchpriority="high"，其餘使用 loading="lazy"。load 中沒有相依關係的請求要同時執行。連結的 data-sveltekit-preload-data="hover" 會在滑鼠移入時預先載入，讓換頁感覺更快。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import VirtualList from './VirtualList.svelte';

  // 一次取代的大型資料：不需要深層代理
  let rows = $state.raw(Array.from({ length: 10_000 }, (_, i) => ({ id: i + 1, title: ´課程 §{i + 1}´ })));
  let list;
  let chart = $state(null);
  let nodes = $state(0);

  async function showChart() {
    chart = (await import('./Chart.svelte')).default;     // 按下按鈕才下載
  }
</script>

<button onclick={() => list.scrollTo(5000)}>前往第 5001 列</button>
<button onclick={() => (nodes = document.querySelectorAll('.row').length)}>計算 DOM</button>
<button onclick={showChart}>顯示圖表</button>
<p>共 {rows.length} 列，畫面上 {nodes} 列</p>

<VirtualList bind:this={list} items={rows} height={60} rowHeight={20}>
  {#snippet row(item)}{item.title}{/snippet}
</VirtualList>

{#if chart}{@const Chart = chart}<Chart />{/if}
<!-- 檔案：src/Chart.svelte -->
<p>圖表已載入</p>
<!-- 檔案：src/VirtualList.svelte -->
<script>
  let { items, height, rowHeight, row } = $props();
  let viewport;
  let top = $state(0);

  const first = $derived(Math.floor(top / rowHeight));
  const count = $derived(Math.ceil(height / rowHeight) + 1);        // 多一列，避免捲動時留白
  const visible = $derived(items.slice(first, first + count));

  export function scrollTo(index) { viewport.scrollTop = index * rowHeight; }
</script>

<div bind:this={viewport} onscroll={() => (top = viewport.scrollTop)} style:height="{height}px" style:overflow="auto">
  <div style:height="{items.length * rowHeight}px" style:position="relative">
    {#each visible as item, i (item.id)}
      <div class="row" style:position="absolute" style:top="{(first + i) * rowHeight}px">{@render row(item)}</div>
    {/each}
  </div>
</div>`,
    out: '前往第 5001 列 計算 DOM 顯示圖表\n共 10000 列，畫面上 0 列\n課程 1\n課程 2\n課程 3\n課程 4\n▶ 按「計算 DOM」\n前往第 5001 列 計算 DOM 顯示圖表\n共 10000 列，畫面上 4 列\n課程 1\n課程 2\n課程 3\n課程 4\n▶ 按「前往第 5001 列」\n前往第 5001 列 計算 DOM 顯示圖表\n共 10000 列，畫面上 4 列\n課程 5001\n課程 5002\n課程 5003\n課程 5004\n▶ 按「顯示圖表」\n前往第 5001 列 計算 DOM 顯示圖表\n共 10000 列，畫面上 4 列\n課程 5001\n課程 5002\n課程 5003\n課程 5004\n圖表已載入',
    walk: ['一萬列資料只建立 4 列 DOM，捲動時再替換內容。', '內層容器保留完整高度，因此捲軸長度正確。', '元件匯出 scrollTo 函式，上層以 bind:this 呼叫。', 'Chart 會成為獨立檔案，不影響第一次載入。'],
    traps: [['在開發模式測量後，認為 Svelte 很慢', '開發模式包含額外檢查。先建置，再以 preview 或正式環境測量。'], ['所有清單都改成虛擬清單', '會影響頁內搜尋、鍵盤與螢幕閱讀器。先考慮分頁，資料很多才使用。']],
    task: ['寫出 visibleRange(scrollTop, height, rowHeight, total)：回傳 { start, end }，end 多包含一列，且兩者都不超過 total。', c`export function visibleRange(scrollTop, height, rowHeight, total) {
  const start = Math.min(total, Math.floor(scrollTop / rowHeight));
  const end = Math.min(total, start + Math.ceil(height / rowHeight) + 1);
  return { start, end };
}`, ['Math.floor(scrollTop / rowHeight)', 'Math.ceil(height / rowHeight) + 1', 'Math.min(total', 'return { start, end }'], '起點向下取整、數量向上取整，才不會少顯示一列。'],
    quiz: ['改善效能的第一步是什麼？', ['改寫所有元件', '移除所有圖片', '測量並找出真正的瓶頸', '增加伺服器'], 2, '沒有測量，就無法知道問題來源，也無法確認是否改善。'],
    test: { cases: ['中間位置應取得正確範圍。', '最前與最後的位置不能超出資料。', '項目數量很多時，畫面仍只建立少量元素。'], code: t`<!-- 檔案：List.svelte -->
<script module>
  export function visibleRange(scrollTop, height, rowHeight, total) {
    const start = Math.min(total, Math.floor(scrollTop / rowHeight));
    return { start, end: Math.min(total, start + Math.ceil(height / rowHeight) + 1) };
  }
</script>
<script>
  let { items } = $props();
  const range = $derived(visibleRange(0, 60, 20, items.length));
</script>
{#each items.slice(range.start, range.end) as item (item)}<li>{item}</li>{/each}
// 檔案：List.svelte.test.js
import List, { visibleRange } from './List.svelte';

test('中間位置', () => {
  expect(visibleRange(205, 100, 20, 1000)).toEqual({ start: 10, end: 16 });
});

test('開頭與結尾', () => {
  expect(visibleRange(0, 100, 20, 3)).toEqual({ start: 0, end: 3 });
  expect(visibleRange(19_900, 100, 20, 1000)).toEqual({ start: 995, end: 1000 });
  expect(visibleRange(0, 100, 20, 0)).toEqual({ start: 0, end: 0 });
});

test('只建立可見的元素', () => {
  render(List, { items: Array.from({ length: 10_000 }, (_, i) => i) });
  expect(screen.getAllByRole('listitem').length).toBe(4);
});`, debug: '以 npx vite-bundle-visualizer 或同類工具查看檔案組成，常會發現誤將整個圖示或日期套件打包。\n\n在 Network 面板檢查是否有「一個請求完成後才開始下一個」的階梯形狀，通常可以改用 Promise.all。', quiz: ['只有少數人使用的大型圖表元件，應如何處理？', ['放進每一頁', '改用文字檔', '重複載入兩次', '需要時才以 import() 載入'], 3, '動態匯入會產生獨立檔案，其他使用者不必下載。'] }
  },
  seo: {
    why: 'SvelteKit 預設在伺服器產生完整 HTML，搜尋引擎與社群平台不必執行 JavaScript 就能讀取內容，這是良好的基礎。接下來，每一頁都需要獨特的標題與描述；以 <svelte:head> 放在頁面元件中，資料來自 load，伺服器回應就會包含它們。\n\ncanonical 指定正式網址，避免同一內容因查詢參數產生多個版本。Open Graph 圖片必須使用完整網址。結構化資料（JSON-LD）協助搜尋引擎理解課程、文章或商品，內容必須與畫面一致；將資料放進 <script> 時，要把 < 轉成 \\u003c，防止內容中的 </script> 提前結束標籤。\n\n也要提供正確的狀態碼：不存在的頁面回傳 404，永久搬移使用 308。sitemap.xml 列出公開頁面，robots.txt 說明抓取規則，但它不是權限控制，私人內容仍需登入保護。',
    code: c`// 檔案：src/lib/courses.js
export const SITE = 'https://example.com';                 // 正式專案由環境變數提供
export const courses = [{ slug: 'svelte', title: 'Svelte 入門', summary: '從元件到上線 </script><b>', updated: '2026-08-01' }];
<!-- 檔案：src/lib/Seo.svelte -->
<script>
  import { SITE } from './courses.js';
  let { title, description, path, jsonLd } = $props();
  const url = $derived(new URL(path, SITE).href);
  // < 轉成 \u003c，內容就無法提前結束 script
  const json = $derived(jsonLd && JSON.stringify({ '@context': 'https://schema.org', ...jsonLd, url }).replaceAll('<', '\\u003c'));
</script>

<svelte:head>
  <title>{title}｜課程網</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={url} />
  <meta property="og:title" content={title} />
  <meta property="og:image" content={new URL('/og.png', SITE).href} />
  {#if json}{@html ´<script type="application/ld+json">§{json}</´ + 'script>'}{/if}
</svelte:head>
// 檔案：src/routes/courses/[slug]/+page.server.js
import { error, redirect } from '@sveltejs/kit';
import { courses } from '../../../lib/courses.js';

export function load({ params }) {
  if (params.slug === 'svelte-basic') redirect(308, '/courses/svelte');      // 舊網址
  const course = courses.find(c => c.slug === params.slug);
  if (!course) error(404, '找不到課程');
  return { course };
}
<!-- 檔案：src/routes/courses/[slug]/+page.svelte -->
<script>
  import Seo from '../../../lib/Seo.svelte';
  let { data } = $props();
  const { course } = $derived(data);
  let parsed = $state('');
  const check = () => { parsed = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@type']; };
</script>

<Seo title={course.title} description={course.summary} path="/courses/{course.slug}"
  jsonLd={{ '@type': 'Course', name: course.title, description: course.summary }} />
<h1>{course.title}</h1>
<button onclick={check}>檢查結構化資料</button>
<p>{parsed}</p>
// 檔案：src/routes/sitemap.xml/+server.js
import { courses, SITE } from '../../lib/courses.js';

export function GET() {
  const urls = courses.map(c => ´<url><loc>§{SITE}/courses/§{encodeURIComponent(c.slug)}</loc><lastmod>§{c.updated}</lastmod></url>´);
  return new Response(´<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">§{urls.join('')}</urlset>´, {
    headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' }
  });
}`,
    out: '▶ 開啟 /courses/svelte-basic?ref=ad\nSvelte 入門\n檢查結構化資料\n▶ 查看 head\ntitle：Svelte 入門｜課程網\ndescription：從元件到上線 </script><b>\ncanonical：https://example.com/courses/svelte\nog:image：https://example.com/og.png\n▶ 按「檢查結構化資料」\nSvelte 入門\n檢查結構化資料\nCourse\n▶ 開啟 /courses/none\n404\n找不到課程',
    walk: ['舊網址以 308 永久轉址，並顯示新的內容。', 'canonical 不含 ?ref=ad，避免產生重複頁面。', '描述中的 </script> 已轉換，沒有破壞結構化資料。', '不存在的課程回傳真正的 404，而不是狀態 200 的空白頁。'],
    traps: [['在 onMount 才設定標題', '伺服器 HTML 中沒有內容。放在 <svelte:head>，資料由 load 提供。'], ['以 robots.txt 隱藏後台', '它是公開檔案，也不會阻擋存取。後台必須要求登入。']],
    task: ['完成 +page.svelte 的 head：標題為 data.course.title，meta description 為 data.course.summary，canonical 為 data.url。', c`<script>
  let { data } = $props();
</script>

<svelte:head>
  <title>{data.course.title}</title>
  <meta name="description" content={data.course.summary} />
  <link rel="canonical" href={data.url} />
</svelte:head>`, ['<svelte:head>', '<title>{data.course.title}</title>', 'name="description"', 'content={data.course.summary}', 'rel="canonical"'], 'canonical 使用完整網址，不含追蹤參數。'],
    quiz: ['為什麼要把 JSON-LD 中的 < 轉成 \\u003c？', ['縮短內容', '避免資料中的 </script> 提前結束標籤', '讓顏色正確', '搜尋引擎不支援 <'], 1, '未轉換的使用者內容可能插入任意 HTML，形成安全問題。'],
    test: { cases: ['結構化資料能還原成相同內容。', '網址應移除查詢參數。', '含有 script 結尾標籤的資料不能跳脫。'], code: t`// 檔案：seo.js
export const jsonLd = data => JSON.stringify({ '@context': 'https://schema.org', ...data }).replaceAll('<', '\\u003c');
export const canonical = (url, site) => new URL(new URL(url).pathname.replace(/\/+$/, '') || '/', site).href;
// 檔案：seo.test.js
import { canonical, jsonLd } from './seo.js';

test('內容保持不變', () => {
  const data = { '@type': 'Course', name: '1 < 2' };
  expect(JSON.parse(jsonLd(data))).toEqual({ '@context': 'https://schema.org', ...data });
});

test('正式網址', () => {
  expect(canonical('http://localhost/courses/a/?utm=1#top', 'https://example.com')).toBe('https://example.com/courses/a');
  expect(canonical('http://localhost/', 'https://example.com')).toBe('https://example.com/');
});

test('不能提前結束標籤', () => {
  expect(jsonLd({ name: '</script><script>alert(1)</script>' })).not.toContain('<');
});`, debug: '以 curl 網址查看原始 HTML；若看不到標題或內容，表示它們只在瀏覽器產生。\n\n社群平台仍顯示舊圖片，通常是平台快取，需要使用其官方的分享偵錯工具重新抓取。', quiz: ['頁面永久改網址，應回傳哪個狀態碼？', ['200', '308', '404', '500'], 1, '308 表示永久轉址，也會保留原本的請求方法。'] }
  },
  i18n: {
    why: '多語系不只是翻譯文字，還包括日期、數字、貨幣、排序與語序。把語言放在網址，例如 /en/courses，每種語言都能被分享與搜尋；沒有指定語言時，才依使用者的選擇或 Accept-Language 決定要導向哪裡。\n\n文字以具有意義的 key 管理，例如 cart.count，不要用字串拼接句子，因為各語言的順序不同；變數以 {name} 標示後替換。數量變化使用 Intl.PluralRules，日期與金額使用 Intl.DateTimeFormat 與 Intl.NumberFormat，並明確指定時區，否則伺服器與瀏覽器可能產生不同結果，造成 hydration 警告。\n\n只載入目前語言的內容，缺少翻譯時使用預設語言並留下紀錄。<html lang> 由 hooks 設定，頁面加上 hreflang 連結說明其他語言版本。大型專案可採用 Paraglide，它也是 sv create 提供的選項。',
    code: c`// 檔案：src/lib/i18n.js
export const LANGS = ['zh', 'en'];
const LOCALES = { zh: 'zh-TW', en: 'en-US' };
const messages = {
  zh: { title: '購物車', 'cart.other': '{name} 有 {count} 件商品', due: '到期日' },
  en: { title: 'Cart', 'cart.one': '{name} has {count} item', 'cart.other': '{name} has {count} items' }
};

export function createI18n(lang) {
  const locale = LOCALES[lang];
  const plural = new Intl.PluralRules(locale);
  const t = (key, values = {}) => {
    const text = messages[lang][key] ?? messages.zh[key] ?? key;             // 缺少時使用中文，再使用 key
    return text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
  };
  return {
    t,
    count: (key, values) => {
      const exact = ´§{key}.§{plural.select(values.count)}´;
      return t(messages[lang][exact] ? exact : ´§{key}.other´, values);
    },
    money: value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'TWD', maximumFractionDigits: 0 }).format(value),
    date: value => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'Asia/Taipei' }).format(new Date(value))
  };
}
/** 'en-GB,en;q=0.9' → 'en' */
export const preferred = header => header?.split(',').map(part => part.trim().slice(0, 2).toLowerCase()).find(l => LANGS.includes(l)) ?? 'zh';
// 檔案：src/params.js
import { defineParams } from '@sveltejs/kit/params';
import { LANGS } from './lib/i18n.js';
export const params = defineParams({ lang: value => (LANGS.includes(value) ? value : undefined) });
// 檔案：src/hooks.server.js
export const handle = ({ event, resolve }) => resolve(event, {
  transformPageChunk: ({ html }) => html.replace('<html lang="zh-Hant">', ´<html lang="§{event.params.lang === 'en' ? 'en' : 'zh-Hant'}">´)
});
// 檔案：src/routes/+page.server.js
import { redirect } from '@sveltejs/kit';
import { preferred } from '../lib/i18n.js';
export const load = ({ request }) => redirect(307, '/' + preferred(request.headers.get('accept-language')));
<!-- 檔案：src/routes/[lang=lang]/+page.svelte -->
<script>
  import { createI18n, LANGS } from '../../lib/i18n.js';
  let { params } = $props();
  let count = $state(1);
  const i18n = $derived(createI18n(params.lang));
</script>

<svelte:head>
  <title>{i18n.t('title')}</title>
  {#each LANGS as lang (lang)}<link rel="alternate" hreflang={lang} href="https://example.com/{lang}" />{/each}
</svelte:head>
<h1>{i18n.t('title')}</h1>
<p>{i18n.count('cart', { name: 'Amy', count })}</p>
<p>{i18n.money(1200 * count)}</p>
<p>{i18n.t('due')}：{i18n.date('2026-08-31T18:00:00Z')}</p>
<button onclick={() => (count += 1)}>+1</button>
<a href="/zh" data-sveltekit-reload>中文</a> <a href="/en" data-sveltekit-reload>English</a>`,
    out: '▶ 開啟 /en\nCart\nAmy has 1 item\nNT$1,200\n到期日：September 1, 2026\n+1 中文 English\n▶ 按「+1」\nCart\nAmy has 2 items\nNT$2,400\n到期日：September 1, 2026\n+1 中文 English\n▶ 按「中文」\n購物車\nAmy 有 1 件商品\n$1,200\n到期日：2026年9月1日\n+1 中文 English\n▶ 開啟 /fr\n404\nNot Found',
    walk: ['開啟 / 時依 Accept-Language 導向 /zh 或 /en；網址已指定語言時則不改變。', '英文區分 1 item 與 2 items，中文則使用同一種形式。', '英文缺少 due，使用中文備援；實際專案應同時記錄。', '相同時間在臺灣已是 9 月 1 日，明確指定時區才能得到一致結果。'],
    traps: [['以 t("has") + count + t("items") 組成句子', '其他語言的語序不同。把整句放在翻譯中，使用變數替換。'], ['伺服器與瀏覽器顯示的日期不同', '沒有指定 timeZone。使用固定時區，或在掛載後才顯示使用者當地時間。']],
    task: ['寫出 formatPrice(value, locale)：以 Intl.NumberFormat 顯示 TWD 貨幣，小數位數最多為 0。', c`export function formatPrice(value, locale) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0
  }).format(value);
}`, ['new Intl.NumberFormat(locale', "style: 'currency'", "currency: 'TWD'", 'maximumFractionDigits: 0', '.format(value)'], '貨幣符號與千分位由 Intl 依語言決定。'],
    quiz: ['為什麼建議把語言放在網址中？', ['網址會變短', '不需要翻譯', '每種語言都能獨立分享、加入書籤與被搜尋', '瀏覽器規定必須如此'], 2, '同一網址依使用者顯示不同語言，會造成分享與快取問題。'],
    test: { cases: ['替換變數並選擇正確的數量形式。', '缺少翻譯時使用預設語言。', '無法辨識的語言標頭不能造成錯誤。'], code: u`const messages = { zh: { hi: '你好，{name}', only: '只有中文', 'n.other': '{count} 件' }, en: { hi: 'Hi, {name}', 'n.one': '{count} item', 'n.other': '{count} items' } };
const t = (lang, key, values = {}) => (messages[lang][key] ?? messages.zh[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
const plural = (lang, count) => t(lang, 'n.' + (messages[lang]['n.one'] ? new Intl.PluralRules(lang).select(count) : 'other'), { count });
const preferred = header => header?.split(',').map(p => p.trim().slice(0, 2).toLowerCase()).find(l => l in messages) ?? 'zh';

test('變數與數量', () => {
  expect(t('en', 'hi', { name: 'Amy' })).toBe('Hi, Amy');
  expect([0, 1, 2].map(n => plural('en', n))).toEqual(['0 items', '1 item', '2 items']);
  expect(plural('zh', 1)).toBe('1 件');
});

test('缺少翻譯', () => {
  expect(t('en', 'only')).toBe('只有中文');
  expect(t('en', 'missing.key')).toBe('missing.key');
});

test('語言標頭', () => {
  expect(['en-GB,en;q=0.9', 'fr, en;q=0.5', 'ZH-tw'].map(preferred)).toEqual(['en', 'en', 'zh']);
  expect([null, '', '???'].map(preferred)).toEqual(['zh', 'zh', 'zh']);
});`, debug: '以自動測試比對各語言的 key，能在上線前找出漏翻的內容。\n\n版面在德文等較長語言中破裂時，以比原文長 30% 的假文字測試，不要固定按鈕寬度。', quiz: ['伺服器與瀏覽器對同一時間顯示不同日期，最可能的原因是什麼？', ['沒有明確指定時區', '翻譯錯誤', '字型不同', '網址缺少語言'], 0, '兩邊的預設時區可能不同，格式化時必須指定 timeZone。'] }
  },
  observability: {
    why: '上線後無法看到使用者的畫面，因此需要足夠的紀錄來回答「發生了什麼、影響誰、從何時開始」。日誌記錄單一事件，指標呈現整體趨勢（請求量、錯誤率、延遲），追蹤則顯示一次請求在各服務間花費的時間。\n\n日誌採用 JSON，每筆包含時間、層級、事件名稱、請求編號與路由，才能搜尋與統計。路由使用 event.route.id，而不是實際網址，否則 /courses/1 與 /courses/2 會變成不同項目。密碼、token、信箱與表單內容不能寫入日誌，應以允許清單挑選欄位。\n\n在 handle 統一記錄每個請求的狀態與時間，在 handleError 記錄未預期的錯誤，並把錯誤編號顯示給使用者。src/hooks.client.js 可收集瀏覽器中的錯誤。SvelteKit 也支援 OpenTelemetry：建立 src/instrumentation.server.js，並在設定中開啟 tracing.server。警示應根據使用者受到的影響設定，太多誤報反而會被忽略。',
    code: c`// 檔案：src/lib/server/telemetry.js
export const lines = [];                                       // 示範用；正式環境輸出到 stdout
const ALLOWED = ['requestId', 'route', 'method', 'status', 'ms', 'errorId', 'message'];

export function log(level, event, fields = {}) {
  const safe = Object.fromEntries(ALLOWED.filter(key => key in fields).map(key => [key, fields[key]]));
  lines.push(JSON.stringify({ level, event, ...safe }));
}

const routes = new Map();
export function record(route, status, ms) {
  const entry = routes.get(route) ?? { count: 0, errors: 0, times: [] };
  entry.count += 1;
  if (status >= 500) entry.errors += 1;
  entry.times.push(ms);
  routes.set(route, entry);
}
export const summary = () => [...routes].map(([route, { count, errors }]) => ´§{route} §{count} 次、錯誤 §{errors}´);
// 檔案：src/hooks.server.js
import { log, record } from './lib/server/telemetry.js';

let next = 1;                                                  // 正式環境使用 crypto.randomUUID()
export async function handle({ event, resolve }) {
  const start = performance.now();
  event.locals.requestId = 'r' + next++;
  const response = await resolve(event);
  const route = event.route.id ?? 'unmatched';                 // 使用路由樣式，不用實際網址
  if (!route.startsWith('/admin')) {
    const ms = Math.round(performance.now() - start);
    record(route, response.status, ms);
    log(response.status >= 500 ? 'error' : 'info', 'request', { requestId: event.locals.requestId, route, method: event.request.method, status: response.status });
  }
  return response;
}
export function handleError({ kind, error, event }) {
  if (kind !== 'unknown') return error;
  const errorId = event.locals.requestId;
  log('error', 'exception', { errorId, route: event.route.id, message: error.message, password: error.password });
  return { message: '系統忙碌中', errorId };
}
// 檔案：src/routes/courses/[id]/+page.server.js
export function load({ params }) {
  if (params.id === '9') throw Object.assign(new Error('資料庫逾時'), { password: 'secret' });
  return { id: params.id };
}
<!-- 檔案：src/routes/courses/[id]/+page.svelte -->
<script>let { data } = $props();</script>
<h1>課程 {data.id}</h1>
<!-- 檔案：src/routes/+error.svelte -->
<script>let { error } = $props();</script>
<h1>{error.message}</h1><p>請提供編號 {error.errorId}</p>
// 檔案：src/routes/health/+server.js
export const GET = () => Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } });
// 檔案：src/routes/admin/logs/+page.server.js
import { lines, summary } from '../../../lib/server/telemetry.js';
export const load = () => ({ lines, summary: summary() });
<!-- 檔案：src/routes/admin/logs/+page.svelte -->
<script>let { data } = $props();</script>
{#each data.summary as line (line)}<p>{line}</p>{/each}
{#each data.lines as line, i (i)}<p>{line}</p>{/each}`,
    out: '▶ 開啟 /health\n{"status":"ok"}\n▶ 開啟 /courses/1\n課程 1\n▶ 開啟 /courses/9\n系統忙碌中\n請提供編號 r3\n▶ 開啟 /admin/logs\n/health 1 次、錯誤 0\n/courses/[id] 2 次、錯誤 1\n{"level":"info","event":"request","requestId":"r1","route":"/health","method":"GET","status":200}\n{"level":"info","event":"request","requestId":"r2","route":"/courses/[id]","method":"GET","status":200}\n{"level":"error","event":"exception","route":"/courses/[id]","errorId":"r3","message":"資料庫逾時"}\n{"level":"error","event":"request","requestId":"r3","route":"/courses/[id]","method":"GET","status":500}',
    walk: ['兩個課程都歸到 /courses/[id]，統計才有意義。', '使用者看到的 r3，可以直接在日誌中找到真正原因。', 'password 不在允許清單，因此沒有寫入。', '/health 供監控服務確認伺服器是否正常。'],
    traps: [['把整個 request 或 error 物件寫入日誌', '可能包含 cookie 與密碼。只選擇需要的欄位。'], ['每個使用者編號都當成指標的標籤', '會產生大量組合並增加費用。使用路由、狀態等數量有限的值。']],
    task: ['寫出 logEvent(event, fields)：以 console.log 輸出一行 JSON，包含 time（ISO 時間）、event，以及 fields 中的 requestId 與 status，其他欄位不可輸出。', c`export function logEvent(event, { requestId, status }) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, requestId, status }));
}`, ['{ requestId, status }', 'JSON.stringify({', 'new Date().toISOString()', 'console.log('], '以解構明確挑選欄位，其他內容就不會進入日誌。'],
    quiz: ['統計各頁面延遲時，為什麼使用 route.id 而不是網址？', ['網址無法讀取', 'route.id 較短', '避免每個編號都變成獨立項目', '網址會過期'], 2, '同一種頁面應合併統計，才能看出整體趨勢。'],
    test: { cases: ['記錄應為可解析的單行 JSON。', '計算延遲百分位數時，處理單一與空資料。', '敏感欄位絕對不能出現。'], code: u`const ALLOWED = ['requestId', 'route', 'status'];
const format = (event, fields) => JSON.stringify({ event, ...Object.fromEntries(ALLOWED.filter(k => k in fields).map(k => [k, fields[k]])) });
function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.ceil((p / 100) * sorted.length) - 1];
}

test('單行 JSON', () => {
  const line = format('request', { requestId: 'r1\nfake', status: 200 });
  expect(line).not.toContain('\n');
  expect(JSON.parse(line)).toEqual({ event: 'request', requestId: 'r1\nfake', status: 200 });
});

test('百分位數', () => {
  const times = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect([percentile(times, 50), percentile(times, 95)]).toEqual([50, 95]);
  expect(percentile([7], 95)).toBe(7);
  expect(percentile([], 95)).toBeNull();
});

test('不記錄敏感資料', () => {
  expect(format('login', { requestId: 'r1', password: 'p@ss', email: 'a@b.tw' })).toBe('{"event":"login","requestId":"r1"}');
});`, debug: '追查問題時，先以錯誤編號找到該請求，再以同一編號查看其他服務的紀錄，並與最近一次部署時間比較。\n\n只看平均延遲會掩蓋問題；以 p95 或 p99 觀察較慢的使用者。', quiz: ['p95 延遲為 800 毫秒代表什麼？', ['所有請求都是 800 毫秒', '平均為 800 毫秒', '有 95 個請求失敗', '95% 的請求在 800 毫秒內完成'], 3, '百分位數能看出大多數使用者的體驗，而不會被平均值掩蓋。'] }
  }
};
