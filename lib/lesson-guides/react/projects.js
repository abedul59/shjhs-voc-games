import { code as c } from '../code.js';
import { uiTest as t, unitTest as u } from './vitest.js';

export default {
  'react-foundation-project': {
    why: '第一個專案把前面的觀念組合起來：以 reducer 管理清單、受控表單新增、依狀態篩選，並把資料保存在瀏覽器。建議先寫下需求與資料格式，再畫出元件，最後才開始寫程式。\n\n資料只保存最少的部分：items 與 filter。未完成數量與篩選後的清單都由它們計算，不另外保存。編號以 crypto.randomUUID() 在事件函式中產生，不放進 reducer，讓 reducer 保持純粹、容易測試。\n\n讀取 localStorage 時要假設內容可能損壞：舊版本的格式不同、使用者手動修改，或瀏覽器禁止存取。因此讀取要包在 try/catch 中並檢查格式，失敗時使用空清單。完成基本功能後，再補上空資料的提示、鍵盤操作與測試，這些才是「可以交付」與「能動」的差別。',
    code: c`// src/App.jsx
import { useEffect, useReducer, useState } from 'react';

const KEY = 'learning-list-v1';
export function reducer(items, action) {
  switch (action.type) {
    case 'added': return [...items, { id: action.id, title: action.title, done: false }];
    case 'toggled': return items.map(i => (i.id === action.id ? { ...i, done: !i.done } : i));
    case 'removed': return items.filter(i => i.id !== action.id);
    default: throw new Error(´未知的 action：§{action.type}´);
  }
}
export function load(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    return Array.isArray(data) ? data.filter(i => typeof i?.id === 'string' && typeof i.title === 'string') : [];
  } catch { return []; }                    // 內容損壞時，從空清單開始
}

function AddForm({ onAdd }) {
  const [title, setTitle] = useState('');
  function submit(event) {
    event.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim());
    setTitle('');
  }
  return <form onSubmit={submit}><label>新項目 <input value={title} onChange={e => setTitle(e.target.value)} /></label> <button>新增</button></form>;
}

export default function App() {
  const [items, dispatch] = useReducer(reducer, localStorage, load);
  const [onlyActive, setOnlyActive] = useState(false);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);

  const active = items.filter(i => !i.done);
  const visible = onlyActive ? active : items;
  return (
    <main>
      <h1>學習清單</h1>
      <AddForm onAdd={title => dispatch({ type: 'added', id: crypto.randomUUID(), title })} />
      <p>剩餘 {active.length} 項</p>
      <label><input type="checkbox" checked={onlyActive} onChange={e => setOnlyActive(e.target.checked)} /> 只看未完成</label>
      {visible.length === 0 ? <p>{items.length ? '全部完成了' : '還沒有項目'}</p> : (
        <ul>{visible.map(i => (
          <li key={i.id}>
            <label><input type="checkbox" checked={i.done} onChange={() => dispatch({ type: 'toggled', id: i.id })} /> {i.title}</label>
            <button aria-label={´刪除§{i.title}´} onClick={() => dispatch({ type: 'removed', id: i.id })}>×</button>
          </li>
        ))}</ul>
      )}
    </main>
  );
}`,
    out: '學習清單\n新項目 新增\n剩餘 0 項\n只看未完成\n還沒有項目\n▶ 在「新項目」輸入「讀 JSX」\n學習清單\n新項目 新增\n剩餘 0 項\n只看未完成\n還沒有項目\n▶ 按「新增」\n學習清單\n新項目 新增\n剩餘 1 項\n只看未完成\n讀 JSX ×\n▶ 按「讀 JSX」\n學習清單\n新項目 新增\n剩餘 0 項\n只看未完成\n讀 JSX ×\n▶ 按「只看未完成」\n學習清單\n新項目 新增\n剩餘 0 項\n只看未完成\n全部完成了\n▶ 開啟 /\n學習清單\n新項目 新增\n剩餘 0 項\n只看未完成\n讀 JSX ×',
    walk: ['useReducer 的第三個參數 load，只在第一次建立狀態時執行。', '空清單分成「還沒有項目」與「全部完成了」，避免使用者誤解。', '刪除按鈕只有符號，因此以 aria-label 提供完整名稱。', '重新開啟頁面後項目仍在；篩選條件沒有保存，回到預設。'],
    traps: [['重新整理後清單變成空的', '第一次渲染就把空陣列寫回儲存空間。初始狀態直接由 load 取得，不要先設為 [] 再以 Effect 載入。'], ['改變資料格式後，舊使用者的畫面壞掉', '儲存鍵加上版本，讀取時檢查格式，並提供轉換程式。']],
    task: ['完成 reducer 的 updated 分支：把指定 id 的 title 改成 action.title，其他項目維持原物件；其他 action 直接回傳 items。', c`export function reducer(items, action) {
  switch (action.type) {
    case 'updated':
      return items.map(item => (
        item.id === action.id ? { ...item, title: action.title } : item
      ));
    default:
      return items;
  }
}`, ["case 'updated'", 'items.map', 'item.id === action.id', 'title: action.title'], '與 toggled 相同的寫法，只是改變不同欄位。'],
    quiz: ['為什麼「剩餘數量」不另外保存成狀態？', ['數字不能保存', '會占用太多記憶體', '能由 items 計算，另外保存容易不同步', 'React 禁止保存數字'], 2, '只保存最少的資料，其他由計算得到，就不必在每次修改時同步。'],
    test: { cases: ['新增並完成後，剩餘數量應正確。', '只有空白的內容不能新增。', '儲存內容損壞時，仍要能開始使用。'], code: t`import { useReducer, useState } from 'react';

const reducer = (items, a) => (a.type === 'added'
  ? [...items, { id: a.id, title: a.title, done: false }]
  : items.map(i => (i.id === a.id ? { ...i, done: !i.done } : i)));
function load(text) { try { const d = JSON.parse(text); return Array.isArray(d) ? d.filter(i => typeof i?.title === 'string') : []; } catch { return []; } }
function List({ saved = null }) {
  const [items, dispatch] = useReducer(reducer, saved, load);
  const [title, setTitle] = useState('');
  const submit = e => { e.preventDefault(); if (title.trim()) { dispatch({ type: 'added', id: String(items.length), title: title.trim() }); setTitle(''); } };
  return <><form onSubmit={submit}><input aria-label="新項目" value={title} onChange={e => setTitle(e.target.value)} /></form>
    <p>剩餘 {items.filter(i => !i.done).length} 項</p>
    {items.map(i => <label key={i.id}><input type="checkbox" checked={i.done} onChange={() => dispatch({ type: 'toggled', id: i.id })} />{i.title}</label>)}</>;
}

test('新增與完成', async () => {
  render(<List />);
  await userEvent.type(screen.getByLabelText('新項目'), 'JSX{Enter}Hook{Enter}');
  await userEvent.click(screen.getByRole('checkbox', { name: 'JSX' }));
  expect(screen.getByText('剩餘 1 項')).toBeTruthy();
});

test('忽略空白', async () => {
  render(<List />);
  await userEvent.type(screen.getByLabelText('新項目'), '   {Enter}');
  expect(screen.queryAllByRole('checkbox').length).toBe(0);
});

test('儲存內容損壞', () => {
  expect(['{壞掉', 'null', '{"a":1}', '[null,{"title":3}]'].map(load)).toEqual([[], [], [], []]);
  render(<List saved="{壞掉" />);
  expect(screen.getByText('剩餘 0 項')).toBeTruthy();
});`, debug: '在開發者工具的 Application → Local Storage 查看實際內容；手動改成錯誤的 JSON 後重新整理，確認網站仍能開啟。\n\n勾選後跳到別的項目，檢查 key 是否使用固定 id，以及 reducer 是否修改了原陣列。', quiz: ['為什麼 crypto.randomUUID() 不放在 reducer 內？', ['它執行太慢', 'reducer 必須是純函式，相同輸入要得到相同結果', '它只能用於伺服器', '它會產生中文'], 1, 'StrictMode 會執行兩次 reducer；在內部產生隨機值會得到不一致的結果。'] }
  },
  'dashboard-project': {
    why: '儀表板的重點不是圖表數量，而是協助使用者回答問題：目前進度如何、哪些需要處理。先決定每個數字的定義，例如「平均分數」是否包含尚未作答的人，並把計算寫成獨立函式與測試，因為算錯比顯示錯更難發現。\n\n資料以 TanStack Query 取得，可以共用快取、處理載入與錯誤，並在條件改變時重新查詢。queryKey 必須包含所有影響結果的條件；切換條件時使用 placeholderData 保留前一次的內容，避免畫面閃爍。\n\n每個區塊都要處理四種狀態：載入、錯誤、沒有資料與正常。沒有資料時不能顯示 0 分，那會被誤認為真的得到零分。只靠顏色或圖形表達的內容，也要提供文字或表格，讓螢幕閱讀器與色弱使用者能取得相同資訊。篩選條件放在網址，方便分享。',
    code: c`// src/App.jsx
import { keepPreviousData, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

const wait = ms => new Promise(r => { setTimeout(r, ms); });
const database = {
  React: [{ name: '小美', score: 90 }, { name: '小明', score: 70 }, { name: '小華', score: null }],
  Rust: []
};
async function getScores(course) {          // 實際專案改成 fetch
  await wait(200);
  if (!(course in database)) throw new Error('查詢失敗');
  return database[course];
}

export function summarize(rows) {
  const scores = rows.map(r => r.score).filter(s => s !== null);     // 未作答不算 0 分
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  return { total: rows.length, answered: scores.length, average };
}
function Bar({ name, score }) {
  return <li>{name} {score === null ? '未作答' : ´§{score} 分´}<div aria-hidden="true" style={{ width: score ?? 0, height: 6, background: 'teal' }} /></li>;
}
function Report({ course }) {
  const { data, isPending, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['scores', course], queryFn: () => getScores(course), placeholderData: keepPreviousData, retry: false
  });
  if (isPending) return <p>載入中</p>;
  if (isError) return <p role="alert">無法取得資料 <button onClick={() => refetch()}>重試</button></p>;
  if (data.length === 0) return <p>這門課還沒有學生</p>;
  const { total, answered, average } = summarize(data);
  return (
    <section style={{ opacity: isPlaceholderData ? 0.5 : 1 }}>
      <p>平均 {average ?? '—'} 分，已作答 {answered}/{total}</p>
      <ul>{data.map(row => <Bar key={row.name} {...row} />)}</ul>
    </section>
  );
}

const client = new QueryClient();
export default function App() {
  const [course, setCourse] = useState('React');
  return (
    <QueryClientProvider client={client}>
      <label>課程 <select value={course} onChange={e => setCourse(e.target.value)}><option>React</option><option>Rust</option><option>Go</option></select></label>
      <Report course={course} />
    </QueryClientProvider>
  );
}`,
    out: '課程\nReact\nRust\nGo\n載入中\n▶ 等待 0.4 秒\n課程\nReact\nRust\nGo\n平均 80 分，已作答 2/3\n小美 90 分\n小明 70 分\n小華 未作答\n▶ 在「課程」選擇「Rust」\n課程\nReact\nRust\nGo\n這門課還沒有學生\n▶ 在「課程」選擇「Go」\n課程\nReact\nRust\nGo\n無法取得資料 重試',
    walk: ['小華未作答，平均為 (90+70)÷2，不是除以 3。', 'queryKey 包含課程，切換回 React 時會使用快取。', '長條圖以 aria-hidden 隱藏，因為旁邊已有分數文字。', '錯誤只影響報表區塊，使用者仍能切換其他課程。'],
    traps: [['切換課程後，顯示的是前一門課的資料', 'queryKey 沒有包含課程，兩者共用了快取。把所有查詢條件放入 key。'], ['全班都未作答，平均顯示 NaN', '除以零。沒有分數時回傳 null，畫面顯示「—」。']],
    task: ['完成 average(scores)：先排除 null，沒有任何分數時回傳 null，否則回傳四捨五入的平均。', c`export function average(scores) {
  const valid = scores.filter(score => score !== null);
  if (valid.length === 0) return null;
  const sum = valid.reduce((total, score) => total + score, 0);
  return Math.round(sum / valid.length);
}`, ['score !== null', 'valid.length === 0', 'return null', 'Math.round'], '不要用 filter(Boolean)，那會把 0 分也排除。'],
    quiz: ['沒有任何學生作答時，平均分數應該顯示什麼？', ['0', 'NaN', '100', '「—」或「尚無資料」'], 3, '0 是真實的分數，會讓人誤以為學生全都得零分。'],
    test: { cases: ['應正確計算平均與作答人數。', '0 分必須納入，未作答則不納入。', '查詢失敗後，重試應能恢復。'], code: t`import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';

function summarize(rows) {
  const scores = rows.map(r => r.score).filter(s => s !== null);
  return { answered: scores.length, average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null };
}
function Report({ load }) {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['scores'], queryFn: load, retry: false });
  if (isPending) return <p>載入中</p>;
  if (isError) return <button onClick={() => refetch()}>重試</button>;
  return <p>平均 {summarize(data).average ?? '—'}</p>;
}
const show = load => render(<QueryClientProvider client={new QueryClient()}><Report load={load} /></QueryClientProvider>);

test('顯示平均', async () => {
  show(async () => [{ score: 90 }, { score: 70 }, { score: null }]);
  expect(await screen.findByText('平均 80')).toBeTruthy();
});

test('零分與未作答', () => {
  expect(summarize([{ score: 0 }, { score: 100 }])).toEqual({ answered: 2, average: 50 });
  expect(summarize([{ score: null }])).toEqual({ answered: 0, average: null });
});

test('失敗後重試', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue([{ score: 60 }]);
  show(load);
  await userEvent.click(await screen.findByRole('button', { name: '重試' }));
  expect(await screen.findByText('平均 60')).toBeTruthy();
});`, debug: '數字不正確時，先以三到五筆小資料手動計算，再比對函式結果；確認後才檢查圖表。\n\n測試互相影響時，為每個測試建立新的 QueryClient；測試中關閉自動重試，錯誤才會立即出現。', quiz: ['為什麼不能使用 filter(Boolean) 排除未作答的分數？', ['速度太慢', '會連 0 分一起排除', '無法處理陣列', '會改變原資料'], 1, '0 是假值，會被錯誤移除，使平均偏高。'] }
  },
  'react-app-project': {
    why: '這個專案完成一個多頁的 React App：列表、詳細頁、新增表單與測試。頁面切換使用 React Router，網址對應目前位置，因此上一頁、重新整理與分享連結都能正常運作；純 React 專案部署時，伺服器必須把所有網址導向 index.html。\n\n資料存取集中在 api 物件，並由外部傳入，正式環境使用 fetch，測試則傳入假的實作，不需要修改元件。這個界線也讓日後更換後端更容易。\n\n測試採用分層：純函式檢查規則、元件測試檢查互動、少數整合測試從路由開始走完整流程。整合測試使用 createMemoryRouter 指定起始網址，便能直接測試詳細頁與找不到的情況。完成的標準不只是畫面出現，而是失敗時能說明、鍵盤能操作、重新整理不會壞，並且自動檢查全部通過。',
    code: c`// src/api.js
const courses = [{ id: '1', title: 'React', minutes: 90 }];
export const api = {
  list: async () => [...courses],
  get: async id => courses.find(c => c.id === id) ?? null,
  create: async input => { const course = { id: String(courses.length + 1), ...input }; courses.push(course); return course; }
};
// src/validate.js
export function validateCourse({ title, minutes }) {
  const errors = {};
  if (title.trim().length < 2) errors.title = '名稱至少 2 個字';
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) errors.minutes = '時間需為 1 到 600 的整數';
  return errors;
}
// src/App.jsx
import { createBrowserRouter, Form, Link, Outlet, redirect, RouterProvider, useActionData, useLoaderData } from 'react-router';
import { api } from './api.js';
import { validateCourse } from './validate.js';

const Layout = () => <><nav><Link to="/">課程</Link> <Link to="/new">新增課程</Link></nav><Outlet /></>;
function CourseList() {
  const courses = useLoaderData();
  return <ul>{courses.map(c => <li key={c.id}><Link to={´/courses/§{c.id}´}>{c.title}</Link></li>)}</ul>;
}
function CourseDetail() {
  const course = useLoaderData();
  return <h1>{course.title}（{course.minutes} 分鐘）</h1>;
}
function NewCourse() {
  const errors = useActionData() ?? {};
  return (
    <Form method="post">
      <label>名稱 <input name="title" /></label> {errors.title && <span role="alert">{errors.title}</span>}
      <label>分鐘 <input name="minutes" inputMode="numeric" /></label> {errors.minutes && <span role="alert">{errors.minutes}</span>}
      <button>儲存</button>
    </Form>
  );
}
async function createAction({ request }) {
  const form = await request.formData();
  const input = { title: form.get('title'), minutes: Number(form.get('minutes')) };
  const errors = validateCourse(input);
  if (Object.keys(errors).length) return errors;
  return redirect(´/courses/§{(await api.create(input)).id}´);
}
async function courseLoader({ params }) {
  const course = await api.get(params.id);
  if (!course) throw new Response('', { status: 404 });
  return course;
}

export const routes = [{
  path: '/', element: <Layout />, HydrateFallback: () => <p>載入中</p>, children: [
    { index: true, element: <CourseList />, loader: () => api.list() },
    { path: 'new', element: <NewCourse />, action: createAction },
    { path: 'courses/:id', element: <CourseDetail />, loader: courseLoader, errorElement: <p>找不到課程</p> }
  ]
}];
const router = createBrowserRouter(routes);
export default function App() { return <RouterProvider router={router} />; }`,
    out: '課程 新增課程\nReact\n▶ 按「新增課程」\n課程 新增課程\n名稱 分鐘 儲存\n▶ 在「名稱」輸入「Router」\n課程 新增課程\n名稱 分鐘 儲存\n▶ 按「儲存」\n課程 新增課程\n名稱 分鐘 時間需為 1 到 600 的整數 儲存\n▶ 在「分鐘」輸入「45」\n課程 新增課程\n名稱 分鐘 時間需為 1 到 600 的整數 儲存\n▶ 按「儲存」\n課程 新增課程\nRouter（45 分鐘）\n▶ 開啟 /courses/99\n課程 新增課程\n找不到課程',
    walk: ['loader 在進入頁面前取得資料，元件不必自行處理載入 Effect。', 'action 處理表單，驗證失敗時留在原頁，並保留使用者輸入。', '儲存後以 redirect 前往詳細頁，按上一頁不會重複送出。', '找不到課程時拋出 404，導覽列仍然保留。'],
    traps: [['重新整理 /courses/1 出現伺服器的 404', '靜態伺服器沒有這個檔案。設定把未知路徑導向 index.html。'], ['Number("") 得到 0，空白欄位通過檢查', '驗證範圍要排除 0，或先確認欄位不是空字串。']],
    task: ['完成 validateMinutes(value)：將文字轉成數字；不是 1 到 600 的整數時回傳「時間需為 1 到 600 的整數」，否則回傳 null。', c`export function validateMinutes(value) {
  const minutes = Number(value);
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 600;
  return valid ? null : '時間需為 1 到 600 的整數';
}`, ['Number(value)', 'Number.isInteger(minutes)', 'minutes >= 1', 'minutes <= 600', 'null'], 'Number.isInteger 也會排除 NaN 與小數。'],
    quiz: ['測試詳細頁的路由時，createMemoryRouter 有什麼用途？', ['可以指定起始網址，不需要真正的瀏覽器網址列', '讓資料永久保存', '取代所有測試', '加快正式網站'], 0, '它把網址紀錄放在記憶體中，能直接從任何頁面開始測試。'],
    test: { cases: ['從列表點擊後，應進入詳細頁。', '分鐘數的上下限必須正確。', '不存在的課程應顯示說明。'], code: t`import { createMemoryRouter, Link, RouterProvider, useLoaderData } from 'react-router';

const makeRoutes = api => [
  { path: '/', loader: () => api.list(), HydrateFallback: () => null, Component: () => useLoaderData().map(c => <Link key={c.id} to={'/courses/' + c.id}>{c.title}</Link>) },
  { path: '/courses/:id', HydrateFallback: () => null, errorElement: <p>找不到課程</p>, Component: () => <h1>{useLoaderData().title}</h1>,
    loader: async ({ params }) => { const c = await api.get(params.id); if (!c) throw new Response('', { status: 404 }); return c; } }
];
const courses = [{ id: '1', title: 'React' }];
const api = { list: async () => courses, get: async id => courses.find(c => c.id === id) };
const open = path => render(<RouterProvider router={createMemoryRouter(makeRoutes(api), { initialEntries: [path] })} />);
const validMinutes = value => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 600;

test('由列表進入詳細頁', async () => {
  open('/');
  await userEvent.click(await screen.findByRole('link', { name: 'React' }));
  expect((await screen.findByRole('heading')).textContent).toBe('React');
});

test('分鐘數的邊界', () => {
  expect(['', '0', '1', '600', '601', '1.5', 'x'].map(validMinutes)).toEqual([false, false, true, true, false, false, false]);
});

test('不存在的課程', async () => {
  open('/courses/99');
  expect(await screen.findByText('找不到課程')).toBeTruthy();
});`, debug: '頁面沒有更新時，確認使用 Link 或 Form，而不是一般 <a> 與 <form>；後者會重新載入整個網站。\n\n流程測試失敗時，先縮小到單一路由，再檢查 loader 回傳的資料與網址參數型別；params 的值一定是文字。', quiz: ['新增成功後使用 redirect，主要能避免什麼？', ['圖片載入失敗', '型別錯誤', '重新整理或返回時重複送出表單', '網路中斷'], 2, '瀏覽器紀錄停在新的詳細頁，不會再次送出同一筆資料。'] }
  },
  'content-platform': {
    why: '內容平台的核心是發布流程：草稿、審核、發布與下架。草稿不能出現在列表、搜尋、sitemap 或直接輸入網址的頁面。最可靠的做法是把「只取得已發布內容」寫在資料存取函式中，所有頁面都經過它，而不是在每個頁面各自過濾。\n\n已發布文章的網址應保持穩定。修改標題時不要自動改變 slug；必須更改時，保留舊網址並轉址到新位置。搜尋先從簡單做法開始：正規化大小寫與空白後比對標題、摘要與標籤；內容增多後，再使用資料庫全文檢索或專門的搜尋服務。\n\n閱讀多、修改少，適合預先產生並快取，發布時只讓該篇文章與列表失效。若使用 Markdown，內容由可信任的作者撰寫也應過濾 HTML。另外提供 sitemap、正確的 metadata 與結構化標題，讓搜尋引擎與輔助技術都能理解內容。',
    code: c`// 檔案：lib/articles.js
const rows = [
  { slug: 'jsx-basics', title: 'JSX 入門', tags: ['react'], status: 'published', publishedAt: '2026-01-10', body: 'JSX 用來描述畫面。' },
  { slug: 'hooks', title: 'Hook 指南', tags: ['react', '狀態'], status: 'published', publishedAt: '2026-02-01', body: 'Hook 讓函式擁有狀態。' },
  { slug: 'draft-next', title: 'Next.js 草稿', tags: ['next'], status: 'draft', publishedAt: null, body: '尚未完成' },
  { slug: 'future', title: '預約文章', tags: ['react'], status: 'published', publishedAt: '2999-01-01', body: '稍後公開' }
];
const redirects = { 'jsx-intro': 'jsx-basics' };
const today = () => new Date().toISOString().slice(0, 10);
const isPublic = a => a.status === 'published' && a.publishedAt <= today();
const normalize = text => text.normalize('NFKC').toLowerCase().trim();

export async function listArticles(query = '') {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return rows.filter(isPublic)
    .filter(a => { const text = normalize([a.title, ...a.tags].join(' ')); return words.every(w => text.includes(w)); })
    .toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
export async function getArticle(slug) {
  return rows.find(a => a.slug === slug && isPublic(a)) ?? null;
}
export const getRedirect = slug => (Object.hasOwn(redirects, slug) ? redirects[slug] : null);
// 檔案：app/page.jsx
import Form from 'next/form';
import Link from 'next/link';
import { listArticles } from '../lib/articles';

export default async function Page({ searchParams }) {
  const { q = '' } = await searchParams;
  const articles = await listArticles(String(q));
  return (
    <>
      <Form action="/"><label>搜尋 <input name="q" defaultValue={q} /></label> <button>送出</button></Form>
      {articles.length === 0 && <p>找不到相關文章</p>}
      <ul>{articles.map(a => <li key={a.slug}><Link href={´/articles/§{a.slug}´}>{a.title}</Link></li>)}</ul>
    </>
  );
}
// 檔案：app/articles/[slug]/page.jsx
import { notFound, permanentRedirect } from 'next/navigation';
import { getArticle, getRedirect } from '../../../lib/articles';

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const target = getRedirect(slug);
  if (target) permanentRedirect(´/articles/§{target}´);
  const article = await getArticle(slug);
  if (!article) notFound();
  return <article><h1>{article.title}</h1><time dateTime={article.publishedAt}>{article.publishedAt}</time><p>{article.body}</p></article>;
}
// 檔案：app/not-found.jsx
export default function NotFound() { return <p>找不到文章</p>; }`,
    out: '▶ 開啟 /\n搜尋 送出\nHook 指南\nJSX 入門\n▶ 在「搜尋」輸入「ＪＳＸ react」\n搜尋 送出\nHook 指南\nJSX 入門\n▶ 按「送出」\n搜尋 送出\nJSX 入門\n▶ 開啟 /?q=草稿\n搜尋 送出\n找不到相關文章\n▶ 開啟 /articles/jsx-intro\nJSX 入門\n2026-01-10\nJSX 用來描述畫面。\n▶ 開啟 /articles/draft-next\n找不到文章\n▶ 開啟 /articles/future\n找不到文章',
    walk: ['草稿與預約文章都由 isPublic 排除，列表與詳細頁使用同一個規則。', 'NFKC 把全形的 ＪＳＸ 轉成半形，再與小寫內容比對。', '搜尋條件放在網址，可以分享與返回。', '舊網址 jsx-intro 以永久轉址前往新網址。'],
    traps: [['列表已隱藏草稿，直接輸入網址卻能看到', '只在列表過濾。把發布條件放進共用的資料存取函式。'], ['修改標題後，外部連結全部失效', 'slug 隨標題改變。固定 slug，或建立舊網址到新網址的對應。']],
    task: ['完成 isPublic(article, today)：status 必須是 "published"，而且 publishedAt 不是空值，並早於或等於 today（皆為 YYYY-MM-DD 文字）。', c`export function isPublic(article, today) {
  return article.status === 'published'
    && Boolean(article.publishedAt)
    && article.publishedAt <= today;
}`, ["article.status === 'published'", 'article.publishedAt <= today'], '固定格式的 YYYY-MM-DD 可以直接比較先後。'],
    quiz: ['「只顯示已發布文章」的規則應放在哪裡最可靠？', ['每個頁面各自過濾', '所有頁面共用的資料存取函式', '只放在搜尋頁', 'CSS 隱藏草稿'], 1, '集中在一處，新增頁面、sitemap 或 API 時就不會遺漏。'],
    test: { cases: ['搜尋應忽略大小寫與全形差異。', '發布日期是今天時應立即公開。', '草稿不能從任何途徑取得。'], code: u`const normalize = text => text.normalize('NFKC').toLowerCase().trim();
const isPublic = (a, today) => a.status === 'published' && Boolean(a.publishedAt) && a.publishedAt <= today;
const makeStore = (rows, today) => ({
  list: (query = '') => rows.filter(a => isPublic(a, today) && normalize(query).split(/\s+/).every(w => normalize(a.title).includes(w))),
  get: slug => rows.find(a => a.slug === slug && isPublic(a, today)) ?? null
});
const store = makeStore([
  { slug: 'jsx', title: 'JSX 入門', status: 'published', publishedAt: '2026-03-01' },
  { slug: 'draft', title: 'JSX 草稿', status: 'draft', publishedAt: null },
  { slug: 'later', title: 'JSX 進階', status: 'published', publishedAt: '2026-03-02' }
], '2026-03-01');

test('搜尋的正規化', () => {
  expect(store.list(' ｊｓｘ ').map(a => a.slug)).toEqual(['jsx']);
  expect(store.list('jsx 入門').length).toBe(1);
  expect(store.list('vue')).toEqual([]);
});

test('發布日期的邊界', () => {
  const a = { status: 'published', publishedAt: '2026-03-01' };
  expect(['2026-02-28', '2026-03-01', '2026-03-02'].map(day => isPublic(a, day))).toEqual([false, true, true]);
});

test('草稿不公開', () => {
  expect(store.get('draft')).toBeNull();
  expect(store.get('later')).toBeNull();
  expect(store.list('草稿')).toEqual([]);
});`, debug: '發布後看不到文章，依序檢查：狀態、發布日期的時區、快取標籤是否失效。伺服器通常使用 UTC，與臺灣相差 8 小時。\n\n搜尋結果異常時，印出正規化後的文字，確認是否有不可見的字元。', quiz: ['文章必須更換網址時，應該怎麼做？', ['直接刪除舊網址', '保留舊網址並永久轉址到新網址', '兩個網址都顯示不同內容', '要求讀者自行尋找'], 1, '永久轉址讓外部連結繼續有效，並讓搜尋引擎更新索引。'] }
  },
  'commerce-platform': {
    why: '商務系統最重要的是金額與庫存正確。第一條規則：價格由伺服器決定。用戶端只能送出商品編號與數量，伺服器再查詢目前價格計算總額，否則使用者修改請求就能以 1 元購買。金額以最小單位的整數計算，避免浮點誤差。\n\n第二條規則：重複請求只能產生一筆訂單。使用者可能連按兩次，或因網路逾時而重試，因此每次結帳由用戶端產生 idempotency key，伺服器遇到相同的 key 時回傳原本的訂單。庫存則在資料庫交易中扣除，並以條件更新避免超賣。\n\n第三條規則：付款結果以金流商的 Webhook 為準，不能依賴使用者是否回到完成頁。訂單使用明確的狀態，例如待付款、已付款、已取消，並限制允許的轉換；逾時未付款時釋放庫存。訂單還要保存當時的品名與價格，日後商品改價，歷史訂單仍然正確。',
    code: c`// 檔案：lib/shop.js
export const products = globalThis.demoProducts ??= new Map([['book', { name: 'React 書', price: 580, stock: 3 }]]);
const orders = globalThis.demoOrders ??= new Map();

export class OrderError extends Error {}
// 示範用記憶體保存；正式環境把整個函式放進資料庫交易
export function placeOrder({ key, items, userId }) {
  const existing = orders.get(´§{userId}:§{key}´);
  if (existing) return existing;                       // 重複請求回傳同一筆
  if (!key || !Array.isArray(items) || items.length === 0) throw new OrderError('訂單內容不完整');

  const lines = items.map(({ productId, quantity }) => {
    const product = products.get(productId);
    if (!product) throw new OrderError('商品不存在');
    if (!Number.isInteger(quantity) || quantity < 1) throw new OrderError('數量不正確');
    if (product.stock < quantity) throw new OrderError(´「§{product.name}」庫存不足´);
    return { productId, name: product.name, price: product.price, quantity };   // 保存當時價格
  });
  for (const line of lines) products.get(line.productId).stock -= line.quantity;
  const order = { id: orders.size + 1, status: 'pending', lines, total: lines.reduce((s, l) => s + l.price * l.quantity, 0) };
  orders.set(´§{userId}:§{key}´, order);
  return order;
}
// 檔案：app/api/orders/route.js
import { OrderError, placeOrder, products } from '../../../lib/shop';

export async function POST(request) {
  try {
    const { items, key } = await request.json();
    const order = placeOrder({ items, key, userId: 'u1' });      // userId 應由 session 取得
    return Response.json({ order, stock: products.get('book').stock }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message }, { status: 400 });
    throw error;                                       // 非預期錯誤交給監控
  }
}
// 檔案：app/page.jsx
'use client';
import { useState } from 'react';

export default function Checkout() {
  const [key, setKey] = useState('checkout-1');        // 每次新的結帳才更換
  const [message, setMessage] = useState('尚未結帳');
  async function send(body) {
    const response = await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ key, ...body }) });
    const { order, stock, error } = await response.json();
    setMessage(error ?? ´訂單 §{order.id}：§{order.total} 元，剩餘庫存 §{stock}´);
  }
  return (
    <>
      <button onClick={() => send({ items: [{ productId: 'book', quantity: 2, price: 1 }] })}>購買兩本</button>
      <button onClick={() => setKey('checkout-2')}>開始新的結帳</button>
      <p>{key}：{message}</p>
    </>
  );
}`,
    out: '▶ 開啟 /\n購買兩本 開始新的結帳\ncheckout-1：尚未結帳\n▶ 按「購買兩本」\n購買兩本 開始新的結帳\ncheckout-1：訂單 1：1160 元，剩餘庫存 1\n▶ 按 2 次「購買兩本」\n購買兩本 開始新的結帳\ncheckout-1：訂單 1：1160 元，剩餘庫存 1\n▶ 按「開始新的結帳」\n購買兩本 開始新的結帳\ncheckout-2：訂單 1：1160 元，剩餘庫存 1\n▶ 按「購買兩本」\n購買兩本 開始新的結帳\ncheckout-2：「React 書」庫存不足',
    walk: ['請求中的 price: 1 完全被忽略，總額依伺服器價格計算為 1160。', '相同的 key 重複送出，訂單與庫存都沒有改變。', '先檢查所有商品，再開始扣庫存，不會只扣一部分。', 'orders 的鍵包含 userId，不同使用者的 key 不會互相衝突。'],
    traps: [['使用者付款後關閉視窗，訂單仍顯示未付款', '只在完成頁更新狀態。改由驗證過簽章的 Webhook 更新。'], ['0.1 + 0.2 使總額出現小數誤差', '以分為單位的整數計算；需要折扣時，明確規定進位方式與分攤順序。']],
    task: ['完成 calculateTotal(items, priceById)：忽略用戶端價格，以 priceById.get(productId) 計算；商品不存在時拋出「商品不存在」。', c`export function calculateTotal(items, priceById) {
  return items.reduce((total, item) => {
    const price = priceById.get(item.productId);
    if (price === undefined) throw new Error('商品不存在');
    return total + price * item.quantity;
  }, 0);
}`, ['priceById.get(item.productId)', '商品不存在', 'price * item.quantity'], '以 undefined 判斷，免費商品的價格 0 仍然有效。'],
    quiz: ['idempotency key 解決什麼問題？', ['讓價格變便宜', '加密信用卡號', '同一次結帳重複送出時，只建立一筆訂單', '自動增加庫存'], 2, '相同的 key 代表同一個操作，伺服器回傳第一次的結果。'],
    test: { cases: ['總額必須使用伺服器價格。', '購買數量剛好等於庫存時應成功，多一件則失敗。', '任何一項失敗時，所有庫存都不能改變。'], code: u`function createShop() {
  const products = new Map([['book', { price: 580, stock: 3 }], ['pen', { price: 30, stock: 1 }]]);
  const orders = new Map();
  const stock = () => [...products.values()].map(p => p.stock);
  function place(key, items) {
    if (orders.has(key)) return orders.get(key);
    for (const { id, quantity } of items) {
      if (!Number.isInteger(quantity) || quantity < 1) throw new Error('數量不正確');
      if ((products.get(id)?.stock ?? 0) < quantity) throw new Error('庫存不足');
    }
    for (const { id, quantity } of items) products.get(id).stock -= quantity;
    const order = { id: orders.size + 1, total: items.reduce((s, i) => s + products.get(i.id).price * i.quantity, 0) };
    orders.set(key, order);
    return order;
  }
  return { place, stock };
}

test('使用伺服器價格，重複請求只成立一次', () => {
  const shop = createShop();
  const items = [{ id: 'book', quantity: 2, price: 1 }];
  expect(shop.place('k1', items).total).toBe(1160);
  expect(shop.place('k1', items).id).toBe(1);
  expect(shop.stock()).toEqual([1, 1]);
});

test('庫存與數量的邊界', () => {
  expect(createShop().place('k', [{ id: 'book', quantity: 3 }]).total).toBe(1740);
  expect(() => createShop().place('k', [{ id: 'book', quantity: 4 }])).toThrow('庫存不足');
  const attempt = quantity => () => createShop().place('k', [{ id: 'book', quantity }]);
  expect(attempt(0)).toThrow('數量不正確');
  expect(attempt(-1)).toThrow('數量不正確');
  expect(attempt(1.5)).toThrow('數量不正確');
});

test('部分失敗不扣庫存', () => {
  const shop = createShop();
  expect(() => shop.place('k', [{ id: 'book', quantity: 1 }, { id: 'pen', quantity: 2 }])).toThrow('庫存不足');
  expect(shop.stock()).toEqual([3, 1]);
});`, debug: '金額不符時，依訂單明細的「當時價格 × 數量」重新計算，並比對折扣規則的版本；不要以商品目前價格推算。\n\n重複扣款時，確認重試使用同一個 key，並檢查資料庫是否有唯一限制。', quiz: ['為什麼訂單要保存購買時的商品名稱與價格？', ['讓資料庫變大', '方便修改價格', '避免建立商品資料', '商品改名或改價後，歷史訂單仍要正確'], 3, '訂單是當時交易的紀錄，不能隨商品資料改變。'] }
  },
  'realtime-collaboration': {
    why: '多人同時編輯時，若以最後送出的內容直接覆蓋，先前的修改就會消失。最基本的保護是版本號：讀取時取得版本，儲存時一併送出，伺服器只在版本相同時接受，否則回傳衝突與最新內容，由使用者決定如何處理。\n\n即時同步通常使用 WebSocket 或代管服務傳送事件。連線一定會中斷，因此重新連線時，要以最後收到的版本補上遺漏的事件，或重新取得完整內容；事件也可能重複或順序顛倒，套用前必須檢查版本。\n\n為了讓操作感覺立即，可以先更新畫面（樂觀更新），失敗時再還原並說明原因，React 的 useOptimistic 就是用於此。若需要多人同時編輯同一段文字，應採用 Yjs 等 CRDT 套件，不要自行設計合併演算法。在線名單與游標位置屬於暫時資料，不需要存入資料庫，但要設定逾時，避免離線者一直留在名單。',
    code: c`// src/server.js（在記憶體中模擬伺服器與推播）
let doc = { version: 1, text: '初稿' };
const listeners = new Set();
export const server = {
  read: () => doc,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  async save({ baseVersion, text }) {
    await new Promise(r => { setTimeout(r, 200); });
    if (baseVersion !== doc.version) return { ok: false, latest: doc };     // 版本不符，不覆蓋
    doc = { version: doc.version + 1, text };
    listeners.forEach(notify => notify());
    return { ok: true, latest: doc };
  }
};
// src/App.jsx
import { useOptimistic, useState, useSyncExternalStore, useTransition } from 'react';
import { server } from './server.js';

function Editor({ user }) {
  const live = useSyncExternalStore(server.subscribe, server.read);
  const [base, setBase] = useState(live);              // 開始編輯時的版本
  const [draft, setDraft] = useState(live.text);
  const [conflict, setConflict] = useState(false);
  const [status, setOptimistic] = useOptimistic(´版本 §{base.version}´, (_, next) => next);
  const [, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      setOptimistic('儲存中');                          // 立即反應，結束後自動還原
      const { ok, latest } = await server.save({ baseVersion: base.version, text: draft });
      if (ok) setBase(latest);
      setConflict(!ok);
    });
  }
  function useLatest() { setBase(live); setDraft(live.text); setConflict(false); }

  return (
    <section>
      <label>{user} <input value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <button onClick={save}>{user}儲存</button>
      <p>{status}{live.version > base.version && '（有新版本）'}</p>
      {conflict && <p role="alert">內容已被修改為「{live.text}」 <button onClick={useLatest}>採用最新內容</button></p>}
    </section>
  );
}

export default function App() {
  return <><Editor user="小美" /><Editor user="小明" /></>;
}`,
    out: '小美 小美儲存\n版本 1\n小明 小明儲存\n版本 1\n▶ 在「小美」輸入「小美的內容」\n小美 小美儲存\n版本 1\n小明 小明儲存\n版本 1\n▶ 按「小美儲存」\n小美 小美儲存\n儲存中\n小明 小明儲存\n版本 1\n▶ 等待 0.4 秒\n小美 小美儲存\n版本 2\n小明 小明儲存\n版本 1（有新版本）\n▶ 按「小明儲存」\n小美 小美儲存\n版本 2\n小明 小明儲存\n儲存中（有新版本）\n▶ 等待 0.4 秒\n小美 小美儲存\n版本 2\n小明 小明儲存\n版本 1（有新版本）\n內容已被修改為「小美的內容」 採用最新內容\n▶ 按「採用最新內容」\n小美 小美儲存\n版本 2\n小明 小明儲存\n版本 2',
    walk: ['小明仍以版本 1 儲存，伺服器拒絕，小美的內容沒有被覆蓋。', '收到新版本時只顯示提示，不會直接取代小明正在輸入的文字。', 'useOptimistic 在非同步動作結束後，自動回到實際狀態。', '衝突時由使用者選擇，草稿在按下按鈕前都會保留。'],
    traps: [['收到推播就直接更新輸入框，使用者打到一半的內容消失', '分開保存草稿與伺服器版本。使用者正在編輯時，只提示有更新。'], ['網路恢復後，內容缺少中間的修改', '只接收後續事件。以最後的版本向伺服器補取，或重新載入完整內容。']],
    task: ['完成 applyEvent(doc, event)：event.version 小於等於 doc.version 時回傳原本的 doc；剛好多 1 時回傳更新後的 { version, text }；中間有遺漏時回傳 null，表示需要重新載入。', c`export function applyEvent(doc, event) {
  if (event.version <= doc.version) return doc;
  if (event.version !== doc.version + 1) return null;
  return { version: event.version, text: event.text };
}`, ['event.version <= doc.version', 'return doc', 'doc.version + 1', 'return null', 'text: event.text'], '依序處理重複、遺漏與正常三種情況。'],
    quiz: ['儲存時附上 baseVersion 的目的是什麼？', ['偵測讀取之後，內容是否已被他人修改', '壓縮文字', '顯示在線人數', '決定字型'], 0, '版本不同代表有人先儲存，伺服器便能拒絕覆蓋並回報衝突。'],
    test: { cases: ['依順序的事件應更新內容。', '重複的事件不能再次套用，遺漏時要重新載入。', '兩人以相同版本儲存，只能有一人成功。'], code: u`function applyEvent(doc, event) {
  if (event.version <= doc.version) return doc;
  if (event.version !== doc.version + 1) return null;
  return { version: event.version, text: event.text };
}
function createDocument(text) {
  let doc = { version: 1, text };
  return {
    read: () => doc,
    save({ baseVersion, text: next }) {
      if (baseVersion !== doc.version) return { ok: false, latest: doc };
      doc = { version: doc.version + 1, text: next };
      return { ok: true, latest: doc };
    }
  };
}

test('套用下一個事件', () => {
  expect(applyEvent({ version: 1, text: 'A' }, { version: 2, text: 'B' })).toEqual({ version: 2, text: 'B' });
});

test('重複與遺漏', () => {
  const doc = { version: 3, text: 'C' };
  expect(applyEvent(doc, { version: 3, text: 'X' })).toBe(doc);
  expect(applyEvent(doc, { version: 2, text: 'X' })).toBe(doc);
  expect(applyEvent(doc, { version: 5, text: 'X' })).toBeNull();
});

test('同時儲存', () => {
  const document = createDocument('初稿');
  const results = ['小美', '小明'].map(text => document.save({ baseVersion: 1, text }).ok);
  expect(results).toEqual([true, false]);
  expect(document.read()).toEqual({ version: 2, text: '小美' });
});`, debug: '以兩個瀏覽器視窗重現，並在 Network 面板模擬離線；記錄每個事件的版本，就能找出重複或遺漏。\n\n畫面閃回舊內容時，檢查較晚完成的回應是否覆蓋了較新的版本。', quiz: ['需要多人同時編輯同一段文字時，較好的選擇是什麼？', ['每秒覆蓋一次全文', '自行撰寫合併程式', '使用 Yjs 等成熟的 CRDT 套件', '禁止輸入中文'], 2, '並行編輯的合併非常容易出錯，成熟套件已處理離線、順序與復原。'] }
  },
  'multi-tenant-saas': {
    why: '多租戶系統讓許多學校或公司共用同一套程式，最嚴重的錯誤是看到別人的資料。因此每一筆業務資料都要有 tenantId，每一次查詢也必須以它為條件。\n\n不能依賴每位開發者都記得加上條件。建立以租戶為範圍的 repository：先以使用者與租戶取得存取物件，之後所有查詢自動限制範圍。資料庫再以 Row Level Security 作為第二層保護，即使程式遺漏條件，也不會傳回其他租戶的資料。\n\n網址中的租戶名稱只是使用者的要求，不代表有權限；每次都要查詢該使用者是否為成員及其角色。讀取其他租戶的資料時回傳 404 而不是 403，避免透露資料存在。快取鍵、檔案路徑、背景工作與搜尋索引也都要包含租戶。方案限制（例如人數上限）應在伺服器以交易檢查，並保留操作紀錄，方便客戶追查。',
    code: c`// 檔案：lib/tenant.js
const memberships = [
  { userId: 'amy', tenant: 'north', role: 'admin' },
  { userId: 'amy', tenant: 'south', role: 'viewer' }
];
const reports = [
  { id: 1, tenant: 'north', title: '北校報表' },
  { id: 2, tenant: 'south', title: '南校報表' },
  { id: 3, tenant: 'west', title: '西校報表' }
];
const permissions = { admin: ['read', 'delete'], viewer: ['read'] };

// 唯一的入口：沒有成員資格，就拿不到任何查詢方法
export function openTenant(userId, tenant) {
  const member = memberships.find(m => m.userId === userId && m.tenant === tenant);
  if (!member) return null;
  const can = action => permissions[member.role].includes(action);
  const own = report => report.tenant === tenant;      // 所有查詢共用的範圍
  return {
    role: member.role, can,
    listReports: () => reports.filter(own),
    getReport: id => reports.find(r => r.id === id && own(r)) ?? null
  };
}
export const myTenants = userId => memberships.filter(m => m.userId === userId).map(m => m.tenant);
// 檔案：app/page.jsx
import Link from 'next/link';
import { myTenants } from '../lib/tenant';
export default function Page() { return <nav>{myTenants('amy').map(t => <p key={t}><Link href={´/t/§{t}´}>{t}</Link></p>)}</nav>; }
// 檔案：app/t/[tenant]/page.jsx
import { notFound } from 'next/navigation';
import { openTenant } from '../../../lib/tenant';

export default async function TenantPage({ params }) {
  const { tenant } = await params;
  const scope = openTenant('amy', tenant);              // 使用者應由 session 取得
  if (!scope) notFound();
  return (
    <>
      <h1>{tenant}（{scope.role}）</h1>
      <ul>{scope.listReports().map(r => <li key={r.id}>{r.title} {scope.can('delete') && <button>刪除</button>}</li>)}</ul>
    </>
  );
}
// 檔案：app/t/[tenant]/reports/[id]/page.jsx
import { notFound } from 'next/navigation';
import { openTenant } from '../../../../../lib/tenant';

export default async function ReportPage({ params }) {
  const { tenant, id } = await params;
  const report = openTenant('amy', tenant)?.getReport(Number(id));
  if (!report) notFound();
  return <h1>{report.title}</h1>;
}
// 檔案：app/not-found.jsx
export default function NotFound() { return <p>找不到內容</p>; }`,
    out: '▶ 開啟 /\nnorth\nsouth\n▶ 按「north」\nnorth（admin）\n北校報表 刪除\n▶ 開啟 /t/south\nsouth（viewer）\n南校報表\n▶ 開啟 /t/west\n找不到內容\n▶ 開啟 /t/north/reports/1\n北校報表\n▶ 開啟 /t/north/reports/2\n找不到內容',
    walk: ['同一位使用者在不同租戶可以有不同角色。', '/t/north/reports/2 屬於南校，即使 amy 也是南校成員，仍不能由北校的網址取得。', 'openTenant 回傳 null 時，沒有任何查詢方法可用。', '畫面隱藏刪除按鈕只是輔助，刪除的 action 也必須檢查 scope.can。'],
    traps: [['以 /reports/2 查詢時只比對 id', '任何人改變編號就能看到其他租戶。查詢條件一律同時包含 tenantId。'], ['切換租戶後，仍看到前一個租戶的資料', '快取鍵沒有包含租戶。將 tenant 加入 cacheTag、queryKey 與檔案路徑。']],
    task: ['完成 findReport(db, tenantId, id)：呼叫 db.reports.findFirst，where 必須同時包含 id 與 tenantId，找不到時回傳 null。', c`export async function findReport(db, tenantId, id) {
  const report = await db.reports.findFirst({
    where: { id, tenantId }
  });
  return report ?? null;
}`, ['db.reports.findFirst', 'where: { id, tenantId }', '?? null'], 'tenantId 來自已驗證的成員資格，不是直接使用網址的值。'],
    quiz: ['使用者查詢其他租戶的報表編號時，為什麼建議回傳 404？', ['404 速度較快', '403 不能顯示中文', '避免透露該編號的資料確實存在', '讓搜尋引擎收錄'], 2, '403 等於告訴對方資料存在，只是沒有權限，會洩漏資訊。'],
    test: { cases: ['成員只能看到自己租戶的資料。', '方案人數剛好達到上限時，不能再加入。', '非成員與跨租戶的編號都必須被拒絕。'], code: u`const reports = [{ id: 1, tenant: 'north' }, { id: 2, tenant: 'south' }];
const members = [{ userId: 'amy', tenant: 'north', role: 'admin' }, { userId: 'bob', tenant: 'south', role: 'viewer' }];
function openTenant(userId, tenant) {
  const member = members.find(m => m.userId === userId && m.tenant === tenant);
  if (!member) return null;
  return { list: () => reports.filter(r => r.tenant === tenant), get: id => reports.find(r => r.id === id && r.tenant === tenant) ?? null };
}
const canInvite = (count, limit) => count < limit;

test('限制在自己的租戶', () => {
  expect(openTenant('amy', 'north').list().map(r => r.id)).toEqual([1]);
  expect(openTenant('bob', 'south').list().map(r => r.id)).toEqual([2]);
});

test('人數上限', () => {
  expect([4, 5, 6].map(count => canInvite(count, 5))).toEqual([true, false, false]);
});

test('拒絕跨租戶存取', () => {
  expect(openTenant('amy', 'south')).toBeNull();
  expect(openTenant('amy', 'north').get(2)).toBeNull();
  expect(openTenant('unknown', 'north')).toBeNull();
});`, debug: '為每個讀寫函式建立「甲租戶使用者存取乙租戶資料」的測試，並在測試資料中固定放入兩個以上的租戶。\n\n只有一個租戶的測試資料，即使漏寫條件也會通過，無法發現問題。', quiz: ['Row Level Security 在這裡的作用是什麼？', ['讓畫面更美觀', '程式遺漏租戶條件時，由資料庫再次阻擋', '取代登入功能', '自動備份資料'], 1, '它是第二道防線；程式仍應明確限制範圍，兩者互相補強。'] }
  },
  'react-next-capstone': {
    why: '總整專案要展示的不是用了多少技術，而是能完成一個別人可以使用、維護與復原的產品。先寫一頁規格：解決誰的什麼問題、三個主要流程、哪些暫時不做，以及如何判斷成功。再依「資料與權限→核心流程→畫面→測試→部署」分段完成，每一段都保持可以執行。\n\n這個範例是課程報名，串連前面的內容：伺服器元件讀取資料、Server Action 驗證與授權、領域函式決定規則、操作紀錄，以及明確的錯誤訊息。規則集中在不依賴框架的 enroll 函式，因此能快速測試所有情況，頁面與 action 則保持簡短。\n\n交付前以清單檢查：未登入與越權、重複送出、名額邊界、空資料與錯誤畫面、鍵盤操作、手機版面、效能、環境變數、備份與復原。README 要能讓沒有參與的人在十分鐘內執行專案。最後記錄做過的取捨與已知限制，這比宣稱完美更有說服力。',
    code: c`// 檔案：lib/domain.js（規則：不依賴 Next.js 與資料庫）
export const messages = { login: '請先登入', missing: '找不到課程', closed: '報名已截止', duplicate: '你已經報名', full: '名額已滿' };
export function enroll({ user, course, enrollments, now }) {
  if (!user) return { error: 'login' };
  if (!course) return { error: 'missing' };
  if (now >= course.closesAt) return { error: 'closed' };
  if (enrollments.some(e => e.userId === user.id)) return { error: 'duplicate' };
  if (enrollments.length >= course.seats) return { error: 'full' };
  return { enrollment: { courseId: course.id, userId: user.id, at: now } };
}
// 檔案：lib/store.js（示範用記憶體；正式環境改成資料庫交易）
export const store = globalThis.demoStore ??= {
  courses: [
    { id: 'react', title: 'React', seats: 1, closesAt: Date.UTC(2999, 0, 1) },
    { id: 'go', title: 'Go', seats: 5, closesAt: Date.UTC(2020, 0, 1) }
  ],
  enrollments: [], audit: []
};
export const enrollmentsOf = id => store.enrollments.filter(e => e.courseId === id);
// 檔案：app/actions.js
'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { enroll, messages } from '../lib/domain';
import { enrollmentsOf, store } from '../lib/store';

export async function switchUser(formData) {           // 示範登入；正式環境使用簽章的 session
  (await cookies()).set('user', String(formData.get('user')), { httpOnly: true, sameSite: 'lax' });
}
export async function enrollAction(previous, formData) {
  const id = (await cookies()).get('user')?.value;
  const courseId = String(formData.get('courseId'));
  const { enrollment, error } = enroll({
    user: id ? { id } : null, course: store.courses.find(c => c.id === courseId), enrollments: enrollmentsOf(courseId), now: Date.now()
  });
  store.audit.push({ action: 'enroll', user: id ?? null, courseId, result: error ?? 'ok' });
  if (error) return { error: messages[error] };
  store.enrollments.push(enrollment);
  revalidatePath('/');
  return { message: '報名成功' };
}
// 檔案：app/EnrollForm.jsx
'use client';
import { useActionState } from 'react';
import { enrollAction } from './actions';

export function EnrollForm({ course, left }) {
  const [state, action, pending] = useActionState(enrollAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="courseId" value={course.id} />
      {course.title}（剩 {left}） <button disabled={pending}>報名{course.title}</button>
      {state.error && <span role="alert"> {state.error}</span>}{state.message && <span role="status"> {state.message}</span>}
    </form>
  );
}
// 檔案：app/page.jsx
import { enrollmentsOf, store } from '../lib/store';
import { switchUser } from './actions';
import { EnrollForm } from './EnrollForm';

export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <main>
      <form action={switchUser}>{['小美', '小明'].map(u => <button key={u} name="user" value={u}>{u}</button>)}</form>
      {store.courses.map(({ id, title, seats }) => <EnrollForm key={id} course={{ id, title }} left={seats - enrollmentsOf(id).length} />)}
      <p>紀錄：{store.audit.map(a => ´§{a.user ?? '訪客'}:§{a.result}´).join('、') || '無'}</p>
    </main>
  );
}`,
    out: '▶ 開啟 /\n小美 小明\nReact（剩 1） 報名React\nGo（剩 5） 報名Go\n紀錄：無\n▶ 按「報名React」\n小美 小明\nReact（剩 1） 報名React 請先登入\nGo（剩 5） 報名Go\n紀錄：無\n▶ 按「小美」\n小美 小明\nReact（剩 1） 報名React 請先登入\nGo（剩 5） 報名Go\n紀錄：訪客:login\n▶ 按「報名React」\n小美 小明\nReact（剩 0） 報名React 報名成功\nGo（剩 5） 報名Go\n紀錄：訪客:login、小美:ok\n▶ 按「報名Go」\n小美 小明\nReact（剩 0） 報名React 報名成功\nGo（剩 5） 報名Go 報名已截止\n紀錄：訪客:login、小美:ok\n▶ 按「小明」\n小美 小明\nReact（剩 0） 報名React 報名成功\nGo（剩 5） 報名Go 報名已截止\n紀錄：訪客:login、小美:ok、小美:closed\n▶ 按「報名React」\n小美 小明\nReact（剩 0） 報名React 名額已滿\nGo（剩 5） 報名Go 報名已截止\n紀錄：訪客:login、小美:ok、小美:closed',
    walk: ['enroll 依固定順序檢查，並回傳代碼；顯示文字集中在 messages。', '時間由外部傳入，因此能測試剛好截止的瞬間。', '失敗的嘗試也寫入操作紀錄，但不包含敏感資料。', '示範使用記憶體，重新啟動就會消失；上線前必須改用資料庫交易與真正的登入。'],
    traps: [['一開始就加入許多功能，最後沒有一項完整', '先完成一條從登入到報名成功的流程，包含錯誤與測試，再增加下一項。'], ['展示時正常，兩人同時報名卻超過名額', '先讀取再寫入會產生競態。正式環境以交易與唯一限制保護，並測試並行請求。']],
    task: ['完成 enroll({ user, course, enrollments })：依序檢查未登入（login）、已報名（duplicate）、名額已滿（full），失敗時回傳 { error }，成功時回傳 { enrollment: { courseId, userId } }。', c`export function enroll({ user, course, enrollments }) {
  if (!user) return { error: 'login' };
  if (enrollments.some(e => e.userId === user.id)) return { error: 'duplicate' };
  if (enrollments.length >= course.seats) return { error: 'full' };
  return { enrollment: { courseId: course.id, userId: user.id } };
}`, ["error: 'login'", "error: 'duplicate'", 'enrollments.length >= course.seats', "error: 'full'", 'userId: user.id'], '先檢查是否已報名，滿額時才會得到較正確的說明。'],
    quiz: ['把報名規則寫成不依賴 Next.js 的函式，最大的好處是什麼？', ['可以快速測試各種情況，並在不同入口重用', '不需要資料庫', '畫面會自動產生', '可以省略授權'], 0, '頁面、API 或背景工作都能使用同一套規則，結果一致。'],
    test: { cases: ['符合條件時應建立正確的報名資料。', '截止時間與最後一個名額的邊界必須正確。', '未登入、重複與額滿都要得到對應的原因。'], code: u`function enroll({ user, course, enrollments, now }) {
  if (!user) return { error: 'login' };
  if (!course) return { error: 'missing' };
  if (now >= course.closesAt) return { error: 'closed' };
  if (enrollments.some(e => e.userId === user.id)) return { error: 'duplicate' };
  if (enrollments.length >= course.seats) return { error: 'full' };
  return { enrollment: { courseId: course.id, userId: user.id, at: now } };
}
const input = { user: { id: 'u1' }, course: { id: 'react', seats: 2, closesAt: 100 }, enrollments: [], now: 50 };
const errorOf = change => enroll({ ...input, ...change }).error;

test('報名成功', () => {
  expect(enroll(input)).toEqual({ enrollment: { courseId: 'react', userId: 'u1', at: 50 } });
});

test('截止時間與名額的邊界', () => {
  expect([99, 100, 101].map(now => errorOf({ now }))).toEqual([undefined, 'closed', 'closed']);
  expect(errorOf({ enrollments: [{ userId: 'a' }] })).toBeUndefined();
  expect(errorOf({ enrollments: [{ userId: 'a' }, { userId: 'b' }] })).toBe('full');
});

test('拒絕的原因', () => {
  expect(errorOf({ user: null })).toBe('login');
  expect(errorOf({ course: undefined })).toBe('missing');
  expect(errorOf({ enrollments: [{ userId: 'u1' }, { userId: 'b' }] })).toBe('duplicate');
});`, debug: '上線前由另一個人只看 README 執行專案，記錄卡住的地方；這能發現自己習以為常而遺漏的步驟。\n\n出現問題時，依「請求編號→操作紀錄→規則測試」逐層縮小範圍，先新增能重現錯誤的測試，再修正。', quiz: ['專案展示時，下列哪一項最能說明品質？', ['使用最多套件', '檔案數量很多', '首頁動畫豐富', '可重現的測試、清楚的取捨與復原方式'], 3, '能驗證、能維護、能復原，才代表專案可以真正交付使用。'] }
  }
};
