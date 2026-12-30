import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  'kit-routing': {
    why: 'SvelteKit 是以 Svelte 建立完整網站的框架，負責路由、伺服器渲染與資料載入。路由由 src/routes 的資料夾決定，真正產生頁面的是 +page.svelte；以 + 開頭的檔案有特殊用途，其他檔案可以安心放在旁邊，不會變成網頁。\n\n[id] 是動態參數，[...path] 可接收多層路徑，[[lang]] 表示可省略。(app) 這種圓括號資料夾只用來分組，不會出現在網址。參數一律來自使用者，因此可在 src/params.js 以 defineParams 定義比對規則，例如 [id=integer] 只接受整數；不符合時會繼續尋找其他路由，最後回傳 404。\n\n頁面間的連結使用一般的 <a>，SvelteKit 會自動改成不重新載入的導覽。目前網址由 $app/state 的 page 取得。這一區採用第 3 版寫法：設定放在 vite.config.js 的 sveltekit() 中，不再使用 svelte.config.js，而第 2 版的 $app/stores 也已移除。',
    code: c`// 檔案：src/params.js
import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  // 回傳轉換後的值；undefined 表示不符合
  integer: value => (/^[1-9]\d{0,8}$/.test(value) ? Number(value) : undefined)
});
<!-- 檔案：src/routes/+layout.svelte -->
<script>
  import { page } from '$app/state';
  let { children } = $props();
  const links = [['/', '首頁'], ['/courses/1', '課程一'], ['/docs/guide/start', '文件']];
</script>

<nav>
  {#each links as [href, label] (href)}
    <a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
  {/each}
</nav>
<p>路由：{page.route.id ?? '找不到'}</p>
{@render children()}
<!-- 檔案：src/routes/+page.svelte -->
<h1>首頁</h1>
<!-- 檔案：src/routes/(app)/courses/[id=integer]/+page.svelte -->
<script>
  let { params } = $props();                 // 頁面可直接取得參數
</script>

<h1>課程 {params.id}</h1>
<p>型別：{typeof params.id}</p>
<a href="/courses/{params.id + 1}">下一門</a>
<!-- 檔案：src/routes/docs/[...path]/+page.svelte -->
<script>
  let { params } = $props();
</script>

<h1>{params.path.split('/').join(' › ')}</h1>`,
    out: '▶ 開啟 /\n首頁 課程一 文件\n路由：/\n首頁\n▶ 按「課程一」\n首頁 課程一 文件\n路由：/(app)/courses/[id=integer]\n課程 1\n型別：number\n下一門\n▶ 按「下一門」\n首頁 課程一 文件\n路由：/(app)/courses/[id=integer]\n課程 2\n型別：number\n下一門\n▶ 按「文件」\n首頁 課程一 文件\n路由：/docs/[...path]\nguide › start\n▶ 開啟 /courses/abc\n首頁 課程一 文件\n路由：找不到\n404\nNot Found',
    walk: ['(app) 出現在 route.id，但網址仍是 /courses/1。', 'integer 規則回傳數字，因此 params.id + 1 是加法而不是字串連接。', '[...path] 取得 guide/start 整段內容。', '/courses/abc 不符合規則，自動顯示 404。'],
    traps: [['新增 about.svelte 後網址是 404', '必須是 about 資料夾中的 +page.svelte。'], ['照舊教學寫 import { page } from "$app/stores"，建置失敗', '第 3 版已移除。改用 $app/state，並以 page.url 取代 $page.url。']],
    task: ['完成 src/params.js：以 defineParams 匯出 params，其中 slug 只接受小寫英數字與連字號，符合時回傳原值，否則回傳 undefined。', c`import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  slug: value => (/^[a-z0-9-]+$/.test(value) ? value : undefined)
});`, ["from '@sveltejs/kit/params'", 'export const params = defineParams({', '[a-z0-9-]+$/', 'undefined'], '規則開頭與結尾要用 ^ 和 $，才會檢查整個值。'],
    quiz: ['src/routes/(admin)/users/+page.svelte 對應哪個網址？', ['/admin/users', '/(admin)/users', '/users', '/users/admin'], 2, '圓括號資料夾只用來分組與共用版面，不影響網址。'],
    test: { cases: ['合法參數應轉換成數字。', '0、前導零與過長的數字必須拒絕。', '夾帶其他文字的參數不能通過。'], code: t`// 檔案：params.js
import { defineParams } from '@sveltejs/kit/params';
export const integer = value => (/^[1-9]\d{0,8}$/.test(value) ? Number(value) : undefined);
export const params = defineParams({ integer });
// 檔案：params.test.js
import { integer } from './params.js';

test('轉換成數字', () => {
  expect(integer('42')).toBe(42);
});

test('邊界值', () => {
  expect(integer('1')).toBe(1);
  expect(integer('999999999')).toBe(999999999);
  expect(['0', '01', '1000000000'].map(integer)).toEqual([undefined, undefined, undefined]);
});

test('拒絕夾帶文字', () => {
  expect(['', '1a', '-1', '1.5', '1\n2', '1 OR 1=1'].map(integer)).toEqual(Array(6).fill(undefined));
});`, debug: '不確定由哪個檔案處理時，先在版面顯示 page.route.id。\n\n新增檔案後型別仍顯示錯誤，執行 npx svelte-kit sync 重新產生路由型別，或重新啟動開發伺服器。', quiz: ['網站的路由參數為什麼要限制格式？', ['讓網址更長', '加快動畫', '參數由使用者控制，可能是任何文字', '為了產生圖片'], 2, '限制格式能提早回傳 404，後續程式也不必處理奇怪的值。'] }
  },
  'kit-layouts-errors': {
    why: '+layout.svelte 是一組頁面共用的外框，以 {@render children()} 顯示內容。版面會依資料夾層層包住，切換子頁面時外層不會重新建立，因此導覽列與輸入內容都會保留。\n\n+error.svelte 處理該資料夾以下的錯誤，並從 props 取得 error。發生錯誤時，SvelteKit 會往上尋找最近的錯誤頁，而且錯誤頁仍會顯示在上層版面中，使用者可以繼續使用導覽。\n\n錯誤分為兩類。預期的錯誤以 error(404, "找不到課程") 主動拋出，文字會顯示給使用者；未預期的例外則一律只顯示 Internal Error，真正的內容留在伺服器日誌，避免洩漏密碼或 SQL。第 3 版的第二個參數必須是文字，額外資料放在第三個參數。導覽期間的載入提示，則可檢查 $app/state 的 navigating.to。',
    code: c`<!-- 檔案：src/routes/+layout.svelte -->
<script>
  import { navigating } from '$app/state';
  let { children } = $props();
  let count = $state(0);
</script>

<header>
  <a href="/">首頁</a> <a href="/courses/1">課程一</a> <a href="/courses/9">課程九</a>
  <a href="/courses/500">故障</a> <a href="/slow">慢速頁</a>
  <button onclick={() => (count += 1)}>點擊 {count}</button>
  {#if navigating.to}<span role="status">載入中</span>{/if}
</header>
{@render children()}
<!-- 檔案：src/routes/+page.svelte -->
<h1>首頁</h1>
// 檔案：src/routes/slow/+page.server.js
export async function load() { await new Promise(resolve => setTimeout(resolve, 800)); }
<!-- 檔案：src/routes/slow/+page.svelte -->
<h1>慢速頁完成</h1>
<!-- 檔案：src/routes/courses/+layout.svelte -->
<script>let { children } = $props();</script>
<section><small>課程區</small>{@render children()}</section>
<!-- 檔案：src/routes/courses/+error.svelte -->
<script>
  let { error } = $props();
</script>

<h1>{error.status}：{error.message}</h1>
{#if error.hint}<p>{error.hint}</p>{/if}
// 檔案：src/routes/courses/[id]/+page.server.js
import { error } from '@sveltejs/kit';

export function load({ params }) {
  if (params.id === '500') throw new Error('資料庫密碼 secret123 錯誤');   // 未預期
  if (params.id !== '1') error(404, '找不到課程', { hint: '請確認課程編號' });   // 預期
  return { title: 'Svelte' };
}
<!-- 檔案：src/routes/courses/[id]/+page.svelte -->
<script>let { data } = $props();</script>
<h1>{data.title}</h1>`,
    out: '▶ 開啟 /\n首頁 課程一 課程九 故障 慢速頁 點擊 0\n首頁\n▶ 按「點擊 0」\n首頁 課程一 課程九 故障 慢速頁 點擊 1\n首頁\n▶ 按「課程一」\n首頁 課程一 課程九 故障 慢速頁 點擊 1\n課程區\nSvelte\n▶ 按「課程九」\n首頁 課程一 課程九 故障 慢速頁 點擊 1\n課程區\n404：找不到課程\n請確認課程編號\n▶ 按「故障」\n首頁 課程一 課程九 故障 慢速頁 點擊 1\n課程區\n500：Internal Error\n▶ 按「慢速頁」\n首頁 課程一 課程九 故障 慢速頁 點擊 1 載入中\n課程區\n500：Internal Error\n▶ 等待 1 秒\n首頁 課程一 課程九 故障 慢速頁 點擊 1\n慢速頁完成',
    walk: ['切換頁面後點擊次數仍是 1，因為最外層版面沒有重建。', '錯誤頁保留了導覽列與「課程區」外框。', '含有密碼的例外只顯示 Internal Error。', '慢速頁載入期間，原頁面仍可使用，並顯示載入中。'],
    traps: [['版面的 load 失敗，卻沒有使用同一層的 +error.svelte', '錯誤頁位在版面之內，版面本身失敗時要由上一層處理。'], ['寫 error(404, { message: "…", hint: "…" })，出現型別或執行錯誤', '第 3 版改為 error(404, "…", { hint: "…" })。']],
    task: ['完成 courses/+layout.svelte：接收 children，顯示一個 aria-label 為「課程導覽」且含 /courses 連結的 nav，再於 <main> 中顯示子頁面。', c`<script>
  let { children } = $props();
</script>

<nav aria-label="課程導覽">
  <a href="/courses">全部課程</a>
</nav>
<main>
  {@render children()}
</main>`, ['let { children } = $props()', 'aria-label="課程導覽"', 'href="/courses"', '{@render children()}'], '少了 {@render children()}，頁面內容就不會出現。'],
    quiz: ['使用者看到「Internal Error」，要從哪裡找真正原因？', ['網址列', '元件的 style', '瀏覽器書籤', '伺服器日誌'], 3, '未預期的錯誤內容不會送到瀏覽器，避免洩漏敏感資訊。'],
    test: { cases: ['存在的課程應回傳資料。', '不存在時要產生帶有提示的 404。', '未預期的例外不能被誤判成一般的 HTTP 錯誤。'], code: t`// 檔案：page.server.js
import { error } from '@sveltejs/kit';
export async function load({ params, find }) {
  const course = await find(params.id);
  if (!course) error(404, '找不到課程', { hint: '請確認編號' });
  return { course };
}
// 檔案：page.test.js
import { isHttpError } from '@sveltejs/kit';
import { load } from './page.server.js';
const run = (id, find) => load({ params: { id }, find }).catch(error => error);

test('回傳課程', async () => {
  expect(await run('1', async () => ({ title: 'Svelte' }))).toEqual({ course: { title: 'Svelte' } });
});

test('找不到課程', async () => {
  const result = await run('9', async () => null);
  expect(isHttpError(result, 404)).toBe(true);
  expect(result.body).toMatchObject({ message: '找不到課程', hint: '請確認編號' });
});

test('資料庫故障不是 404', async () => {
  const result = await run('1', async () => { throw new Error('連線失敗'); });
  expect(isHttpError(result)).toBe(false);
  expect(result.message).toBe('連線失敗');
});`, debug: '錯誤頁的樣式不對時，確認是由哪一層的 +error.svelte 顯示；直接輸入不存在的網址，使用的是最上層的錯誤頁。\n\n在 try/catch 中呼叫 error()，會被自己的 catch 攔截；把 error() 移到 try 之外。', quiz: ['在 try { … error(404, "…") } catch { … } 中會發生什麼？', ['正常顯示 404', '變成 200', '自動重試', '404 被 catch 攔截，不會顯示錯誤頁'], 3, 'error() 是以拋出例外的方式運作，必須重新拋出或移到外面。'] }
  },
  'kit-load': {
    why: 'load 在頁面顯示之前取得資料，結果放在 data。它有兩種位置：+page.server.js 只在伺服器執行，可以使用資料庫與密鑰，回傳值必須能序列化；+page.js 第一次在伺服器執行，之後換頁時在瀏覽器執行，適合呼叫公開 API，也能回傳元件等無法序列化的內容。需要密鑰或資料庫時，一定使用伺服器版本。\n\n使用傳入的 fetch，而不是全域版本。它能處理相對網址、帶上使用者的 cookie，並把伺服器渲染時的結果交給瀏覽器，避免重複請求。沒有相依關係的資料以 Promise.all 同時取得；await parent() 會等待上層，只在真的需要時使用。\n\nSvelteKit 會記錄 load 使用過的 params 與 url.searchParams，只有它們改變才重新執行。要主動更新時，以 depends("app:courses") 命名，再呼叫 invalidate("app:courses")。注意：load 之間同時執行，只在版面檢查登入並不能保護子頁面。',
    code: c`// 檔案：src/lib/server/courses.js
// server 資料夾中的模組不能被瀏覽器程式匯入
let views = 0;
const courses = [{ id: 1, title: 'Svelte', cost: 500 }, { id: 2, title: 'Rust', cost: 800 }];
export async function listCourses(q) {
  views += 1;
  return { views, items: courses.filter(c => c.title.toLowerCase().includes(q.toLowerCase())) };
}
// 檔案：src/routes/+layout.server.js
let loads = 0;
export const load = () => ({ site: '課程網', layoutLoads: ++loads });
// 檔案：src/routes/+page.server.js
import { listCourses } from '../lib/server/courses.js';

export async function load({ url, depends }) {
  depends('app:courses');
  const q = url.searchParams.get('q') ?? '';
  const { views, items } = await listCourses(q);
  // 只回傳畫面需要的欄位，不要送出成本
  return { q, views, courses: items.map(({ id, title }) => ({ id, title })) };
}
// 檔案：src/routes/+page.js
export async function load({ data, fetch, parent }) {
  const [{ site }, response] = await Promise.all([parent(), fetch('/api/notice')]);
  return { ...data, heading: ´§{site}（§{data.courses.length}）´, notice: await response.text() };
}
// 檔案：src/routes/api/notice/+server.js
export const GET = () => new Response('今天開課');
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { invalidate } from '$app/navigation';
  let { data } = $props();
</script>

<h1>{data.heading}</h1>
<p>{data.notice}</p>
<p>{data.courses.map(c => c.title).join('、') || '沒有結果'}</p>
<p>查詢 {data.views} 次、版面載入 {data.layoutLoads} 次</p>
<a href="/?q=rust">找 Rust</a> <a href="/?q=xyz">找 xyz</a>
<button onclick={() => invalidate('app:courses')}>更新</button>`,
    out: '▶ 開啟 /\n課程網（2）\n今天開課\nSvelte、Rust\n查詢 1 次、版面載入 1 次\n找 Rust 找 xyz 更新\n▶ 按「找 Rust」\n課程網（1）\n今天開課\nRust\n查詢 2 次、版面載入 1 次\n找 Rust 找 xyz 更新\n▶ 按「更新」\n課程網（1）\n今天開課\nRust\n查詢 3 次、版面載入 1 次\n找 Rust 找 xyz 更新\n▶ 按「找 xyz」\n課程網（0）\n今天開課\n沒有結果\n查詢 4 次、版面載入 1 次\n找 Rust 找 xyz 更新',
    walk: ['q 改變時只重新執行頁面的 load，版面仍只載入 1 次。', 'invalidate 只更新宣告了相同名稱的 load。', 'cost 沒有回傳，因此不會出現在網頁原始碼。', '伺服器的 data 交給 +page.js，再加上其他內容。'],
    traps: [['在 +page.js 匯入資料庫模組，建置失敗', '+page.js 會送到瀏覽器。移到 +page.server.js。'], ['依序 await 兩個無關的請求', '時間會相加。以 Promise.all 同時等待。']],
    task: ['完成 +page.server.js 的 load：從 url 讀取 q（沒有時為空字串），呼叫 event 提供的 locals.db.search(q)，回傳 { q, courses }。', c`export async function load({ url, locals }) {
  const q = url.searchParams.get('q') ?? '';
  const courses = await locals.db.search(q);
  return { q, courses };
}`, ['export async function load({', "url.searchParams.get('q') ?? ''", 'await locals.db.search(q)', 'return { q, courses }'], '使用 url.searchParams，查詢改變時才會自動重新載入。'],
    quiz: ['需要使用資料庫密碼的 load 應放在哪裡？', ['+page.server.js', '+page.js', '+page.svelte', 'app.html'], 0, '只有伺服器版本不會把程式碼與密鑰送到瀏覽器。'],
    test: { cases: ['依查詢條件回傳資料。', '沒有參數時使用預設值。', '回傳內容不能包含內部欄位。'], code: t`// 檔案：page.server.js
export async function load({ url, locals, depends }) {
  depends('app:courses');
  const q = url.searchParams.get('q') ?? '';
  const rows = await locals.db.search(q);
  return { q, courses: rows.map(({ id, title }) => ({ id, title })) };
}
// 檔案：page.test.js
import { load } from './page.server.js';
const search = vi.fn(async () => [{ id: 1, title: 'Svelte', cost: 500 }]);
const event = path => ({ url: new URL(path, 'http://localhost'), locals: { db: { search } }, depends: vi.fn() });

test('傳遞查詢條件', async () => {
  expect((await load(event('/?q=svelte'))).q).toBe('svelte');
  expect(search).toHaveBeenLastCalledWith('svelte');
});

test('預設查詢與更新名稱', async () => {
  const e = event('/');
  await load(e);
  expect(search).toHaveBeenLastCalledWith('');
  expect(e.depends).toHaveBeenCalledWith('app:courses');
});

test('不洩漏內部欄位', async () => {
  const { courses } = await load(event('/'));
  expect(courses).toEqual([{ id: 1, title: 'Svelte' }]);
});`, debug: '資料沒有更新時，檢查 load 是否真的讀取了 params 或 url；在 load 開頭印出紀錄，就能看出有沒有重新執行。\n\n出現 non-serializable 錯誤，表示伺服器 load 回傳了函式或類別實例；先轉成一般物件。', quiz: ['為什麼 load 中應使用參數提供的 fetch？', ['它會自動加密內容', '只有它支援 POST', '可帶上 cookie，並避免瀏覽器再請求一次', '它不需要 await'], 2, '伺服器渲染的回應會附在 HTML 中，供瀏覽器直接使用。'] }
  },
  'kit-form-actions': {
    why: '+page.server.js 的 actions 處理表單送出。<form method="POST"> 是瀏覽器內建功能，因此 JavaScript 尚未載入或失敗時仍能使用；加上 {@attach enhance()} 後，則改為不重新載入頁面的體驗。這種「先可用，再加強」稱為漸進增強。第 3.7 版之前寫成 use:enhance。\n\n一頁可以有多個具名 action，以 action="?/create" 指定。輸入有誤時以 return fail(400, { errors, values }) 回傳，頁面從 form 取得內容並重新填入；密碼不要傳回。成功後可以回傳資料，或以 redirect(303, …) 前往其他頁面，避免重新整理時重複送出。\n\n執行成功後，SvelteKit 會自動重新執行 load，清單隨即更新。FormData 的值可能是文字、檔案或不存在，因此必須驗證。每個 action 都是公開的網址，要自行檢查登入與權限，不能只依賴畫面隱藏按鈕。',
    code: c`// 檔案：src/routes/+page.server.js
import { fail, redirect } from '@sveltejs/kit';

let nextId = 2;
let courses = [{ id: 1, title: 'Svelte' }];

export const load = () => ({ courses });

export const actions = {
  create: async ({ request }) => {
    const values = { title: String((await request.formData()).get('title') ?? '').trim() };
    if (values.title.length < 2) return fail(400, { values, error: '名稱至少 2 個字' });
    if (courses.some(c => c.title === values.title)) return fail(409, { values, error: '課程已存在' });
    await new Promise(resolve => setTimeout(resolve, 200));
    courses = [...courses, { id: nextId++, title: values.title }];
    return { created: values.title };
  },
  remove: async ({ request }) => {
    const id = Number((await request.formData()).get('id'));
    courses = courses.filter(c => c.id !== id);
    if (courses.length === 0) redirect(303, '/empty');
  }
};
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data, form } = $props();
  let saving = $state(false);
</script>

<form method="POST" action="?/create" {@attach enhance(() => {
  saving = true;
  return async ({ update }) => { await update(); saving = false; };
})}>
  <label>名稱 <input name="title" value={form?.values?.title ?? ''} /></label>
  <button disabled={saving}>{saving ? '儲存中' : '新增'}</button>
</form>
{#if form?.error}<p role="alert">{form.error}</p>{/if}
{#if form?.created}<p role="status">已新增 {form.created}</p>{/if}

{#each data.courses as course (course.id)}
  <form method="POST" action="?/remove" {@attach enhance()}>
    {course.title}
    <input type="hidden" name="id" value={course.id} />
    <button aria-label="刪除 {course.title}">刪除</button>
  </form>
{/each}
<!-- 檔案：src/routes/empty/+page.svelte -->
<h1>沒有課程</h1>`,
    out: '▶ 開啟 /\n名稱 新增\nSvelte 刪除\n▶ 在「名稱」輸入「A」\n名稱 新增\nSvelte 刪除\n▶ 按「新增」\n名稱 新增\n名稱至少 2 個字\nSvelte 刪除\n▶ 在「名稱」輸入「Svelte」\n名稱 新增\n名稱至少 2 個字\nSvelte 刪除\n▶ 按「新增」\n名稱 新增\n課程已存在\nSvelte 刪除\n▶ 在「名稱」輸入「Rust」\n名稱 新增\n課程已存在\nSvelte 刪除\n▶ 按「新增」\n名稱 新增\n已新增 Rust\nSvelte 刪除\nRust 刪除\n▶ 按「刪除 Svelte」\n名稱 新增\nRust 刪除\n▶ 按「刪除 Rust」\n沒有課程',
    walk: ['fail 的內容出現在 form，並把使用者輸入放回欄位。', '新增成功後 load 自動重新執行，清單立即更新。', 'enhance 的函式在送出前設定 saving，完成後由 update 套用結果。', '最後一門刪除後，redirect 前往 /empty。'],
    traps: [['default 與具名 action 寫在一起，出現錯誤', '同一頁只能擇一。全部改用具名 action。'], ['表單送出後看到 405 或參數跑到網址', '忘記 method="POST"，預設是 GET。enhance 也只支援 POST。']],
    task: ['完成 actions.subscribe：從 formData 取得 email 並去除空白；不含 "@" 時回傳 fail(400, { email, error: "信箱格式不正確" })，否則呼叫 locals.db.subscribe(email) 並回傳 { success: true }。', c`import { fail } from '@sveltejs/kit';

export const actions = {
  subscribe: async ({ request, locals }) => {
    const email = String((await request.formData()).get('email') ?? '').trim();
    if (!email.includes('@')) return fail(400, { email, error: '信箱格式不正確' });
    await locals.db.subscribe(email);
    return { success: true };
  }
};`, ['await request.formData()', "get('email')", "fail(400, { email, error: '信箱格式不正確' })", 'await locals.db.subscribe(email)', '{ success: true }'], 'fail 必須 return，否則會繼續往下執行。'],
    quiz: ['處理成功後以 redirect(303, …) 離開，有什麼好處？', ['讓資料加密', '避免重新整理時再次送出表單', '可以省略驗證', '讓網頁變成靜態'], 1, '303 讓瀏覽器以 GET 取得新頁面，不會重複執行 POST。'],
    test: { cases: ['合法內容應儲存一次並回傳成功。', '名稱去除空白後再檢查長度。', '輸入錯誤時要回傳原內容，而且不能寫入。'], code: t`// 檔案：page.server.js
import { fail } from '@sveltejs/kit';
export const actions = {
  create: async ({ request, locals }) => {
    const title = String((await request.formData()).get('title') ?? '').trim();
    if (title.length < 2) return fail(400, { title, error: '名稱至少 2 個字' });
    await locals.db.create({ title });
    return { created: title };
  }
};
// 檔案：page.test.js
import { actions } from './page.server.js';
async function submit(fields) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  const create = vi.fn(async () => {});
  const result = await actions.create({ request: new Request('http://localhost', { method: 'POST', body }), locals: { db: { create } } });
  return { result, create };
}

test('儲存課程', async () => {
  const { result, create } = await submit({ title: ' Svelte ' });
  expect(result).toEqual({ created: 'Svelte' });
  expect(create).toHaveBeenCalledExactlyOnceWith({ title: 'Svelte' });
});

test('長度的邊界', async () => {
  expect((await submit({ title: 'Go' })).result).toEqual({ created: 'Go' });
  expect((await submit({ title: ' G ' })).result).toMatchObject({ status: 400 });
});

test('缺少欄位', async () => {
  const { result, create } = await submit({});
  expect(result).toMatchObject({ status: 400, data: { title: '', error: '名稱至少 2 個字' } });
  expect(create).not.toHaveBeenCalled();
});`, debug: '關閉瀏覽器的 JavaScript 後再測試一次；仍能完成，才表示表單真正可靠。\n\nform 一直是 null 時，檢查 action 名稱是否一致，以及是否用自訂的 fetch 取代了 update()。', quiz: ['畫面已對一般使用者隱藏刪除按鈕，action 還需要檢查權限嗎？', ['需要，任何人都能直接送出 POST', '不需要', '只有手機需要', '只在開發時需要'], 0, 'action 是公開的伺服器入口，畫面隱藏不是安全措施。'] }
  },
  'kit-api-routes': {
    why: '+server.js 用來建立 API：匯出 GET、POST、PATCH 或 DELETE 函式，並回傳標準的 Response。網站自己的頁面通常使用 load 與 form actions 就足夠；手機 App、其他網站、檔案下載與 webhook 才需要 API。\n\n第 3 版建議直接使用 Response.json(data, { status: 201 })，舊的 json() 輔助函式已標示為棄用。回應要選擇正確狀態碼：200 成功、201 已建立、204 成功但沒有內容、400 格式錯誤、401 尚未登入、403 沒有權限、404 不存在、409 衝突。\n\n錯誤格式應保持一致，讓使用端容易處理。輸入可能不是合法 JSON，所以解析也要處理失敗。清單必須限制每次數量，避免一次讀取全部資料。Webhook 要以原始內容驗證簽章，再解析 JSON；同一事件可能重送，因此要以事件編號避免重複處理。',
    code: c`// 檔案：src/routes/api/courses/+server.js
import { courses, problem } from '../store.js';

export function GET({ url }) {
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 100);
  return Response.json({ items: [...courses.values()].slice(0, limit), total: courses.size });
}

export async function POST({ request }) {
  const body = await request.json().catch(() => null);          // 不是合法 JSON
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (title.length < 2) return problem(400, '名稱至少 2 個字');
  if ([...courses.values()].some(c => c.title === title)) return problem(409, '課程已存在');
  const course = { id: courses.size + 1, title };
  courses.set(course.id, course);
  return Response.json(course, { status: 201, headers: { location: ´/api/courses/§{course.id}´ } });
}
// 檔案：src/routes/api/courses/[id]/+server.js
import { courses, problem } from '../../store.js';

export function GET({ params }) {
  const course = courses.get(Number(params.id));
  return course ? Response.json(course) : problem(404, '找不到課程');
}
export function DELETE({ params }) {
  return courses.delete(Number(params.id)) ? new Response(null, { status: 204 }) : problem(404, '找不到課程');
}
// 檔案：src/routes/api/store.js
export const courses = new Map([[1, { id: 1, title: 'Svelte' }]]);
export const problem = (status, message) => Response.json({ error: { message } }, { status });
<!-- 檔案：src/routes/+page.svelte -->
<script>
  let log = $state([]);
  async function call(method, path, body) {
    const response = await fetch(path, { method, body, headers: body ? { 'content-type': 'application/json' } : {} });
    log.push(´§{method} §{response.status} §{await response.text()}´);
  }
</script>

<button onclick={() => call('POST', '/api/courses', '{"title":"Rust"}')}>新增</button>
<button onclick={() => call('POST', '/api/courses', '{壞掉')}>錯誤的 JSON</button>
<button onclick={() => call('GET', '/api/courses?limit=1')}>列出一筆</button>
<button onclick={() => call('DELETE', '/api/courses/1')}>刪除</button>
<button onclick={() => call('PATCH', '/api/courses/1')}>PATCH</button>
{#each log as line, i (i)}<p>{line}</p>{/each}`,
    out: '▶ 開啟 /\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\n▶ 按 2 次「新增」\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\nPOST 201 {"id":2,"title":"Rust"}\nPOST 409 {"error":{"message":"課程已存在"}}\n▶ 按「錯誤的 JSON」\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\nPOST 201 {"id":2,"title":"Rust"}\nPOST 409 {"error":{"message":"課程已存在"}}\nPOST 400 {"error":{"message":"名稱至少 2 個字"}}\n▶ 按「列出一筆」\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\nPOST 201 {"id":2,"title":"Rust"}\nPOST 409 {"error":{"message":"課程已存在"}}\nPOST 400 {"error":{"message":"名稱至少 2 個字"}}\nGET 200 {"items":[{"id":1,"title":"Svelte"}],"total":2}\n▶ 按 2 次「刪除」\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\nPOST 201 {"id":2,"title":"Rust"}\nPOST 409 {"error":{"message":"課程已存在"}}\nPOST 400 {"error":{"message":"名稱至少 2 個字"}}\nGET 200 {"items":[{"id":1,"title":"Svelte"}],"total":2}\nDELETE 204\nDELETE 404 {"error":{"message":"找不到課程"}}\n▶ 按「PATCH」\n新增 錯誤的 JSON 列出一筆 刪除 PATCH\nPOST 201 {"id":2,"title":"Rust"}\nPOST 409 {"error":{"message":"課程已存在"}}\nPOST 400 {"error":{"message":"名稱至少 2 個字"}}\nGET 200 {"items":[{"id":1,"title":"Svelte"}],"total":2}\nDELETE 204\nDELETE 404 {"error":{"message":"找不到課程"}}\nPATCH 405 PATCH method not allowed',
    walk: ['所有錯誤都使用相同結構，使用端只需處理一種格式。', '壞掉的 JSON 得到 400，不會變成伺服器錯誤。', 'limit 限制在 1 到 100，不會一次讀取全部。', '沒有匯出的 PATCH 自動回傳 405。'],
    traps: [['204 回應附上 JSON，前端解析失敗', '204 沒有內容。使用 new Response(null, { status: 204 })，前端不要呼叫 json()。'], ['先 request.json() 再驗證 webhook 簽章', '重新產生的文字可能不同。先以 request.text() 取得原文，驗證後再 JSON.parse。']],
    task: ['完成 +server.js 的 GET：以 params.id 呼叫 locals.db.find，找不到時回傳狀態 404 與 { error: "找不到課程" }，否則回傳課程 JSON。', c`export async function GET({ params, locals }) {
  const course = await locals.db.find(params.id);
  if (!course) return Response.json({ error: '找不到課程' }, { status: 404 });
  return Response.json(course);
}`, ['export async function GET({', 'await locals.db.find(params.id)', '{ status: 404 }', 'return Response.json(course)'], '第 3 版直接使用標準的 Response.json。'],
    quiz: ['成功建立一筆資料，最適合的狀態碼是？', ['200', '204', '302', '201'], 3, '201 Created 表示已建立新資源，通常搭配 Location 標頭。'],
    test: { cases: ['建立成功應回傳 201 與新資料。', '內容不是 JSON 時回傳 400。', 'Webhook 簽章不符或重送時，不能再次處理。'], code: t`// 檔案：server.js
import { createHmac, timingSafeEqual } from 'node:crypto';
export const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('hex');
export function createWebhook(secret, handle) {
  const seen = new Set();
  return async ({ request }) => {
    const raw = await request.text();
    const given = Buffer.from(request.headers.get('x-signature') ?? '');
    const valid = Buffer.from(sign(raw, secret));
    if (given.length !== valid.length || !timingSafeEqual(given, valid)) return Response.json({ error: '簽章錯誤' }, { status: 401 });
    const event = JSON.parse(raw);
    if (!seen.has(event.id)) { await handle(event); seen.add(event.id); }
    return new Response(null, { status: 204 });
  };
}
export async function POST({ request }) {
  const body = await request.json().catch(() => null);
  if (typeof body?.title !== 'string') return Response.json({ error: '格式錯誤' }, { status: 400 });
  return Response.json({ id: 1, title: body.title }, { status: 201 });
}
// 檔案：server.test.js
import { createWebhook, POST, sign } from './server.js';
const request = (body, headers) => ({ request: new Request('http://localhost', { method: 'POST', body, headers }) });

test('建立資料', async () => {
  const response = await POST(request('{"title":"Svelte"}'));
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: 1, title: 'Svelte' });
});

test('不合法的 JSON', async () => {
  expect((await POST(request('{壞掉'))).status).toBe(400);
  expect((await POST(request('null'))).status).toBe(400);
});

test('驗證簽章並忽略重送', async () => {
  const handle = vi.fn(async () => {});
  const webhook = createWebhook('demo', handle);
  const body = '{"id":"evt_1"}';
  const signed = { 'x-signature': sign(body, 'demo') };
  expect((await webhook(request(body, { 'x-signature': 'wrong' }))).status).toBe(401);
  await webhook(request(body, signed));
  await webhook(request(body, signed));
  expect(handle).toHaveBeenCalledTimes(1);
});`, debug: '以 curl -i 查看完整的狀態碼與標頭，能排除前端程式的影響。\n\n其他網站呼叫 API 出現 CORS 錯誤時，先確認是否真的需要開放；需要時只允許特定來源，不要直接使用 *。', quiz: ['比較 webhook 簽章時使用 timingSafeEqual，主要原因是什麼？', ['速度最快', '可以自動解密', '避免由比較時間推測正確內容', '支援 JSON'], 2, '一般比較會在第一個不同處停止，時間差可能洩漏資訊。'] }
  },
  'kit-auth': {
    why: '驗證是確認「你是誰」，授權則是判斷「你能不能做這件事」，兩者必須分開檢查。登入成功後，伺服器建立 session，瀏覽器只保存隨機的 session 編號；每次請求時，hooks.server.js 的 handle 讀取 cookie、查出使用者並放入 event.locals，之後的 load、actions 與 API 都能使用。\n\n只在 +layout.server.js 檢查登入並不可靠，因為各層 load 會同時執行，換頁時版面也可能不重新執行。集中保護應放在 handle，並以 event.route.id 判斷；直接比對網址文字，可能被編碼後的路徑繞過。每次讀寫資料仍要檢查擁有者，否則使用者只要更改網址的編號，就能看到別人的內容。\n\n密碼必須以 scrypt 或 Argon2 雜湊，不能保存原文。登入失敗只顯示「帳號或密碼錯誤」，並限制嘗試次數。實際專案可使用 sv create 提供的 Better Auth，不必從頭設計。',
    code: c`// 檔案：src/lib/server/auth.js
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const hash = (password, salt) => scryptSync(password, salt, 32);
const createUser = (id, password) => { const salt = randomBytes(16); return { id, salt, hash: hash(password, salt) }; };
const users = new Map([createUser('amy', 'amy-pass'), createUser('ben', 'ben-pass')].map(u => [u.id, u]));
const sessions = new Map();                                 // 正式環境請存入資料庫
export const notes = [{ id: 1, owner: 'amy', text: '小美的筆記' }, { id: 2, owner: 'ben', text: '小班的筆記' }];

export function login(id, password) {
  const user = users.get(id);
  const actual = hash(password, user?.salt ?? 'dummy');      // 帳號不存在也花相同時間
  if (!user || !timingSafeEqual(actual, user.hash)) return null;
  const session = randomUUID();
  sessions.set(session, id);
  return session;
}
export const findUser = session => (sessions.has(session) ? { id: sessions.get(session) } : null);
export const logout = session => sessions.delete(session);
// 檔案：src/hooks.server.js
import { redirect } from '@sveltejs/kit';
import { findUser } from './lib/server/auth.js';

export async function handle({ event, resolve }) {
  event.locals.user = findUser(event.cookies.get('session'));
  if (event.route.id?.startsWith('/(private)') && !event.locals.user) redirect(303, '/login');
  return resolve(event);
}
// 檔案：src/routes/login/+page.server.js
import { fail, redirect } from '@sveltejs/kit';
import { login } from '../../lib/server/auth.js';

export const actions = {
  default: async ({ request, cookies }) => {
    const form = await request.formData();
    const session = login(String(form.get('id')), String(form.get('password')));
    if (!session) return fail(400, { error: '帳號或密碼錯誤' });
    cookies.set('session', session, { maxAge: 60 * 60 * 24 });   // 預設 httpOnly、secure、sameSite=lax
    redirect(303, '/notes/1');
  }
};
<!-- 檔案：src/routes/login/+page.svelte -->
<script>let { form } = $props();</script>
<h1>登入</h1>
<form method="POST">
  <label>帳號 <input name="id" /></label>
  <label>密碼 <input name="password" type="password" /></label>
  <button>登入</button>
</form>
{#if form?.error}<p role="alert">{form.error}</p>{/if}
// 檔案：src/routes/(private)/notes/[id]/+page.server.js
import { error, redirect } from '@sveltejs/kit';
import { logout, notes } from '../../../../lib/server/auth.js';

export function load({ params, locals }) {
  // 查詢條件包含擁有者；別人的筆記同樣回傳 404，不透露是否存在
  const note = notes.find(n => n.id === Number(params.id) && n.owner === locals.user.id);
  if (!note) error(404, '找不到筆記');
  return { user: locals.user.id, text: note.text };
}
export const actions = {
  default: ({ cookies }) => {
    logout(cookies.get('session'));
    cookies.delete('session');
    redirect(303, '/login');
  }
};
<!-- 檔案：src/routes/(private)/notes/[id]/+page.svelte -->
<script>let { data } = $props();</script>
<p>{data.user}：{data.text}</p>
<form method="POST"><button>登出</button></form>`,
    out: '▶ 開啟 /notes/1\n登入\n帳號 密碼 登入\n▶ 在「帳號」輸入「amy」\n登入\n帳號 密碼 登入\n▶ 在「密碼」輸入「wrong」\n登入\n帳號 密碼 登入\n▶ 按「登入」\n登入\n帳號 密碼 登入\n帳號或密碼錯誤\n▶ 在「帳號」輸入「amy」\n登入\n帳號 密碼 登入\n帳號或密碼錯誤\n▶ 在「密碼」輸入「amy-pass」\n登入\n帳號 密碼 登入\n帳號或密碼錯誤\n▶ 按「登入」\namy：小美的筆記\n登出\n▶ 開啟 /notes/2\n404\n找不到筆記\n▶ 開啟 /notes/1\namy：小美的筆記\n登出\n▶ 按「登出」\n登入\n帳號 密碼 登入\n▶ 開啟 /notes/1\n登入\n帳號 密碼 登入',
    walk: ['未登入時由 handle 導向登入頁，load 不會執行。', '帳號或密碼錯誤使用相同訊息，不透露帳號是否存在。', '小美開啟編號 2，得到 404 而不是別人的內容。', '登出同時刪除伺服器的 session 與瀏覽器的 cookie。'],
    traps: [['只以 {#if data.user} 隱藏內容', '資料仍然送到瀏覽器。必須在伺服器停止，不回傳資料。'], ['刪除時只以筆記編號查詢', '任何登入者都能刪除別人的資料。條件一定要加入 owner。']],
    task: ['完成 load：locals.user 不存在時以 303 導向 /login；以 params.id 與 locals.user.id 呼叫 locals.db.findNote，找不到時拋出 404，否則回傳 { note }。', c`import { error, redirect } from '@sveltejs/kit';

export async function load({ params, locals }) {
  if (!locals.user) redirect(303, '/login');
  const note = await locals.db.findNote(params.id, locals.user.id);
  if (!note) error(404, '找不到筆記');
  return { note };
}`, ["redirect(303, '/login')", 'findNote(params.id, locals.user.id)', "error(404, '找不到筆記')", 'return { note }'], 'redirect 與 error 會停止函式，不需要另外 return。'],
    quiz: ['使用者把網址的 /notes/1 改成 /notes/2，應如何防止看到別人的筆記？', ['使用很長的網址', '查詢時同時限制擁有者', '隱藏網址列', '把編號加密後顯示'], 1, '授權要在每次讀取資料時檢查，不能依賴網址難以猜測。'],
    test: { cases: ['擁有者可以讀取自己的筆記。', '沒有登入時應導向登入頁。', '別人的資料與不存在的資料，必須得到相同結果。'], code: t`// 檔案：page.server.js
import { error, redirect } from '@sveltejs/kit';
export async function load({ params, locals }) {
  if (!locals.user) redirect(303, '/login');
  const note = locals.notes.find(n => n.id === Number(params.id) && n.owner === locals.user.id);
  if (!note) error(404, '找不到筆記');
  return { text: note.text };
}
// 檔案：page.test.js
import { load } from './page.server.js';
const notes = [{ id: 1, owner: 'amy', text: 'A' }, { id: 2, owner: 'ben', text: 'B' }];
const open = (id, user) => load({ params: { id }, locals: { notes, user } }).catch(thrown => thrown);

test('讀取自己的筆記', async () => {
  expect(await open('1', { id: 'amy' })).toEqual({ text: 'A' });
});

test('尚未登入', async () => {
  expect(await open('1', null)).toMatchObject({ status: 303, location: '/login' });
});

test('不透露別人的資料是否存在', async () => {
  const [other, missing] = [await open('2', { id: 'amy' }), await open('99', { id: 'amy' })];
  expect(other.status).toBe(404);
  expect(other.body).toEqual(missing.body);
});`, debug: '一直回到登入頁時，在開發工具檢查 cookie 是否真的設定；正式環境若沒有 HTTPS，secure cookie 不會送出。\n\n寫授權測試時，至少準備兩位使用者，並嘗試以甲的身分讀寫乙的資料。', quiz: ['為什麼不應只在 +layout.server.js 檢查登入？', ['load 會同時執行，而且換頁時版面可能不重新執行', '版面不能使用 cookie', '會讓 CSS 失效', '版面只在瀏覽器執行'], 0, '應在 handle 集中保護，並在每個資料操作中檢查權限。'] }
  },
  'kit-database': {
    why: '資料庫程式只能在伺服器執行。放在名稱含有 server 的檔案或 server 資料夾，例如 src/lib/server/db.js，SvelteKit 會阻止瀏覽器程式匯入，避免密碼外洩。第 3 版以 #lib 取代 $lib：先在 package.json 的 imports 設定 "#lib/*": "./src/lib/*"，再寫 import { db } from "#lib/server/db.js"，副檔名不能省略。\n\nSQL 一律以參數傳入資料，不能用字串拼接，否則使用者輸入可能變成指令。資料的規則盡量由資料庫保證，例如 NOT NULL、UNIQUE 與 CHECK，這樣即使多個請求同時抵達也不會寫入錯誤資料。\n\n資料表的改變以 migration 記錄：每個步驟有固定順序，只執行一次，並與程式碼一起版本控制；已經上線的步驟不要修改，而是新增下一步。需要同時成功或同時失敗的操作放在交易（transaction）中，例如扣名額與建立報名。範例使用 Node 內建的 SQLite，概念同樣適用 PostgreSQL、Drizzle 與 Prisma。',
    code: c`// 檔案：src/lib/server/db.js
import { DatabaseSync } from 'node:sqlite';

// 只能在最後新增，已執行過的步驟不可修改
const migrations = [
  ´CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL UNIQUE, seats INTEGER NOT NULL CHECK (seats >= 0)) STRICT´,
  ´CREATE TABLE enrollments (course_id INTEGER NOT NULL REFERENCES courses(id), student TEXT NOT NULL, PRIMARY KEY (course_id, student)) STRICT´
];

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  for (let i = version; i < migrations.length; i++) {
    transaction(db, () => { db.exec(migrations[i]); db.exec(´PRAGMA user_version = §{i + 1}´); });
  }
  return db;
}
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}

const db = openDatabase(':memory:');                       // 正式環境使用檔案或資料庫服務
db.prepare('INSERT INTO courses (title, seats) VALUES (?, ?)').run('Svelte', 1);

export const listCourses = () => db.prepare(´SELECT c.id, c.title, c.seats, count(e.student) AS enrolled
  FROM courses c LEFT JOIN enrollments e ON e.course_id = c.id GROUP BY c.id ORDER BY c.id´).all();

export function enroll(courseId, student) {
  try {
    transaction(db, () => {
      db.prepare('INSERT INTO enrollments (course_id, student) VALUES (?, ?)').run(courseId, student);
      db.prepare('UPDATE courses SET seats = seats - 1 WHERE id = ?').run(courseId);   // 小於 0 時由 CHECK 拒絕
    });
    return null;
  } catch (error) {
    if (/UNIQUE/.test(error.message)) return '已經報名過了';
    if (/CHECK/.test(error.message)) return '名額已滿';
    throw error;
  }
}
// 檔案：src/routes/+page.server.js
import { fail } from '@sveltejs/kit';
import { enroll, listCourses } from '../lib/server/db.js';

export const load = () => ({ courses: listCourses().map(row => ({ ...row })) });
export const actions = {
  default: async ({ request }) => {
    const form = await request.formData();
    const problem = enroll(Number(form.get('course')), String(form.get('student')));
    return problem ? fail(409, { problem }) : {};
  }
};
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data, form } = $props();
</script>

{#each data.courses as course (course.id)}
  <p>{course.title}：剩 {course.seats} 位，已報名 {course.enrolled} 人</p>
  <form method="POST" {@attach enhance()}>
    <input type="hidden" name="course" value={course.id} />
    <label>學生 <input name="student" /></label><button>報名</button>
  </form>
{/each}
{#if form?.problem}<p role="alert">{form.problem}</p>{/if}`,
    out: "▶ 開啟 /\nSvelte：剩 1 位，已報名 0 人\n學生 報名\n▶ 在「學生」輸入「x'); DROP TABLE courses;--」\nSvelte：剩 1 位，已報名 0 人\n學生 報名\n▶ 按「報名」\nSvelte：剩 0 位，已報名 1 人\n學生 報名\n▶ 在「學生」輸入「小明」\nSvelte：剩 0 位，已報名 1 人\n學生 報名\n▶ 按「報名」\nSvelte：剩 0 位，已報名 1 人\n學生 報名\n名額已滿",
    walk: ['含有 SQL 的名字只被當成文字保存，資料表沒有被刪除。', '名額不足時 CHECK 拒絕，剛新增的報名也一併還原。', 'user_version 記錄已完成的步驟，重新啟動不會重複執行。', '資料庫錯誤轉成使用者看得懂的訊息，其他錯誤則繼續拋出。'],
    traps: [['先查詢剩餘名額，再另外更新', '兩個請求可能同時通過檢查。把條件交給資料庫，並放在同一個交易。'], ['修改已上線的 migration', '其他環境不會重新執行。新增一個步驟來修正。']],
    task: ['寫出 findCourse(db, id)：以參數化 SQL 從 courses 查詢 id、title，找不到時回傳 null。', c`export function findCourse(db, id) {
  const row = db.prepare('SELECT id, title FROM courses WHERE id = ?').get(id);
  return row ?? null;
}`, ['db.prepare(', 'WHERE id = ?', '.get(id)', '?? null'], '? 代表參數，不要用樣板字串把 id 放進 SQL。'],
    quiz: ['報名包含「新增紀錄」與「扣除名額」，為什麼要放在同一個交易？', ['讓 SQL 較短', '兩者必須一起成功或一起還原', '可以省略索引', '自動產生畫面'], 1, '只完成其中一項，就會出現名額與名單不一致的資料。'],
    test: { cases: ['Migration 重複執行時不能改變結果。', '名額剛好用完時仍應成功。', '超過名額時，所有修改都要還原。'], code: u`import { DatabaseSync } from 'node:sqlite';
function transaction(db, work) {
  db.exec('BEGIN');
  try { work(); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
}
function migrate(db, steps) {
  const { user_version: version } = db.prepare('PRAGMA user_version').get();
  steps.slice(version).forEach((sql, i) => { db.exec(sql); db.exec('PRAGMA user_version = ' + (version + i + 1)); });
  return steps.length - version;
}
const steps = ['CREATE TABLE courses (id INTEGER PRIMARY KEY, seats INTEGER CHECK (seats >= 0))', 'CREATE TABLE students (name TEXT UNIQUE)'];
function setup(seats) {
  const db = new DatabaseSync(':memory:');
  migrate(db, steps);
  db.prepare('INSERT INTO courses (seats) VALUES (?)').run(seats);
  const enroll = name => transaction(db, () => {
    db.prepare('INSERT INTO students VALUES (?)').run(name);
    db.exec('UPDATE courses SET seats = seats - 1');
  });
  const state = () => [db.prepare('SELECT seats FROM courses').get().seats, db.prepare('SELECT count(*) AS n FROM students').get().n];
  return { db, enroll, state };
}

test('只執行新的步驟', () => {
  const db = new DatabaseSync(':memory:');
  expect(migrate(db, steps.slice(0, 1))).toBe(1);
  expect(migrate(db, steps)).toBe(1);
  expect(migrate(db, steps)).toBe(0);
});

test('最後一個名額', () => {
  const { enroll, state } = setup(1);
  enroll('小美');
  expect(state()).toEqual([0, 1]);
});

test('額滿時完整還原', () => {
  const { enroll, state } = setup(0);
  expect(() => enroll('小明')).toThrow(/CHECK/);
  expect(state()).toEqual([0, 0]);
});`, debug: '出現 Cannot import … into code that runs in the browser，沿著訊息列出的匯入路徑，找出把伺服器模組帶進元件的檔案。\n\n查詢變慢時，以 EXPLAIN QUERY PLAN 查看是否掃描整張表，並為常用的條件欄位建立索引。', quiz: ['檔案 src/lib/server/db.js 為什麼不能在 +page.svelte 匯入？', ['檔名太長', 'SvelteKit 防止伺服器程式與密鑰送到瀏覽器', '必須使用 TypeScript', '資料庫不支援 import'], 1, 'server 資料夾中的模組只能由伺服器程式使用。'] }
  },
  'cookies-sessions': {
    why: 'HTTP 請求彼此獨立，cookie 讓瀏覽器在每次請求帶上一小段資料。SvelteKit 的 cookies.set 預設加上 httpOnly（JavaScript 無法讀取）、secure（只以 HTTPS 傳送）、sameSite=lax（降低跨站請求風險），第 3 版也預設 path 為 "/"。除非有明確理由，不要關閉這些設定；讓瀏覽器讀取的外觀設定，才適合使用 httpOnly: false。\n\ncookie 由使用者保管，內容可以被修改，因此不能直接存放 role=admin。做法有二：只存隨機編號，資料留在伺服器；或存放資料並附上簽章，但這種方式較難立即撤銷。資料庫中最好只保存編號的雜湊，即使外洩也無法直接冒用。\n\n完整的生命週期包括：登入時建立新的編號、設定到期時間、活躍時延長、登出時刪除伺服器紀錄，以及修改密碼後撤銷其他裝置。刪除 cookie 時，path 必須與設定時相同。',
    code: c`// 檔案：src/lib/server/sessions.js
import { createHash, randomBytes } from 'node:crypto';

const DAY = 86_400_000;
const hash = token => createHash('sha256').update(token).digest('hex');

export function createSessions(now = Date.now) {
  const rows = new Map();                                  // key 是雜湊，不保存原始編號
  return {
    create(user) {
      const token = randomBytes(32).toString('base64url');
      rows.set(hash(token), { user, expires: now() + 7 * DAY });
      return token;
    },
    read(token) {
      const key = token && hash(token);
      const row = rows.get(key);
      if (!row) return null;
      if (row.expires <= now()) { rows.delete(key); return null; }
      if (row.expires - now() < 3 * DAY) row.expires = now() + 7 * DAY;   // 仍在使用時延長
      return row.user;
    },
    revoke: token => rows.delete(hash(token)),
    revokeAll(user) { for (const [key, row] of rows) if (row.user === user) rows.delete(key); }
  };
}
export const sessions = createSessions();
// 檔案：src/routes/+page.server.js
import { sessions } from '../lib/server/sessions.js';

export const load = ({ cookies }) => ({
  user: sessions.read(cookies.get('session')),
  theme: cookies.get('theme') === 'dark' ? 'dark' : 'light'
});
export const actions = {
  login: ({ cookies }) => {
    const old = cookies.get('session');
    if (old) sessions.revoke(old);                          // 登入後一定換成新的編號
    cookies.set('session', sessions.create('小美'), { maxAge: 7 * 86_400 });
  },
  logout: ({ cookies }) => { sessions.revoke(cookies.get('session') ?? ''); cookies.delete('session'); },
  theme: ({ cookies }) => { cookies.set('theme', 'dark', { httpOnly: false, maxAge: 365 * 86_400 }); }
};
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { data } = $props();
  let visible = $state('');
</script>

<p>{data.user ?? '訪客'}／{data.theme}</p>
{#each [['login', '登入'], ['logout', '登出'], ['theme', '深色']] as [name, label] (name)}
  <form method="POST" action="?/{name}" {@attach enhance()}><button>{label}</button></form>
{/each}
<button onclick={() => (visible = document.cookie || '沒有')}>讀取 cookie</button>
<p>{visible}</p>`,
    out: '▶ 開啟 /\n訪客／light\n登入\n登出\n深色\n讀取 cookie\n▶ 按「登入」\n小美／light\n登入\n登出\n深色\n讀取 cookie\n▶ 按「讀取 cookie」\n小美／light\n登入\n登出\n深色\n讀取 cookie\n沒有\n▶ 按「深色」\n小美／dark\n登入\n登出\n深色\n讀取 cookie\n沒有\n▶ 按「讀取 cookie」\n小美／dark\n登入\n登出\n深色\n讀取 cookie\ntheme=dark\n▶ 按「登出」\n訪客／dark\n登入\n登出\n深色\n讀取 cookie\ntheme=dark\n▶ 開啟 /\n訪客／dark\n登入\n登出\n深色\n讀取 cookie',
    walk: ['已登入時 document.cookie 仍看不到 session，因為它是 httpOnly。', 'theme 刻意設為可讀取，而且讀取時只接受固定的值。', '登出刪除伺服器紀錄，複製出去的舊編號也會失效。', '外觀儲存在 cookie，因此重新開啟時，伺服器直接輸出正確主題。'],
    traps: [['在 cookie 存放 { role: "admin" } 並直接相信', '使用者可以修改。只存編號，權限由伺服器查詢。'], ['cookies.delete 之後仍然登入', '設定時使用了自訂 path。刪除時傳入相同的 path。']],
    task: ['完成 logout action：刪除 locals.sessions 中目前的 session（以 cookies.get("session") 取得），刪除 cookie，並以 303 導向 "/"。', c`import { redirect } from '@sveltejs/kit';

export const actions = {
  logout: async ({ cookies, locals }) => {
    const token = cookies.get('session');
    if (token) await locals.sessions.revoke(token);
    cookies.delete('session');
    redirect(303, '/');
  }
};`, ["cookies.get('session')", 'locals.sessions.revoke(token)', "cookies.delete('session')", "redirect(303, '/')"], '只刪除 cookie，伺服器上的 session 仍可被使用。'],
    quiz: ['httpOnly 的 cookie 能避免什麼情況？', ['使用者清除 cookie', '伺服器讀取 cookie', '網頁中的 JavaScript 讀取 session 編號', 'cookie 過期'], 2, '即使網頁被插入惡意程式，也無法直接讀走編號。'],
    test: { cases: ['建立後可讀取，撤銷後立即失效。', '到期的那一刻就不能使用。', '活躍時延長期限，而且撤銷只影響該使用者。'], code: u`function createSessions(now) {
  const rows = new Map();
  let id = 0;
  return {
    create(user) { const token = 't' + ++id; rows.set(token, { user, expires: now() + 100 }); return token; },
    read(token) {
      const row = rows.get(token);
      if (!row || row.expires <= now()) { rows.delete(token); return null; }
      if (row.expires - now() < 50) row.expires = now() + 100;
      return row.user;
    },
    revokeAll(user) { for (const [token, row] of rows) if (row.user === user) rows.delete(token); }
  };
}
function setup() { const clock = { time: 0 }; return { clock, sessions: createSessions(() => clock.time) }; }

test('撤銷指定使用者', () => {
  const { sessions } = setup();
  const [phone, laptop, other] = ['amy', 'amy', 'ben'].map(sessions.create);
  sessions.revokeAll('amy');
  expect([phone, laptop, other].map(sessions.read)).toEqual([null, null, 'ben']);
});

test('到期的邊界', () => {
  const { clock, sessions } = setup();
  const token = sessions.create('amy');
  clock.time = 100;
  expect(sessions.read(token)).toBeNull();
});

test('使用中會延長', () => {
  const { clock, sessions } = setup();
  const token = sessions.create('amy');
  clock.time = 99;
  expect(sessions.read(token)).toBe('amy');
  clock.time = 150;
  expect(sessions.read(token)).toBe('amy');
  expect(sessions.read('fake')).toBeNull();
});`, debug: '在開發工具的 Application → Cookies 檢查 Secure、HttpOnly、SameSite 與到期時間是否符合預期。\n\n把時間當成參數傳入（now），就能測試到期行為，不需要真的等待七天。', quiz: ['為什麼登入成功後要產生新的 session 編號？', ['讓網址變短', '避免攻擊者事先設定已知的編號', '節省記憶體', 'cookie 必須每次改名'], 1, '更換編號可防止 session 固定攻擊。'] }
  },
  streaming: {
    why: '一個頁面常同時包含快速與緩慢的資料。若全部等待，最慢的查詢會拖住整頁；串流則讓伺服器先送出已完成的內容，較慢的部分完成後，再經由同一個連線補上。使用者能立即看到標題與主要資料，並知道其他內容仍在載入。\n\n在 +page.server.js 的 load 中，await 的值會在送出前完成；直接回傳尚未完成的 Promise，則會串流。頁面以 {#await data.reviews} 顯示等待、完成與失敗三種狀態。先開始慢的工作，再 await 快的資料，兩者才會同時進行。\n\n有三項限制。開始送出後就不能更改狀態碼、標頭或轉址，因此權限與 404 判斷必須先 await。Promise 若在渲染前就失敗而沒有處理，可能造成伺服器錯誤，所以要加上 .catch(() => {}) 標記已處理。主要內容應先完成，因為沒有 JavaScript 時不會顯示串流的部分。',
    code: c`// 檔案：src/lib/server/api.js
const after = (ms, value) => new Promise((resolve, reject) => {
  setTimeout(() => (value instanceof Error ? reject(value) : resolve(value)), ms);
});
export const findCourse = id => after(20, id === '1' ? { title: 'Svelte' } : null);
export const findReviews = () => after(700, ['清楚易懂', '範例實用']);
export const findRelated = () => after(10, new Error('推薦服務故障'));
// 檔案：src/routes/courses/[id]/+page.server.js
import { error } from '@sveltejs/kit';
import { findCourse, findRelated, findReviews } from '../../../lib/server/api.js';

export async function load({ params }) {
  // 先開始，不等待
  const reviews = findReviews(params.id);
  const related = findRelated(params.id);
  related.catch(() => {});                                 // 可能在渲染前失敗，先標記為已處理

  // 決定狀態碼的資料必須等待
  const course = await findCourse(params.id);
  if (!course) error(404, '找不到課程');

  return { course, reviews, related };
}
<!-- 檔案：src/routes/courses/[id]/+page.svelte -->
<script>
  let { data } = $props();
</script>

<h1>{data.course.title}</h1>
<h2>評論</h2>
{#await data.reviews}
  <p>評論載入中…</p>
{:then reviews}
  <ul>{#each reviews as review (review)}<li>{review}</li>{/each}</ul>
{:catch}
  <p role="alert">暫時無法顯示評論</p>
{/await}
<h2>推薦</h2>
{#await data.related}<p>推薦載入中…</p>{:then items}<p>{items.length} 門</p>{:catch}<p>暫時沒有推薦</p>{/await}`,
    out: '▶ 開啟 /courses/1\nSvelte\n評論\n評論載入中…\n推薦\n暫時沒有推薦\n▶ 等待 1 秒\nSvelte\n評論\n清楚易懂\n範例實用\n推薦\n暫時沒有推薦\n▶ 開啟 /courses/9\n404\n找不到課程',
    walk: ['標題立即顯示，不必等待 0.7 秒的評論。', '推薦服務失敗，只影響該區塊，其他內容正常。', '課程先 await，因此不存在時能正確回傳 404。', '慢的請求在 await 課程之前就開始，沒有依序累加時間。'],
    traps: [['所有內容仍然一起出現', '在 load 中 await 了慢的資料，或代理伺服器緩衝了回應。直接回傳 Promise，並檢查平台是否支援串流。'], ['伺服器因 unhandled rejection 停止', '串流的 Promise 在渲染前失敗。加上 promise.catch(() => {})，錯誤仍會由 {:catch} 顯示。']],
    task: ['完成 load：先開始 locals.db.comments(params.id) 但不等待；await locals.db.post(params.id)，不存在時拋出 404；回傳 { post, comments }，並先標記 comments 的錯誤已處理。', c`import { error } from '@sveltejs/kit';

export async function load({ params, locals }) {
  const comments = locals.db.comments(params.id);
  comments.catch(() => {});
  const post = await locals.db.post(params.id);
  if (!post) error(404, '找不到文章');
  return { post, comments };
}`, ['const comments = locals.db.comments(params.id)', 'comments.catch(() => {})', 'await locals.db.post(params.id)', 'return { post, comments }'], '回傳的 comments 前面不要加 await。'],
    quiz: ['為什麼判斷 404 的資料不能使用串流？', ['開始送出內容後，就不能再改變狀態碼', '404 頁面不能使用元件', '串流只支援文字', '會洩漏密碼'], 0, '狀態碼在回應的最前面，必須在送出內容前決定。'],
    test: { cases: ['快速資料應先完成，慢速資料仍是 Promise。', '兩項工作必須同時開始。', '次要資料失敗時，主要內容仍要可用。'], code: t`// 檔案：page.server.js
import { error } from '@sveltejs/kit';
export async function load({ params, locals: { db } }) {
  const comments = db.comments(params.id);
  comments.catch(() => {});
  const post = await db.post(params.id);
  if (!post) error(404, '找不到文章');
  return { post, comments };
}
// 檔案：page.test.js
import { load } from './page.server.js';
const run = db => load({ params: { id: '1' }, locals: { db } });

test('不等待慢速資料', async () => {
  let finish;
  const data = await run({ post: async () => ({ title: 'A' }), comments: () => new Promise(resolve => { finish = resolve; }) });
  expect(data.post.title).toBe('A');
  finish(['好文']);
  expect(await data.comments).toEqual(['好文']);
});

test('先開始慢速工作', async () => {
  const order = [];
  await run({ post: async () => { order.push('post'); return {}; }, comments: async () => { order.push('comments'); } });
  expect(order).toEqual(['comments', 'post']);
});

test('次要資料失敗', async () => {
  const data = await run({ post: async () => ({ title: 'A' }), comments: async () => { throw new Error('逾時'); } });
  expect(data.post.title).toBe('A');
  await expect(data.comments).rejects.toThrow('逾時');
});`, debug: '以 curl -N 網址觀察回應，能看到內容分批抵達；若一次全部出現，表示中間有緩衝。vite preview 也會緩衝，請以 adapter-node 建置後執行 node build 確認。\n\n版面跳動時，為載入中的區塊保留接近實際內容的高度。', quiz: ['{#await promise} 的 {:catch} 區塊有什麼用途？', ['取消請求', '自動重試', '顯示失敗時的內容，不影響頁面其他部分', '把錯誤轉成 200'], 2, '次要資料失敗時，只有該區塊顯示替代訊息。'] }
  },
  hooks: {
    why: 'hooks 是整個應用程式共用的處理點。src/hooks.server.js 的 handle 包住每一個伺服器請求，可以在 resolve(event) 之前準備資料（例如登入者、請求編號），並在之後修改回應（例如安全標頭、語言屬性）。多個功能以 sequence 組合，執行順序是「由外而內進入，再由內而外離開」。\n\nhandleError 在第 3 版會收到所有錯誤，並以 kind 區分來源：app 是自己以 error() 產生的，framework 是 404 等框架錯誤，unknown 才是真正未預期的例外。記錄 unknown，並回傳錯誤編號給使用者，但不要回傳原始訊息。\n\nhandleFetch 可以修改伺服器 load 中 fetch 的請求；reroute 能在比對路由前轉換網址；init 則在伺服器啟動時執行一次，適合連線資料庫。每個請求都會經過 handle，因此不要加入緩慢的工作。預先產生的靜態頁面不會經過 handle，不能依賴它保護內容。',
    code: c`// 檔案：src/hooks.server.js
import { sequence } from '@sveltejs/kit/hooks';

async function requestId({ event, resolve }) {
  event.locals.requestId = event.request.headers.get('x-request-id')?.match(/^[\w-]{1,36}$/)?.[0] ?? 'req-1';
  const response = await resolve(event);
  response.headers.set('x-request-id', event.locals.requestId);
  return response;
}
async function language({ event, resolve }) {
  const lang = event.request.headers.get('accept-language')?.startsWith('en') ? 'en' : 'zh-Hant';
  return resolve(event, { transformPageChunk: ({ html }) => html.replace('<html lang="zh-Hant">', ´<html lang="§{lang}">´) });
}
async function security({ event, resolve }) {
  const response = await resolve(event);
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  return response;
}
export const handle = sequence(requestId, language, security);

export function handleError({ kind, error, event }) {
  if (kind !== 'unknown') return error;                         // 可以安全顯示
  const errorId = event.locals.requestId;
  console.error(JSON.stringify({ errorId, route: event.route.id, message: error.message }));
  return { message: '系統忙碌中', errorId };                     // 不回傳原始訊息
}
<!-- 檔案：src/routes/+error.svelte -->
<script>let { error } = $props();</script>
<h1>{error.status} {error.message}</h1>
{#if error.errorId}<p>錯誤編號 {error.errorId}</p>{/if}
// 檔案：src/routes/broken/+page.server.js
export const load = () => { throw new Error('SELECT * FROM secret 失敗'); };
<!-- 檔案：src/routes/broken/+page.svelte -->
<p>不會顯示</p>
<!-- 檔案：src/routes/+page.svelte -->
<script>
  let text = $state('');
  async function check(headers) {
    const response = await fetch('/', { headers });
    const html = await response.text();
    text = [response.headers.get('x-request-id'), response.headers.get('x-content-type-options'), html.match(/<html lang="(.*?)"/)[1]].join('｜');
  }
</script>

<button onclick={() => check({ 'x-request-id': 'abc-9', 'accept-language': 'en-US' })}>英文請求</button>
<button onclick={() => check({ 'x-request-id': '<script>', 'accept-language': 'zh-TW' })}>可疑編號</button>
<a href="/broken">故障頁</a>
<p>{text}</p>`,
    out: '▶ 開啟 /\n英文請求 可疑編號 故障頁\n▶ 按「英文請求」\n英文請求 可疑編號 故障頁\nabc-9｜nosniff｜en\n▶ 按「可疑編號」\n英文請求 可疑編號 故障頁\nreq-1｜nosniff｜zh-Hant\n▶ 按「故障頁」\n500 系統忙碌中\n錯誤編號 req-1\n▶ 開啟 /missing\n404 Not Found',
    walk: ['三個功能分開撰寫，再以 sequence 依序組合。', '外部傳入的編號先檢查格式，可疑內容改用自己的編號（實際應用使用 randomUUID）。', 'SQL 內容只記錄在伺服器，使用者看到編號與一般訊息。', '404 的 kind 是 framework，因此保留原訊息，也不記錄成故障。'],
    traps: [['handle 忘記回傳 response，網站沒有內容', '每個分支都要回傳 resolve(event) 的結果或自己的 Response。'], ['在 handleError 中拋出錯誤', '它必須永遠成功。外部紀錄服務的失敗要自行攔截。']],
    task: ['寫出 handle：以 performance.now() 計算處理時間，並在回應設定 server-timing 標頭為「app;dur=」加上取整數的毫秒數，最後回傳 response。', c`export async function handle({ event, resolve }) {
  const start = performance.now();
  const response = await resolve(event);
  response.headers.set('server-timing', ´app;dur=§{Math.round(performance.now() - start)}´);
  return response;
}`, ['await resolve(event)', 'performance.now()', "response.headers.set('server-timing'", 'Math.round(', 'return response'], '先取得 response，才能加上標頭。'],
    quiz: ['handleError 收到 kind 為 "unknown" 的錯誤，應該怎麼做？', ['直接把 error.message 顯示給使用者', '忽略它', '重新啟動瀏覽器', '記錄細節，只回傳一般訊息與錯誤編號'], 3, '未預期的錯誤可能包含密碼或 SQL，不能直接顯示。'],
    test: { cases: ['應依序進入，並以相反順序離開。', '不合法的請求編號要被取代。', '未預期的錯誤不能洩漏原始內容。'], code: t`// 檔案：hooks.server.js
export async function handle({ event, resolve }) {
  const given = event.request.headers.get('x-request-id') ?? '';
  event.locals.requestId = /^[\w-]{1,36}$/.test(given) ? given : crypto.randomUUID();
  const response = await resolve(event);
  response.headers.set('x-request-id', event.locals.requestId);
  return response;
}
export function handleError({ kind, error, event }) {
  if (kind !== 'unknown') return error;
  return { message: '系統忙碌中', errorId: event.locals.requestId };
}
// 檔案：hooks.test.js
import { handle, handleError } from './hooks.server.js';
const event = headers => ({ request: new Request('http://localhost', { headers }), locals: {} });

test('頁面可以使用編號，回應也會附上', async () => {
  let inside;
  const response = await handle({ event: event({ 'x-request-id': 'abc' }), resolve: async e => { inside = e.locals.requestId; return new Response('ok'); } });
  expect(inside).toBe('abc');
  expect(response.headers.get('x-request-id')).toBe('abc');
});

test('取代不合法的編號', async () => {
  const response = await handle({ event: event({ 'x-request-id': '<b>' }), resolve: async () => new Response() });
  expect(response.headers.get('x-request-id')).toMatch(/^[\da-f-]{36}$/);
});

test('隱藏內部錯誤', () => {
  const at = { locals: { requestId: 'r1' } };
  expect(handleError({ kind: 'unknown', error: new Error('密碼 123'), event: at })).toEqual({ message: '系統忙碌中', errorId: 'r1' });
  expect(handleError({ kind: 'framework', error: { status: 404, message: 'Not Found' }, event: at })).toMatchObject({ status: 404 });
});`, debug: '修改 hooks 後沒有效果時，確認檔案位在 src 之下，而不是 src/routes。\n\n無法修改某些回應的標頭（例如直接轉送 fetch 的結果）時，先以 new Response(response.body, response) 建立新的回應。', quiz: ['sequence(a, b) 中，b 的 resolve 之後的程式與 a 的相比，何時執行？', ['a 先，b 後', '同時', '只執行 b', 'b 先，a 後'], 3, '像洋蔥一樣：a 進、b 進、處理、b 出、a 出。'] }
  },
  'file-upload': {
    why: '上傳檔案時，檔名、副檔名與 content-type 都由使用者提供，全部可以偽造。伺服器應限制大小，並檢查檔案開頭的位元組（magic bytes）確認真正類型；儲存時產生自己的檔名，原始名稱只用於顯示，避免 ../ 之類的路徑攻擊。\n\n小檔案可以直接使用 form action，表單必須設定 enctype="multipart/form-data"。平台通常會限制請求大小，adapter-node 預設為 512 KB，可用 BODY_SIZE_LIMIT 調整。大型檔案應讓瀏覽器直接上傳到 S3 等物件儲存：伺服器檢查權限後發出短效的簽名網址，上傳完成後再確認大小與類型，不必讓檔案經過自己的伺服器。\n\n提供下載時同樣要檢查權限，並加上 X-Content-Type-Options: nosniff。使用者上傳的 HTML 或 SVG 可能包含程式，應以附件下載，或由不同網域提供。',
    code: c`// 檔案：src/lib/server/files.js
import { randomUUID } from 'node:crypto';

const MAX = 200 * 1024;
const TYPES = [
  { type: 'image/png', extension: 'png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'image/jpeg', extension: 'jpg', magic: [0xff, 0xd8, 0xff] }
];
export const files = new Map();                            // 正式環境改用物件儲存

/** 依檔案開頭判斷類型，不相信檔名與瀏覽器提供的類型。 */
export const detect = bytes => TYPES.find(({ magic }) => magic.every((byte, i) => bytes[i] === byte)) ?? null;

export async function save(file) {
  if (!(file instanceof File) || file.size === 0) return { error: '請選擇檔案' };
  if (file.size > MAX) return { error: '檔案不可超過 200 KB' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detect(bytes);
  if (!kind) return { error: '只接受 PNG 或 JPEG' };
  const key = ´§{randomUUID()}.§{kind.extension}´;            // 不使用原始檔名
  files.set(key, { bytes, type: kind.type });
  return { key };
}
// 檔案：src/routes/+page.server.js
import { fail } from '@sveltejs/kit';
import { save } from '../lib/server/files.js';

export const actions = {
  default: async ({ request }) => {
    const file = (await request.formData()).get('photo');
    const result = await save(file);
    if (result.error) return fail(400, result);
    return { key: result.key, name: file.name };            // 原名只用來顯示
  }
};
// 檔案：src/routes/files/[key]/+server.js
import { files } from '../../../lib/server/files.js';

export function GET({ params }) {
  const file = files.get(params.key);
  if (!file) return new Response('找不到檔案', { status: 404 });
  return new Response(file.bytes, { headers: { 'content-type': file.type, 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' } });
}
<!-- 檔案：src/routes/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { form } = $props();
  let result = $state('');
  async function check() {
    const response = await fetch('/files/' + form.key);
    result = response.status + ' ' + response.headers.get('content-type');
  }
</script>

<form method="POST" enctype="multipart/form-data" {@attach enhance()}>
  <label>照片 <input type="file" name="photo" accept="image/png,image/jpeg" /></label>
  <button>上傳</button>
</form>
{#if form?.error}<p role="alert">{form.error}</p>{/if}
{#if form?.key}<p>已上傳 {form.name}，編號長度 {form.key.length}</p><button onclick={check}>檢查下載</button><p>{result}</p>{/if}`,
    out: '▶ 開啟 /\n照片 上傳\n▶ 按「上傳」\n照片 上傳\n請選擇檔案\n▶ 在「照片」選擇檔案「假的.png」\n照片 上傳\n請選擇檔案\n▶ 按「上傳」\n照片 上傳\n只接受 PNG 或 JPEG\n▶ 在「照片」選擇檔案「真的.png」\n照片 上傳\n只接受 PNG 或 JPEG\n▶ 按「上傳」\n照片 上傳\n已上傳 真的.png，編號長度 40\n檢查下載\n▶ 按「檢查下載」\n照片 上傳\n已上傳 真的.png，編號長度 40\n檢查下載\n200 image/png',
    walk: ['「假的.png」內容是文字，副檔名與瀏覽器類型都無法騙過檢查。', '沒有選檔案時，仍會得到大小為 0 的 File，因此要檢查 size。', '儲存名稱是隨機 UUID，原始檔名只用於顯示。', '下載時使用伺服器判斷的類型，並加上 nosniff。'],
    traps: [['get("photo") 得到檔名文字', '表單缺少 enctype="multipart/form-data"。'], ['accept="image/*" 就認為安全', 'accept 只是檔案選擇視窗的篩選。伺服器仍要檢查內容。']],
    task: ['寫出 validate(file)：不是 File 或大小為 0 時回傳「請選擇檔案」；超過 5 MiB 時回傳「檔案太大」；否則回傳 null。', c`const MAX = 5 * 1024 * 1024;

export function validate(file) {
  if (!(file instanceof File) || file.size === 0) return '請選擇檔案';
  if (file.size > MAX) return '檔案太大';
  return null;
}`, ['5 * 1024 * 1024', 'file instanceof File', 'file.size === 0', 'file.size > MAX', 'return null'], '剛好 5 MiB 應該允許，因此使用大於。'],
    quiz: ['為什麼不直接使用使用者提供的檔名儲存？', ['檔名太短', '可能包含 ../ 或覆蓋其他檔案', '中文無法顯示', '會改變檔案內容'], 1, '以隨機編號命名可避免路徑攻擊與互相覆蓋。'],
    test: { cases: ['依內容辨識合法圖片。', '剛好達到上限可以通過，多 1 位元組則拒絕。', '偽造的類型與過短的檔案必須拒絕。'], code: u`const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
async function validate(file, max = 100) {
  if (!(file instanceof File) || file.size === 0) return '請選擇檔案';
  if (file.size > max) return '檔案太大';
  const head = new Uint8Array(await file.slice(0, PNG.length).arrayBuffer());
  return PNG.every((byte, i) => head[i] === byte) ? null : '類型不符';
}
const png = size => new File([Uint8Array.from([...PNG, ...Array(size - PNG.length).fill(0)])], '../../a.png');

test('合法圖片', async () => {
  expect(await validate(png(20))).toBeNull();
});

test('大小的邊界', async () => {
  expect(await validate(png(100))).toBeNull();
  expect(await validate(png(101))).toBe('檔案太大');
});

test('偽造與不完整的檔案', async () => {
  expect(await validate(new File(['<script>'], 'a.png', { type: 'image/png' }))).toBe('類型不符');
  expect(await validate(new File([Uint8Array.from(PNG.slice(0, 3))], 'a.png'))).toBe('類型不符');
  expect(await validate(new File([], ''))).toBe('請選擇檔案');
  expect(await validate('a.png')).toBe('請選擇檔案');
});`, debug: '上傳得到 413 時，檢查 adapter 的 BODY_SIZE_LIMIT、反向代理與平台各自的上限，三者都要足夠。\n\n使用簽名網址直接上傳失敗，常見原因是物件儲存沒有設定 CORS，或送出的 content-type 與簽名時不同。', quiz: ['大型影片最適合如何上傳？', ['轉成 base64 放進 JSON', '存入 cookie', '以短效簽名網址直接傳到物件儲存', '放在網址參數'], 2, '檔案不經過應用伺服器，可避免記憶體與請求大小限制。'] }
  },
  caching: {
    why: '快取能減少等待與伺服器負擔，但錯誤的設定可能顯示過期內容，甚至把某人的資料提供給別人。先判斷內容屬於誰：所有人相同的公開內容，可以使用 public；含有個人資料的回應一律使用 private, no-store，避免被 CDN 保存。\n\nCache-Control 的 max-age 是瀏覽器保存的秒數，s-maxage 則給 CDN 等共享快取；stale-while-revalidate 允許先提供舊資料，同時在背景更新。ETag 是內容的識別碼，瀏覽器下次帶上 If-None-Match，內容相同時伺服器只回 304，不必傳送本文。\n\nSvelteKit 會為建置產生的檔案加上內容雜湊，可長期快取。頁面資料在 load 中以 setHeaders 設定；完全不變的頁面可用 export const prerender = true 在建置時產生。伺服器記憶體快取要設定期限與容量，key 必須包含所有影響結果的條件，例如語言；修改資料後則主動使其失效。',
    code: c`// 檔案：src/lib/server/cache.js
/** 同一個 key 同時只執行一次；失敗不保存。 */
export function createCache({ ttl, max = 100, now = Date.now }) {
  const entries = new Map();
  return {
    get(key, load) {
      const hit = entries.get(key);
      if (hit && hit.expires > now()) return hit.value;
      const value = Promise.resolve().then(load);
      entries.delete(key);
      entries.set(key, { value, expires: now() + ttl });
      value.catch(() => { if (entries.get(key)?.value === value) entries.delete(key); });
      if (entries.size > max) entries.delete(entries.keys().next().value);      // 移除最舊的項目
      return value;
    },
    invalidate: prefix => { for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key); }
  };
}
// 檔案：src/lib/server/courses.js
import { createHash } from 'node:crypto';
import { createCache } from './cache.js';

let title = 'Svelte';
export let queries = 0;
const cache = createCache({ ttl: 60_000 });
export const listCourses = lang => cache.get('courses:' + lang, async () => { queries += 1; return [{ title, lang }]; });
export function rename(value) { title = value; cache.invalidate('courses:'); }
export const etag = body => ´"§{createHash('sha1').update(body).digest('base64url')}"´;
// 檔案：src/routes/api/courses/+server.js
import { etag, listCourses, rename } from '../../../lib/server/courses.js';

export async function GET({ url }) {
  const body = JSON.stringify(await listCourses(url.searchParams.get('lang') === 'en' ? 'en' : 'zh'));
  return new Response(body, { headers: {
    'content-type': 'application/json',
    'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    etag: etag(body)                                       // 相同時，SvelteKit 會自動改成 304
  } });
}
export function POST() { rename('Svelte 5'); return new Response(null, { status: 204 }); }
// 檔案：src/routes/api/me/+server.js
import { queries } from '../../../lib/server/courses.js';
export const GET = () => Response.json({ user: '小美', queries }, { headers: { 'cache-control': 'private, no-store' } });
<!-- 檔案：src/routes/+page.svelte -->
<script>
  let text = $state('');
  let tag = '';
  async function load() {
    const response = await fetch('/api/courses', { cache: 'no-store', headers: tag ? { 'if-none-match': tag } : {} });
    tag = response.headers.get('etag') ?? tag;
    text = ´§{response.status} §{(await response.text()) || '（沒有本文）'}´;
  }
  async function me() {
    const response = await fetch('/api/me');
    text = ´§{response.headers.get('cache-control')} 查詢 §{(await response.json()).queries} 次´;
  }
</script>

<button onclick={load}>讀取</button>
<button onclick={() => fetch('/api/courses', { method: 'POST' })}>改名</button>
<button onclick={me}>個人資料</button>
<p>{text}</p>`,
    out: '▶ 開啟 /\n讀取 改名 個人資料\n▶ 按「讀取」\n讀取 改名 個人資料\n200 [{"title":"Svelte","lang":"zh"}]\n▶ 按「讀取」\n讀取 改名 個人資料\n304 （沒有本文）\n▶ 按「個人資料」\n讀取 改名 個人資料\nprivate, no-store 查詢 1 次\n▶ 按「改名」\n讀取 改名 個人資料\nprivate, no-store 查詢 1 次\n▶ 等待 0.3 秒\n讀取 改名 個人資料\nprivate, no-store 查詢 1 次\n▶ 按「讀取」\n讀取 改名 個人資料\n200 [{"title":"Svelte 5","lang":"zh"}]\n▶ 按「個人資料」\n讀取 改名 個人資料\nprivate, no-store 查詢 2 次',
    walk: ['第二次內容相同，伺服器回傳 304，沒有重新傳送本文。', '讀取兩次只查詢 1 次，因為 60 秒內使用記憶體快取。', '改名後主動使快取失效，立即取得新內容。', '個人資料使用 private, no-store，不會存入共享快取。'],
    traps: [['含登入者名稱的頁面設為 public', 'CDN 會把它提供給其他人。改用 private, no-store。'], ['快取 key 沒有包含語言', '英文使用者看到中文。所有影響結果的條件都要放進 key。']],
    task: ['完成 load：以 setHeaders 設定 cache-control 為 public, max-age=60, s-maxage=300，並回傳 { courses }，資料來自 locals.db.list()。', c`export async function load({ setHeaders, locals }) {
  const courses = await locals.db.list();
  setHeaders({ 'cache-control': 'public, max-age=60, s-maxage=300' });
  return { courses };
}`, ['setHeaders({', "'cache-control': 'public, max-age=60, s-maxage=300'", 'await locals.db.list()', 'return { courses }'], '只有所有人看到相同內容的頁面，才能設為 public。'],
    quiz: ['伺服器回傳 304 代表什麼？', ['內容不存在', '伺服器發生錯誤', '頁面已永久搬移', '內容沒有改變，瀏覽器可使用已保存的版本'], 3, '瀏覽器以 If-None-Match 詢問，相同時不必再次下載。'],
    test: { cases: ['期限內重複讀取只載入一次。', '到期的那一刻應重新載入。', '失敗的結果不能被保存。'], code: u`function createCache({ ttl, now }) {
  const entries = new Map();
  return (key, load) => {
    const hit = entries.get(key);
    if (hit && hit.expires > now()) return hit.value;
    const value = Promise.resolve().then(load);
    entries.set(key, { value, expires: now() + ttl });
    value.catch(() => entries.delete(key));
    return value;
  };
}
function setup() { const clock = { time: 0 }; return { clock, cached: createCache({ ttl: 100, now: () => clock.time }) }; }

test('同時讀取只載入一次', async () => {
  const { cached } = setup();
  const load = vi.fn(async () => '資料');
  expect(await Promise.all([cached('a', load), cached('a', load)])).toEqual(['資料', '資料']);
  await cached('b', load);
  expect(load).toHaveBeenCalledTimes(2);
});

test('期限的邊界', async () => {
  const { cached, clock } = setup();
  const load = vi.fn(async () => clock.time);
  await cached('a', load);
  clock.time = 99;
  expect(await cached('a', load)).toBe(0);
  clock.time = 100;
  expect(await cached('a', load)).toBe(100);
});

test('失敗後可以重試', async () => {
  const { cached } = setup();
  await expect(cached('a', async () => { throw new Error('逾時'); })).rejects.toThrow('逾時');
  expect(await cached('a', async () => '成功')).toBe('成功');
});`, debug: '以 curl -I 查看 cache-control、etag 與 age；age 大於 0 表示內容來自共享快取。\n\n更新後仍看到舊內容時，依序檢查 service worker、瀏覽器、CDN 與伺服器快取，一次只清除一層才能找出原因。', quiz: ['s-maxage 控制的是什麼？', ['CDN 等共享快取的保存時間', '瀏覽器分頁數量', '檔案最大容量', 'session 期限'], 0, 'max-age 主要用於瀏覽器，s-maxage 只適用於共享快取。'] }
  }
};
