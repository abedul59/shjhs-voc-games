import { code as c } from '../code.js';
import { uiTest as t, unitTest as u } from './vitest.js';

export default {
  'rtl-testing': {
    why: '好的元件測試模擬使用者的行為：找到按鈕、點擊、確認畫面上的文字；而不是檢查內部的 state 或呼叫了哪個 Hook。這樣重構內部寫法時，測試不必跟著修改，只有使用者真正感受到的行為改變時才會失敗。\n\n查詢方式有優先順序：getByRole 搭配名稱最接近使用者與輔助技術的感受，其次是 getByLabelText（表單）與 getByText；getByTestId 只在沒有其他方法時使用。如果連 getByRole 都找不到按鈕，往往代表畫面本身有無障礙問題。\n\n三種查詢字首要分清楚：getBy 找不到會立即失敗，queryBy 找不到回傳 null，用來確認「不存在」，findBy 會等待元素出現，用於非同步結果。互動使用 user-event，它會模擬完整的焦點、按鍵與點擊順序，比 fireEvent 更接近真實情況。',
    code: c`// CourseForm.test.jsx，以 npx vitest run 執行
// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

function CourseForm({ save }) {             // 實際專案放在 CourseForm.jsx
  const [status, setStatus] = useState('idle');
  async function submit(formData) {
    const title = formData.get('title').trim();
    if (!title) return setStatus('empty');
    try { await save(title); setStatus('saved'); } catch { setStatus('failed'); }
  }
  return (
    <form action={submit}>
      <label>課程名稱 <input name="title" /></label>
      <button>儲存</button>
      {status === 'empty' && <p role="alert">請輸入名稱</p>}
      {status === 'failed' && <p role="alert">儲存失敗，請重試</p>}
      {status === 'saved' && <p role="status">已儲存</p>}
    </form>
  );
}

afterEach(cleanup);
async function submitTitle(title, save) {   // 重複的步驟寫成輔助函式
  const user = userEvent.setup();
  render(<CourseForm save={save} />);
  if (title) await user.type(screen.getByLabelText('課程名稱'), title);
  await user.click(screen.getByRole('button', { name: '儲存' }));
}

test('儲存成功後顯示訊息', async () => {
  const save = vi.fn().mockResolvedValue();
  await submitTitle(' React ', save);
  expect(await screen.findByText('已儲存')).toBeTruthy();   // 等待非同步結果
  expect(save).toHaveBeenCalledWith('React');
});

test('沒有輸入時不送出', async () => {
  const save = vi.fn();
  await submitTitle('', save);
  expect((await screen.findByRole('alert')).textContent).toBe('請輸入名稱');
  expect(save).not.toHaveBeenCalled();
});

test('伺服器失敗時提示重試', async () => {
  await submitTitle('React', vi.fn().mockRejectedValue(new Error('500')));
  expect((await screen.findByRole('alert')).textContent).toContain('重試');
  expect(screen.queryByText('已儲存')).toBeNull();          // 確認不存在
});`,
    out: '✓ 儲存成功後顯示訊息\n✓ 沒有輸入時不送出\n✓ 伺服器失敗時提示重試',
    walk: ['submitTitle 集中共同操作，每個測試只留下不同的條件與結果。', '成功訊息在非同步完成後才出現，因此使用 findByText 等待。', '檢查 save 收到的內容，確認前後空白已移除。', '每個測試後執行 cleanup，避免找到上一個測試的畫面。'],
    traps: [['加入 setTimeout 等待畫面更新，測試時好時壞', '固定等待無法適應速度差異。改用 findBy 或 waitFor，條件成立就繼續。'], ['大量使用畫面快照（snapshot）', '每次調整樣式都要更新，容易不看內容就接受。只檢查重要的文字與狀態。']],
    task: ['寫出測試：渲染 <Counter />，以 userEvent 點擊名稱為「增加」的按鈕，並確認畫面出現「目前 1」。', c`test('點擊後增加', async () => {
  const user = userEvent.setup();
  render(<Counter />);
  await user.click(screen.getByRole('button', { name: '增加' }));
  expect(screen.getByText('目前 1')).toBeTruthy();
});`, ['render(<Counter />)', "getByRole('button', { name: '增加' })", 'user.click', "getByText('目前 1')"], 'user-event 的操作都是非同步，必須加上 await。'],
    quiz: ['要確認錯誤訊息「沒有出現」，應使用哪一種查詢？', ['findByRole', 'getByRole', 'getAllByRole', 'queryByRole'], 3, 'queryBy 找不到時回傳 null；getBy 會直接拋出錯誤。'],
    test: { cases: ['載入後應顯示取得的資料。', '沒有資料時應顯示空白說明。', '按鈕必須能以鍵盤操作，而不只是滑鼠。'], code: t`import { useEffect, useState } from 'react';

function Courses({ load }) {
  const [items, setItems] = useState(null);
  useEffect(() => { load().then(setItems); }, [load]);
  if (!items) return <p>載入中</p>;
  return items.length ? <ul>{items.map(i => <li key={i}>{i}</li>)}</ul> : <p>尚無課程</p>;
}

test('顯示載入的資料', async () => {
  const load = vi.fn().mockResolvedValue(['React', 'Next.js']);
  render(<Courses load={load} />);
  expect(screen.getByText('載入中')).toBeTruthy();
  expect((await screen.findAllByRole('listitem')).map(li => li.textContent)).toEqual(['React', 'Next.js']);
});

test('沒有資料', async () => {
  const load = vi.fn().mockResolvedValue([]);
  render(<Courses load={load} />);
  expect(await screen.findByText('尚無課程')).toBeTruthy();
  expect(screen.queryByRole('list')).toBeNull();
});

test('以鍵盤操作', async () => {
  const onSave = vi.fn();
  render(<button onClick={onSave}>儲存</button>);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}');
  expect(onSave).toHaveBeenCalledTimes(1);
});`, debug: '找不到元素時，錯誤訊息會列出畫面上所有可用的角色；也可以執行 screen.logTestingPlaygroundURL() 取得建議的查詢方式。\n\n出現 not wrapped in act 的警告，通常表示測試結束後元件還在更新；以 findBy 等待最後的狀態。', quiz: ['哪一種測試在重構後最容易不必要地失敗？', ['檢查按鈕的名稱', '檢查元件內部的 state 變數名稱', '檢查錯誤訊息', '檢查送出的資料'], 1, '內部細節與使用者無關；測試應依據可觀察的結果。'] }
  },
  'msw-integration': {
    why: '元件會呼叫 API 時，若直接替換 fetch 函式，測試就檢查不到網址、方法、狀態碼與 JSON 處理是否正確。MSW（Mock Service Worker）在網路層攔截請求並回傳設定好的內容，元件的程式完全不必修改，因此能測到從點擊到顯示的完整流程。\n\n設定時在 beforeAll 啟動，每個測試後以 resetHandlers 還原，最後關閉。把 onUnhandledRequest 設為 "error"，遇到沒有設定的請求就會失敗，能及早發現網址錯誤，也避免測試真的連到外部。\n\n預設的 handler 描述成功的情況，個別測試再以 server.use 覆蓋成錯誤、延遲或空資料。模擬的回應可能與真正的後端不一致，這是最大的風險；可以讓兩邊共用 OpenAPI 或 Zod 定義，並保留少數連接真實後端的測試。同一組 handler 也能在開發時於瀏覽器使用。',
    code: c`// Courses.test.jsx，以 npx vitest run 執行
// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useEffect, useState } from 'react';

const API = 'https://api.example.com/courses';
function Courses() {                        // 實際專案放在 Courses.jsx
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(API, { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(response.status); return response.json(); })
      .then(items => setState({ status: 'ready', items }))
      .catch(error => { if (error.name !== 'AbortError') setState({ status: 'error' }); });
    return () => controller.abort();
  }, [attempt]);
  if (state.status === 'loading') return <p>載入中</p>;
  if (state.status === 'error') return <button onClick={() => { setState({ status: 'loading' }); setAttempt(attempt + 1); }}>重試</button>;
  return <ul>{state.items.map(item => <li key={item.id}>{item.title}</li>)}</ul>;
}

const server = setupServer(http.get(API, () => HttpResponse.json([{ id: 1, title: 'React' }])));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => { cleanup(); server.resetHandlers(); });
afterAll(() => server.close());

test('顯示 API 的課程', async () => {
  render(<Courses />);
  expect((await screen.findByRole('listitem')).textContent).toBe('React');
});

test('失敗後可以重試', async () => {
  server.use(http.get(API, () => new HttpResponse(null, { status: 503 }), { once: true }));  // 只失敗一次
  render(<Courses />);
  await userEvent.click(await screen.findByRole('button', { name: '重試' }));
  expect(await screen.findByText('React')).toBeTruthy();
});

test('沒有課程', async () => {
  server.use(http.get(API, () => HttpResponse.json([])));
  render(<Courses />);
  expect((await screen.findByRole('list')).children.length).toBe(0);
});`,
    out: '✓ 顯示 API 的課程\n✓ 失敗後可以重試\n✓ 沒有課程',
    walk: ['元件使用真正的 fetch，MSW 只替換網路另一端的回應。', '{ once: true } 讓第一次失敗，第二次回到預設的成功回應。', 'resetHandlers 清除個別測試的覆蓋，測試順序不影響結果。', 'fetch 對 503 不會自動拋出錯誤，因此元件要檢查 response.ok。'],
    traps: [['測試顯示 Failed to parse URL', 'Node.js 的 fetch 需要完整網址。設定基底網址，或在 jsdom 環境提供 location。'], ['測試通過，上線後卻顯示錯誤的欄位', '模擬資料與後端不一致。共用 schema，並以契約測試或端對端測試補足。']],
    task: ['以 server.use 覆蓋 GET API，回傳狀態 500；渲染 <Courses /> 後，確認出現「重試」按鈕。', c`test('伺服器錯誤', async () => {
  server.use(
    http.get(API, () => new HttpResponse(null, { status: 500 }))
  );
  render(<Courses />);
  expect(await screen.findByRole('button', { name: '重試' })).toBeTruthy();
});`, ['server.use(', 'http.get(API', 'status: 500', 'findByRole'], '回應是非同步的，因此使用 findByRole 等待。'],
    quiz: ['MSW 相較於直接替換 fetch 函式，主要優點是什麼？', ['測試不需要斷言', '會自動修正後端', '元件的請求與回應處理都會真正執行', '只能用於正式環境'], 2, '網址、方法、狀態碼與 JSON 解析都會經過，能發現更多問題。'],
    test: { cases: ['送出的 JSON 內容與方法應正確。', '伺服器回傳驗證錯誤時，應取得可顯示的訊息。', '網路中斷時，不能顯示成功。'], code: u`import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const API = 'https://api.example.com/courses';
async function createCourse(title) {
  try {
    const response = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) });
    const body = await response.json();
    return response.ok ? { course: body } : { error: body.error };
  } catch { return { error: '無法連線' }; }
}
const server = setupServer(http.post(API, async ({ request }) => {
  const { title } = await request.json();
  return title ? HttpResponse.json({ id: 1, title }, { status: 201 }) : HttpResponse.json({ error: '請輸入名稱' }, { status: 400 });
}));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test('建立課程', async () => {
  expect(await createCourse('React')).toEqual({ course: { id: 1, title: 'React' } });
});

test('驗證錯誤', async () => {
  expect(await createCourse('')).toEqual({ error: '請輸入名稱' });
});

test('網路中斷', async () => {
  server.use(http.post(API, () => HttpResponse.error()));
  expect(await createCourse('React')).toEqual({ error: '無法連線' });
});`, debug: '出現 intercepted a request without a matching request handler，比對訊息中的完整網址與方法，常見原因是缺少結尾斜線或基底網址不同。\n\n請求沒有被攔截時，確認 server.listen 在請求之前執行，並檢查套件是否使用瀏覽器專用的傳輸方式。', quiz: ['為什麼要設定 onUnhandledRequest: "error"？', ['加快測試', '讓沒有預期的請求立即失敗', '允許連接正式環境', '忽略所有錯誤'], 1, '能避免測試悄悄連到外部，也能發現拼錯的網址。'] }
  },
  'playwright-e2e': {
    why: '元件測試在模擬的 DOM 中執行，無法確認路由、cookie、樣式遮蔽、焦點與不同瀏覽器的行為。端對端測試啟動真正的瀏覽器與網站，依使用者的流程操作，最接近實際情況，但執行較慢，也較難找出失敗原因。因此只保留少數關鍵流程，例如登入、報名與結帳，其餘由較快的測試負責。\n\nPlaywright 的 locator 在操作前會自動等待元素出現、可見且可以點擊；expect(locator).toHaveText() 等斷言也會自動重試，因此不需要 waitForTimeout。查詢方式與 Testing Library 相同，優先使用角色與名稱。\n\n測試不穩定多半來自共用資料。每個測試應建立自己的資料，並且能以任意順序、同時執行。登入可以執行一次後保存 storageState 重複使用。CI 設定只在重試時保留 trace，失敗時便能逐步查看畫面、網路與主控台。',
    code: c`// playwright.config.js
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://localhost:5173', trace: 'on-first-retry' },
  projects: [{ name: 'desktop', use: devices['Desktop Chrome'] }, { name: 'mobile', use: devices['Pixel 7'] }],
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI }
});
// src/App.jsx（要測試的頁面）
import { useEffect, useState } from 'react';

const read = () => JSON.parse(localStorage.getItem('enrolled') ?? '[]');
export default function App() {
  const [enrolled, setEnrolled] = useState(read);
  const [pending, setPending] = useState(null);
  useEffect(() => localStorage.setItem('enrolled', JSON.stringify(enrolled)), [enrolled]);

  function enroll(name) {
    setPending(name);
    setTimeout(() => { setEnrolled(list => [...list, name]); setPending(null); }, 300);
  }
  return (
    <>
      <h1>報名課程</h1>
      {['React', 'Next.js'].map(name => (
        <button key={name} disabled={enrolled.includes(name) || pending === name} onClick={() => enroll(name)}>
          {enrolled.includes(name) ? ´已報名 §{name}´ : ´報名 §{name}´}
        </button>
      ))}
      <p role="status">{pending ? '處理中' : ´已報名 §{enrolled.length} 門´}</p>
    </>
  );
}`,
    out: '報名課程\n報名 React 報名 Next.js\n已報名 0 門\n▶ 按「報名 React」\n報名課程\n報名 React 報名 Next.js\n處理中\n▶ 等待 0.5 秒\n報名課程\n已報名 React 報名 Next.js\n已報名 1 門\n▶ 開啟 /\n報名課程\n已報名 React 報名 Next.js\n已報名 1 門',
    walk: ['webServer 會自動啟動網站，並等到網址可用才開始測試。', '同一組測試分別以桌面與手機尺寸執行。', '報名需要 0.3 秒，測試不必加入等待時間，斷言會自動重試。', '重新開啟頁面後仍為已報名，這類行為適合以真實瀏覽器確認。'],
    traps: [['以 waitForTimeout(3000) 等待，CI 上仍偶爾失敗', '改用 await expect(locator).toHaveText(…)，它會重試到成立或逾時。'], ['單獨執行通過，全部一起執行卻失敗', '測試共用帳號或資料。每個測試建立獨立資料，不依賴執行順序。']],
    task: ['寫出測試：前往 /，點擊名稱為「報名 React」的按鈕，並確認 role 為 status 的內容是「已報名 1 門」。', c`test('報名課程', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '報名 React', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('已報名 1 門');
});`, ["page.goto('/')", 'getByRole', '.click()', "toHaveText('已報名 1 門')"], '「已報名 React」也包含這些文字，加上 exact 可避免誤選。'],
    quiz: ['哪一項最適合使用端對端測試？', ['日期格式化函式', '按鈕的每種顏色', '陣列排序', '從登入到完成報名的主要流程'], 3, '跨越多個頁面與系統的關鍵流程，才值得付出較高的執行成本。'],
    test: { cases: ['完成報名後，應顯示正確的數量。', '重新載入後，結果仍要保留。', '連續點擊時不能重複報名。'], code: c`import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {      // 每個測試使用全新的瀏覽器環境
  await page.goto('/');
});

test('完成報名', async ({ page }) => {
  await page.getByRole('button', { name: '報名 React', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('已報名 1 門');
});

test('重新載入後保留', async ({ page }) => {
  await page.getByRole('button', { name: '報名 Next.js', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('已報名 1 門');
  await page.reload();
  await expect(page.getByRole('button', { name: '已報名 Next.js' })).toBeDisabled();
});

test('不能重複報名', async ({ page }) => {
  await page.getByRole('button', { name: '報名 React', exact: true }).dblclick();
  await expect(page.getByRole('status')).toHaveText('已報名 1 門');
  await expect(page.getByRole('button', { name: '報名 Next.js', exact: true })).toBeEnabled();
});`, debug: '以 npx playwright test --ui 逐步查看每個動作；CI 失敗時下載 trace，再用 npx playwright show-trace 開啟。\n\n出現 strict mode violation，表示查詢找到多個元素；改用更明確的名稱、exact，或先限定在某個區塊內。', quiz: ['Playwright 的 expect(locator).toHaveText() 與一般斷言有何不同？', ['只能檢查英文', '會在逾時前自動重試', '不需要 await', '只執行一次'], 1, '因此能配合非同步畫面，但前提是一定要加上 await。'] }
  },
  'react-performance': {
    why: '改善效能的第一步是測量。使用者感受到的慢有不同原因：載入慢（檔案太大、圖片未最佳化）、互動慢（一次渲染太多內容）、版面跳動。Core Web Vitals 分別以 LCP、INP、CLS 衡量；再以 Chrome 的 Performance 面板與 React Profiler 找出具體位置，而且要使用正式建置的版本測量，開發版本本來就比較慢。\n\n互動慢時，先減少工作量。畫面只看得到 10 列，就不必建立 5000 列的 DOM，這稱為虛擬清單，實務上使用 TanStack Virtual。其次分辨緊急程度：輸入框必須立刻反應，篩選結果可以稍後更新，useDeferredValue 讓 React 先處理輸入，並在背景準備清單。\n\n最後才考慮 memo 等記憶化。每次只改一項並重新測量，記錄改善前後的數字；同時設定效能預算，例如首頁 JavaScript 不超過某個大小，在 CI 檢查，避免日後逐漸變慢。',
    code: c`// src/App.jsx
import { memo, useDeferredValue, useMemo, useState } from 'react';

const lessons = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, title: ´第 §{i + 1} 課´ }));
const ROW = 30;
const HEIGHT = 90;                          // 可看見 3 列

const VirtualList = memo(function VirtualList({ items }) {
  const [top, setTop] = useState(0);
  const start = Math.floor(top / ROW);
  const visible = items.slice(start, start + Math.ceil(HEIGHT / ROW) + 1);   // 多準備一列
  return (
    <div data-testid="scroller" style={{ height: HEIGHT, overflowY: 'auto' }} onScroll={e => setTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * ROW, position: 'relative' }}>
        {visible.map((item, index) => (
          <div key={item.id} style={{ position: 'absolute', top: (start + index) * ROW, height: ROW }}>{item.title}</div>
        ))}
      </div>
    </div>
  );
});

export default function App() {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);              // 輸入優先，清單稍後更新
  const items = useMemo(() => lessons.filter(l => l.title.includes(deferred)), [deferred]);

  return (
    <>
      <label>篩選 <input value={query} onChange={e => setQuery(e.target.value)} /></label>
      <p style={{ opacity: query === deferred ? 1 : 0.5 }}>符合 {items.length} 課</p>
      <VirtualList key={deferred} items={items} />
    </>
  );
}`,
    out: '篩選\n符合 5000 課\n第 1 課\n第 2 課\n第 3 課\n第 4 課\n▶ 在「篩選」輸入「99」\n篩選\n符合 95 課\n第 99 課\n第 199 課\n第 299 課\n第 399 課\n▶ 在「篩選」輸入「第 4999」\n篩選\n符合 1 課\n第 4999 課',
    walk: ['5000 筆資料只建立 4 個列元素；外層高度讓捲軸比例保持正確。', '捲動時依 scrollTop 計算要顯示的範圍。', 'key={deferred} 使篩選改變時重新由最上方開始。', 'query 與 deferred 不同時降低透明度，提示結果正在更新。'],
    traps: [['在開發模式測量後就開始最佳化', '開發版本包含大量檢查。執行 npm run build 後，以正式版並降低 CPU 速度測量。'], ['虛擬清單無法用瀏覽器搜尋，鍵盤操作也異常', '畫面外的內容不在 DOM。提供自己的搜尋功能；資料只有數百筆時，不必使用虛擬清單。']],
    task: ['完成 visibleRange(scrollTop, rowHeight, height, total)：回傳 { start, end }；start 向下取整，end 是 start 加上可見列數（向上取整）再加 1，且不超過 total。', c`export function visibleRange(scrollTop, rowHeight, height, total) {
  const start = Math.floor(scrollTop / rowHeight);
  const end = Math.min(total, start + Math.ceil(height / rowHeight) + 1);
  return { start, end };
}`, ['Math.floor(scrollTop / rowHeight)', 'Math.min(total', 'Math.ceil(height / rowHeight)', 'return { start, end }'], '多準備一列，捲動到一半時才不會出現空白。'],
    quiz: ['輸入文字時，篩選大量資料使輸入框卡頓，下列哪個方法最直接？', ['useDeferredValue 延後更新清單，並減少渲染的列數', '把輸入框改成非同步載入', '每個變數都加上 useRef', '加大字型'], 0, '讓輸入先完成，再處理較不緊急的清單，同時減少實際工作量。'],
    test: { cases: ['只能建立可見範圍內的列。', '捲動到最後時，不能超出資料範圍。', '一次更新不應使未改變的項目重新渲染。'], code: t`import { memo, useState } from 'react';

function visibleRange(top, row, height, total) {
  const start = Math.floor(top / row);
  return { start, end: Math.min(total, start + Math.ceil(height / row) + 1) };
}

test('只渲染可見的列', () => {
  const { start, end } = visibleRange(0, 30, 90, 5000);
  render(<ul>{Array.from({ length: end - start }, (_, i) => <li key={i}>{start + i + 1}</li>)}</ul>);
  expect(screen.getAllByRole('listitem').length).toBe(4);
});

test('捲動範圍的邊界', () => {
  expect(visibleRange(45, 30, 90, 5000)).toEqual({ start: 1, end: 5 });
  expect(visibleRange(149910, 30, 90, 5000)).toEqual({ start: 4997, end: 5000 });
  expect(visibleRange(0, 30, 90, 0)).toEqual({ start: 0, end: 0 });
});

test('未改變的項目不重新渲染', async () => {
  const onRender = vi.fn();
  const Row = memo(({ item }) => { onRender(item.id); return <li>{item.done ? '✔' : ''}{item.id}</li>; });
  function List() {
    const [items, setItems] = useState([{ id: 1 }, { id: 2 }, { id: 3 }]);
    return <><button onClick={() => setItems(items.map(i => (i.id === 2 ? { ...i, done: true } : i)))}>完成</button>
      <ul>{items.map(i => <Row key={i.id} item={i} />)}</ul></>;
  }
  render(<List />);
  onRender.mockClear();
  await userEvent.click(screen.getByRole('button'));
  expect(onRender.mock.calls).toEqual([[2]]);
});`, debug: '在 Profiler 錄下一次操作，先看最長的 commit，再查看其中花費最多時間的元件；多次細碎的 commit 則可能是 Effect 連續更新狀態。\n\n檔案太大時，使用 @next/bundle-analyzer 或 rollup-plugin-visualizer 找出占用最多的套件。', quiz: ['INP 主要衡量什麼？', ['圖片的解析度', '首頁檔案數量', '使用者互動到畫面更新的延遲', '伺服器記憶體'], 2, '點擊或輸入後，過久才看到反應就會使 INP 變差，通常來自主執行緒的長時間工作。'] }
  },
  'frontend-security': {
    why: 'React 會自動跳脫文字，因此多數 XSS 已被阻擋，但仍有幾個缺口：dangerouslySetInnerHTML 會直接插入 HTML；使用者提供的網址可能是 javascript:；第三方套件也會在頁面中執行。需要顯示使用者撰寫的 HTML 時，必須先以 DOMPurify 或 sanitize-html 過濾，網址則只允許 http 與 https。\n\n其次是保護秘密。Next.js 中以 NEXT_PUBLIC_ 開頭的變數會寫入瀏覽器程式碼，任何人都看得到；API 密鑰絕不能使用這個字首。同樣地，傳給用戶端元件的 props 也全部公開。\n\n安全標頭提供第二層防護：Content-Security-Policy 限制可執行的來源，X-Content-Type-Options 避免猜測檔案類型，frame-ancestors 防止網站被嵌入他人頁面。導回網址（例如登入後的 next 參數）必須限制為站內路徑，避免被用來釣魚。這些都是輔助，權限檢查仍必須在伺服器完成。',
    code: c`// 檔案：next.config.mjs
const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // 正式環境請加入 nonce，移除 script-src 的 'unsafe-inline'
  { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'" }
];
export default { poweredByHeader: false, headers: async () => [{ source: '/:path*', headers }] };
// 檔案：lib/safe.js
export function safeUrl(value) {            // 只允許 http 與 https
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
export function safeRedirect(path) {        // 只允許站內路徑
  const base = 'https://internal.invalid';
  try {
    const url = new URL(path, base);
    return url.origin === base ? url.pathname + url.search : '/';
  } catch { return '/'; }
}
// 檔案：app/HeaderCheck.jsx
'use client';
import { useState } from 'react';
export function HeaderCheck() {
  const [text, setText] = useState('尚未檢查');
  const check = async () => {
    const { headers: h } = await fetch('/');
    setText(´§{h.get('x-content-type-options')}／§{h.get('content-security-policy').includes("frame-ancestors 'none'") ? '禁止嵌入' : '可嵌入'}´);
  };
  return <p><button onClick={check}>檢查標頭</button> {text}</p>;
}
// 檔案：app/page.jsx
import { safeRedirect, safeUrl } from '../lib/safe';
import { HeaderCheck } from './HeaderCheck';

const comment = '<script>alert(1)</script>';
const links = ['https://example.com/a', 'javascript:alert(1)', 'not a url'];
const redirects = ['/courses?page=2', 'https://evil.example', '//evil.example'];
export default function Page() {
  return (
    <>
      <p>留言：{comment}</p>
      <ul>{links.map(l => <li key={l}>{safeUrl(l) ? <a href={safeUrl(l)} rel="noopener noreferrer">可開啟的連結</a> : ´已移除：§{l}´}</li>)}</ul>
      <p>{redirects.map(safeRedirect).join(' ')}</p>
      <HeaderCheck />
    </>
  );
}`,
    out: '▶ 開啟 /\n留言：<script>alert(1)</script>\n可開啟的連結\n已移除：javascript:alert(1)\n已移除：not a url\n/courses?page=2 / /\n檢查標頭 尚未檢查\n▶ 按「檢查標頭」\n留言：<script>alert(1)</script>\n可開啟的連結\n已移除：javascript:alert(1)\n已移除：not a url\n/courses?page=2 / /\n檢查標頭 nosniff／禁止嵌入',
    walk: ['留言中的 script 只顯示成文字，不會執行。', '以 URL 解析後檢查 protocol，比尋找字串可靠。', '//evil.example 是協定相對網址，看似路徑，實際會離開網站。', 'CSP 先以 Content-Security-Policy-Report-Only 觀察，再正式啟用。'],
    traps: [['以 path.startsWith("/") 檢查導回網址', '//evil.example 也以斜線開頭。使用 URL 解析後比較 origin。'], ['把 API 密鑰放在 NEXT_PUBLIC_API_KEY', '會寫入瀏覽器程式碼。移除字首、在伺服器使用，並立即更換已公開的密鑰。']],
    task: ['完成 safeUrl(value)：以 URL 解析，只有 http: 與 https: 才回傳 href，其他情況與解析失敗都回傳 null。', c`export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}`, ['new URL(value)', 'url.protocol', "'https:'", 'return null'], '採用允許清單，不要逐一列出危險的協定。'],
    quiz: ['在 Next.js 中，哪一個環境變數會出現在瀏覽器？', ['DATABASE_URL', 'SESSION_SECRET', 'NEXT_PUBLIC_SITE_NAME', 'STRIPE_SECRET_KEY'], 2, '只有 NEXT_PUBLIC_ 開頭的變數會寫入用戶端程式碼，因此不能放入秘密。'],
    test: { cases: ['正常的網址與站內路徑應保留。', '大小寫混合與前方空白也要正確判斷。', '危險協定與站外導向必須拒絕。'], code: t`function safeUrl(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; } catch { return null; }
}
function safeRedirect(path) {
  const base = 'https://internal.invalid';
  try { const url = new URL(path, base); return url.origin === base ? url.pathname + url.search : '/'; } catch { return '/'; }
}

test('保留正常內容', () => {
  expect(safeUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
  expect(safeRedirect('/courses?page=2')).toBe('/courses?page=2');
});

test('變形的寫法', () => {
  expect(['JavaScript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', ''].map(safeUrl)).toEqual([null, null, null, null]);
});

test('拒絕站外導向與 HTML 注入', () => {
  expect(['//evil.example', 'https://evil.example', '/\\evil.example'].map(safeRedirect)).toEqual(['/', '/', '/']);
  const { container } = render(<p>{'<img src=x onerror=alert(1)>'}</p>);
  expect(container.querySelector('img')).toBeNull();
});`, debug: '啟用 CSP 後功能失效時，主控台會列出被阻擋的來源與規則；逐項加入必要來源，不要直接改成允許全部。\n\n以 npm audit 檢查已知漏洞，並閱讀影響範圍；不要未經測試就執行 --force 升級。', quiz: ['顯示使用者撰寫的 HTML 文章時，應該怎麼做？', ['直接使用 dangerouslySetInnerHTML', '先以維護良好的套件過濾，再顯示', '只移除 <script> 文字', '改用 iframe 就不必處理'], 1, '事件屬性與特殊網址也能執行程式，自行以取代文字處理很容易遺漏。'] }
  },
  'next-observability': {
    why: '使用者回報「剛才不能儲存」時，如果沒有紀錄，就只能猜測。可觀測性由三種資料組成：紀錄（log）說明發生了什麼，指標（metric）顯示錯誤率與延遲，追蹤（trace）把一次請求經過的每個步驟串連起來。\n\n紀錄應採用結構化的 JSON，包含時間、層級、事件名稱與請求編號，才能搜尋與統計。請求編號由入口產生並一路傳遞，也可以顯示給使用者，方便客服對照。密碼、token、完整個資不能寫入紀錄，最好在紀錄函式中統一遮蔽，而不是靠每個人記得。\n\nNext.js 中，error.jsx 處理路由中的錯誤，global-error.jsx 處理最外層；正式環境的使用者只會看到 digest 代碼，用它可以找到伺服器上的完整錯誤。instrumentation.js 的 onRequestError 能集中回報伺服器錯誤。告警應依使用者感受到的症狀設定，例如五分鐘內錯誤率超過 2%，並附上處理步驟，避免過多雜訊。',
    code: c`// observability.mjs，以 node observability.mjs 執行
import { AsyncLocalStorage } from 'node:async_hooks';

const context = new AsyncLocalStorage();    // 每個請求各自保存 requestId
const SECRET = /password|token|cookie|authorization/i;
const redact = data => Object.fromEntries(Object.entries(data).map(([key, value]) => [
  key, SECRET.test(key) ? '[已遮蔽]' : value && typeof value === 'object' ? redact(value) : value
]));
const lines = [];
function log(level, event, data = {}) {
  const line = { level, event, requestId: context.getStore()?.requestId, ...redact(data) };
  lines.push(line);
  console.log(JSON.stringify(line));
}

const metrics = { total: 0, failed: 0 };
async function observe(requestId, route, handler) {
  return context.run({ requestId }, async () => {
    metrics.total += 1;
    try {
      const result = await handler();
      log('info', 'request.done', { route });
      return { status: 200, result };
    } catch (error) {
      metrics.failed += 1;
      log('error', 'request.failed', { route, message: error.message });
      return { status: 500, message: ´發生錯誤，請提供代碼 §{requestId}´ };   // 不洩漏內部訊息
    }
  });
}

async function login(input) {
  log('info', 'login.attempt', { user: input.user, password: input.password });
  await new Promise(resolve => { setTimeout(resolve, 5); });
  if (input.user === 'u2') throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
}
// 兩個請求同時進行，紀錄不會混淆
const results = await Promise.all([
  observe('req-1', '/login', () => login({ user: 'u1', password: 'secret' })),
  observe('req-2', '/login', () => login({ user: 'u2', password: 'secret' }))
]);
console.log(results[1].message);

const rate = metrics.failed / metrics.total;
console.log(´錯誤率 §{rate * 100}%，§{rate > 0.02 ? '發出告警' : '正常'}´);
console.log('req-2 的紀錄：', lines.filter(l => l.requestId === 'req-2').map(l => l.event).join(' → '));`,
    out: '{"level":"info","event":"login.attempt","requestId":"req-1","user":"u1","password":"[已遮蔽]"}\n{"level":"info","event":"login.attempt","requestId":"req-2","user":"u2","password":"[已遮蔽]"}\n{"level":"info","event":"request.done","requestId":"req-1","route":"/login"}\n{"level":"error","event":"request.failed","requestId":"req-2","route":"/login","message":"connect ECONNREFUSED 10.0.0.5:5432"}\n發生錯誤，請提供代碼 req-2\n錯誤率 50%，發出告警\nreq-2 的紀錄： login.attempt → request.failed',
    walk: ['AsyncLocalStorage 讓深層函式也能取得 requestId，不必逐層傳遞。', '密碼由 log 統一遮蔽，即使呼叫時忘記移除也不會外洩。', '使用者只看到代碼，資料庫位址只留在伺服器紀錄。', '範例只有兩個請求；實際告警要設定時間範圍與最低請求數。'],
    traps: [['catch 之後只回傳 null，正式環境出錯卻沒有任何紀錄', '至少記錄事件與請求編號；無法處理的錯誤應繼續拋出。'], ['把整個 request 或 user 物件寫入紀錄', '可能包含 cookie 與個資。只挑選需要的欄位，並設定保存期限。']],
    task: ['完成 app/error.jsx 的預設匯出 ErrorPage：接收 error 與 retry，以 role="alert" 顯示「暫時無法載入」與 error.digest，並提供「重試」按鈕呼叫 retry。', c`'use client';

export default function ErrorPage({ error, retry }) {
  return (
    <div role="alert">
      <h2>暫時無法載入</h2>
      {error.digest && <p>錯誤代碼：{error.digest}</p>}
      <button type="button" onClick={() => retry()}>重試</button>
    </div>
  );
}`, ["'use client'", 'role="alert"', 'error.digest', 'retry()', '重試'], 'error.jsx 必須是用戶端元件，不要顯示 error.message；較舊的 Next.js 版本則使用 reset。'],
    quiz: ['為什麼要在紀錄與錯誤畫面使用相同的請求編號？', ['讓網址變短', '能由使用者回報的代碼找到完整的伺服器紀錄', '加密密碼', '減少請求數量'], 1, '一個編號就能串起同一次請求的所有事件，縮短查找時間。'],
    test: { cases: ['錯誤畫面應提供代碼，並可以重試。', '巢狀欄位中的敏感資料也要遮蔽。', '畫面不能顯示內部錯誤訊息。'], code: t`const SECRET = /password|token|cookie|authorization/i;
const redact = data => Object.fromEntries(Object.entries(data).map(([key, value]) => [
  key, SECRET.test(key) ? '[已遮蔽]' : value && typeof value === 'object' ? redact(value) : value
]));
function ErrorPage({ error, retry }) {
  return <div role="alert"><p>暫時無法載入（{error.digest}）</p><button onClick={() => retry()}>重試</button></div>;
}
const error = Object.assign(new Error('connect 10.0.0.5:5432'), { digest: 'a1b2' });

test('顯示代碼並重試', async () => {
  const retry = vi.fn();
  render(<ErrorPage error={error} retry={retry} />);
  expect(screen.getByRole('alert').textContent).toContain('a1b2');
  await userEvent.click(screen.getByRole('button', { name: '重試' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

test('遮蔽巢狀的敏感資料', () => {
  const input = { user: 'u1', headers: { Authorization: 'Bearer x', accept: '*/*' }, accessToken: 'y', note: null };
  expect(redact(input)).toEqual({ user: 'u1', headers: { Authorization: '[已遮蔽]', accept: '*/*' }, accessToken: '[已遮蔽]', note: null });
});

test('不洩漏內部訊息', () => {
  render(<ErrorPage error={error} retry={() => {}} />);
  expect(screen.getByRole('alert').textContent).not.toContain('10.0.0.5');
});`, debug: '正式環境只有 digest 時，在伺服器紀錄搜尋該代碼；若找不到，確認平台的紀錄保存時間與 onRequestError 是否已設定。\n\n錯誤只出現在壓縮後的程式碼時，上傳 source map 到錯誤追蹤服務，但不要公開提供下載。', quiz: ['哪一種告警條件比較合適？', ['每次出現任何警告就通知', 'CPU 曾經超過 50%', '五分鐘內錯誤率超過 2%，且請求數足夠', '每天固定通知一次'], 2, '依使用者受到的影響設定，並排除少量請求造成的誤報。'] }
  },
  'next-deployment': {
    why: '「在我的電腦可以執行」與「能安全上線」之間，還有版本、設定、檢查與復原。先以 lockfile 與 npm ci 固定套件版本，並讓 CI 依序執行型別檢查、測試與 next build；通過後部署到預覽環境確認，再推向正式環境，而且應部署同一份建置結果。\n\n環境變數有兩種時機：NEXT_PUBLIC_ 變數在建置時寫入程式碼，之後修改環境不會生效；伺服器變數則在執行時讀取。啟動時就以 schema 檢查必要設定，缺少時立即失敗，比使用者操作到一半才出錯好。\n\nNext.js 可部署到 Vercel，或以 output: "standalone" 放進容器自行維運；多個執行個體時，要共用快取與設定相同的部署識別。Gatsby 或 output: "export" 產生的靜態檔案，則放在任何 CDN 即可，但不能使用伺服器功能。資料庫變更採取「先新增、後移除」的方式，新舊版本才能同時運作，也才能快速回到前一版。',
    code: c`// 檔案：lib/env.js
import 'server-only';
import { z } from 'zod';

const schema = z.object({
  SESSION_SECRET: z.string().min(8, '至少 8 個字元'),
  APP_VERSION: z.string().default('dev'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(10)
});
export function readEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const names = result.error.issues.map(i => ´§{i.path.join('.')}（§{i.message}）´);
  throw new Error(´環境設定錯誤：§{names.join('、')}´);     // 只列名稱，不印出內容
}
// 檔案：app/api/health/route.js
import { readEnv } from '../../../lib/env';

export const dynamic = 'force-dynamic';
async function checkDatabase() { return true; }        // 實際執行 SELECT 1，並設定逾時
export async function GET() {
  try {
    const { APP_VERSION } = readEnv();
    const database = await checkDatabase();
    return Response.json({ ready: database, version: APP_VERSION }, { status: database ? 200 : 503 });
  } catch {
    return Response.json({ ready: false }, { status: 503 });
  }
}
// 檔案：app/page.jsx
import { readEnv } from '../lib/env';

const attempt = source => { try { return ´可上傳 §{readEnv(source).MAX_UPLOAD_MB} MB´; } catch (e) { return e.message; } };
export default function Page() {
  return (
    <ul>
      <li>{attempt({ SESSION_SECRET: 'long-enough', MAX_UPLOAD_MB: '20' })}</li>
      <li>{attempt({ SESSION_SECRET: 'long-enough' })}</li>
      <li>{attempt({ SESSION_SECRET: 'short' })}</li>
    </ul>
  );
}`,
    out: '▶ 開啟 /\n可上傳 20 MB\n可上傳 10 MB\n環境設定錯誤：SESSION_SECRET（至少 8 個字元）\n▶ 開啟 /api/health\n{"ready":true,"version":"dev"}',
    walk: ['環境變數都是文字，z.coerce.number() 會先轉成數字再檢查範圍。', '錯誤只列出變數名稱與原因，不會把密鑰寫入紀錄。', '健康檢查回傳版本，部署後可確認新版是否真的上線。', '無法服務時回傳 503，負載平衡器便不會把流量送過來。'],
    traps: [['修改 NEXT_PUBLIC_API_URL 並重新啟動，網站仍使用舊網址', '它在建置時已寫入程式碼。必須重新建置，或改由伺服器在執行時提供。'], ['先刪除資料庫欄位，再部署新程式', '舊版本仍在執行，會立即出錯。先部署不使用該欄位的程式，確認後再刪除。']],
    task: ['完成 GET 健康檢查：等待 db.ping()；成功時回傳 200 與 { ready: true }，失敗時回傳 503 與 { ready: false }。', c`export async function GET() {
  try {
    await db.ping();
    return Response.json({ ready: true });
  } catch {
    return Response.json({ ready: false }, { status: 503 });
  }
}`, ['await db.ping()', 'ready: true', 'ready: false', 'status: 503'], '不要在回應中包含資料庫的錯誤內容。'],
    quiz: ['NEXT_PUBLIC_ 變數修改後，為什麼需要重新建置？', ['Next.js 會自動加密', '瀏覽器會保存三天', '它只能在本機使用', '值在建置時已寫入瀏覽器程式碼'], 3, '瀏覽器收到的是固定的檔案，不會讀取伺服器目前的環境變數。'],
    test: { cases: ['合法設定應轉換成正確型別。', '上傳限制的上下限必須正確。', '缺少密鑰時應失敗，訊息不能包含其他設定的內容。'], code: u`import { z } from 'zod';

const schema = z.object({ SESSION_SECRET: z.string().min(8), MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(10) });
function readEnv(source) {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  throw new Error('環境設定錯誤：' + result.error.issues.map(i => i.path.join('.')).join('、'));
}
const secret = 'long-enough';

test('轉換型別與預設值', () => {
  expect(readEnv({ SESSION_SECRET: secret, MAX_UPLOAD_MB: '20' }).MAX_UPLOAD_MB).toBe(20);
  expect(readEnv({ SESSION_SECRET: secret }).MAX_UPLOAD_MB).toBe(10);
});

test('數值範圍', () => {
  const valid = value => schema.safeParse({ SESSION_SECRET: secret, MAX_UPLOAD_MB: value }).success;
  expect(['0', '1', '50', '51', 'abc'].map(valid)).toEqual([false, true, true, false, false]);
});

test('缺少或過短的密鑰', () => {
  expect(() => readEnv({})).toThrow('SESSION_SECRET');
  expect(() => readEnv({ SESSION_SECRET: 'abc123' })).toThrow(/^環境設定錯誤：SESSION_SECRET$/);
});`, debug: '只有正式環境出錯時，先比較 Node.js 版本、環境變數與建置指令；在本機以 next build 加 next start 執行，最容易重現。\n\n上線後立即檢查健康狀態、錯誤率與主要流程；數值異常時先回到前一版，再調查原因。', quiz: ['移除資料庫欄位時，較安全的順序是什麼？', ['先部署不再使用該欄位的程式，再刪除欄位', '先刪除欄位，再部署程式', '兩者同時進行', '直接在正式資料庫測試'], 0, '部署期間新舊版本會同時存在，每個階段都必須相容。'] }
  }
};
