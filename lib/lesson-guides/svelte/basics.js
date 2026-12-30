import { code as c } from '../code.js';
import { svelteTest as t, unitTest as u } from './vitest.js';

export default {
  'modern-js': {
    why: 'Svelte 元件的 <script> 就是一般 JavaScript 模組，因此先熟悉 import／export、解構、展開與陣列方法，後面才不會把語言問題誤認為框架問題。每個檔案都有自己的範圍，只有 export 的內容能被其他檔案使用。\n\nmap、filter 與 toSorted 都回傳新的陣列；push、sort 與 splice 則直接修改原陣列。Svelte 的 $state 能追蹤直接修改，不像某些框架一定要建立新資料，但是傳給函式庫、寫入快取或共用的資料仍應避免意外被改動，所以必須清楚知道每個方法是否會修改原資料。\n\n展開（...）只複製第一層，內層物件仍然共用。讀取可能不存在的欄位使用 ?.，提供預設值使用 ??；?? 只在 null 或 undefined 時生效，不會把 0 或空字串換掉。',
    code: c`// demo.mjs，以 node demo.mjs 執行
const lessons = [
  { id: 1, title: 'Runes', minutes: 40, tags: ['核心'] },
  { id: 2, title: 'Props', minutes: 0, tags: [] },
  { id: 3, title: 'Store', minutes: 25 }
];

// 轉換、篩選、加總：都不會改變 lessons
const titles = lessons.map(({ title }) => title);
const total = lessons.reduce((sum, { minutes }) => sum + minutes, 0);
const sorted = lessons.toSorted((a, b) => a.minutes - b.minutes);
console.log(titles.join('、'), total, sorted.map(l => l.id).join(','), lessons.map(l => l.id).join(','));

// 更新一筆：複製後覆蓋欄位
const renamed = lessons.map(l => (l.id === 2 ? { ...l, title: '元件輸入' } : l));
console.log(renamed[1].title, lessons[1].title, renamed[0] === lessons[0]);

// 展開只複製第一層
const copy = { ...lessons[0] };
copy.tags.push('新增');
console.log('原資料也改變了：', lessons[0].tags.join(','));
const safe = structuredClone(lessons[0]);
safe.tags.push('只在副本');
console.log(lessons[0].tags.length, safe.tags.length);

// 缺少的資料
console.log(lessons[2].tags?.length ?? '沒有標籤', lessons[1].minutes ?? 30, lessons[1].minutes || 30);

// 依分類整理
console.log(Object.groupBy(lessons, l => (l.minutes > 0 ? '有時間' : '未定')).未定[0].title);`,
    out: 'Runes、Props、Store 65 2,3,1 1,2,3\n元件輸入 Props true\n原資料也改變了： 核心,新增\n2 3\n沒有標籤 0 30\nProps',
    walk: ['toSorted 回傳新陣列，lessons 的順序仍是 1、2、3。', '沒有修改的項目沿用同一個物件，因此 renamed[0] === lessons[0]。', 'structuredClone 會複製所有層級，但不能複製函式。', '課程長度為 0 時，?? 保留 0，|| 會誤用 30。'],
    traps: [['呼叫 sort 之後，其他地方的順序也改變', 'sort 會修改原陣列。改用 toSorted，或先以 [...list] 複製。'], ['箭頭函式加上花括號後，map 得到一堆 undefined', '使用花括號時必須寫 return；要直接回傳物件，則以圓括號包住：item => ({ id: item.id })。']],
    task: ['寫出 summarize(lessons)：回傳 { count, minutes }，minutes 是所有課程時間的總和，沒有 minutes 的課程以 0 計算。', c`export function summarize(lessons) {
  return {
    count: lessons.length,
    minutes: lessons.reduce((sum, lesson) => sum + (lesson.minutes ?? 0), 0)
  };
}`, ['lessons.length', 'lessons.reduce', 'lesson.minutes ?? 0'], 'reduce 的初始值要寫 0，空陣列才不會出錯。'],
    quiz: ['哪一個陣列方法會直接修改原陣列？', ['map', 'filter', 'sort', 'toSorted'], 2, 'sort、push 與 splice 會修改原陣列；toSorted 則回傳排序後的新陣列。'],
    test: { cases: ['正確計算數量與時間總和。', '空陣列，以及缺少或為 0 的時間。', '函式不能修改傳入的資料。'], code: u`const summarize = lessons => ({ count: lessons.length, minutes: lessons.reduce((sum, l) => sum + (l.minutes ?? 0), 0) });
const byMinutes = lessons => lessons.toSorted((a, b) => a.minutes - b.minutes);

test('計算總和', () => {
  expect(summarize([{ minutes: 40 }, { minutes: 25 }])).toEqual({ count: 2, minutes: 65 });
});

test('空陣列與缺少的時間', () => {
  expect(summarize([])).toEqual({ count: 0, minutes: 0 });
  expect(summarize([{ minutes: 0 }, {}])).toEqual({ count: 2, minutes: 0 });
});

test('排序不影響原資料', () => {
  const lessons = Object.freeze([{ minutes: 9 }, { minutes: 1 }]);
  expect(byMinutes(lessons)[0].minutes).toBe(1);
  expect(lessons[0].minutes).toBe(9);
});`, debug: '出現「is not a function」時，先印出變數；常見原因是 API 回傳物件而不是陣列，或忘記 await。\n\n以 Object.freeze 凍結測試資料，任何意外修改都會立即拋出錯誤並指出行號。', quiz: ['測試中以 Object.freeze 處理輸入，是為了檢查什麼？', ['函式執行速度', '函式有沒有修改原資料', '資料能否轉成文字', '變數名稱'], 1, '模組屬於嚴格模式，修改凍結的物件會拋出錯誤。'] }
  },
  'async-modules': {
    why: '讀取網路或檔案需要時間，JavaScript 以 Promise 代表「之後才會有的結果」。await 會等待結果，但不會阻塞整個網頁，其他事件仍能處理。async 函式一定回傳 Promise，忘記 await 時，拿到的就是 Promise 而不是資料。\n\n彼此無關的請求應同時開始，再以 Promise.all 等待，總時間約等於最慢的一個；依序 await 則會相加。Promise.all 只要一個失敗就全部失敗，若允許部分成功，改用 Promise.allSettled。\n\nfetch 只有在網路中斷時才會失敗，404 與 500 仍算成功取得回應，因此必須檢查 response.ok。每個請求都應該有逾時與取消的方法：AbortSignal.timeout 設定時間，AbortController 可在使用者離開或重新搜尋時取消。',
    code: c`// demo.mjs，以 node demo.mjs 執行
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

// 練習用的本機 API
const server = createServer(async (request, response) => {
  if (request.url === '/slow') await wait(300);
  response.statusCode = request.url === '/missing' ? 404 : 200;
  response.end(JSON.stringify({ path: request.url }));
}).listen(0);
await once(server, 'listening');
const base = ´http://localhost:§{server.address().port}´;

async function getJson(path, { timeout = 1000 } = {}) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(´HTTP §{response.status}´);
  return response.json();
}

console.log((await getJson('/courses')).path);

// 同時等待與依序等待
let start = Date.now();
await Promise.all([wait(100), wait(100), wait(100)]);
const parallel = Date.now() - start;
start = Date.now();
for (const ms of [100, 100, 100]) await wait(ms);
console.log('同時較快：', parallel < 200, '／依序：', Date.now() - start >= 295);

// 錯誤處理
for (const [path, options] of [['/missing'], ['/slow', { timeout: 50 }]]) {
  try { await getJson(path, options); } catch (error) { console.log(path, error.name, error.name === 'Error' ? error.message : '逾時'); }
}

// 部分失敗仍保留成功的結果
const results = await Promise.allSettled([getJson('/a'), getJson('/missing')]);
console.log(results.map(r => r.status).join('、'));
server.close();`,
    out: '/courses\n同時較快： true ／依序： true\n/missing Error HTTP 404\n/slow TimeoutError 逾時\nfulfilled、rejected',
    walk: ['getJson 統一檢查狀態碼與逾時，呼叫的地方就不必重複處理。', '三個 0.1 秒的工作同時進行，約 0.1 秒完成；依序則約 0.3 秒。', '逾時的錯誤名稱是 TimeoutError，與 HTTP 錯誤分開處理。', 'allSettled 逐一回報結果，不會因為一個失敗而遺失其他資料。'],
    traps: [['畫面顯示 [object Promise]', '忘記 await。確認呼叫 async 函式的地方有等待結果。'], ['在 forEach 中使用 await，後面的程式先執行了', 'forEach 不會等待。依序執行用 for...of，同時執行用 Promise.all(list.map(…))。']],
    task: ['寫出 loadCourse(id)：以 fetch 取得 /api/courses/ 加上 id，逾時 5000 毫秒；response.ok 為 false 時拋出包含狀態碼的錯誤，否則回傳 JSON。', c`export async function loadCourse(id) {
  const response = await fetch(´/api/courses/§{id}´, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(´HTTP §{response.status}´);
  return response.json();
}`, ['await fetch(', 'AbortSignal.timeout(5000)', '!response.ok', 'response.json()'], 'fetch 遇到 404 不會自動失敗，要自行檢查 ok。'],
    quiz: ['伺服器回傳 500 時，await fetch(url) 會發生什麼？', ['拋出錯誤', '正常取得 response，但 response.ok 為 false', '自動重試', '回傳 null'], 1, 'fetch 只在無法取得回應時失敗；HTTP 錯誤必須由程式檢查。'],
    test: { cases: ['成功時回傳解析後的資料。', '同時執行時，結果順序應與輸入一致。', 'HTTP 錯誤與取消都要能分辨。'], code: u`async function getJson(fetcher, url, signal) {
  const response = await fetcher(url, { signal });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}
const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

test('回傳資料', async () => {
  expect(await getJson(reply({ id: 1 }), '/a')).toEqual({ id: 1 });
});

test('結果順序不受完成時間影響', async () => {
  const after = (ms, value) => new Promise(resolve => { setTimeout(() => resolve(value), ms); });
  expect(await Promise.all([after(20, 'A'), after(1, 'B')])).toEqual(['A', 'B']);
});

test('HTTP 錯誤與取消', async () => {
  const slow = (url, { signal }) => new Promise((_, reject) => { signal.onabort = () => reject(signal.reason); });
  const controller = new AbortController();
  setTimeout(() => controller.abort());
  await expect(getJson(slow, '/slow', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  await expect(getJson(reply({}, 503), '/a')).rejects.toThrow('HTTP 503');
});`, debug: '出現 Unexpected token "<"，表示伺服器回傳 HTML 而不是 JSON；先檢查網址與狀態碼，再以 response.text() 查看內容。\n\n測試一直不結束時，檢查是否有 Promise 永遠沒有完成，或計時器沒有清除。', quiz: ['三個互不相關的請求各需 1 秒，如何讓總時間約為 1 秒？', ['依序 await', '使用 forEach', '增加逾時', '以 Promise.all 同時等待'], 3, '先同時開始所有請求，再一起等待結果。'] }
  },
  'typescript-basics': {
    why: 'TypeScript 在執行前檢查資料的形狀，能及早發現拼錯欄位、漏傳參數與忘記處理 null。Svelte 元件加上 <script lang="ts"> 就能使用，SvelteKit 也會自動產生路由資料的型別。\n\n先掌握幾種常用寫法：以 type 描述物件，? 表示可省略，字面值聯合限制可用的選項，| null 表示可能沒有資料。多數區域變數不必標註，TypeScript 會自行推論；函式的參數與公開的回傳值則應明確標示。\n\n以 status 欄位區分不同情況的可辨識聯合特別實用：檢查 status 之後，TypeScript 就知道有哪些欄位可用。要注意型別在執行時不存在，來自表單、網址與 API 的資料仍須實際驗證；使用 as 只是要求編譯器相信你，不會改變資料。',
    code: c`// demo.ts，以 npx tsx demo.ts 執行；以 npx tsc --noEmit --strict demo.ts 檢查型別
type Level = '初階' | '進階';
type Course = { id: number; title: string; level: Level; summary?: string };

// 每種狀態只帶有自己的資料
type Result<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

function describe(result: Result<Course[]>): string {
  switch (result.status) {
    case 'loading': return '載入中';
    case 'error': return ´失敗：§{result.message}´;
    case 'ready': return ´共 §{result.data.length} 門´;   // 只有這裡能讀取 data
  }
}

// 外部資料先當成 unknown，檢查後才成為 Course
function parseCourse(value: unknown): Course | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, title, level } = value as Record<string, unknown>;
  if (typeof id !== 'number' || typeof title !== 'string') return null;
  if (level !== '初階' && level !== '進階') return null;
  return { id, title, level };
}

function first<T>(items: readonly T[]): T | undefined { return items[0]; }

const course = parseCourse(JSON.parse('{"id":1,"title":"Svelte","level":"初階"}'));
console.log(course?.title, course?.summary ?? '沒有簡介');
console.log(parseCourse({ id: '1', title: 'Svelte', level: '初階' }));
console.log(describe({ status: 'loading' }), describe({ status: 'error', message: '逾時' }), describe({ status: 'ready', data: [] }));
console.log(first(['Runes', 'Props'])?.toUpperCase());`,
    out: 'Svelte 沒有簡介\nnull\n載入中 失敗：逾時 共 0 門\nRUNES',
    walk: ['id 是文字 "1"，parseCourse 拒絕它，而不是讓錯誤延後發生。', 'describe 涵蓋所有 status；新增狀態時，編譯器會指出缺少的分支。', 'first 以泛型保留元素型別，因此結果可以呼叫 toUpperCase。', 'first 可能回傳 undefined，嚴格模式會要求以 ?. 處理。'],
    traps: [['以 as Course 轉換 API 資料，執行時仍出現 undefined', 'as 不會檢查內容。以 Zod 或自行撰寫的函式驗證。'], ['把型別寫成 any 以消除紅線', '後續所有檢查都會失效。未知資料使用 unknown，再縮小範圍。']],
    task: ['定義 User（id 為 number、name 為 string、email 為可省略的 string），並寫出 contact(user: User): string，有 email 時回傳 email，否則回傳「未提供」。', c`type User = {
  id: number;
  name: string;
  email?: string;
};

export function contact(user: User): string {
  return user.email ?? '未提供';
}`, ['type User', 'id: number', 'email?: string', '(user: User): string', "user.email ?? '未提供'"], '可省略的欄位可能是 undefined，使用 ?? 提供預設值。'],
    quiz: ['使用 const data = value as Course 之後，執行時會發生什麼？', ['自動檢查所有欄位', '自動補上缺少的欄位', '不會做任何檢查或轉換', '拋出型別錯誤'], 2, '型別只在編譯時存在，外部資料必須另外驗證。'],
    test: { cases: ['合法資料應通過並保留欄位。', '型別接近但不正確的資料必須拒絕。', '不是物件的輸入不能造成例外。'], code: u`type Course = { id: number; title: string };
function parseCourse(value: unknown): Course | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, title } = value as Record<string, unknown>;
  return typeof id === 'number' && typeof title === 'string' && title.trim() ? { id, title } : null;
}

test('接受合法資料並移除多餘欄位', () => {
  const course = parseCourse({ id: 1, title: 'Svelte', secret: 'x' });
  expect(course).toEqual({ id: 1, title: 'Svelte' });
  expectTypeOf(course).toEqualTypeOf<Course | null>();
});

test('拒絕錯誤的型別', () => {
  expect(parseCourse({ id: '1', title: 'Svelte' })).toBeNull();
  expect(parseCourse({ id: 1, title: '  ' })).toBeNull();
  expect(parseCourse({ id: 1 })).toBeNull();
});

test('不是物件的輸入', () => {
  expect([null, undefined, 'text', 42].map(parseCourse)).toEqual([null, null, null, null]);
});`, debug: 'Vitest 不檢查型別，CI 必須另外執行 npx svelte-check；它會同時檢查 .ts 與 .svelte 檔案。\n\n錯誤訊息很長時先看最後一行，那裡通常指出真正不相容的欄位。', quiz: ['為什麼來自 API 的資料應先標示為 unknown？', ['執行速度較快', '強迫程式先檢查，再使用欄位', '可以省略測試', 'API 要求如此'], 1, 'unknown 不允許直接讀取欄位，因此不會忘記驗證。'] }
  },
  'first-component': {
    why: '.svelte 檔案把一個元件需要的內容放在一起：<script> 是邏輯，中間是畫面，<style> 是樣式。Svelte 在建置時把它編譯成直接更新 DOM 的 JavaScript，因此瀏覽器不需要比較整棵虛擬樹，送出的程式也較小。\n\n畫面中以花括號放入表達式，內容會自動跳脫，使用者輸入的 HTML 只會顯示成文字。{@html} 會直接插入 HTML，只能用在自己信任或已經過濾的內容。屬性名稱與變數相同時可以簡寫，例如 {disabled}。\n\n<style> 預設只影響這個元件，因為編譯時會加上專屬的 class，不必擔心名稱衝突；需要影響全域時才使用 :global。元件名稱以大寫開頭，才會與 HTML 標籤區分。新專案以 npx sv create 建立，它會準備好 SvelteKit、型別與測試工具。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import CourseCard from './CourseCard.svelte';

  const courses = [
    { title: 'Svelte', minutes: 90, open: true },
    { title: 'SvelteKit', minutes: 0, open: false }
  ];
  const input = '<b>使用者輸入</b>';
</script>

<h1>課程</h1>
<CourseCard {...courses[0]} />
<CourseCard title={courses[1].title} minutes={courses[1].minutes} open={courses[1].open} />
<p>安全：{input}</p>
<p class="note">外層的 note 不受元件樣式影響</p>
<!-- 檔案：src/CourseCard.svelte -->
<script>
  let { title, minutes, open } = $props();
  const hours = $derived((minutes / 60).toFixed(1));
</script>

<article class={{ closed: !open }}>
  <h2>{title.toUpperCase()}</h2>
  <p class="note">{minutes > 0 ? ´§{hours} 小時´ : '時間未定'}</p>
  <button disabled={!open}>{open ? '開始' : '尚未開放'}</button>
</article>

<style>
  .note { color: seagreen; }       /* 只影響 CourseCard 內的 .note */
  .closed { opacity: 0.6; }
</style>`,
    out: '課程\nSVELTE\n1.5 小時\n開始\nSVELTEKIT\n時間未定\n尚未開放\n安全：<b>使用者輸入</b>\n外層的 note 不受元件樣式影響',
    walk: ['{...courses[0]} 一次傳入物件的所有欄位，與逐一寫出效果相同。', 'class 可以接收物件，值為真時才加上該名稱。', 'input 中的標籤顯示成文字，沒有變成粗體。', '兩個 .note 同名，但只有 CourseCard 內的文字變成綠色。'],
    traps: [['元件沒有顯示，也沒有錯誤訊息', '以小寫命名匯入，例如 <courseCard>，被當成 HTML 標籤。改用大寫開頭。'], ['直接以 {@html comment} 顯示留言', '會執行其中的程式。使用一般的 {comment}，或先以過濾套件處理。']],
    task: ['完成 Welcome.svelte：以 $props() 接收 name，顯示 <h1>你好，name</h1>，並在 style 中將 h1 設為 color: teal。', c`<script>
  let { name } = $props();
</script>

<h1>你好，{name}</h1>

<style>
  h1 { color: teal; }
</style>`, ['$props()', '<h1>你好，{name}</h1>', '<style>', 'color: teal'], '樣式只會影響這個元件中的 h1。'],
    quiz: ['元件的 <style> 中寫 p { color: red }，會影響哪些段落？', ['整個網站的段落', '只有這個元件自己的段落', '所有子元件的段落', '沒有任何段落'], 1, 'Svelte 會為樣式加上專屬 class，預設不影響外部與子元件。'],
    test: { cases: ['應顯示標題與換算後的時間。', '時間為 0 時顯示「時間未定」。', '包含 HTML 的標題只能顯示成文字。'], code: t`<!-- 檔案：CourseCard.svelte -->
<script>
  let { title, minutes } = $props();
</script>

<h2>{title}</h2>
<p>{minutes > 0 ? ´§{minutes / 60} 小時´ : '時間未定'}</p>
// 檔案：CourseCard.test.js
import CourseCard from './CourseCard.svelte';

test('顯示標題與時間', () => {
  render(CourseCard, { title: 'Svelte', minutes: 90 });
  expect(screen.getByRole('heading').textContent).toBe('Svelte');
  expect(screen.getByText('1.5 小時')).toBeTruthy();
});

test('時間未定', () => {
  render(CourseCard, { title: 'Svelte', minutes: 0 });
  expect(screen.getByText('時間未定')).toBeTruthy();
});

test('跳脫 HTML', () => {
  const { container } = render(CourseCard, { title: '<img src=x>', minutes: 0 });
  expect(screen.getByRole('heading').textContent).toBe('<img src=x>');
  expect(container.querySelector('img')).toBeNull();
});`, debug: '編譯錯誤會指出檔案與行號，先處理第一個錯誤；後面的錯誤常是它造成的。\n\n樣式沒有生效時，檢查主控台的 Unused CSS selector 警告：選擇器在這個元件的畫面中找不到對應元素。', quiz: ['Svelte 與使用虛擬 DOM 的框架，主要差別是什麼？', ['不能使用 JavaScript', '只能在伺服器執行', '不支援元件', '建置時就產生更新 DOM 的程式'], 3, '編譯器知道哪些資料影響哪些位置，因此能直接更新該處。'] }
  },
  'runes-state': {
    why: '以 $ 開頭的 rune 是 Svelte 編譯器認得的特殊語法，不需要匯入。let count = $state(0) 宣告響應式狀態，之後像一般變數一樣讀取與指定，畫面用到的地方就會更新。沒有使用 $state 的變數，改變後畫面不會跟著變。\n\n陣列與物件會被包裝成深層代理，因此 items.push(…) 與 item.done = true 都能更新畫面，而且只更新受影響的部分。這是與 React 的重要差異，不必每次建立新的陣列。\n\n不過響應性來自「讀取屬性」這個動作。以解構取出 const { name } = user，得到的只是當下的值，之後不會更新。狀態寫在 .svelte.js 檔案就能在多個元件間共用；但不能直接 export 會被重新指定的 $state 變數，應匯出物件並修改屬性，或提供函式存取。能由其他狀態計算的值，則使用 $derived。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { cart } from './cart.svelte.js';

  let count = $state(0);
  let plain = 0;                                   // 不是狀態，改變時畫面不會更新
  let user = $state({ name: '小美', scores: [80] });
  const { name: copied } = user;                   // 只取得當下的值
</script>

<p>count {count}</p>
<p>plain {plain}</p>
<button onclick={() => (count += 1)}>加一</button>
<button onclick={() => (plain += 1)}>改 plain</button>

<p>{user.name}：{user.scores.join('、')}（解構的名字 {copied}）</p>
<button onclick={() => { user.name = '小明'; user.scores.push(95); }}>更新學生</button>

<p>購物車 {cart.items.length} 件</p>
<button onclick={() => cart.add('筆記本')}>加入</button>
// 檔案：src/cart.svelte.js
function createCart() {
  const items = $state([]);
  return {
    get items() { return items; },
    add(name) { items.push(name); }
  };
}
export const cart = createCart();`,
    out: 'count 0\nplain 0\n加一 改 plain\n小美：80（解構的名字 小美）\n更新學生\n購物車 0 件\n加入\n▶ 按「加一」\ncount 1\nplain 0\n加一 改 plain\n小美：80（解構的名字 小美）\n更新學生\n購物車 0 件\n加入\n▶ 按「更新學生」\ncount 1\nplain 0\n加一 改 plain\n小明：80、95（解構的名字 小美）\n更新學生\n購物車 0 件\n加入\n▶ 按「加入」\ncount 1\nplain 0\n加一 改 plain\n小明：80、95（解構的名字 小美）\n更新學生\n購物車 1 件\n加入\n▶ 按「改 plain」\ncount 1\nplain 0\n加一 改 plain\n小明：80、95（解構的名字 小美）\n更新學生\n購物車 1 件\n加入',
    walk: ['plain 的值其實已經改變，但它不是狀態，不會通知畫面更新。', '直接 push 與修改屬性都會更新，因為 user 是深層代理。', 'copied 在解構時就固定為小美，之後不再追蹤。', 'cart 寫在 .svelte.js，任何元件匯入後都使用同一份狀態。'],
    traps: [['在一般 .js 檔案使用 $state，出現 $state is not defined', 'rune 只能用在 .svelte 或 .svelte.js／.svelte.ts。修改檔名。'], ['SvelteKit 的共用狀態出現別人的資料', '伺服器上的模組由所有使用者共用。與使用者有關的狀態放在 context，不要放在模組層級。']],
    task: ['完成 Counter.svelte：以 $state(0) 保存 count，按鈕顯示「點擊 N 次」，每次點擊加一。', c`<script>
  let count = $state(0);
</script>

<button onclick={() => (count += 1)}>點擊 {count} 次</button>`, ['let count = $state(0)', 'onclick', 'count += 1', '{count}'], '直接修改變數即可，不需要 setter。'],
    quiz: ['let list = $state([1])，執行 list.push(2) 之後畫面會更新嗎？', ['不會，必須建立新陣列', '會，陣列是深層響應式代理', '只有重新整理才會', '會拋出錯誤'], 1, '$state 會追蹤陣列與一般物件的內部變化，直接修改即可。'],
    test: { cases: ['修改巢狀資料後，畫面應更新。', '同一次操作修改多次，也要全部反映。', '封裝的狀態不能由外部直接取代。'], code: t`// 檔案：scores.svelte.js
export function createScores(initial = []) {
  const items = $state([...initial]);
  return {
    get items() { return items; },
    get total() { return items.reduce((a, b) => a + b, 0); },
    add(score) { items.push(score); }
  };
}
<!-- 檔案：Scores.svelte -->
<script>
  let { scores } = $props();
</script>

<p>{scores.items.length} 筆，共 {scores.total} 分</p>
<button onclick={() => { scores.add(10); scores.add(20); }}>加兩筆</button>
// 檔案：Scores.test.js
import { createScores } from './scores.svelte.js';
import Scores from './Scores.svelte';

test('修改後更新畫面', async () => {
  render(Scores, { scores: createScores([5]) });
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByText('3 筆，共 35 分')).toBeTruthy();
});

test('每次建立的狀態彼此獨立', () => {
  const [a, b] = [createScores(), createScores()];
  a.add(1); a.add(2);
  expect([a.total, b.total]).toEqual([3, 0]);
});

test('外部不能取代內容', () => {
  const scores = createScores([1]);
  expect(() => { scores.items = []; }).toThrow(TypeError);
  expect(scores.items.length).toBe(1);
});`, debug: '畫面沒有更新時，先確認變數有使用 $state，再檢查是否經過解構或存成一般變數。\n\n以 $inspect(value) 觀察狀態，每次改變都會印出；console.log 可能只看到 Proxy，可改用 $state.snapshot(value)。', quiz: ['共用的 rune 狀態應該放在哪一種檔案？', ['state.json', 'state.js', 'state.svelte.js', 'state.css'], 2, '編譯器只處理 .svelte 與檔名包含 .svelte. 的模組。'] }
  },
  props: {
    why: 'props 是上層傳給元件的輸入，以 let { title, count = 0 } = $props() 接收，並可直接設定預設值。上層的資料改變時，子元件讀到的值會自動更新，不需要額外處理。\n\n資料應由擁有者修改。子元件想要通知上層時，由上層傳入函式，例如 onselect；這就是 Svelte 5 的事件寫法，不再使用 createEventDispatcher。子元件可以暫時覆寫自己的 prop，但直接修改物件的內容則會出現警告，因為它不屬於這個元件。\n\n以 ...rest 收集其餘屬性並轉交給 HTML 元素，使用者就能設定 disabled、aria-label 或 class。children 代表標籤之間的內容，以 {@render children?.()} 顯示。由 props 計算的值要寫成 $derived，若只寫 const，會停留在第一次的結果。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import CourseRow from './CourseRow.svelte';
  import Button from './Button.svelte';

  let courses = $state([{ id: 1, title: 'Svelte', done: 3, total: 4 }, { id: 2, title: 'Rust', done: 0 }]);
  let selected = $state('尚未選擇');
</script>

{#each courses as course (course.id)}
  <CourseRow {...course} onselect={title => (selected = title)} />
{/each}
<Button onclick={() => (courses[0].done += 1)}>完成一課</Button>
<Button disabled aria-label="封存課程">封存</Button>
<p>選擇：{selected}</p>
<!-- 檔案：src/CourseRow.svelte -->
<script>
  let { title, done, total = 10, onselect } = $props();
  const first = title.length + done;                        // 只計算一次
  const percent = $derived(Math.round((done / total) * 100));  // 跟著 props 更新
</script>

<p>{title} {percent}%（{done}/{total}）<button onclick={() => onselect?.(title)}>選{title}</button></p>
<!-- 檔案：src/Button.svelte -->
<script>
  let { children, ...rest } = $props();
</script>

<button type="button" {...rest}>{@render children?.()}</button>`,
    out: 'Svelte 75%（3/4）選Svelte\nRust 0%（0/10）選Rust\n完成一課 封存\n選擇：尚未選擇\n▶ 按「完成一課」\nSvelte 100%（4/4）選Svelte\nRust 0%（0/10）選Rust\n完成一課 封存\n選擇：尚未選擇\n▶ 按「選Rust」\nSvelte 100%（4/4）選Svelte\nRust 0%（0/10）選Rust\n完成一課 封存\n選擇：Rust',
    walk: ['Rust 沒有傳入 total，因此使用預設值 10。', 'onselect 是一般函式，子元件只負責呼叫，不知道上層如何處理。', 'onselect?.() 讓上層可以不傳入這個函式。', '...rest 包含 onclick、disabled 與 aria-label，全部轉交給按鈕。'],
    traps: [['props 改變後，計算結果沒有更新', '寫成 const total = a + b。改成 const total = $derived(a + b)，編譯器也會提出警告。'], ['子元件修改傳入的物件，出現 ownership 警告', '改以 callback 通知上層；確實需要雙向同步時，使用 $bindable。']],
    task: ['完成 Badge.svelte：接收 label 與 tone（預設 "info"），其餘屬性轉交給 span，class 為 badge 加上 tone，內容顯示 label。', c`<script>
  let { label, tone = 'info', ...rest } = $props();
</script>

<span class={['badge', tone]} {...rest}>{label}</span>`, ["tone = 'info'", '...rest } = $props()', "class={['badge', tone]}", '{...rest}', '{label}'], 'class 可以接收陣列，會自動以空白連接。'],
    quiz: ['Svelte 5 中，子元件通知上層的建議方式是什麼？', ['createEventDispatcher', '修改全域變數', '重新載入頁面', '呼叫由 props 傳入的函式'], 3, 'callback prop 是一般函式，容易加上型別，也能傳遞多個參數。'],
    test: { cases: ['依 props 顯示百分比，並在更新後重新計算。', '沒有傳入 total 時使用預設值。', '沒有提供 callback 時，點擊不能出錯。'], code: t`<!-- 檔案：Progress.svelte -->
<script>
  let { done, total = 10, onselect } = $props();
  const percent = $derived(total === 0 ? 0 : Math.round((done / total) * 100));
</script>

<button onclick={() => onselect?.(percent)}>{percent}%</button>
// 檔案：Progress.test.js
import Progress from './Progress.svelte';

test('props 更新後重新計算', async () => {
  const { rerender } = render(Progress, { done: 1, total: 4 });
  expect(screen.getByRole('button').textContent).toBe('25%');
  await rerender({ done: 4 });
  expect(screen.getByRole('button').textContent).toBe('100%');
});

test('預設值與除以零', () => {
  render(Progress, { done: 2 });
  render(Progress, { done: 0, total: 0 });
  expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['20%', '0%']);
});

test('callback 可以省略', async () => {
  const onselect = vi.fn();
  const { unmount } = render(Progress, { done: 5, onselect });
  await userEvent.click(screen.getByRole('button'));
  expect(onselect).toHaveBeenCalledExactlyOnceWith(50);
  unmount();
  render(Progress, { done: 5 });
  await expect(userEvent.click(screen.getByRole('button'))).resolves.not.toThrow();
});`, debug: '值是 undefined 時，先比對名稱大小寫；HTML 風格的 on-select 與 onselect 是不同的屬性。\n\n主控台出現 state_referenced_locally 警告，表示某個值只讀取了一次，通常應改成 $derived。', quiz: ['let { size = 10 } = $props()，上層傳入 size={null} 時，size 是多少？', ['10', 'null', '0', '出現錯誤'], 1, '預設值只在 undefined 時使用；null 是明確傳入的值。'] }
  },
  'events-bindings': {
    why: 'Svelte 5 的事件就是屬性：onclick={save}，名稱與 HTML 相同且沒有冒號。舊版的 on:click|preventDefault 修飾符已不建議使用，改在函式中呼叫 event.preventDefault()。要傳入函式本身，寫成 onclick={save()} 會在渲染時立即執行。\n\nbind:value 讓狀態與輸入框保持同步，任一方改變都會更新另一方。數字輸入會自動轉成數字，清空時為 null 或 undefined，計算前要先檢查。核取方塊使用 bind:checked，一組選項使用 bind:group，取得 DOM 元素則用 bind:this。\n\n元件預設是單向資料流；想讓上層可以使用 bind:，必須明確以 $bindable() 宣告。需要在寫入時轉換資料，可以使用函式綁定 bind:value={() => value, v => …}。綁定很方便，但只用在表單元件這類真正需要雙向同步的地方，其他情況用 callback 較容易追蹤。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import Rating from './Rating.svelte';

  let name = $state('');
  let minutes = $state(30);
  let topics = $state([]);
  let score = $state(3);
  let field;                                        // DOM 元素，不需要是狀態

  function submit(event) {
    event.preventDefault();                         // 避免重新載入頁面
    name = '';
    field.focus();
  }
</script>

<form onsubmit={submit}>
  <label>課程 <input bind:this={field} bind:value={() => name, v => (name = v.toUpperCase())} /></label>
  <label>分鐘 <input type="number" bind:value={minutes} /></label>
  <label><input type="checkbox" bind:group={topics} value="前端" /> 前端</label>
  <label><input type="checkbox" bind:group={topics} value="測試" /> 測試</label>
  <button>清除名稱</button>
</form>
<p>{name || '未命名'}／{minutes == null ? '未填' : minutes * 2}／{topics.join('、') || '無主題'}</p>
<Rating bind:value={score} />
<p>上層的評分 {score}</p>
<!-- 檔案：src/Rating.svelte -->
<script>
  let { value = $bindable(0) } = $props();
</script>

<button onclick={() => (value = Math.min(5, value + 1))}>評分 {value}</button>`,
    out: '課程 分鐘 前端 測試 清除名稱\n未命名／60／無主題\n評分 3\n上層的評分 3\n▶ 在「課程」輸入「svelte」\n課程 分鐘 前端 測試 清除名稱\nSVELTE／60／無主題\n評分 3\n上層的評分 3\n▶ 在「分鐘」輸入「」\n課程 分鐘 前端 測試 清除名稱\nSVELTE／未填／無主題\n評分 3\n上層的評分 3\n▶ 按「測試」\n課程 分鐘 前端 測試 清除名稱\nSVELTE／未填／測試\n評分 3\n上層的評分 3\n▶ 按「評分 3」\n課程 分鐘 前端 測試 清除名稱\nSVELTE／未填／測試\n評分 4\n上層的評分 4\n▶ 按「清除名稱」\n課程 分鐘 前端 測試 清除名稱\n未命名／未填／測試\n評分 4\n上層的評分 4',
    walk: ['函式綁定在寫入時轉成大寫，讀取仍使用 name。', '清空數字欄位後不是 0，因此以 == null 同時檢查 null 與 undefined。', 'topics 由 bind:group 管理，勾選時加入、取消時移除。', 'Rating 以 $bindable 宣告，上層的 score 才會一起更新。'],
    traps: [['寫 on:click 與 onclick 混用，出現編譯錯誤', '同一個元件不能混用新舊語法。統一改為 onclick。'], ['bind:value 用在自訂元件，出現 bind_not_bindable', '子元件沒有宣告 $bindable()。加上宣告，或改用 value 搭配 onchange。']],
    task: ['完成 NameField.svelte：以 $bindable("") 宣告 value，用 bind:value 連接標籤為「姓名」的輸入框，並顯示「N 個字」。', c`<script>
  let { value = $bindable('') } = $props();
</script>

<label>姓名 <input bind:value /></label>
<p>{value.length} 個字</p>`, ["$bindable('')", '$props()', 'bind:value', '{value.length}'], '變數與屬性同名時，bind:value 可以簡寫。'],
    quiz: ['要讓上層能對元件使用 bind:open，元件中必須怎麼宣告？', ['let open = $state()', 'export let open', 'let { open = $bindable() } = $props()', '不需要宣告'], 2, '雙向綁定必須由子元件明確允許，避免資料在不知情時被改變。'],
    test: { cases: ['輸入後，狀態與畫面應同步。', '清空數字欄位時不能顯示 NaN。', '送出表單時不能重新載入頁面。'], code: t`<!-- 檔案：Form.svelte -->
<script>
  let { onsave } = $props();
  let name = $state('');
  let minutes = $state(30);
  function submit(event) {
    event.preventDefault();
    onsave({ name: name.trim(), minutes: minutes ?? 0 });
  }
</script>

<form onsubmit={submit}>
  <label>名稱 <input bind:value={name} /></label>
  <label>分鐘 <input type="number" bind:value={minutes} /></label>
  <p>兩倍：{(minutes ?? 0) * 2}</p>
  <button>儲存</button>
</form>
// 檔案：Form.test.js
import Form from './Form.svelte';

test('同步輸入內容', async () => {
  const onsave = vi.fn();
  render(Form, { onsave });
  await userEvent.type(screen.getByLabelText('名稱'), ' Svelte ');
  await userEvent.click(screen.getByRole('button'));
  expect(onsave).toHaveBeenCalledWith({ name: 'Svelte', minutes: 30 });
});

test('清空數字', async () => {
  render(Form, { onsave: () => {} });
  await userEvent.clear(screen.getByLabelText('分鐘'));
  expect(screen.getByText('兩倍：0')).toBeTruthy();
});

test('阻止預設送出', async () => {
  const { container } = render(Form, { onsave: () => {} });
  const event = new Event('submit', { cancelable: true, bubbles: true });
  container.querySelector('form').dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});`, debug: '事件沒有觸發時，確認寫的是 onclick={fn} 而不是 onclick={fn()}，並檢查元素是否 disabled。\n\n自訂元件收不到 onclick，是因為元件沒有自動轉交；在元件中以 ...rest 或明確的 prop 傳給 DOM。', quiz: ['type="number" 的輸入框使用 bind:value，狀態會得到什麼型別？', ['一定是文字', '布林值', '陣列', '數字，清空時則沒有值'], 3, 'Svelte 會自動轉換；清空後要處理 null 或 undefined，避免計算出 NaN。'] }
  },
  'logic-blocks': {
    why: '{#if}、{:else if} 與 {:else} 依條件顯示內容，{#each} 逐一呈現清單，{:else} 可直接處理空清單，{#key} 在值改變時重新建立內容。這些都是編譯器語法，條件不成立時元素不會出現在 DOM。\n\n會新增、刪除或重新排序的清單，一定要提供 key：{#each items as item (item.id)}。沒有 key 時，Svelte 依位置重用 DOM，刪除第一項後，輸入框的內容與元件內部狀態會留在錯誤的項目。key 使用固定的 id，不要用索引，那與沒有 key 相同。\n\n{@const} 可在區塊中計算一次再重複使用。由於清單項目是響應式代理，可以直接 bind:value={item.name}。完整的畫面要考慮四種情況：載入中、錯誤、沒有資料與有資料，並把特殊情況放在前面，主要內容就容易閱讀。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import Row from './Row.svelte';
  let items = $state([{ id: 'a', name: 'Runes', score: 95 }, { id: 'b', name: 'Props', score: 50 }]);
  let round = $state(1);
</script>

<button onclick={() => items.shift()}>刪除第一項</button>
<button onclick={() => (round += 1)}>重新開始</button>

<p>有 key</p>
<ul>
  {#each items as item, index (item.id)}
    {@const passed = item.score >= 60}
    <li>{index + 1}. {item.name} {passed ? '通過' : '未通過'} <Row name={item.name} /></li>
  {:else}
    <li>沒有項目</li>
  {/each}
</ul>

<p>沒有 key</p>
{#each items as item}<div><Row name={´§{item.name}2´} /></div>{/each}

{#key round}<Row name="回合" />{/key}

{#if items.length > 1}<p>還有很多</p>{:else if items.length === 1}<p>剩下一項</p>{:else}<p>全部完成</p>{/if}
<!-- 檔案：src/Row.svelte -->
<script>
  let { name } = $props();
  let liked = $state(false);
</script>

<button onclick={() => (liked = true)}>喜歡{name}</button>{liked ? '♥' : ''}`,
    out: '刪除第一項 重新開始\n有 key\n1. Runes 通過 喜歡Runes\n2. Props 未通過 喜歡Props\n沒有 key\n喜歡Runes2\n喜歡Props2\n喜歡回合\n還有很多\n▶ 按「喜歡Runes」\n刪除第一項 重新開始\n有 key\n1. Runes 通過 喜歡Runes♥\n2. Props 未通過 喜歡Props\n沒有 key\n喜歡Runes2\n喜歡Props2\n喜歡回合\n還有很多\n▶ 按「喜歡Runes2」\n刪除第一項 重新開始\n有 key\n1. Runes 通過 喜歡Runes♥\n2. Props 未通過 喜歡Props\n沒有 key\n喜歡Runes2♥\n喜歡Props2\n喜歡回合\n還有很多\n▶ 按「刪除第一項」\n刪除第一項 重新開始\n有 key\n1. Props 未通過 喜歡Props\n沒有 key\n喜歡Props2♥\n喜歡回合\n剩下一項\n▶ 按「喜歡回合」\n刪除第一項 重新開始\n有 key\n1. Props 未通過 喜歡Props\n沒有 key\n喜歡Props2♥\n喜歡回合♥\n剩下一項\n▶ 按「重新開始」\n刪除第一項 重新開始\n有 key\n1. Props 未通過 喜歡Props\n沒有 key\n喜歡Props2♥\n喜歡回合\n剩下一項',
    walk: ['對兩份清單的 Runes 都按喜歡，再刪除 Runes。', '有 key 的清單正確移除；沒有 key 時，愛心錯留給 Props。', '{#key round} 在值改變時重建元件，因此愛心消失。', '{@const} 讓 passed 只需計算一次，並取得有意義的名稱。'],
    traps: [['刪除項目後，輸入內容跑到其他列', '沒有提供 key 或使用索引。改成 (item.id)。'], ['出現 each_key_duplicate 錯誤', '兩筆資料有相同的 key。檢查來源是否重複，不要以隨機值掩蓋。']],
    task: ['完成 CourseList.svelte：以 $props() 接收 courses，用 {#each} 列出 course.title 並以 course.id 為 key；沒有資料時顯示 <li>尚無課程</li>。', c`<script>
  let { courses } = $props();
</script>

<ul>
  {#each courses as course (course.id)}
    <li>{course.title}</li>
  {:else}
    <li>尚無課程</li>
  {/each}
</ul>`, ['{#each courses as course (course.id)}', '{course.title}', '{:else}', '尚無課程', '{/each}'], '{#each} 的 {:else} 會在陣列為空時顯示。'],
    quiz: ['清單可以拖曳排序，{#each} 的 key 應使用什麼？', ['陣列索引', '資料的固定 id', 'Math.random()', '不需要 key'], 1, '固定的 id 讓 Svelte 移動正確的 DOM 與元件狀態。'],
    test: { cases: ['依順序列出所有項目。', '空清單顯示說明。', '刪除第一項後，其他項目保留自己的輸入內容。'], code: t`<!-- 檔案：List.svelte -->
<script>
  let { initial } = $props();
  let items = $state(initial.map(item => ({ ...item })));
</script>

{#each items as item (item.id)}
  <div>
    <input aria-label={item.name} />
    <button onclick={() => (items = items.filter(i => i.id !== item.id))}>刪除{item.name}</button>
  </div>
{:else}
  <p>尚無課程</p>
{/each}
// 檔案：List.test.js
import List from './List.svelte';
const initial = [{ id: 1, name: 'Runes' }, { id: 2, name: 'Props' }];

test('依順序列出', () => {
  render(List, { initial });
  expect(screen.getAllByRole('textbox').map(i => i.getAttribute('aria-label'))).toEqual(['Runes', 'Props']);
});

test('空清單', () => {
  render(List, { initial: [] });
  expect(screen.getByText('尚無課程')).toBeTruthy();
});

test('刪除後內容不會錯置', async () => {
  render(List, { initial });
  await userEvent.type(screen.getByLabelText('Runes'), '甲');
  await userEvent.type(screen.getByLabelText('Props'), '乙');
  await userEvent.click(screen.getByRole('button', { name: '刪除Runes' }));
  expect(screen.getByRole('textbox').value).toBe('乙');
});`, debug: '內容錯置時，先移除 (item.id) 觀察症狀是否相同，便能確認是否為 key 的問題。\n\n區塊語法錯誤時，檢查開頭 #、中間 :、結尾 / 是否成對。', quiz: ['{#key value}…{/key} 的作用是什麼？', ['加密內容', 'value 改變時，銷毀並重新建立內容', '為清單排序', '隱藏內容'], 1, '適合重設元件狀態，或在值改變時重播進場動畫。'] }
  },
  forms: {
    why: '表單處理有三個重點：保存輸入、說明錯誤、避免重複送出。先把資料整理成一個 $state 物件，錯誤則由目前內容以 $derived 計算，便不會出現內容已修正、錯誤仍留著的情況。\n\n顯示時機也很重要。使用者剛開始輸入就出現紅字會造成干擾，通常在離開欄位（blur）或按下送出後才顯示。錯誤文字以 aria-describedby 與欄位連結，並設定 aria-invalid，螢幕閱讀器才會讀出；送出失敗時，把焦點移到第一個錯誤欄位。\n\n送出期間停用按鈕並顯示狀態，完成後才重設；失敗時保留輸入內容，讓使用者直接重試。優先使用 HTML 的 required、type="email" 與 autocomplete，它們免費提供鍵盤與自動填寫支援。所有規則在伺服器都必須再檢查一次。',
    code: c`<!-- 檔案：src/App.svelte -->
<script>
  import { tick } from 'svelte';

  const empty = { email: '', title: '' };
  let form = $state({ ...empty });
  let touched = $state({});
  let status = $state('idle');                 // idle | saving | saved | failed

  const errors = $derived({
    email: /^\S+@\S+\.\S+$/.test(form.email) ? '' : '信箱格式不正確',
    title: form.title.trim().length >= 2 ? '' : '名稱至少 2 個字'
  });
  let failOnce = true;
  async function save() {                       // 模擬第一次失敗的伺服器
    await new Promise(resolve => setTimeout(resolve, 200));
    if (failOnce) { failOnce = false; throw new Error('503'); }
  }

  async function submit(event) {
    event.preventDefault();
    if (status === 'saving') return;
    touched = { email: true, title: true };
    await tick();                               // 等畫面更新，再尋找錯誤欄位
    const invalid = event.target.querySelector('[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    status = 'saving';
    try {
      await save($state.snapshot(form));
      status = 'saved'; form = { ...empty }; touched = {};
    } catch { status = 'failed'; }              // 保留輸入，方便重試
  }
</script>

<form onsubmit={submit} novalidate>
  {#each [['email', '信箱'], ['title', '名稱']] as [key, label] (key)}
    {@const error = touched[key] && errors[key]}
    <label for={key}>{label}</label>
    <input id={key} bind:value={form[key]} onblur={() => (touched[key] = true)}
      aria-invalid={error ? 'true' : undefined} aria-describedby={error ? ´§{key}-error´ : undefined} />
    {#if error}<span id="{key}-error">{error}</span>{/if}
  {/each}
  <button disabled={status === 'saving'}>{status === 'saving' ? '儲存中' : '儲存'}</button>
</form>
{#if status === 'failed'}<p role="alert">儲存失敗，請再試一次</p>{/if}
{#if status === 'saved'}<p role="status">已儲存</p>{/if}`,
    out: '信箱 名稱 儲存\n▶ 按「儲存」\n信箱 信箱格式不正確 名稱 名稱至少 2 個字 儲存\n▶ 在「信箱」輸入「a@b.tw」\n信箱 名稱 名稱至少 2 個字 儲存\n▶ 在「名稱」輸入「Svelte」\n信箱 名稱 儲存\n▶ 按「儲存」\n信箱 名稱 儲存中\n▶ 等待 0.4 秒\n信箱 名稱 儲存\n儲存失敗，請再試一次\n▶ 按「儲存」\n信箱 名稱 儲存中\n▶ 等待 0.4 秒\n信箱 名稱 儲存\n已儲存',
    walk: ['一開始沒有錯誤，送出後才顯示，修正後立即消失。', 'errors 由 form 計算，不需要在每次輸入時手動清除。', '第一次儲存失敗時保留內容，第二次直接重試成功。', '傳給外部的資料以 $state.snapshot 轉成一般物件。'],
    traps: [['把錯誤也存成 $state，修正後訊息仍留著', '錯誤是輸入的計算結果，改用 $derived。'], ['儲存失敗後欄位全部清空', '在請求完成前就重設表單。成功之後才清除。']],
    task: ['完成 EmailForm.svelte：email 以 $state("") 保存；valid 以 $derived 檢查是否包含 "@"；按鈕在無效時停用；送出時阻止預設行為並呼叫 onsave(email)。', c`<script>
  let { onsave } = $props();
  let email = $state('');
  const valid = $derived(email.includes('@'));

  function submit(event) {
    event.preventDefault();
    if (valid) onsave(email);
  }
</script>

<form onsubmit={submit}>
  <label>信箱 <input type="email" bind:value={email} /></label>
  <button disabled={!valid}>送出</button>
</form>`, ["$state('')", "$derived(email.includes('@'))", 'event.preventDefault()', 'onsave(email)', 'disabled={!valid}'], '函式中也要檢查 valid，不能只依賴按鈕停用。'],
    quiz: ['表單錯誤訊息為什麼適合使用 $derived？', ['它能發送請求', '它會自動翻譯', '錯誤由目前輸入決定，會自動保持一致', '它可以被伺服器讀取'], 2, '衍生值跟著輸入重新計算，不需要手動清除或同步。'],
    test: { cases: ['有效內容應送出一次，並顯示成功。', '名稱長度剛好 2 個字應通過，1 個字則拒絕。', '伺服器失敗時應保留輸入內容。'], code: t`<!-- 檔案：CourseForm.svelte -->
<script>
  let { save } = $props();
  let title = $state('');
  let status = $state('idle');
  async function submit(event) {
    event.preventDefault();
    if (status === 'saving') return;
    if (title.trim().length < 2) { status = 'invalid'; return; }
    status = 'saving';
    try { await save(title.trim()); status = 'saved'; title = ''; } catch { status = 'failed'; }
  }
</script>

<form onsubmit={submit}>
  <label>名稱 <input bind:value={title} /></label>
  <button disabled={status === 'saving'}>儲存</button>
</form>
<p role="status">{status}</p>
// 檔案：CourseForm.test.js
import CourseForm from './CourseForm.svelte';

async function submit(title, save) {
  render(CourseForm, { save });
  await userEvent.type(screen.getByLabelText('名稱'), title + '{Enter}');
}

test('儲存成功', async () => {
  const save = vi.fn(async () => {});
  await submit(' Svelte ', save);
  expect(await screen.findByText('saved')).toBeTruthy();
  expect(save).toHaveBeenCalledExactlyOnceWith('Svelte');
});

test('名稱長度的邊界', async () => {
  const save = vi.fn(async () => {});
  await submit('A', save);
  expect(screen.getByRole('status').textContent).toBe('invalid');
  await userEvent.type(screen.getByLabelText('名稱'), 'B{Enter}');
  expect(save).toHaveBeenCalledWith('AB');
});

test('失敗時保留內容', async () => {
  await submit('Svelte', async () => { throw new Error('503'); });
  expect(await screen.findByText('failed')).toBeTruthy();
  expect(screen.getByLabelText('名稱').value).toBe('Svelte');
});`, debug: '送出後頁面重新載入，表示缺少 event.preventDefault()，或提交處理函式在之前就拋出錯誤。\n\n找不到標籤時，檢查 for 與 id 是否相同；這也代表使用者點擊標籤無法移到欄位。', quiz: ['送出失敗後，較好的做法是什麼？', ['清空所有欄位', '保留輸入並說明可以重試', '重新載入頁面', '不顯示任何訊息'], 1, '重新輸入會讓使用者放棄；保留內容並提供清楚的下一步。'] }
  }
};
