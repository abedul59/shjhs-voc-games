import { code as c } from '../code.js';
import { uiTest as t, unitTest as u } from './vitest.js';

export default {
  'use-reducer': {
    why: '當一次操作要同時改變好幾個狀態，或更新方式散落在許多事件函式中，可以改用 useReducer。它把「發生了什麼事」與「狀態如何改變」分開：元件只送出 action，例如 { type: "added", title }，由 reducer 統一計算新狀態。\n\nreducer 必須是純函式：接收目前狀態與 action，回傳新狀態，不能發送請求、讀取時間或修改原資料。因為不依賴畫面，可以直接以一般函式測試，這是它最大的好處。需要產生 id 或呼叫 API 時，在事件處理函式中完成，再把結果放進 action。\n\naction 名稱建議描述事件（added、removed），而不是指令（setItems），這樣從紀錄就能看出使用者做了什麼。遇到未知的 action 應拋出錯誤，才能及早發現拼字錯誤。狀態簡單且獨立時，useState 仍然比較清楚。',
    code: c`// src/App.jsx
import { useReducer } from 'react';

const initial = { items: [{ id: 1, title: 'JSX', done: false }], filter: 'all' };

export function reducer(state, action) {
  switch (action.type) {
    case 'added':
      return { ...state, items: [...state.items, { id: action.id, title: action.title, done: false }] };
    case 'toggled':
      return { ...state, items: state.items.map(i => (i.id === action.id ? { ...i, done: !i.done } : i)) };
    case 'cleared':
      return { ...state, items: state.items.filter(i => !i.done), filter: 'all' };   // 一次改變兩個欄位
    case 'filtered':
      return { ...state, filter: action.filter };
    default:
      throw new Error(´未知的 action：§{action.type}´);
  }
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initial);
  const visible = state.items.filter(i => state.filter === 'all' || !i.done);

  return (
    <>
      <p>篩選：{state.filter}／共 {state.items.length} 項</p>
      <ul>
        {visible.map(i => (
          <li key={i.id}>{i.done ? '✔' : '□'} {i.title} <button onClick={() => dispatch({ type: 'toggled', id: i.id })}>切換{i.title}</button></li>
        ))}
      </ul>
      <button onClick={() => dispatch({ type: 'added', id: state.items.length + 1, title: 'Hook' })}>新增</button>
      <button onClick={() => dispatch({ type: 'filtered', filter: 'active' })}>只看未完成</button>
      <button onClick={() => dispatch({ type: 'cleared' })}>清除已完成</button>
    </>
  );
}`,
    out: '篩選：all／共 1 項\n□ JSX 切換JSX\n新增 只看未完成 清除已完成\n▶ 按「新增」\n篩選：all／共 2 項\n□ JSX 切換JSX\n□ Hook 切換Hook\n新增 只看未完成 清除已完成\n▶ 按「切換JSX」\n篩選：all／共 2 項\n✔ JSX 切換JSX\n□ Hook 切換Hook\n新增 只看未完成 清除已完成\n▶ 按「只看未完成」\n篩選：active／共 2 項\n□ Hook 切換Hook\n新增 只看未完成 清除已完成\n▶ 按「清除已完成」\n篩選：all／共 1 項\n□ Hook 切換Hook\n新增 只看未完成 清除已完成',
    walk: ['cleared 同時移除項目並重設篩選，不會出現只完成一半的狀態。', 'visible 由狀態計算，不需要存進 reducer。', '每個分支都展開 state，保留沒有改變的欄位。', 'default 拋出錯誤，拼錯 action 名稱時會立即發現。'],
    traps: [['新增一次卻出現兩筆資料', 'reducer 直接 push 修改了陣列，StrictMode 執行兩次時便重複加入。改成回傳新的陣列。'], ['在 reducer 中呼叫 fetch', 'reducer 可能被重複執行，會送出多次請求。請求寫在事件函式或 Effect，完成後再 dispatch。']],
    task: ['完成 counterReducer：處理 incremented（加上 action.step）與 reset（回到 0），其他 action 拋出錯誤。', c`export function counterReducer(state, action) {
  switch (action.type) {
    case 'incremented':
      return { ...state, count: state.count + action.step };
    case 'reset':
      return { ...state, count: 0 };
    default:
      throw new Error('未知的 action：' + action.type);
  }
}`, ["case 'incremented'", 'state.count + action.step', "case 'reset'", 'count: 0', 'throw new Error'], '每個分支都回傳新的物件，不修改 state。'],
    quiz: ['reducer 中不應該做哪一件事？', ['以 map 建立新陣列', '呼叫 API 儲存資料', '依 action.type 分支', '回傳原本的 state'], 1, 'reducer 必須是純函式，副作用要放在事件處理或 Effect。'],
    test: { cases: ['每個 action 都得到預期的新狀態。', '操作不存在的 id 時，內容維持不變。', '未知的 action 必須拋出錯誤，且不能修改傳入的狀態。'], code: u`function reducer(state, action) {
  switch (action.type) {
    case 'added': return [...state, { id: action.id, done: false }];
    case 'toggled': return state.map(i => (i.id === action.id ? { ...i, done: !i.done } : i));
    default: throw new Error('未知的 action：' + action.type);
  }
}
const run = (actions, start = []) => actions.reduce(reducer, start);

test('依序套用 action', () => {
  const result = run([{ type: 'added', id: 1 }, { type: 'added', id: 2 }, { type: 'toggled', id: 2 }]);
  expect(result).toEqual([{ id: 1, done: false }, { id: 2, done: true }]);
});

test('不存在的 id 不影響內容', () => {
  const start = [{ id: 1, done: false }];
  expect(run([{ type: 'toggled', id: 9 }], start)).toEqual(start);
});

test('未知 action 與不可變', () => {
  const start = Object.freeze([Object.freeze({ id: 1, done: false })]);
  expect(() => reducer(start, { type: 'toggeld' })).toThrow('未知的 action：toggeld');
  expect(() => reducer(start, { type: 'toggled', id: 1 })).not.toThrow();
});`, debug: '在 reducer 開頭印出 action 與 state，就能看到完整的事件順序；同一個 action 印出兩次是 StrictMode 的正常行為。\n\n狀態缺少欄位時，檢查該分支是否漏寫 ...state。', quiz: ['為什麼 reducer 特別容易測試？', ['它會自動產生測試', '不需要輸入資料', '只依輸入計算輸出，不需要渲染畫面', '它一定不會出錯'], 2, '純函式只要給予狀態與 action，就能直接比較結果。'] }
  },
  context: {
    why: 'Context 讓上層提供一個值，底下任何深度的元件都能直接讀取，適合語系、主題、登入者這類許多元件都需要、但不常改變的資料。它解決的是「傳遞」問題，不是狀態管理；值仍然由 useState 或 useReducer 保存。\n\nProvider 的值改變時，所有讀取它的元件都會重新渲染，即使只用到其中一個欄位。因此應該依用途分成數個小的 Context，並避免在每次渲染時建立新的物件當作值。React 19 可以直接把 Context 當成 Provider 使用：<ThemeContext value={…}>。\n\n建議把 Context、Provider 與讀取用的 Hook 放在同一個檔案，只匯出 Provider 與 Hook。Hook 在缺少 Provider 時拋出清楚的錯誤，比默默使用錯誤的預設值更容易除錯。最近的 Provider 優先，因此可以在局部覆蓋設定。',
    code: c`// src/App.jsx
import { createContext, useContext, useMemo, useState } from 'react';

const LocaleContext = createContext(null);
const words = { zh: { hello: '你好', change: '切換語言' }, en: { hello: 'Hello', change: 'Change' } };

function LocaleProvider({ initial = 'zh', children }) {
  const [locale, setLocale] = useState(initial);
  const value = useMemo(() => ({
    locale,
    t: key => words[locale][key],
    toggle: () => setLocale(now => (now === 'zh' ? 'en' : 'zh'))
  }), [locale]);
  return <LocaleContext value={value}>{children}</LocaleContext>;
}

function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale 必須在 LocaleProvider 之內使用');
  return value;
}

function Greeting({ name }) {
  const { t } = useLocale();
  return <p>{t('hello')}，{name}</p>;
}
function Toolbar() {                       // 中間層不需要傳遞任何語系資料
  return <nav><LanguageButton /></nav>;
}
function LanguageButton() {
  const { t, toggle } = useLocale();
  return <button onClick={toggle}>{t('change')}</button>;
}

export default function App() {
  return (
    <LocaleProvider>
      <Toolbar />
      <Greeting name="小美" />
      <LocaleProvider initial="en"><Greeting name="Amy" /></LocaleProvider>
    </LocaleProvider>
  );
}`,
    out: '切換語言\n你好，小美\nHello，Amy\n▶ 按「切換語言」\nChange\nHello，小美\nHello，Amy\n▶ 按「Change」\n切換語言\n你好，小美\nHello，Amy',
    walk: ['Toolbar 沒有任何 props，語系資料直接由 LanguageButton 讀取。', 'Amy 位於內層 Provider，因此不受外層切換影響。', 'useMemo 讓 value 只在 locale 改變時建立新的物件。', 'useLocale 集中檢查，元件不需要各自處理 null。'],
    traps: [['某個小欄位改變，整個畫面都重新渲染', '把所有資料放進同一個 Context。依更新頻率拆分，或把常變動的狀態留在需要的元件附近。'], ['讀到預設值，而不是 Provider 的值', '元件不在 Provider 之內，或匯入了不同檔案的 Context。預設值使用 null，並由 Hook 拋出錯誤。']],
    task: ['建立 ThemeContext（預設 null），並完成 useTheme：缺少 Provider 時拋出錯誤，否則回傳值。', c`export const ThemeContext = createContext(null);

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (theme === null) throw new Error('缺少 ThemeProvider');
  return theme;
}`, ['createContext(null)', 'useContext(ThemeContext)', 'throw new Error', 'return theme'], '先讀取，再檢查，最後回傳。'],
    quiz: ['哪一種資料最不適合放進全站共用的 Context？', ['目前語系', '登入者資料', '隨滑鼠移動不斷改變的座標', '色彩主題'], 2, '值一改變，所有讀取者都會重新渲染；頻繁變動的資料應留在局部。'],
    test: { cases: ['讀取者應取得最近 Provider 的值。', '巢狀 Provider 只影響自己的範圍。', '沒有 Provider 時應拋出清楚的錯誤。'], code: t`import { createContext, useContext } from 'react';

const ThemeContext = createContext(null);
function useTheme() {
  const theme = useContext(ThemeContext);
  if (theme === null) throw new Error('缺少 ThemeProvider');
  return theme;
}
const Label = () => <p>{useTheme()}</p>;

test('取得 Provider 的值', () => {
  render(<ThemeContext value="dark"><Label /></ThemeContext>);
  expect(screen.getByText('dark')).toBeTruthy();
});

test('內層覆蓋外層', () => {
  render(<ThemeContext value="dark"><Label /><ThemeContext value="light"><Label /></ThemeContext></ThemeContext>);
  expect([...document.querySelectorAll('p')].map(p => p.textContent)).toEqual(['dark', 'light']);
});

test('缺少 Provider', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<Label />)).toThrow('缺少 ThemeProvider');
  vi.restoreAllMocks();
});`, debug: '用 React Developer Tools 選取元件，查看它讀到的 Context 值與上層有哪些 Provider。\n\n測試元件時，建立共用的 renderWithProviders，把需要的 Provider 一次包好，避免每個測試各自遺漏。', quiz: ['React 19 中，提供 Context 值最簡潔的寫法是什麼？', ['<ThemeContext value={theme}>', 'ThemeContext.set(theme)', '<Provider theme={theme}>', 'window.theme = theme'], 0, 'React 19 可以直接渲染 Context 本身；舊寫法 ThemeContext.Provider 仍可使用。'] }
  },
  'custom-hooks': {
    why: '自訂 Hook 是以 use 開頭、內部會呼叫其他 Hook 的函式，用來重用「有狀態的邏輯」。它共用的是做法，不是狀態本身：兩個元件都呼叫 useToggle，各自擁有獨立的狀態。\n\nHook 必須在元件或另一個 Hook 的最上層呼叫，不能寫在條件、迴圈或事件函式中，因為 React 依呼叫順序辨認每個 Hook。eslint-plugin-react-hooks 會檢查這項規則，新專案應保持開啟。\n\n好的 Hook 有具體用途，例如 useOnlineStatus、useDebouncedValue，並隱藏訂閱與清除的細節。useMount 這類只包裝生命週期的 Hook，反而會隱藏相依關係。讀取 React 以外的資料來源（例如 localStorage、瀏覽器狀態）時，使用 useSyncExternalStore，能避免畫面各處讀到不同的值，並支援伺服器端渲染的初始值。',
    code: c`// src/App.jsx
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  const toggle = useCallback(() => setValue(v => !v), []);
  return [value, toggle];
}

export function useDebouncedValue(value, delay) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);       // 又輸入時，取消上一次
  }, [value, delay]);
  return settled;
}

// 訂閱 React 以外的資料來源
function subscribe(callback) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
const useSection = () => useSyncExternalStore(subscribe, () => location.hash.split('=')[1] ?? '無', () => '無');

export default function App() {
  const [menu, toggleMenu] = useToggle();
  const [help, toggleHelp] = useToggle(true);
  const [text, setText] = useState('');
  const query = useDebouncedValue(text, 400);
  const section = useSection();

  return (
    <>
      <button onClick={toggleMenu}>選單</button> <button onClick={toggleHelp}>說明</button>
      <p>選單 {menu ? '開' : '關'}／說明 {help ? '開' : '關'}</p>
      <label>關鍵字 <input value={text} onChange={e => setText(e.target.value)} /></label>
      <p>立即：{text || '—'}／延後：{query || '—'}</p>
      <button onClick={() => { location.hash = 'section=作業'.normalize(); }}>前往作業</button>
      <p>區段：{decodeURIComponent(section)}</p>
    </>
  );
}`,
    out: '選單 說明\n選單 關／說明 開\n關鍵字\n立即：—／延後：—\n前往作業\n區段：無\n▶ 按「選單」\n選單 說明\n選單 開／說明 開\n關鍵字\n立即：—／延後：—\n前往作業\n區段：無\n▶ 在「關鍵字」輸入「react」\n選單 說明\n選單 開／說明 開\n關鍵字\n立即：react／延後：—\n前往作業\n區段：無\n▶ 等待 0.5 秒\n選單 說明\n選單 開／說明 開\n關鍵字\n立即：react／延後：react\n前往作業\n區段：無\n▶ 按「前往作業」\n選單 說明\n選單 開／說明 開\n關鍵字\n立即：react／延後：react\n前往作業\n區段：作業',
    walk: ['useToggle 呼叫兩次，選單與說明的狀態互不影響。', '輸入後先更新立即值，停止 0.4 秒後才更新延後值，適合用來減少搜尋請求。', 'toggle 以 useCallback 保持同一個函式，傳給 memo 元件時不會造成多餘渲染。', 'useSyncExternalStore 需要訂閱與讀取兩個函式，第三個用於伺服器端渲染。'],
    traps: [['Rendered more hooks than during the previous render', '在提早 return 之後或條件中呼叫了 Hook。把所有 Hook 移到最上方。'], ['以為兩個元件呼叫同一個 Hook 就會共用狀態', '每次呼叫都有獨立的狀態。需要共用時，提升狀態、使用 Context 或外部 store。']],
    task: ['完成 useToggle(initial)：保存布林值，以函式形式切換，並回傳 [value, toggle]。', c`export function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  const toggle = useCallback(() => setValue(current => !current), []);
  return [value, toggle];
}`, ['useState(initial)', 'setValue(current => !current)', 'return [value, toggle]'], '回傳陣列時，使用者可以自由命名。'],
    quiz: ['為什麼不能在 if 之中呼叫 Hook？', ['語法上不允許', '會讓檔案變大', 'if 內的函式不能匯入', 'React 依固定的呼叫順序對應每個 Hook 的狀態'], 3, '順序改變時，狀態會對應到錯誤的 Hook，因此必須固定在最上層呼叫。'],
    test: { cases: ['切換應來回改變布林值。', '兩次呼叫的狀態必須彼此獨立。', '連續輸入時，延後值只能更新一次。'], code: t`import { useCallback, useEffect, useState } from 'react';
import { act, renderHook } from '@testing-library/react';

function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  return [value, useCallback(() => setValue(v => !v), [])];
}
function useDebouncedValue(value, delay) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

test('來回切換，函式保持不變', () => {
  const { result } = renderHook(() => useToggle());
  const first = result.current[1];
  act(() => result.current[1]());
  expect(result.current[0]).toBe(true);
  expect(result.current[1]).toBe(first);
});

test('狀態彼此獨立', () => {
  const { result } = renderHook(() => ({ a: useToggle(), b: useToggle() }));
  act(() => result.current.a[1]());
  expect([result.current.a[0], result.current.b[0]]).toEqual([true, false]);
});

test('連續輸入只取最後一次', () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: '' } });
  for (const v of ['r', 're', 'rea']) { rerender({ v }); act(() => vi.advanceTimersByTime(200)); }
  expect(result.current).toBe('');
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe('rea');
  vi.useRealTimers();
});`, debug: '出現 Invalid hook call 時，確認 Hook 是在元件內呼叫，並以 npm ls react 檢查是否安裝了兩份 React。\n\nHook 回傳舊資料時，檢查 Effect 的相依陣列是否遺漏參數。', quiz: ['測試自訂 Hook 時，為什麼要把更新包在 act 之中？', ['縮短測試時間', '避免使用 TypeScript', '讓 React 處理完更新與 Effect 後，再檢查結果', 'act 會模擬網路'], 2, 'act 確保更新已經套用；renderHook 與 user-event 多數情況會自動處理。'] }
  },
  memoization: {
    why: '元件重新渲染時，底下的子元件預設也會重新渲染。渲染本身通常很快，不必擔心；只有測量後確認某段計算或某棵子樹真的很慢，才需要記憶化。\n\nmemo 讓元件在 props 沒有改變時略過渲染，比較方式是逐一以 Object.is 比對。因此只要傳入每次新建的物件或函式，memo 就完全失效；這時才需要 useMemo（記住計算結果）與 useCallback（記住函式）。單獨使用 useCallback 而子元件沒有 memo，並不會變快。\n\nReact Compiler 會在建置時自動加入這些記憶化，啟用後多數手動寫法可以省略，但前提是元件遵守純函式的規則。即使沒有它，調整結構往往更有效：把狀態移到真正需要的小元件，或把不變的部分以 children 傳入，就能避免大範圍重新渲染。記憶化只是效能最佳化，移除它程式仍必須正確。',
    code: c`// src/App.jsx
import { memo, useCallback, useMemo, useRef, useState } from 'react';

const Count = ({ name }) => {              // 顯示自己渲染了幾次
  const renders = useRef(0);
  return <small ref={node => { if (node) node.textContent = ´（§{name} 渲染 §{renders.current += 1} 次）´; }} />;
};
const scores = Array.from({ length: 1000 }, (_, i) => i + 1);

const PlainList = ({ onPick }) => <p>一般清單 <button onClick={onPick}>選一</button><Count name="一般" /></p>;
const MemoList = memo(({ onPick }) => <p>記憶清單 <button onClick={onPick}>選二</button><Count name="記憶" /></p>);

export default function App() {
  const [text, setText] = useState('');
  const [min, setMin] = useState(500);
  const [picked, setPicked] = useState(0);

  const total = useMemo(() => scores.filter(s => s >= min).reduce((a, b) => a + b, 0), [min]);
  const handlePick = useCallback(() => setPicked(n => n + 1), []);

  return (
    <>
      <label>備註 <input value={text} onChange={e => setText(e.target.value)} /></label>
      <button onClick={() => setMin(900)}>門檻 900</button>
      <p>總和 {total}／已選 {picked}</p>
      <PlainList onPick={() => setPicked(n => n + 1)} />
      <MemoList onPick={handlePick} />
    </>
  );
}`,
    out: '備註 門檻 900\n總和 375750／已選 0\n一般清單 選一（一般 渲染 2 次）\n記憶清單 選二（記憶 渲染 2 次）\n▶ 在「備註」輸入「複習」\n備註 門檻 900\n總和 375750／已選 0\n一般清單 選一（一般 渲染 3 次）\n記憶清單 選二（記憶 渲染 2 次）\n▶ 按「門檻 900」\n備註 門檻 900\n總和 95950／已選 0\n一般清單 選一（一般 渲染 4 次）\n記憶清單 選二（記憶 渲染 2 次）',
    walk: ['輸入備註後，一般清單增加為 3 次，記憶清單維持 2 次；開發模式的 StrictMode 會讓掛載多算一次，正式版由 1 開始。', 'handlePick 以 useCallback 保存，MemoList 才會認為 props 沒有改變。', 'total 只在 min 改變時重新計算，輸入備註不會觸發。', '若把 MemoList 的 onPick 改成箭頭函式，兩者的次數就會相同。'],
    traps: [['已使用 memo，子元件仍每次渲染', '傳入的物件、陣列或函式每次都是新的。以 useMemo／useCallback 固定，或把常數移到元件外。'], ['到處加上 useMemo，程式更難讀，速度卻沒有改善', '先用 React Developer Tools 的 Profiler 測量；簡單計算的記憶化成本可能比計算本身還高。']],
    task: ['完成 TotalScore：以 useMemo 計算 scores 的總和，只在 scores 改變時重新計算。', c`export function TotalScore({ scores }) {
  const total = useMemo(
    () => scores.reduce((sum, score) => sum + score, 0),
    [scores]
  );
  return <strong>{total}</strong>;
}`, ['useMemo', 'scores.reduce', '[scores]'], '相依陣列要列出計算中用到的值。'],
    quiz: ['memo 元件收到 style={{ color: "red" }}，為什麼每次仍會重新渲染？', ['每次渲染都建立新的物件，參考不同', 'memo 不支援 style', '紅色需要重新計算', 'memo 只能使用一次'], 0, '比較的是參考而不是內容；把物件移到元件外或以 useMemo 保存即可。'],
    test: { cases: ['相依值不變時，不能重新計算。', '相依值改變後，必須得到新的結果。', '傳入新建的函式時，memo 會失效。'], code: t`import { memo, useMemo } from 'react';

const Total = ({ scores, sum }) => <p>{useMemo(() => sum(scores), [scores, sum])}</p>;
const add = list => list.reduce((a, b) => a + b, 0);

test('相依值不變時不重新計算', () => {
  const sum = vi.fn(add);
  const scores = [1, 2];
  const { rerender } = render(<Total scores={scores} sum={sum} />);
  rerender(<Total scores={scores} sum={sum} />);
  expect(sum).toHaveBeenCalledTimes(1);
});

test('資料改變後更新結果', () => {
  const { rerender } = render(<Total scores={[1, 2]} sum={add} />);
  rerender(<Total scores={[1, 2, 3]} sum={add} />);
  expect(screen.getByText('6')).toBeTruthy();
});

test('新建的函式讓 memo 失效', () => {
  const onRender = vi.fn();
  const Item = memo(({ onPick }) => { onRender(); return <button onClick={onPick}>選</button>; });
  const stable = () => {};
  const { rerender } = render(<Item onPick={stable} />);
  rerender(<Item onPick={stable} />);
  expect(onRender).toHaveBeenCalledTimes(1);
  rerender(<Item onPick={() => {}} />);
  expect(onRender).toHaveBeenCalledTimes(2);
});`, debug: '在 Profiler 開啟「Record why each component rendered」，查看是哪一個 prop 改變，再決定要固定哪個值。\n\n畫面沒有更新時，檢查相依陣列是否遺漏；記憶化使用舊值比多渲染一次更嚴重。', quiz: ['啟用 React Compiler 後，元件仍必須遵守什麼？', ['每個函式都加 useCallback', '渲染過程保持純粹，不修改 props 與狀態', '只使用 class 元件', '不可以使用 props'], 1, '編譯器以純函式為前提自動記憶化；不純的元件可能得到錯誤結果或被略過。'] }
  },
  'error-boundaries': {
    why: '渲染過程中拋出的錯誤若沒有被接住，React 會移除整棵元件樹，使用者只看到空白頁。錯誤邊界能接住底下元件渲染時的錯誤，改為顯示替代畫面，讓其他區塊繼續運作。\n\n目前錯誤邊界仍需以 class 撰寫：getDerivedStateFromError 設定要顯示的狀態，componentDidCatch 用來回報紀錄。實務上常使用 react-error-boundary 套件，不必自己維護。\n\n它接不到事件處理函式、setTimeout 與一般非同步程式的錯誤，因為那時已不在渲染過程中；這些要以 try/catch 處理，或放進 startTransition 的 action 中，錯誤才會交給邊界。邊界應放在有意義的位置，例如每個分頁、每個小工具，而不是只在最外層放一個。重試時要改變 key 或重設狀態，並排除造成錯誤的原因，否則會立即再次失敗。',
    code: c`// src/App.jsx
import { Component, useState } from 'react';

class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    this.props.onError?.(error, info.componentStack);   // 送到紀錄服務
  }
  reset = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };
  render() {
    if (!this.state.error) return this.props.children;
    return <div role="alert">這個區塊無法顯示 <button onClick={this.reset}>重試</button></div>;
  }
}

function Chart({ data }) {
  return <p>最高分：{Math.max(...data.scores)}</p>;      // data 為 null 時拋出錯誤
}

export default function App() {
  const [data, setData] = useState({ scores: [80, 95] });
  const [message, setMessage] = useState('');

  function failInEvent() {
    try { throw new Error('儲存失敗'); } catch (error) { setMessage(´事件錯誤：§{error.message}´); }
  }

  return (
    <>
      <h1>學習報表</h1>
      <ErrorBoundary onReset={() => setData({ scores: [70] })}><Chart data={data} /></ErrorBoundary>
      <button onClick={() => setData(null)}>資料損壞</button>
      <button onClick={failInEvent}>事件失敗</button>
      <p>{message || '沒有事件錯誤'}</p>
    </>
  );
}`,
    out: '學習報表\n最高分：95\n資料損壞 事件失敗\n沒有事件錯誤\n▶ 按「資料損壞」\n學習報表\n這個區塊無法顯示 重試\n資料損壞 事件失敗\n沒有事件錯誤\n▶ 按「事件失敗」\n學習報表\n這個區塊無法顯示 重試\n資料損壞 事件失敗\n事件錯誤：儲存失敗\n▶ 按「重試」\n學習報表\n最高分：70\n資料損壞 事件失敗\n事件錯誤：儲存失敗',
    walk: ['圖表失敗後，標題與其他按鈕仍然可用。', '事件中的錯誤不會進入邊界，因此以 try/catch 處理。', '重試先由 onReset 換成正常資料，再清除錯誤狀態。', '畫面只顯示一般說明，詳細錯誤交給 onError 記錄。'],
    traps: [['按下重試後立刻又失敗', '只清除了錯誤，沒有排除原因。重新取得資料，或改變 key 讓子元件重新建立。'], ['非同步請求失敗，錯誤邊界沒有反應', '錯誤發生在渲染之外。在 catch 中設定錯誤狀態，或使用支援 Suspense 與邊界的資料套件。']],
    task: ['完成 ErrorMessage：以 role="alert" 顯示「載入失敗」，並提供呼叫 onRetry 的「重試」按鈕。', c`export function ErrorMessage({ onRetry }) {
  return (
    <div role="alert">
      <p>載入失敗</p>
      <button type="button" onClick={onRetry}>重試</button>
    </div>
  );
}`, ['role="alert"', '載入失敗', 'onClick={onRetry}', '重試'], 'role="alert" 會讓螢幕閱讀器立即讀出內容。'],
    quiz: ['錯誤邊界能接住下列哪一種錯誤？', ['onClick 中拋出的錯誤', 'setTimeout 中的錯誤', '子元件渲染時拋出的錯誤', '伺服器當機'], 2, '邊界處理渲染過程；事件與非同步錯誤要自行以 try/catch 處理。'],
    test: { cases: ['沒有錯誤時正常顯示子元件。', '一個區塊失敗時，同層的其他內容應保留。', '錯誤必須回報，重試後能恢復。'], code: t`import { Component } from 'react';

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { this.props.onError?.(error.message); }
  render() {
    return this.state.error
      ? <button onClick={() => this.setState({ error: null })}>重試</button>
      : this.props.children;
  }
}
let broken = false;
const Part = () => { if (broken) throw new Error('壞掉'); return <p>圖表</p>; };
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => { broken = false; vi.restoreAllMocks(); });

test('正常顯示', () => {
  render(<Boundary><Part /></Boundary>);
  expect(screen.getByText('圖表')).toBeTruthy();
});

test('其他內容不受影響', () => {
  broken = true;
  render(<><h1>報表</h1><Boundary><Part /></Boundary></>);
  expect(screen.getByRole('heading')).toBeTruthy();
  expect(screen.queryByText('圖表')).toBeNull();
});

test('回報後可以重試', async () => {
  broken = true;
  const onError = vi.fn();
  render(<Boundary onError={onError}><Part /></Boundary>);
  expect(onError).toHaveBeenCalledWith('壞掉');
  broken = false;
  await userEvent.click(screen.getByRole('button', { name: '重試' }));
  expect(screen.getByText('圖表')).toBeTruthy();
});`, debug: '開發模式會先顯示錯誤覆蓋層，關閉後才看得到邊界的畫面；請以正式版確認最終效果。\n\n主控台的 component stack 會列出錯誤發生的元件路徑，從最上面的自訂元件開始檢查。', quiz: ['錯誤邊界放在什麼位置比較合適？', ['只在每個按鈕', '只在最外層', '每個能獨立失敗的區塊，外層再放一個作為保底', '不需要放置'], 2, '範圍適中才能讓其他區塊繼續使用，又不會產生過多零碎的替代畫面。'] }
  },
  'suspense-lazy': {
    why: 'Suspense 讓元件宣告「內容還沒準備好」，由上層決定等待時顯示什麼。最常見的用途是 lazy：把不常用的元件拆成獨立檔案，第一次需要時才下載，減少首頁的程式碼。適合分割的是整個頁面、編輯器、圖表等大型功能；很小的元件拆開反而增加請求次數。\n\nReact 19 的 use(promise) 能在渲染時讀取 Promise，未完成時交給 Suspense，失敗時交給錯誤邊界。傳入的 Promise 必須被快取，不能在渲染中每次新建，否則會無止盡地等待。因此通常由框架或資料套件提供。\n\n切換內容時，若不希望畫面退回載入狀態，把更新包在 startTransition 中，React 會保留舊畫面，並以 isPending 提示正在更新。Suspense 邊界的位置決定畫面以多大的單位出現，替代內容的尺寸應接近實際內容，避免版面跳動。',
    code: c`// src/App.jsx
import { Suspense, lazy, use, useState, useTransition } from 'react';

// 實際專案寫成 lazy(() => import('./Editor.jsx'))，這裡以延遲模擬下載
const Editor = lazy(() => new Promise(resolve => {
  setTimeout(() => resolve({ default: () => <p>編輯器已載入</p> }), 300);
}));

const cache = new Map();                    // 同一課只建立一個 Promise
function loadLesson(id) {
  if (!cache.has(id)) cache.set(id, new Promise(r => { setTimeout(() => r(´第 §{id} 課內容´), 300); }));
  return cache.get(id);
}
const Lesson = ({ id }) => <p>{use(loadLesson(id))}</p>;

export default function App() {
  const [editing, setEditing] = useState(false);
  const [id, setId] = useState(1);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <button onClick={() => setEditing(true)}>編輯</button>
      <button onClick={() => startTransition(() => setId(2))}>下一課</button>
      <p>{isPending ? '更新中' : '就緒'}</p>
      <Suspense fallback={<p>課程載入中…</p>}><Lesson id={id} /></Suspense>
      {editing && <Suspense fallback={<p>編輯器載入中…</p>}><Editor /></Suspense>}
    </>
  );
}`,
    out: '編輯 下一課\n就緒\n課程載入中…\n▶ 等待 0.5 秒\n編輯 下一課\n就緒\n第 1 課內容\n▶ 按「編輯」\n編輯 下一課\n就緒\n第 1 課內容\n編輯器載入中…\n▶ 等待 0.5 秒\n編輯 下一課\n就緒\n第 1 課內容\n編輯器已載入\n▶ 按「下一課」\n編輯 下一課\n更新中\n第 1 課內容\n編輯器已載入\n▶ 等待 0.5 秒\n編輯 下一課\n就緒\n第 2 課內容\n編輯器已載入',
    walk: ['編輯器只有在按下按鈕後才開始載入。', '兩個 Suspense 邊界各自等待，載入編輯器時課程內容不會消失。', 'loadLesson 以 Map 保存 Promise，重新渲染時取得同一個。', '切換課程使用 transition，因此保留第 1 課的內容，並顯示更新中。'],
    traps: [['每次輸入文字，lazy 元件都重新載入', '在元件內部呼叫 lazy，每次渲染都建立新的元件。移到檔案最上層。'], ['部署新版後，舊分頁切換功能時出現載入失敗', '舊的檔案已被刪除。以錯誤邊界接住並提示重新整理，部署時也可保留前一版檔案。']],
    task: ['以 lazy 載入 "./Editor.jsx"，並在 Suspense 中顯示，等待時顯示 <p>載入中…</p>。', c`const Editor = lazy(() => import('./Editor.jsx'));

export function EditorPage() {
  return (
    <Suspense fallback={<p>載入中…</p>}>
      <Editor />
    </Suspense>
  );
}`, ["lazy(() => import('./Editor.jsx'))", '<Suspense fallback=', '<Editor />'], 'lazy 寫在元件外，Suspense 包住使用它的位置。'],
    quiz: ['切換分頁時，希望保留舊畫面直到新內容準備好，應使用什麼？', ['在渲染中建立新的 Promise', 'startTransition 包住狀態更新', '移除 Suspense', 'setTimeout 延遲一秒'], 1, 'transition 告訴 React 這次更新不緊急，已顯示的內容就不會被替代畫面取代。'],
    test: { cases: ['載入期間顯示替代內容，完成後顯示元件。', '還沒需要時，不能開始載入。', '載入失敗時應由錯誤邊界處理。'], code: t`import { Component, lazy, Suspense } from 'react';
import { act } from '@testing-library/react';

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p>載入失敗</p> : this.props.children; }
}
function Page({ show, load }) {
  const Editor = load.component ??= lazy(load);
  return <Boundary><Suspense fallback={<p>載入中</p>}>{show && <Editor />}</Suspense></Boundary>;
}

test('先顯示替代內容，再顯示元件', async () => {
  let resolve;
  const load = () => new Promise(r => { resolve = r; });
  await act(async () => { render(<Page show load={load} />); });
  expect(screen.getByText('載入中')).toBeTruthy();
  await act(async () => { resolve({ default: () => <p>編輯器</p> }); });
  expect(screen.getByText('編輯器')).toBeTruthy();
});

test('需要時才載入', () => {
  const load = vi.fn();
  render(<Page show={false} load={load} />);
  expect(load).not.toHaveBeenCalled();
});

test('載入失敗', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const load = () => Promise.reject(new Error('network'));
  await act(async () => { render(<Page show load={load} />); });
  expect(await screen.findByText('載入失敗')).toBeTruthy();
  vi.restoreAllMocks();
});`, debug: '在瀏覽器的 Network 面板確認檔案何時下載；一開始就全部下載，通常是其他地方仍以一般 import 匯入同一個檔案。\n\n一直停在載入中時，檢查 Promise 是否在每次渲染時重新建立。', quiz: ['下列哪一個最適合以 lazy 分割？', ['每頁都會用到的按鈕', '首頁的主要標題', '少數人才會開啟的圖表編輯器', '兩行的格式化函式'], 2, '不常使用又體積大的功能，分割後最能減少首次載入。'] }
  },
  'portals-accessibility': {
    why: 'createPortal 把內容渲染到 DOM 的其他位置（通常是 body），避免對話框被父層的 overflow 或層級限制。它只改變 DOM 位置，在 React 中仍屬於原本的元件，因此 Context 與事件冒泡照常運作。\n\n對話框的困難不在外觀，而在鍵盤與螢幕閱讀器：開啟時焦點要移入、焦點不能跑到背景、按 Escape 能關閉、關閉後焦點要回到原本的按鈕，並需要標題作為名稱。瀏覽器原生的 <dialog> 搭配 showModal() 已經處理好大部分工作，包含背景失效與最上層顯示，應優先使用。\n\nPortal 仍適合提示訊息、下拉選單等非互斥的浮層。複雜的元件（例如可搜尋的下拉選單）建議採用 Radix、React Aria 等成熟的無障礙套件。測試時不能只看畫面，要實際使用 Tab、Escape 與 Enter 操作一次。',
    code: c`// src/App.jsx
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function Dialog({ title, open, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();   // 移動焦點、鎖定背景
    if (!open && dialog.open) dialog.close();       // 焦點回到原本的按鈕
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <button onClick={onClose}>取消</button>
    </dialog>
  );
}

const Toast = ({ message }) => createPortal(<p role="status">{message}</p>, document.body);

export default function App() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [bubbled, setBubbled] = useState(0);
  const close = () => setOpen(false);

  return (
    <div onClick={() => setBubbled(n => n + 1)}>
      <button onClick={() => setOpen(true)}>刪除課程</button>
      <p>外層收到 {bubbled} 次點擊</p>
      <Dialog title="確定刪除？" open={open} onClose={close}>
        <button onClick={() => { close(); setMessage('已刪除'); }}>確定</button>
      </Dialog>
      {message && <Toast message={message} />}
    </div>
  );
}`,
    out: '刪除課程\n外層收到 0 次點擊\n▶ 按「刪除課程」\n刪除課程\n外層收到 1 次點擊\n確定刪除？\n確定 取消\n▶ 按鍵 Escape\n刪除課程\n外層收到 1 次點擊\n▶ 按鍵 Enter\n刪除課程\n外層收到 2 次點擊\n確定刪除？\n確定 取消\n▶ 按「確定」\n刪除課程\n外層收到 3 次點擊\n已刪除',
    walk: ['Escape 由瀏覽器關閉 dialog，並觸發 onClose 同步 React 狀態。', '關閉後焦點自動回到「刪除課程」，因此直接按 Enter 就能再次開啟。', 'useId 產生不重複的 id，讓標題成為對話框的名稱。', '確定按鈕的點擊仍冒泡到外層，因為事件依 React 元件樹傳遞。'],
    traps: [['按 Escape 後對話框消失，之後無法再開啟', '沒有處理 onClose，React 的 open 仍是 true。在 onClose 中同步狀態。'], ['以 div 加上 role="dialog" 製作，鍵盤仍能操作背景', 'role 只提供說明，不會處理焦點。改用 <dialog> 的 showModal，或使用無障礙套件。']],
    task: ['完成 Toast：以 createPortal 將 role="status" 的段落渲染到 document.body，顯示 message。', c`export function Toast({ message }) {
  return createPortal(
    <p role="status">{message}</p>,
    document.body
  );
}`, ['createPortal(', 'role="status"', '{message}', 'document.body'], 'createPortal 的第二個參數是目標 DOM 節點。'],
    quiz: ['對話框關閉後，鍵盤焦點應該到哪裡？', ['頁面最上方', '網址列', '不需要處理', '開啟對話框的按鈕'], 3, '回到原本位置，鍵盤使用者才能繼續操作；原生 dialog 會自動處理。'],
    test: { cases: ['對話框應有名稱，並能以角色找到。', 'Portal 的內容位於 body，但仍能讀取 Context。', '取消時只能關閉，不能執行刪除。'], code: t`import { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';

const UserContext = createContext('');
function ConfirmDialog({ onConfirm, onCancel }) {
  const user = useContext(UserContext);
  return createPortal(
    <dialog open aria-labelledby="title">
      <h2 id="title">確定刪除？</h2><p>{user}</p>
      <button onClick={onConfirm}>確定</button><button onClick={onCancel}>取消</button>
    </dialog>, document.body);
}
function Page({ onDelete }) {
  const [open, setOpen] = useState(true);
  return <UserContext value="小美">
    {open && <ConfirmDialog onConfirm={onDelete} onCancel={() => setOpen(false)} />}
  </UserContext>;
}

test('對話框有名稱', () => {
  render(<Page />);
  expect(screen.getByRole('dialog', { name: '確定刪除？' })).toBeTruthy();
});

test('位於 body 並保有 Context', () => {
  const { container } = render(<Page />);
  expect(container.querySelector('dialog')).toBeNull();
  expect(screen.getByText('小美')).toBeTruthy();
});

test('取消不會刪除', async () => {
  const onDelete = vi.fn();
  render(<Page onDelete={onDelete} />);
  await userEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(onDelete).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});`, debug: 'jsdom 對 showModal、焦點限制的支援有限；焦點與 Escape 的行為請以 Playwright 在真實瀏覽器測試。\n\n浮層被遮住時，優先使用 dialog 或 popover 的最上層機制，而不是不斷提高 z-index。', quiz: ['Portal 中按鈕的點擊事件，會冒泡到哪裡？', ['只到 document.body', '依 React 元件樹冒泡到原本的父元件', '不會冒泡', '所有元件'], 1, 'Portal 只改變 DOM 位置；React 的事件與 Context 仍依元件樹運作。'] }
  },
  'state-machines': {
    why: '以 isLoading、isError、isSuccess 三個布林值描述請求，會產生八種組合，其中多數不合理，例如同時載入中又已失敗。更好的做法是用一個 status 描述目前處於哪個狀態，並讓每個狀態只攜帶自己需要的資料。\n\n狀態機再加上一項限制：在某個狀態下，只接受特定事件。載入中不接受再次送出，就能從根本避免重複請求，而不是靠按鈕是否停用。以 TypeScript 的可辨識聯合（discriminated union）表示時，編譯器會確認只有在 success 時才能讀取 data，也能檢查是否漏掉某個狀態。\n\n多數畫面用 reducer 加上 status 就足夠；流程有許多步驟、巢狀或平行狀態時，再考慮 XState。先在紙上畫出狀態與事件，往往比直接寫程式更容易發現遺漏的情況，例如失敗後能否重試、逾時後該去哪裡。',
    code: c`// src/App.tsx
import { useReducer } from 'react';

type State =
  | { status: 'idle' }
  | { status: 'loading'; attempt: number }
  | { status: 'success'; data: string }
  | { status: 'error'; message: string; attempt: number };
type Event = { type: 'SUBMIT' } | { type: 'DONE'; data: string } | { type: 'FAIL'; message: string } | { type: 'RESET' };

export function next(state: State, event: Event): State {
  switch (state.status) {
    case 'idle':
      return event.type === 'SUBMIT' ? { status: 'loading', attempt: 1 } : state;
    case 'loading':
      if (event.type === 'DONE') return { status: 'success', data: event.data };
      if (event.type === 'FAIL') return { status: 'error', message: event.message, attempt: state.attempt };
      return state;                          // 載入中忽略 SUBMIT
    case 'error':
      if (event.type === 'SUBMIT') return { status: 'loading', attempt: state.attempt + 1 };
      return event.type === 'RESET' ? { status: 'idle' } : state;
    case 'success':
      return event.type === 'RESET' ? { status: 'idle' } : state;
  }
}

function View({ state }: { state: State }) {
  switch (state.status) {
    case 'idle': return <p>尚未送出</p>;
    case 'loading': return <p>第 {state.attempt} 次送出中</p>;
    case 'error': return <p role="alert">{state.message}（已試 {state.attempt} 次）</p>;
    case 'success': return <p>完成：{state.data}</p>;
  }
}

export default function App() {
  const [state, send] = useReducer(next, { status: 'idle' });
  return (
    <>
      <View state={state} />
      <button onClick={() => send({ type: 'SUBMIT' })}>送出</button>
      <button onClick={() => send({ type: 'FAIL', message: '連線逾時' })}>模擬失敗</button>
      <button onClick={() => send({ type: 'DONE', data: '訂單 42' })}>模擬成功</button>
    </>
  );
}`,
    out: '尚未送出\n送出 模擬失敗 模擬成功\n▶ 按「模擬成功」\n尚未送出\n送出 模擬失敗 模擬成功\n▶ 按 2 次「送出」\n第 1 次送出中\n送出 模擬失敗 模擬成功\n▶ 按「模擬失敗」\n連線逾時（已試 1 次）\n送出 模擬失敗 模擬成功\n▶ 按「送出」\n第 2 次送出中\n送出 模擬失敗 模擬成功\n▶ 按「模擬成功」\n完成：訂單 42\n送出 模擬失敗 模擬成功',
    walk: ['idle 時收到 DONE 會被忽略，不會出現沒有送出卻完成的情況。', '連按兩次送出，仍然只有第 1 次，因為 loading 不接受 SUBMIT。', '只有 error 與 loading 有 attempt，其他狀態讀取它會是型別錯誤。', 'View 的 switch 涵蓋所有狀態；新增狀態時，TypeScript 會指出缺少的分支。'],
    traps: [['重新載入時，錯誤訊息仍留在畫面上', '多個布林值沒有一起重設。改用單一 status，進入 loading 時錯誤資料自然不存在。'], ['新增狀態後，畫面變成空白', 'switch 沒有處理新狀態。讓函式明確標示回傳型別，或在 default 中以 never 檢查。']],
    task: ['完成 requestLabel(state)：status 為 loading 回傳「載入中」、error 回傳 state.message、success 回傳「完成」，其他回傳「尚未開始」。', c`export function requestLabel(state) {
  switch (state.status) {
    case 'loading': return '載入中';
    case 'error': return state.message;
    case 'success': return '完成';
    default: return '尚未開始';
  }
}`, ["case 'loading'", "case 'error'", 'state.message', "case 'success'", '尚未開始'], '只依 status 判斷，不要同時檢查多個布林值。'],
    quiz: ['單一 status 相較於多個布林旗標，主要的優點是什麼？', ['程式執行較快', '不可能同時出現互相矛盾的狀態', '不需要處理錯誤', '可以不用 React'], 1, '一次只能有一個值，載入中與已失敗就不會同時成立。'],
    test: { cases: ['正常流程應由 idle 經 loading 到 success。', '載入中重複送出，狀態必須維持不變。', '不合法的事件不能改變狀態。'], code: u`type State = { status: 'idle' } | { status: 'loading' } | { status: 'success'; data: string } | { status: 'error' };
type Event = { type: 'SUBMIT' } | { type: 'DONE'; data: string } | { type: 'FAIL' };

function next(state: State, event: Event): State {
  if (state.status === 'loading') {
    if (event.type === 'DONE') return { status: 'success', data: event.data };
    if (event.type === 'FAIL') return { status: 'error' };
    return state;
  }
  return event.type === 'SUBMIT' && state.status !== 'success' ? { status: 'loading' } : state;
}
const run = (...events: Event[]) => events.reduce(next, { status: 'idle' } as State);

test('正常流程', () => {
  expect(run({ type: 'SUBMIT' }, { type: 'DONE', data: 'A' })).toEqual({ status: 'success', data: 'A' });
});

test('載入中忽略重複送出', () => {
  const loading = run({ type: 'SUBMIT' });
  expect(next(loading, { type: 'SUBMIT' })).toBe(loading);
});

test('不合法的事件與重試', () => {
  expect(run({ type: 'DONE', data: 'A' })).toEqual({ status: 'idle' });
  expect(run({ type: 'SUBMIT' }, { type: 'FAIL' }, { type: 'SUBMIT' })).toEqual({ status: 'loading' });
});`, debug: '記錄每次的「目前狀態＋事件＋新狀態」，便能看出是哪個事件在錯誤的時機抵達。\n\n事件被忽略是刻意的設計；如果某個操作應該有效，表示狀態圖缺少一條轉換，補在 reducer 而不是元件中。', quiz: ['載入中再次按下送出，狀態機應如何處理？', ['再送一次請求', '重新載入頁面', '忽略事件並維持 loading', '進入錯誤狀態'], 2, '把規則寫在狀態轉換中，不論按鈕是否停用，都不會重複送出。'] }
  },
  'external-state': {
    why: '選擇狀態工具之前，先分辨資料的種類。伺服器資料（課程列表、使用者）的真正來源在後端，需要快取、重新取得與失敗重試，適合使用 TanStack Query 或框架提供的資料機制。畫面狀態（視窗是否開啟）多數以 useState 就足夠。會影響分享與重新整理的狀態，例如篩選條件與頁碼，應該放在網址。\n\n只有真正需要跨越許多頁面共用、又不屬於前三類的資料，才需要全域 store。Zustand 輕量，以 Hook 選取需要的欄位；Redux Toolkit 有較嚴格的結構與完整的追蹤工具，適合大型團隊與複雜流程。\n\n使用 store 時，元件應只選取用到的欄位，其他欄位改變時就不會重新渲染。常見的錯誤是把伺服器資料複製進全域 store，結果要自行處理過期與同步。在 Next.js 中，store 不能建立在模組層級供伺服器共用，否則不同使用者的資料會混在一起。',
    code: c`// src/App.jsx
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

// 畫面狀態：跨元件共用的偏好
const useUi = create(set => ({
  compact: false,
  toggleCompact: () => set(state => ({ compact: !state.compact }))
}));

// 模擬後端：真正的資料來源
const server = { courses: ['React'], requests: 0 };
const wait = ms => new Promise(r => { setTimeout(r, ms); });
async function getCourses() { server.requests += 1; await wait(100); return [...server.courses]; }
async function addCourse(name) { await wait(100); server.courses.push(name); }

function useCourses() {
  return useQuery({ queryKey: ['courses'], queryFn: getCourses, staleTime: 60_000 });
}
function Total() {
  const { data = [] } = useCourses();        // 與 List 共用同一份快取
  return <p>共 {data.length} 門（請求 {server.requests} 次）</p>;
}
function List() {
  const compact = useUi(state => state.compact);
  const { data, isPending } = useCourses();
  if (isPending) return <p>載入中</p>;
  return <p>{data.join(compact ? '/' : '、')}</p>;
}
function Actions() {
  const client = useQueryClient();
  const toggle = useUi(state => state.toggleCompact);
  const add = useMutation({
    mutationFn: addCourse,
    onSuccess: () => client.invalidateQueries({ queryKey: ['courses'] })   // 重新取得最新資料
  });
  return <><button onClick={() => add.mutate('Next.js')}>新增</button><button onClick={toggle}>緊湊</button></>;
}

const client = new QueryClient();
export default function App() {
  return <QueryClientProvider client={client}><List /><Total /><Actions /></QueryClientProvider>;
}`,
    out: '載入中\n共 0 門（請求 0 次）\n新增 緊湊\n▶ 等待 0.3 秒\nReact\n共 1 門（請求 1 次）\n新增 緊湊\n▶ 按「新增」\nReact、Next.js\n共 2 門（請求 2 次）\n新增 緊湊\n▶ 按「緊湊」\nReact/Next.js\n共 2 門（請求 2 次）\n新增 緊湊',
    walk: ['List 與 Total 都使用 useCourses，但只送出一次請求，因為 queryKey 相同。', '新增成功後讓快取失效，由 Query 重新取得，不需要手動修改兩個元件。', 'compact 屬於畫面偏好，放在 Zustand，與伺服器資料分開。', 'useUi 只選取 compact，其他欄位改變時 List 不會重新渲染。'],
    traps: [['在 Zustand 的選取函式中回傳新物件，出現無限渲染', '每次都得到新的參考。分開選取單一欄位，或使用 useShallow。'], ['新增資料後，列表仍是舊內容', '沒有讓相關的 queryKey 失效。在 onSuccess 呼叫 invalidateQueries，並確認 key 完全一致。']],
    task: ['以 Zustand 的 create 建立 useMenu：open 預設 false，toggle 以函式形式切換 open。', c`export const useMenu = create(set => ({
  open: false,
  toggle: () => set(state => ({ open: !state.open }))
}));`, ['create(set =>', 'open: false', 'toggle:', '!state.open'], 'set 接受函式，能取得目前的狀態。'],
    quiz: ['從 API 取得、許多頁面會用到的課程列表，最適合用什麼管理？', ['TanStack Query 等伺服器狀態工具', '每個元件各自 useState', 'CSS 變數', '全域變數'], 0, '這類工具處理快取、重複請求合併、重試與失效，不必自行同步。'],
    test: { cases: ['兩個元件共用同一份狀態。', '元件未選取的欄位改變時，不應重新渲染。', '每個測試前重設 store，不能受前一個測試影響。'], code: t`import { act } from '@testing-library/react';
import { create } from 'zustand';

const useMenu = create(set => ({
  open: false, clicks: 0,
  toggle: () => set(s => ({ open: !s.open })),
  click: () => set(s => ({ clicks: s.clicks + 1 }))
}));
const start = useMenu.getInitialState();
beforeEach(() => useMenu.setState(start, true));

const Status = ({ onRender }) => {
  const open = useMenu(s => s.open);
  onRender?.();
  return <p>{open ? '開啟' : '關閉'}</p>;
};
const Button = () => <button onClick={useMenu(s => s.toggle)}>切換</button>;

test('兩個元件共用狀態', async () => {
  render(<><Status /><Button /></>);
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByText('開啟')).toBeTruthy();
});

test('只在選取的欄位改變時渲染', async () => {
  const onRender = vi.fn();
  render(<Status onRender={onRender} />);
  act(() => useMenu.getState().click());
  expect(onRender).toHaveBeenCalledTimes(1);
});

test('狀態已重設', () => {
  expect(useMenu.getState().open).toBe(false);
  expect(useMenu.getState().clicks).toBe(0);
});`, debug: '單獨執行會通過、一起執行卻失敗，通常是 store 或 QueryClient 在測試之間共用；在 beforeEach 重設或為每個測試建立新的。\n\n使用 Redux DevTools 或 React Query Devtools 查看每次更新與快取的狀態。', quiz: ['篩選條件希望能透過網址分享，應該存放在哪裡？', ['useRef', '全域 store', '網址的查詢參數', '資料庫'], 2, '放在網址，重新整理、上一頁與分享連結都能保留。'] }
  },
  'typescript-props': {
    why: '以 TypeScript 描述 props，等於替元件寫下可由編輯器檢查的使用說明。使用者打錯名稱、漏傳必要資料，或傳入不支援的值，存檔時就會發現，不必等到執行。\n\n常用的寫法有幾種：可省略的欄位加上 ?，限定的選項使用字面值聯合（例如 "info" | "error"），內容使用 ReactNode，事件則使用 React.ChangeEvent<HTMLInputElement> 等型別。包裝原生元素時，以 ComponentPropsWithRef<"button"> 繼承所有屬性，不必逐一列出。\n\n當不同情況需要不同的 props 時，用可辨識聯合取代一堆可省略欄位，讓錯誤的組合無法通過編譯。型別只存在於編譯階段，執行時會被移除，因此 API 回應、網址參數與 localStorage 的內容仍要以 Zod 之類的工具驗證。不要用 as 或 any 掩蓋錯誤，那只是關閉檢查。',
    code: c`// src/App.tsx
import { useState, type ComponentPropsWithRef, type ReactNode } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & { tone?: 'primary' | 'danger' };
function Button({ tone = 'primary', ...rest }: ButtonProps) {
  return <button type="button" data-tone={tone} {...rest} />;
}

// 兩種用法各有必要欄位，不能混用
type NoticeProps =
  | { kind: 'info'; children: ReactNode }
  | { kind: 'error'; message: string; onRetry: () => void };
function Notice(props: NoticeProps) {
  if (props.kind === 'info') return <p>{props.children}</p>;
  return <p role="alert">{props.message} <Button tone="danger" onClick={props.onRetry}>重試</Button></p>;
}

type Course = { id: number; title: string; summary?: string };
function CourseCard({ course, onSelect }: { course: Course; onSelect: (id: Course['id']) => void }) {
  return <article><h2>{course.title}</h2><p>{course.summary ?? '尚無簡介'}</p>
    <Button onClick={() => onSelect(course.id)}>選擇</Button></article>;
}

export default function App() {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <CourseCard course={{ id: 7, title: 'TypeScript' }} onSelect={setSelected} />
      {selected === null
        ? <Notice kind="error" message="尚未選擇" onRetry={() => setSelected(1)} />
        : <Notice kind="info">選擇了課程 <b>{selected}</b></Notice>}
    </>
  );
}
// 以下寫法都無法通過 npx tsc --noEmit：
// <Button tone="blue" />                    'blue' 不在允許的選項
// <Notice kind="error" message="失敗" />     缺少 onRetry
// <CourseCard course={{ title: 'A' }} />    缺少 id 與 onSelect`,
    out: 'TypeScript\n尚無簡介\n選擇\n尚未選擇 重試\n▶ 按「選擇」\nTypeScript\n尚無簡介\n選擇\n選擇了課程 7',
    walk: ['ButtonProps 繼承所有原生屬性，因此 onClick、disabled 都有正確型別。', 'Notice 以 kind 區分，檢查後 TypeScript 就知道有哪些欄位。', 'Course["id"] 沿用資料的型別，日後 id 改成字串時只需修改一處。', 'useState<number | null>(null) 需要標明型別，否則會被推論成只能是 null。'],
    traps: [['API 資料標示為 Course，執行時仍出現 undefined', '型別不會檢查實際資料。以 Zod 的 safeParse 驗證後，再交給元件。'], ['為了消除錯誤，使用 as any', '後續所有檢查都會失效。先修正資料型別；未知資料使用 unknown，再逐步縮小範圍。']],
    task: ['定義 CardProps（title 為必要字串、summary 為可省略字串），並完成 Card；沒有 summary 時顯示「尚無簡介」。', c`type CardProps = {
  title: string;
  summary?: string;
};

export function Card({ title, summary = '尚無簡介' }: CardProps) {
  return (
    <article>
      <h2>{title}</h2>
      <p>{summary}</p>
    </article>
  );
}`, ['type CardProps', 'title: string', 'summary?: string', '}: CardProps)'], '以 ? 標示可省略，預設值寫在解構中。'],
    quiz: ['包裝 button 並支援所有原生屬性時，最適合使用哪個型別？', ['any', '{ onClick: Function }', "ComponentPropsWithRef<'button'>", 'HTMLElement'], 2, '它包含 button 的所有屬性與 ref，不必手動列出，也不會遺漏。'],
    test: { cases: ['提供的資料應正確顯示。', '省略的欄位要使用預設內容。', '外部資料缺少必要欄位時，必須在使用前被拒絕。'], code: t`import { z } from 'zod';

const courseSchema = z.object({ title: z.string().min(1), summary: z.string().optional() });
type CardProps = z.infer<typeof courseSchema>;

function Card({ title, summary = '尚無簡介' }: CardProps) {
  return <article><h2>{title}</h2><p>{summary}</p></article>;
}

test('顯示資料', () => {
  render(<Card title="React" summary="元件" />);
  expect(screen.getByRole('heading').textContent).toBe('React');
  expect(screen.getByText('元件')).toBeTruthy();
});

test('省略簡介', () => {
  render(<Card title="React" />);
  expect(screen.getByText('尚無簡介')).toBeTruthy();
});

test('驗證外部資料', () => {
  expect(courseSchema.safeParse({ title: 'React' }).success).toBe(true);
  expect(courseSchema.safeParse({ title: '' }).success).toBe(false);
  expect(courseSchema.safeParse({ summary: '缺少標題' }).success).toBe(false);
});`, debug: 'Vitest 與 Vite 只移除型別，不做型別檢查；必須另外在 CI 執行 npx tsc --noEmit。\n\n錯誤訊息很長時，從最後一行開始閱讀，通常會指出是哪個欄位不相容。', quiz: ['由 z.infer 產生型別的好處是什麼？', ['執行速度較快', '驗證規則與型別來自同一處，不會各自修改', '不需要安裝 TypeScript', '可以省略 props'], 1, '只維護一份 schema，執行時驗證與編譯時型別就能保持一致。'] }
  },
  'typescript-generics': {
    why: '泛型讓元件或函式在不知道確切資料型別的情況下，仍保留輸入與輸出的關係。以可重用的 Select 為例：傳入 Course[] 時，onChange 應該收到 Course；若寫成 any，這個關係就消失了，拼錯欄位也不會有錯誤。\n\n型別參數通常由 TypeScript 依傳入的資料推論，不必手動指定。需要限制資料必須具備某些欄位時，使用 extends，例如 <T extends { id: string }>。keyof T 則能限制只能傳入真實存在的欄位名稱，表格欄位設定很常用。\n\n泛型應該用來連結兩個以上的位置；只出現一次的型別參數沒有意義，直接使用 unknown 或具體型別更清楚。在 .tsx 檔案中撰寫泛型箭頭函式時，要寫成 <T,>，避免被誤認為 JSX 標籤。',
    code: c`// src/App.tsx
import { useState, type ReactNode } from 'react';

type SelectProps<T> = {
  label: string;
  options: readonly T[];
  value: T | null;
  getKey: (item: T) => string;
  renderText: (item: T) => string;
  onChange: (item: T) => void;
};
function Select<T>({ label, options, value, getKey, renderText, onChange }: SelectProps<T>) {
  return (
    <label>{label}{' '}
      <select value={value ? getKey(value) : ''} onChange={e => {
        const found = options.find(item => getKey(item) === e.target.value);
        if (found) onChange(found);          // 傳回完整物件，不是字串
      }}>
        <option value="" disabled>請選擇</option>
        {options.map(item => <option key={getKey(item)} value={getKey(item)}>{renderText(item)}</option>)}
      </select>
    </label>
  );
}

type Column<T> = { key: keyof T; title: string; format?: (row: T) => ReactNode };
function Table<T extends { id: string }>({ rows, columns }: { rows: readonly T[]; columns: Column<T>[] }) {
  return (
    <ul>{rows.map(row => (
      <li key={row.id}>{columns.map(c => ´§{c.title} §{c.format ? c.format(row) : row[c.key]}´).join('，')}</li>
    ))}</ul>
  );
}

const courses = [{ id: 'r', name: 'React', minutes: 90 }, { id: 'n', name: 'Next.js', minutes: 45 }];

export default function App() {
  const [course, setCourse] = useState<(typeof courses)[number] | null>(null);
  return (
    <>
      <Select label="課程" options={courses} value={course} getKey={c => c.id} renderText={c => c.name} onChange={setCourse} />
      <p>{course ? ´§{course.name} 需要 §{course.minutes} 分鐘´ : '尚未選擇'}</p>
      <Table rows={courses} columns={[{ key: 'name', title: '名稱' }, { key: 'minutes', title: '時間', format: r => ´§{r.minutes / 60} 小時´ }]} />
    </>
  );
}`,
    out: '課程\n請選擇\nReact\nNext.js\n尚未選擇\n名稱 React，時間 1.5 小時\n名稱 Next.js，時間 0.75 小時\n▶ 在「課程」選擇「n」\n課程\n請選擇\nReact\nNext.js\nNext.js 需要 45 分鐘\n名稱 React，時間 1.5 小時\n名稱 Next.js，時間 0.75 小時',
    walk: ['沒有手動指定 T，TypeScript 由 options 推論出課程的型別。', 'onChange 收到完整的課程物件，因此能直接讀取 minutes。', 'key: keyof T 使欄位名稱只能是 id、name 或 minutes。', 'T extends { id: string } 保證每列都有可作為 key 的 id。'],
    traps: [['.tsx 中的 <T>(value: T) => value 出現語法錯誤', '被當成 JSX 標籤。寫成 <T,>(value: T) => value，或改用 function。'], ['泛型元件中使用 item.name，提示屬性不存在', '沒有限制 T 必須有 name。加上 extends 條件，或由使用者傳入取值函式。']],
    task: ['完成泛型函式 firstOr<T>(items, fallback)：陣列有資料時回傳第一項，否則回傳 fallback，並正確標示型別。', c`export function firstOr<T>(items: readonly T[], fallback: T): T {
  return items.length > 0 ? items[0] : fallback;
}`, ['firstOr<T>', 'items: readonly T[]', 'fallback: T): T', 'items.length > 0'], '以長度判斷，避免第一項是 0 或空字串時誤用預設值。'],
    quiz: ['哪一種情況最需要使用泛型？', ['函式固定接收字串', '回傳值的型別取決於傳入的資料型別', '元件沒有 props', '只想略過型別檢查'], 1, '泛型用來保留輸入與輸出之間的型別關係。'],
    test: { cases: ['回傳的項目應是原本的物件。', '空陣列使用預設值；第一項為 0 時仍應回傳 0。', '錯誤的欄位名稱必須在型別檢查時失敗。'], code: u`function firstOr<T>(items: readonly T[], fallback: T): T {
  return items.length > 0 ? items[0] : fallback;
}
function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map(item => item[key]);
}
const courses = [{ id: 1, name: 'React' }, { id: 2, name: 'Next.js' }];

test('保留原本的物件與型別', () => {
  const course = firstOr(courses, { id: 0, name: '無' });
  expect(course).toBe(courses[0]);
  expectTypeOf(course).toEqualTypeOf<{ id: number; name: string }>();
});

test('空陣列與假值', () => {
  expect(firstOr([], '預設')).toBe('預設');
  expect(firstOr([0, 1], 9)).toBe(0);
});

test('欄位名稱受到限制', () => {
  expect(pluck(courses, 'name')).toEqual(['React', 'Next.js']);
  // @ts-expect-error 沒有 title 欄位
  expect(pluck(courses, 'title')).toEqual([undefined, undefined]);
});`, debug: '推論結果不如預期時，把滑鼠移到呼叫處查看推論出的 T；出現 unknown 通常表示缺少可推論的參數。\n\n型別測試要加上 npx vitest run --typecheck 或 npx tsc --noEmit 才會真正檢查。', quiz: ['@ts-expect-error 與 @ts-ignore 的差別是什麼？', ['完全相同', '只能用在測試', '@ts-expect-error 在沒有錯誤時會反過來報錯', '@ts-ignore 會修正錯誤'], 2, '因此能用來證明「這種寫法應該失敗」，日後型別變寬鬆時會被發現。'] }
  },
  'design-system': {
    why: '設計系統讓許多頁面使用一致的外觀與行為。最底層是 design token：以用途命名的顏色、間距與字級，例如 --color-danger，而不是 --red-500。畫面改版或加入深色模式時，只要更換 token 的值，元件不必修改。\n\n第二層是 primitive，例如 Button、Field、Dialog。它們應保留原生元素的語意，支援鍵盤、焦點樣式、停用與錯誤狀態，並把其餘屬性與 ref 轉交給 DOM。外觀差異以少數具名的變化（variant、size）表達，不要開放任意顏色，否則一致性很快就會消失。\n\n第三層才是產品元件。不要太早抽象：同樣的樣式出現兩三次、需求穩定後，再放入系統。發布時附上範例文件（例如 Storybook）、無障礙檢查與版本紀錄；變更 props 屬於破壞性修改，需要提供過渡期。',
    code: c`// src/App.jsx
import { useId, useState } from 'react';

const css = ´
  :root { --color-primary: #0f766e; --color-danger: #b91c1c; --color-on: white; --space: 8px; }
  [data-theme='dark'] { --color-primary: #5eead4; --color-danger: #fca5a5; --color-on: #0f172a; }
  .btn { padding: var(--space) calc(var(--space) * 2); border: 0; color: var(--color-on); }
  .btn-primary { background: var(--color-primary); } .btn-danger { background: var(--color-danger); }
  .btn:focus-visible { outline: 3px solid; outline-offset: 2px; }
´;
const variants = { primary: 'btn-primary', danger: 'btn-danger' };

export function Button({ variant = 'primary', loading = false, disabled, children, ...rest }) {
  return (
    <button type="button" className={´btn §{variants[variant]}´} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {children}{loading && '（處理中）'}
    </button>
  );
}

// 統一處理標籤、說明與錯誤的關聯
export function Field({ label, error, hint, ...input }) {
  const id = useId();
  const note = error || hint;
  return (
    <p>
      <label htmlFor={id}>{label}</label>{' '}
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={note ? ´§{id}-note´ : undefined} {...input} />
      {note && <small id={´§{id}-note´}> {note}</small>}
    </p>
  );
}

export default function App() {
  const [theme, setTheme] = useState('light');
  const [name, setName] = useState('');
  return (
    <div data-theme={theme}>
      <style>{css}</style>
      <Field label="名稱" hint="至少 2 個字" error={name.length === 1 ? '名稱太短' : ''} value={name} onChange={e => setName(e.target.value)} />
      <Button onClick={() => setTheme(t => (t === 'light' ? 'dark' : 'light'))}>切換主題</Button>
      <Button variant="danger" loading>刪除</Button>
      <p>目前主題：{theme}</p>
    </div>
  );
}`,
    out: '名稱 至少 2 個字\n切換主題 刪除（處理中）\n目前主題：light\n▶ 在「名稱」輸入「R」\n名稱 名稱太短\n切換主題 刪除（處理中）\n目前主題：light\n▶ 按「切換主題」\n名稱 名稱太短\n切換主題 刪除（處理中）\n目前主題：dark',
    walk: ['主題只改變 token 的值，Button 與 Field 都不需要知道目前主題。', 'loading 時同時停用按鈕並設定 aria-busy，避免重複送出。', 'Field 自動把錯誤或說明以 aria-describedby 連到輸入框。', ':focus-visible 只在鍵盤操作時顯示外框，不能直接移除 outline。'],
    traps: [['每個頁面都傳入 className 覆蓋按鈕顏色', '系統缺少需要的變化。確認是共同需求後新增 variant，而不是讓各頁自行修改。'], ['圖示按鈕對螢幕閱讀器只讀出「按鈕」', '沒有文字名稱。要求圖示按鈕必須提供 aria-label。']],
    task: ['完成 IconButton：必須接收 label 作為 aria-label，type 為 button，內容使用 children，並轉交其他屬性。', c`export function IconButton({ label, children, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}`, ['type="button"', 'aria-label={label}', '{...rest}>', '{children}'], '沒有文字的按鈕一定需要可讀的名稱。'],
    quiz: ['哪一個 design token 名稱比較容易支援深色模式？', ['--red-500', '--hex-b91c1c', '--button2', '--color-danger'], 3, '以用途命名，切換主題時可以換成其他色值，名稱仍然正確。'],
    test: { cases: ['按鈕應有名稱，並能轉交屬性。', '沒有說明時，不應出現指向不存在內容的 aria 屬性。', '處理中與停用時，都不能觸發點擊。'], code: t`import { useId } from 'react';

function Button({ loading, disabled, children, ...rest }) {
  return <button type="button" disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{children}</button>;
}
function Field({ label, error, ...input }) {
  const id = useId();
  return <><label htmlFor={id}>{label}</label>
    <input id={id} aria-invalid={Boolean(error)} aria-describedby={error ? id + '-e' : undefined} {...input} />
    {error && <p id={id + '-e'}>{error}</p>}</>;
}

test('名稱與屬性', () => {
  render(<Button aria-label="關閉" data-kind="icon">×</Button>);
  expect(screen.getByRole('button', { name: '關閉' }).dataset.kind).toBe('icon');
});

test('錯誤訊息的關聯', () => {
  const { rerender } = render(<Field label="名稱" error="太短" />);
  const input = screen.getByLabelText('名稱');
  expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toBe('太短');
  rerender(<Field label="名稱" />);
  expect(input.hasAttribute('aria-describedby')).toBe(false);
});

test('處理中不能點擊', async () => {
  const onClick = vi.fn();
  render(<Button loading onClick={onClick}>儲存</Button>);
  await userEvent.click(screen.getByRole('button'));
  expect(onClick).not.toHaveBeenCalled();
});`, debug: '以鍵盤 Tab 逐一操作，確認焦點順序與外框；再用 axe 或 Lighthouse 檢查對比與名稱。自動工具只能發現一部分問題。\n\n樣式互相覆蓋時，檢查 CSS 載入順序與選擇器權重，可用 @layer 固定優先順序。', quiz: ['什麼時候適合把元件加入設計系統？', ['第一次撰寫時', '多處重複使用且需求已穩定', '專案結束後', '每個元件都要加入'], 1, '太早抽象會累積許多只用一次的參數；先確認共同需求比較容易維護。'] }
  },
  'feature-architecture': {
    why: '專案剛開始時，依技術分類（components、hooks、utils）很方便；功能變多後，修改一個功能卻要在許多資料夾來回。改依功能分類，把同一功能的畫面、狀態、API 與測試放在一起，修改與刪除都更集中。\n\n重點在於控制依賴方向：app 可以使用 features，features 可以使用 shared，反過來則不行；不同 feature 之間不直接匯入對方的內部檔案，只透過 index.js 公開的內容。這項規則可用 ESLint 的 no-restricted-imports 或專門套件自動檢查。\n\n另一個原則是把業務規則寫成不依賴 React 的純函式。價格計算、權限判斷、狀態轉換獨立出來後，能快速測試，也能在伺服器重用；元件則專注於顯示與互動。與外部系統的溝通集中在 api 檔案，並在那裡轉換資料格式，後端欄位改名時就只需修改一處。',
    code: c`// src/features/courses/model.js：純函式，不匯入 React
export const isAvailable = (course, now) => course.published && course.startsAt <= now;
export function courseLabel({ title, minutes }) {
  const hours = Math.floor(minutes / 60);
  return ´§{title}（§{hours ? ´§{hours} 小時 ´ : ''}§{minutes % 60} 分）´;
}
// src/features/courses/api.js：唯一知道後端格式的地方
const response = [
  { course_id: 1, course_title: 'React', duration_min: 90, is_published: true, starts_at: 100 },
  { course_id: 2, course_title: 'Next.js', duration_min: 45, is_published: false, starts_at: 100 }
];
const toCourse = row => ({
  id: row.course_id, title: row.course_title, minutes: row.duration_min,
  published: row.is_published, startsAt: row.starts_at
});
export const getCourses = () => response.map(toCourse);
// src/features/courses/CourseList.jsx：只負責顯示
import { courseLabel, isAvailable } from './model.js';
export function CourseList({ courses, now }) {
  return <ul>{courses.filter(c => isAvailable(c, now)).map(c => <li key={c.id}>{courseLabel(c)}</li>)}</ul>;
}
// src/features/courses/index.js：對外公開的範圍
export { CourseList } from './CourseList.jsx';
export { getCourses } from './api.js';
// src/App.jsx：組合各功能
import { CourseList, getCourses } from './features/courses/index.js';

export default function App() {
  const courses = getCourses();
  return <><h1>課程</h1><p>全部 {courses.length} 門，可學習：</p><CourseList courses={courses} now={200} /></>;
}`,
    out: '課程\n全部 2 門，可學習：\nReact（1 小時 30 分）',
    walk: ['後端使用 course_title，轉換後的程式只看到 title。', 'now 由外部傳入，測試時不必修改系統時間。', 'App 只從 index.js 匯入，model.js 的內部函式可以自由調整。', '刪除這個功能時，移除資料夾並修正 App 的匯入即可。'],
    traps: [['兩個 feature 互相匯入，出現循環依賴或 undefined', '把共同部分移到 shared，或由 app 層以 props 組合兩者。'], ['shared 資料夾越來越大，什麼都放', '只放與業務無關、且真的被多處使用的內容。只有一個功能使用時，留在該功能內。']],
    task: ['完成純函式 courseLabel(course)：回傳「標題（N 分鐘）」；minutes 不是正數時，回傳「標題（時間未定）」。', c`export function courseLabel(course) {
  const time = course.minutes > 0 ? ´§{course.minutes} 分鐘´ : '時間未定';
  return ´§{course.title}（§{time}）´;
}`, ['course.minutes > 0', '時間未定', '${course.title}'], '先算出時間文字，再組合完整內容。'],
    quiz: ['為什麼要在 api 檔案中轉換後端的欄位名稱？', ['讓請求更快', '後端要求這樣做', '後端格式改變時，只需修改一處', '避免使用 JSON'], 2, '其他程式只依賴自己定義的格式，不會受後端命名影響。'],
    test: { cases: ['後端資料應轉換成內部格式。', '時間剛好等於開始時間時，應視為可學習。', '未發布的課程，無論時間為何都不能顯示。'], code: u`const toCourse = row => ({ id: row.course_id, title: row.course_title, published: row.is_published, startsAt: row.starts_at });
const isAvailable = (course, now) => course.published && course.startsAt <= now;
const row = { course_id: 1, course_title: 'React', is_published: true, starts_at: 100, internal_note: '保密' };

test('轉換格式，不帶入多餘欄位', () => {
  expect(toCourse(row)).toEqual({ id: 1, title: 'React', published: true, startsAt: 100 });
});

test('開始時間的邊界', () => {
  const course = toCourse(row);
  expect([99, 100, 101].map(now => isAvailable(course, now))).toEqual([false, true, true]);
});

test('未發布的課程', () => {
  expect(isAvailable({ ...toCourse(row), published: false }, 999)).toBe(false);
});`, debug: '匯入的函式是 undefined 時，懷疑循環依賴；使用 npx madge --circular src 找出路徑。\n\n修改一個功能卻影響其他頁面，表示有檔案繞過 index.js 直接匯入內部；以 ESLint 規則禁止。', quiz: ['依功能分類時，哪一種依賴方向應該避免？', ['app 匯入 features', 'features 匯入 shared', '元件匯入同功能的 model', 'shared 匯入某個 feature'], 3, 'shared 是最底層，反向依賴會使所有功能綁在一起。'] }
  }
};
