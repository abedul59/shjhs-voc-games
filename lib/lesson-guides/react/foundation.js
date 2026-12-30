import { code as c } from '../code.js';
import { uiTest as t, unitTest as u } from './vitest.js';

export default {
  'modern-js': {
    why: 'React 專案大量使用幾個現代 JavaScript 語法：以 import／export 切分檔案、以解構取出需要的欄位、以展開（...）複製資料，並以 map、filter、reduce 產生新的陣列。這些語法不是為了寫得短，而是為了「不修改原本的資料」。\n\nReact 以 Object.is 比較新舊狀態，兩者是同一個物件時就認為沒有改變，畫面不會更新。因此用 push 或直接改欄位，資料雖然變了，畫面卻停在舊內容。正確做法是建立新的陣列或物件，沒有變動的部分則沿用原本的參考。\n\n展開只複製一層；巢狀物件的內層仍然是同一個，修改內層欄位時，每一層都要重新建立。處理可能不存在的資料時，使用 ?. 與 ??；?? 只在 null 或 undefined 時採用預設值，不會把 0 或空字串當成沒有資料。',
    code: c`// demo.mjs，以 node demo.mjs 執行
const lessons = [
  { id: 1, title: 'JSX', minutes: 40, meta: { level: '初階' } },
  { id: 2, title: 'Hook', minutes: 0, meta: { level: '中階' } }
];

// 新增、修改、刪除：都回傳新陣列
const added = [...lessons, { id: 3, title: 'Router', minutes: 50 }];
const updated = lessons.map(l => (l.id === 1 ? { ...l, title: 'JSX 入門' } : l));
const removed = lessons.filter(l => l.id !== 1);
console.log(added.length, updated[0].title, removed.length, '原本仍是', lessons[0].title);

// 沒有改變的項目沿用同一個物件
console.log('第 2 項相同：', updated[1] === lessons[1], '／第 1 項相同：', updated[0] === lessons[0]);

// 展開只複製一層，巢狀資料要逐層建立
const shallow = { ...lessons[0] };
const deep = { ...lessons[0], meta: { ...lessons[0].meta, level: '進階' } };
console.log('淺複製共用 meta：', shallow.meta === lessons[0].meta, '／', deep.meta.level, lessons[0].meta.level);

// 解構、預設值，以及 ?? 與 || 的差別
const { title, minutes, teacher = '未指定' } = lessons[1];
console.log(title, teacher, minutes ?? 30, minutes || 30);
console.log(added[2].meta?.level ?? '沒有分級');

// 排序會修改原陣列，toSorted 則回傳新的
console.log(lessons.toSorted((a, b) => a.minutes - b.minutes).map(l => l.id), lessons.map(l => l.id));`,
    out: '3 JSX 入門 1 原本仍是 JSX\n第 2 項相同： true ／第 1 項相同： false\n淺複製共用 meta： true ／ 進階 初階\nHook 未指定 0 30\n沒有分級\n[ 2, 1 ] [ 1, 2 ]',
    walk: ['map 修改單一項目時，其他項目原樣傳回，React 才能略過沒有變動的部分。', 'deep 的每一層都用展開重新建立，原本的 level 不受影響。', '課程長度為 0 時，?? 保留 0；|| 會誤換成 30。', 'sort、reverse、splice 會修改原陣列，請改用 toSorted、toReversed 或先複製。'],
    traps: [['用 push 新增資料後，畫面沒有更新', '陣列還是同一個，React 認為狀態沒變。改成 setItems([...items, newItem])。'], ['修改複製後的物件，原資料也跟著改變', '展開只複製第一層。要修改的巢狀物件也必須展開建立新的。']],
    task: ['寫出 renameLesson(lessons, id, title)，回傳新陣列，只替換指定課程的 title，其他項目維持原物件。', c`export function renameLesson(lessons, id, title) {
  return lessons.map(lesson => (
    lesson.id === id ? { ...lesson, title } : lesson
  ));
}`, ['lessons.map', 'lesson.id === id', '...lesson'], '以 map 逐項判斷，符合時才展開建立新物件。'],
    quiz: ['為什麼更新 React 狀態時要建立新的陣列，而不是使用 push？', ['React 以參考是否相同判斷狀態有沒有改變', 'push 在瀏覽器中無法使用', '新陣列占用的記憶體較少', 'push 只能加入數字'], 0, 'push 之後仍是同一個陣列，Object.is 比較的結果相同，React 會略過更新。'],
    test: { cases: ['更新指定項目，並保留其他欄位。', '沒有變動的項目應是同一個物件；找不到 id 時內容不變。', '傳入凍結的資料也不能出錯，證明沒有修改原資料。'], code: u`function renameLesson(lessons, id, title) {
  return lessons.map(l => (l.id === id ? { ...l, title } : l));
}
const lessons = Object.freeze([
  Object.freeze({ id: 1, title: 'JSX', minutes: 40 }),
  Object.freeze({ id: 2, title: 'Hook', minutes: 50 })
]);

test('只更新指定項目', () => {
  expect(renameLesson(lessons, 1, '入門')[0]).toEqual({ id: 1, title: '入門', minutes: 40 });
});

test('沒有變動的項目沿用原物件', () => {
  const next = renameLesson(lessons, 1, '入門');
  expect(next).not.toBe(lessons);
  expect(next[1]).toBe(lessons[1]);
  expect(renameLesson(lessons, 99, 'x')).toEqual(lessons);
});

test('不修改原資料', () => {
  const rename = () => renameLesson(lessons, 1, '入門');
  expect(rename).not.toThrow();
  expect(lessons[0].title).toBe('JSX');
});`, debug: '出現「Cannot assign to read only property」，代表函式直接修改了傳入的物件；依錯誤行號找到指派敘述，改成建立新物件。\n\n資料正確但畫面沒更新時，在更新前後印出 prev === next；結果是 true 就表示回傳了同一個參考。', quiz: ['測試資料使用 Object.freeze 的用途是什麼？', ['加快測試速度', '讓任何直接修改原資料的程式立即失敗', '讓資料能轉成 JSON', '避免變數被重新命名'], 1, 'ES 模組屬於嚴格模式，修改凍結的物件會拋出錯誤，能及早發現不當的修改。'] }
  },
  'jsx-basics': {
    why: 'JSX 看起來像 HTML，其實會被編譯成函式呼叫，產生描述畫面的普通物件（React element）。React 比較前後兩次的描述，只修改 DOM 中真正不同的部分。因此撰寫元件時，是在說明「資料是這樣時，畫面應該長怎樣」，而不是一步步操作 DOM。\n\n花括號內可以放任何「表達式」，也就是會產生值的程式；if 與 for 是陳述式，不能直接放入，要改用三元運算子、&& 或 map，或先在 return 之前算好。null、undefined、true 與 false 不會顯示，但數字 0 會顯示出來。\n\nJSX 放入的文字會自動跳脫，使用者輸入的 <script> 只會顯示成文字。屬性名稱採用 DOM 的寫法，例如 className、htmlFor、onClick；style 則接收物件。一個元件只能回傳一個根節點，不想多加一層 div 時使用 <>…</>。',
    code: c`// src/App.jsx
const course = {
  name: 'React 入門', lessons: ['JSX', '元件', '狀態'], unread: 0, teacher: null
};

function formatCount(count) {
  return ´共 §{count} 堂´;
}

export default function App() {
  const { name, lessons, unread, teacher } = course;
  const input = '<img src=x onerror=alert(1)>';

  return (
    <>
      <h1 className="title" style={{ color: 'teal', fontSize: 28 }}>{name}</h1>
      <p>{formatCount(lessons.length)}，預估 {lessons.length * 40} 分鐘</p>
      <p>{unread > 0 ? ´§{unread} 則未讀´ : '沒有未讀訊息'}</p>
      {teacher && <p>講師：{teacher}</p>}
      <p>錯誤寫法：{unread && <b>有未讀</b>}</p>
      <p>正確寫法：{unread > 0 && <b>有未讀</b>}</p>
      <p>使用者輸入：{input}</p>
      <label htmlFor="q">搜尋</label> <input id="q" />
    </>
  );
}`,
    out: 'React 入門\n共 3 堂，預估 120 分鐘\n沒有未讀訊息\n錯誤寫法：0\n正確寫法：\n使用者輸入：<img src=x onerror=alert(1)>\n搜尋',
    walk: ['style 的外層花括號表示放入表達式，內層才是物件；數字會自動加上 px。', 'teacher 是 null，&& 的結果為 null，因此不顯示整個段落。', 'unread 是 0，0 && … 的結果是 0，畫面會多出一個 0。', 'input 的內容只顯示成文字，不會建立圖片，也不會執行程式。'],
    traps: [['清單為空時，畫面出現一個莫名的 0', '條件寫成 items.length && …。改成 items.length > 0 && …，讓左側成為布林值。'], ['在花括號中寫 if，出現編譯錯誤', 'if 不會產生值。改用三元運算子，或在 return 前先用 if 算出要顯示的內容。']],
    task: ['完成 CourseTitle：顯示 course.name；只有 count 大於 0 時，才以 <span> 顯示「N 則未讀」。', c`export function CourseTitle({ course, count }) {
  return (
    <h2>
      {course.name}
      {count > 0 && <span>{count} 則未讀</span>}
    </h2>
  );
}`, ['{course.name}', 'count > 0 &&', '<span>'], '&& 的左側要是布林值，避免顯示 0。'],
    quiz: ['{items.length && <List />} 在 items 是空陣列時會顯示什麼？', ['什麼都不顯示', '數字 0', 'false', '編譯錯誤'], 1, '0 && 任何值的結果是 0，而 React 會把數字 0 顯示出來。'],
    test: { cases: ['有資料時，標題與未讀數都要顯示。', '未讀數為 0 時，畫面不能出現 0。', '包含 HTML 的文字應原樣顯示，不能產生元素。'], code: t`function CourseTitle({ name, count }) {
  return <h2>{name}{count > 0 && <span>（{count} 則未讀）</span>}</h2>;
}

test('顯示名稱與未讀數', () => {
  render(<CourseTitle name="React" count={2} />);
  expect(screen.getByRole('heading').textContent).toBe('React（2 則未讀）');
});

test('沒有未讀時不顯示 0', () => {
  render(<CourseTitle name="React" count={0} />);
  expect(screen.getByRole('heading').textContent).toBe('React');
});

test('HTML 會被當成文字', () => {
  const { container } = render(<CourseTitle name="<img src=x>" count={0} />);
  expect(screen.getByRole('heading').textContent).toBe('<img src=x>');
  expect(container.querySelector('img')).toBeNull();
});`, debug: '畫面缺少內容時，先用 screen.debug() 印出實際的 DOM，再確認表達式的值是不是 null 或 false。\n\n出現「Objects are not valid as a React child」，表示把整個物件放進花括號；改為顯示它的某個欄位。', quiz: ['JSX 如何處理字串變數中的 HTML 標籤？', ['移除所有標籤', '建立對應的 DOM 元素', '自動跳脫並顯示成文字', '拋出錯誤'], 2, '自動跳脫能避免多數 XSS；只有 dangerouslySetInnerHTML 會略過這層保護。'] }
  },
  'components-props': {
    why: '元件是接收 props、回傳畫面描述的函式。把畫面拆成元件，是為了讓每一塊有清楚的責任與名稱，而且能以不同資料重複使用。名稱必須以大寫開頭，因為 React 把小寫標籤視為 HTML 元素。\n\nprops 只能讀取。元件在渲染時應該是純函式：相同的 props 得到相同的畫面，而且不修改外部資料。開發模式的 StrictMode 會刻意執行兩次渲染，不純的元件會因此露出問題。需要改變資料時，由擁有資料的上層傳入 callback，子元件只負責通知。\n\nchildren 是特殊的 prop，代表放在標籤之間的內容，適合用來製作卡片、對話框這類外框元件。當元件需要越來越多布林參數來控制外觀時，通常表示應該拆成幾個元件，或改用 children 組合。',
    code: c`// src/App.jsx
function Card({ title, footer, children }) {
  return (
    <section style={{ border: '1px solid #cbd5e1', padding: 12, marginBottom: 8 }}>
      <h2>{title}</h2>
      {children}
      {footer && <small>{footer}</small>}
    </section>
  );
}

function Progress({ done, total = 10 }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return <p>進度 {percent}%（{done}/{total}）</p>;
}

// 把其餘屬性轉交給真正的按鈕，使用者仍能設定 disabled、aria-label 等
function PrimaryButton({ children, ...rest }) {
  return <button type="button" style={{ background: 'teal', color: 'white' }} {...rest}>{children}</button>;
}

export default function App() {
  return (
    <>
      <Card title="React" footer="更新於今天">
        <Progress done={3} total={4} />
        <PrimaryButton onClick={() => alert('開始')}>繼續學習</PrimaryButton>
      </Card>
      <Card title="Next.js">
        <Progress done={2} />
        <PrimaryButton disabled>尚未開放</PrimaryButton>
      </Card>
    </>
  );
}`,
    out: 'React\n進度 75%（3/4）\n繼續學習\n更新於今天\nNext.js\n進度 20%（2/10）\n尚未開放',
    walk: ['Card 只決定外框，內容由 children 決定，因此能放入任何元件。', 'total 使用預設值，沒有傳入時為 10；傳入 null 則不會套用預設值。', '...rest 收集沒有列出的屬性，再原樣交給 button。', '第二張卡片沒有 footer，&& 使該段落不顯示。'],
    traps: [['自訂元件沒有顯示，主控台提示標籤不存在', '名稱用了小寫開頭，例如 <card />，被當成 HTML 標籤。元件名稱要以大寫開頭。'], ['子元件直接修改 props.items，畫面偶爾不同步', 'props 屬於上層。複製後再處理，或呼叫上層傳入的 onChange 通知更新。']],
    task: ['完成 Badge：接收 label 與 tone（預設 "info"），回傳 className 為 badge 加上 tone 的 span，並把其他屬性轉交給 span。', c`export function Badge({ label, tone = 'info', ...rest }) {
  return (
    <span className={´badge §{tone}´} {...rest}>
      {label}
    </span>
  );
}`, ["className={`badge ${tone}`}", '{...rest}>', '{label}'], '以樣板字串組合 className，最後展開其餘屬性。'],
    quiz: ['子元件需要改變由上層傳入的資料時，應該怎麼做？', ['直接修改 props 物件', '使用全域變數', '重新載入頁面', '呼叫上層傳入的 callback，由上層更新'], 3, 'props 是唯讀的；資料由誰擁有，就由誰更新，資料流才容易追蹤。'],
    test: { cases: ['依 props 顯示正確的百分比。', '沒有傳入 total 時使用預設值；total 為 0 時不能出現 NaN。', '停用的按鈕被點擊時，不能呼叫 callback。'], code: t`function Progress({ done, total = 10 }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return <p>進度 {percent}%</p>;
}
function PrimaryButton({ children, ...rest }) {
  return <button type="button" {...rest}>{children}</button>;
}

test('計算百分比', () => {
  render(<Progress done={3} total={4} />);
  expect(screen.getByText('進度 75%')).toBeTruthy();
});

test('預設值與除以零', () => {
  render(<><Progress done={2} /><Progress done={0} total={0} /></>);
  expect(screen.getByText('進度 20%')).toBeTruthy();
  expect(screen.getByText('進度 0%')).toBeTruthy();
});

test('停用時不觸發 onClick', async () => {
  const onClick = vi.fn();
  render(<PrimaryButton disabled onClick={onClick}>送出</PrimaryButton>);
  await userEvent.click(screen.getByRole('button', { name: '送出' }));
  expect(onClick).not.toHaveBeenCalled();
});`, debug: '先確認 props 是否真的傳入：在元件第一行 console.log(props)，或使用 React Developer Tools 查看。\n\n屬性沒有生效時，檢查展開的順序；{...rest} 放在後面會覆蓋前面同名的屬性。', quiz: ['StrictMode 在開發時為什麼會執行兩次渲染？', ['提高顯示速度', '找出渲染過程中的副作用與不純的寫法', '同時支援兩種瀏覽器', '檢查網路連線'], 1, '純函式執行兩次結果相同；若第二次出現差異，代表渲染時修改了外部資料。正式版不會執行兩次。'] }
  },
  'events-state': {
    why: '一般區域變數在每次渲染時都會重新建立，而且改變它不會更新畫面。useState 讓 React 替元件保存一個值，並在呼叫 setter 時安排重新渲染。\n\n理解狀態的關鍵是「快照」：一次渲染中的 count 是固定的值，呼叫 setCount 不會改變目前這個變數，而是影響下一次渲染。因此連續呼叫三次 setCount(count + 1)，三次都用同一個舊值計算，結果只加一。新值依賴舊值時，要傳入函式 setCount(c => c + 1)，React 會依序套用。\n\n同一個事件中的多次更新會合併成一次渲染，稱為批次更新。事件屬性要傳入函式本身，寫成 onClick={save}；若寫成 onClick={save()}，會在渲染時立即執行。狀態只保存無法計算的最小資料，能由其他狀態算出的值直接在渲染時計算。',
    code: c`// src/App.jsx
import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);
  const [log, setLog] = useState('尚未操作');
  const isEven = count % 2 === 0;   // 可由 count 算出，不需要另一個狀態

  function addThreeWrong() {
    setCount(count + 1);
    setCount(count + 1);
    setCount(count + 1);
    setLog(´處理函式看到的 count 是 §{count}´);
  }

  function addThree() {
    setCount(c => c + 1);
    setCount(c => c + 1);
    setCount(c => c + 1);
  }

  return (
    <>
      <p>目前 {count}（{isEven ? '偶數' : '奇數'}）</p>
      <p>{log}</p>
      <button onClick={addThreeWrong}>錯誤的加三</button>
      <button onClick={addThree}>正確的加三</button>
      <button onClick={() => { setCount(0); setLog('已重設'); }}>重設</button>
    </>
  );
}`,
    out: '目前 0（偶數）\n尚未操作\n錯誤的加三 正確的加三 重設\n▶ 按「錯誤的加三」\n目前 1（奇數）\n處理函式看到的 count 是 0\n錯誤的加三 正確的加三 重設\n▶ 按「正確的加三」\n目前 4（偶數）\n處理函式看到的 count 是 0\n錯誤的加三 正確的加三 重設\n▶ 按「重設」\n目前 0（偶數）\n已重設\n錯誤的加三 正確的加三 重設',
    walk: ['三次 setCount(count + 1) 都等於 setCount(0 + 1)，結果只加一。', '處理函式中的 count 仍是這次渲染的快照，因此記錄為 0。', '函式形式會收到前一次更新後的值，所以能累加三次。', 'isEven 每次渲染都重新計算，不會與 count 不同步。'],
    traps: [['畫面一載入就不斷重新渲染，最後出現 Too many re-renders', '寫成 onClick={setCount(count + 1)}，渲染時就執行了更新。改成 onClick={() => setCount(c => c + 1)}。'], ['呼叫 setter 之後立刻讀取狀態，得到舊值', '這是正常的快照行為。需要新值時，先存成變數 const next = …，再同時用於 setter 與後續處理。']],
    task: ['完成 Counter：以 useState(0) 保存數值，按鈕顯示「點擊 N 次」，每次點擊以函式形式加一。', c`export function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(value => value + 1)}>
      點擊 {count} 次
    </button>
  );
}`, ['useState(0)', 'onClick', 'setCount(value => value + 1)'], '把函式交給 onClick，並用前一個值計算新值。'],
    quiz: ['count 為 0 時，在同一個事件中連續呼叫兩次 setCount(count + 1)，結果是多少？', ['0', '1', '2', '發生錯誤'], 1, '兩次都讀到同一個快照 0，因此都設定為 1。使用函式形式才會是 2。'],
    test: { cases: ['連續點擊應正確累加。', '同一個事件中更新多次，也要全部計入。', '快速雙擊時不能漏算。'], code: t`import { useState } from 'react';

function Counter({ step = 1 }) {
  const [count, setCount] = useState(0);
  const add = () => { for (let i = 0; i < step; i += 1) setCount(c => c + 1); };
  return <button onClick={add}>點擊 {count} 次</button>;
}

test('點擊後累加', async () => {
  render(<Counter />);
  await userEvent.click(screen.getByRole('button'));
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button').textContent).toBe('點擊 2 次');
});

test('同一事件更新三次', async () => {
  render(<Counter step={3} />);
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button').textContent).toBe('點擊 3 次');
});

test('雙擊不漏算', async () => {
  render(<Counter />);
  await userEvent.dblClick(screen.getByRole('button'));
  expect(screen.getByRole('button').textContent).toBe('點擊 2 次');
});`, debug: '數字比預期少時，檢查更新是否依賴舊的快照，改成函式形式。\n\n點擊沒有反應時，確認傳入的是函式而不是呼叫結果，並檢查按鈕是否被 disabled 或被其他元素蓋住。', quiz: ['哪一種資料不應該另外存成狀態？', ['使用者輸入的文字', '目前選取的 id', '能由現有狀態計算出的總數', '視窗是否開啟'], 2, '重複保存會產生不同步的風險；在渲染時計算即可。'] }
  },
  'conditional-lists': {
    why: '一份清單通常有四種狀態：載入中、錯誤、沒有資料、有資料。初學時容易只處理最後一種，使用者便會看到空白畫面，無法分辨是壞掉還是真的沒有內容。先用提早 return 處理特殊情況，主要畫面就能保持簡單。\n\n以 map 產生清單時，每一項都需要 key。React 用 key 辨認「這一項是上次的哪一項」，才能保留正確的 DOM 與狀態。key 必須穩定且在同一層中唯一，最好使用資料本身的 id。\n\n用陣列索引當 key，在新增到最前面、刪除或排序時會出錯：索引 0 一直是「第一項」，React 會把舊的狀態與輸入內容留給新的資料。Math.random() 則每次都不同，會讓所有項目重新建立並失去焦點。只有內容固定、不會重排的清單才適合使用索引。',
    code: c`// src/App.jsx
import { useState } from 'react';

function Row({ label }) {
  const [liked, setLiked] = useState(false);
  return <li>{label}{liked && ' ♥'} <button onClick={() => setLiked(true)}>喜歡{label}</button></li>;
}

export default function App() {
  const [items, setItems] = useState([{ id: 'a', name: 'JSX' }, { id: 'b', name: 'Hook' }]);
  const removeFirst = () => setItems(items.slice(1));

  return (
    <>
      <button onClick={removeFirst}>刪除第一項</button>
      {items.length === 0 ? <p>還沒有課程</p> : (
        <>
          <p>以 id 為 key</p>
          <ul>{items.map(item => <Row key={item.id} label={item.name} />)}</ul>
          <p>以索引為 key</p>
          <ul>{items.map((item, index) => <Row key={index} label={´§{item.name}2´} />)}</ul>
        </>
      )}
    </>
  );
}`,
    out: '刪除第一項\n以 id 為 key\nJSX 喜歡JSX\nHook 喜歡Hook\n以索引為 key\nJSX2 喜歡JSX2\nHook2 喜歡Hook2\n▶ 按「喜歡JSX」\n刪除第一項\n以 id 為 key\nJSX ♥ 喜歡JSX\nHook 喜歡Hook\n以索引為 key\nJSX2 喜歡JSX2\nHook2 喜歡Hook2\n▶ 按「喜歡JSX2」\n刪除第一項\n以 id 為 key\nJSX ♥ 喜歡JSX\nHook 喜歡Hook\n以索引為 key\nJSX2 ♥ 喜歡JSX2\nHook2 喜歡Hook2\n▶ 按「刪除第一項」\n刪除第一項\n以 id 為 key\nHook 喜歡Hook\n以索引為 key\nHook2 ♥ 喜歡Hook2\n▶ 按「刪除第一項」\n刪除第一項\n還沒有課程',
    walk: ['兩份清單都對 JSX 按下喜歡，再刪除 JSX。', '以 id 為 key 時，JSX 的狀態隨著它一起移除。', '以索引為 key 時，Hook 變成索引 0，錯誤地接收了 JSX 的愛心。', '全部刪除後，顯示空資料的說明，而不是空白清單。'],
    traps: [['刪除或排序後，輸入框的內容跑到別的項目', 'key 使用了索引。改用資料的 id；資料沒有 id 時，在建立時就以 crypto.randomUUID() 產生並保存。'], ['主控台提示 Each child in a list should have a unique key', 'key 要寫在 map 直接回傳的最外層元素。需要 Fragment 時，使用 <Fragment key={id}>。']],
    task: ['完成 CourseList：courses 為空時顯示 <p>還沒有課程</p>；否則以 ul 列出 course.title，並使用 course.id 為 key。', c`export function CourseList({ courses }) {
  if (courses.length === 0) return <p>還沒有課程</p>;
  return (
    <ul>
      {courses.map(course => <li key={course.id}>{course.title}</li>)}
    </ul>
  );
}`, ['courses.length === 0', 'courses.map', 'key={course.id}'], '先提早回傳空資料的畫面，再處理清單。'],
    quiz: ['可以刪除與排序的清單，適合用什麼當 key？', ['Math.random()', '陣列索引', '目前時間', '資料本身固定的 id'], 3, '固定的 id 才能讓 React 在重新排列後，仍辨認出同一項資料。'],
    test: { cases: ['依順序列出所有項目。', '空陣列要顯示說明文字。', '刪除第一項後，其他項目的狀態不能錯置。'], code: t`import { useState } from 'react';

function Row({ item, onRemove }) {
  const [note, setNote] = useState('');
  return <li><input aria-label={item.name} value={note} onChange={e => setNote(e.target.value)} />
    <button onClick={onRemove}>刪除{item.name}</button></li>;
}
function List({ initial }) {
  const [items, setItems] = useState(initial);
  if (items.length === 0) return <p>還沒有課程</p>;
  return <ul>{items.map(item => (
    <Row key={item.id} item={item} onRemove={() => setItems(items.filter(i => i.id !== item.id))} />
  ))}</ul>;
}
const data = [{ id: 'a', name: 'JSX' }, { id: 'b', name: 'Hook' }];

test('列出所有項目', () => {
  render(<List initial={data} />);
  expect(screen.getAllByRole('textbox').map(i => i.getAttribute('aria-label'))).toEqual(['JSX', 'Hook']);
});

test('沒有資料時顯示說明', () => {
  render(<List initial={[]} />);
  expect(screen.getByText('還沒有課程')).toBeTruthy();
});

test('刪除後狀態不會錯置', async () => {
  render(<List initial={data} />);
  await userEvent.type(screen.getByLabelText('JSX'), '第一項的筆記');
  await userEvent.click(screen.getByRole('button', { name: '刪除JSX' }));
  expect(screen.getByLabelText('Hook').value).toBe('');
});`, debug: '狀態跑到別的項目時，把測試中的 key 暫時改成索引，若症狀相同就能確認原因。\n\n清單沒有顯示時，檢查 map 的箭頭函式：使用花括號時必須寫 return。', quiz: ['為什麼要測試「刪除第一項之後，其他項目的輸入內容」？', ['確認按鈕顏色', '測量刪除速度', '驗證 key 是否穩定，狀態沒有錯置', '檢查網路請求'], 2, '以索引為 key 時，單看項目名稱可能正確，但內部狀態已經錯置。'] }
  },
  'forms-controlled': {
    why: '受控輸入框由 React 狀態決定內容：value 來自狀態，onChange 把新內容寫回狀態。因為資料一直在手上，能即時驗證、連動其他欄位、格式化或清除。代價是每次按鍵都會重新渲染，通常不成問題。\n\n不需要即時反應的表單，可以使用非受控寫法：給予 defaultValue，在送出時以 FormData 一次讀取。React 19 的 <form action={函式}> 會直接把 FormData 傳入，成功後自動清空非受控欄位；useActionState 則提供上一次的結果與 pending 狀態，適合需要送往伺服器的表單。\n\n驗證要考慮時機與說明。欄位錯誤以 aria-invalid 標示，並用 aria-describedby 連到錯誤文字，螢幕閱讀器才會讀出。送出期間停用按鈕，避免重複送出。前端驗證只改善體驗，伺服器仍必須重新驗證。',
    code: c`// src/App.jsx
import { useActionState, useState } from 'react';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function ControlledName() {
  const [name, setName] = useState('');
  const left = 10 - name.length;
  return (
    <p>
      <label htmlFor="name">暱稱</label>{' '}
      <input id="name" value={name} onChange={e => setName(e.target.value.trimStart())} aria-invalid={left < 0} />
      {left < 0 ? ´ 超過 §{-left} 個字´ : ´ 還可輸入 §{left} 個字´}
    </p>
  );
}

async function saveCourse(previous, formData) {
  const title = formData.get('title').trim();
  if (title.length < 2) return { error: '名稱至少 2 個字', title };
  await wait(300);                       // 模擬送往伺服器
  return { saved: title };
}

export default function App() {
  const [state, action, pending] = useActionState(saveCourse, {});
  return (
    <>
      <ControlledName />
      <form action={action}>
        <label htmlFor="title">課程名稱</label>{' '}
        <input id="title" name="title" defaultValue={state.title} aria-invalid={Boolean(state.error)} aria-describedby="title-error" />
        <button disabled={pending}>{pending ? '儲存中…' : '儲存'}</button>
        {state.error && <p id="title-error" role="alert">{state.error}</p>}
        {state.saved && <p role="status">已儲存「{state.saved}」</p>}
      </form>
    </>
  );
}`,
    out: '暱稱 還可輸入 10 個字\n課程名稱 儲存\n▶ 在「暱稱」輸入「小明」\n暱稱 還可輸入 8 個字\n課程名稱 儲存\n▶ 按「儲存」\n暱稱 還可輸入 8 個字\n課程名稱 儲存\n名稱至少 2 個字\n▶ 在「課程名稱」輸入「React」\n暱稱 還可輸入 8 個字\n課程名稱 儲存\n名稱至少 2 個字\n▶ 按「儲存」\n暱稱 還可輸入 8 個字\n課程名稱 儲存\n已儲存「React」',
    walk: ['暱稱需要即時顯示剩餘字數，因此使用受控輸入。', '課程名稱只在送出時需要，使用非受控輸入與 FormData。', 'useActionState 的函式第一個參數是上一次的結果，第二個才是 FormData。', '驗證失敗時傳回 title，讓 defaultValue 保留使用者輸入的內容。'],
    traps: [['輸入框無法打字', '設定了 value 卻沒有 onChange。補上 onChange，或改用 defaultValue 成為非受控輸入。'], ['主控台提示 changing an uncontrolled input to be controlled', '初始值是 undefined，之後才變成字串。以空字串當作初始值。']],
    task: ['完成 SearchBox：以 query 狀態控制輸入框，表單送出時阻止重新載入頁面，並呼叫 onSearch(query.trim())。', c`export function SearchBox({ onSearch }) {
  const [query, setQuery] = useState('');
  function handleSubmit(event) {
    event.preventDefault();
    onSearch(query.trim());
  }
  return (
    <form onSubmit={handleSubmit}>
      <label>搜尋 <input value={query} onChange={e => setQuery(e.target.value)} /></label>
      <button>送出</button>
    </form>
  );
}`, ["useState('')", 'event.preventDefault()', 'value={query}', 'setQuery(e.target.value)', 'onSearch(query.trim())'], '處理送出要寫在 form 的 onSubmit，這樣按 Enter 也有效。'],
    quiz: ['哪一種情況最需要使用受控輸入？', ['送出時才讀取一次內容', '需要隨輸入即時顯示驗證結果', '上傳檔案', '畫面上只有一個欄位'], 1, '即時反應需要每次輸入都更新狀態；檔案欄位則只能是非受控。'],
    test: { cases: ['按 Enter 送出時，應傳出去除空白的內容。', '只輸入空白時顯示錯誤，而且不呼叫 callback。', '送出期間按鈕必須停用，不能重複送出。'], code: t`import { useState } from 'react';

function CourseForm({ onSave }) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) return setError('請輸入名稱');
    setError(''); setSaving(true);
    await onSave(title.trim());
    setSaving(false);
  }
  return <form onSubmit={submit}>
    <label>名稱<input value={title} onChange={e => setTitle(e.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <button disabled={saving}>儲存</button>
  </form>;
}

test('按 Enter 送出', async () => {
  const onSave = vi.fn(async () => {});
  render(<CourseForm onSave={onSave} />);
  await userEvent.type(screen.getByLabelText('名稱'), ' React {Enter}');
  expect(onSave).toHaveBeenCalledWith('React');
});

test('空白內容顯示錯誤', async () => {
  const onSave = vi.fn();
  render(<CourseForm onSave={onSave} />);
  await userEvent.type(screen.getByLabelText('名稱'), '   {Enter}');
  expect(screen.getByRole('alert').textContent).toBe('請輸入名稱');
  expect(onSave).not.toHaveBeenCalled();
});

test('送出期間不能重複送出', async () => {
  let finish;
  const onSave = vi.fn(() => new Promise(resolve => { finish = resolve; }));
  render(<CourseForm onSave={onSave} />);
  await userEvent.type(screen.getByLabelText('名稱'), 'React');
  await userEvent.dblClick(screen.getByRole('button'));
  expect(onSave).toHaveBeenCalledTimes(1);
  finish();
  await screen.findByRole('button', { name: '儲存' });
});`, debug: '送出後整頁重新載入，表示缺少 event.preventDefault()；使用 <form action={函式}> 時則不需要。\n\n找不到欄位時，先確認 label 是否以 htmlFor 對應 id，或直接包住輸入框；這同時代表真實使用者也無法點擊標籤。', quiz: ['已經有前端驗證，為什麼伺服器仍要驗證？', ['讓回應變慢', '前端驗證不支援中文', '請求可以不經過畫面直接送出', '因為 React 會清除資料'], 2, '任何人都能直接呼叫 API，前端驗證無法成為安全界線。'] }
  },
  'effects-lifecycle': {
    why: 'Effect 用來讓元件與 React 以外的系統同步，例如計時器、WebSocket、瀏覽器事件或第三方圖表。它在畫面更新之後執行，並可回傳清除函式；相依的值改變時，React 會先清除舊的連線，再建立新的。\n\n很多程式其實不需要 Effect。能由 props 或狀態算出的值，直接在渲染時計算；由使用者操作引發的行為，寫在事件處理函式。多餘的 Effect 會造成額外渲染，也容易形成循環。\n\n相依陣列要列出 Effect 用到的所有響應式值，不是用來選擇「何時執行」。省略陣列表示每次渲染後都執行，空陣列表示只依賴掛載。在開發模式，StrictMode 會多執行一次「建立→清除→建立」，用來檢查清除是否完整。取得資料時要處理競態：較早送出的請求可能較晚回來，因此清除時要標記忽略或使用 AbortController；正式專案通常交給框架或 TanStack Query。',
    code: c`// src/App.jsx
import { useEffect, useState } from 'react';

// 模擬 API：A 較慢、B 較快，用來觀察競態
const fetchCourse = id => new Promise(resolve => {
  setTimeout(() => resolve(´課程 §{id}´), id === 'A' ? 600 : 100);
});

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export default function App() {
  const [id, setId] = useState('A');
  const [course, setCourse] = useState(null);
  const online = useOnline();
  const title = course ?? '載入中';        // 直接計算，不需要 Effect

  useEffect(() => {
    let ignore = false;
    setCourse(null);
    fetchCourse(id).then(result => { if (!ignore) setCourse(result); });
    return () => { ignore = true; };      // id 改變後，忽略舊請求的結果
  }, [id]);

  return (
    <>
      <p>{online ? '已連線' : '離線'}／選擇 {id}／{title}</p>
      <button onClick={() => setId('A')}>A</button>
      <button onClick={() => setId('B')}>B</button>
    </>
  );
}`,
    out: '已連線／選擇 A／載入中\nA B\n▶ 按「B」\n已連線／選擇 B／課程 B\nA B\n▶ 等待 1 秒\n已連線／選擇 B／課程 B\nA B\n▶ 按「A」\n已連線／選擇 A／課程 A\nA B',
    walk: ['A 還沒回來就切換到 B，A 的結果在 0.6 秒後才抵達。', '切換時清除函式把舊的 ignore 設為 true，因此 A 不會覆蓋 B。', '每次加入的事件監聽器，都在清除函式中以同一個函式移除。', 'title 能由 course 計算，另外用 Effect 設定只會多一次渲染。'],
    traps: [['Effect 不斷重複執行', 'Effect 更新了自己依賴的狀態，或相依的是每次渲染都新建的物件與函式。移到 Effect 內部建立，或只依賴原始值。'], ['快速切換後顯示前一筆資料', '舊的請求較晚完成。以清除函式忽略舊結果，或用 AbortController 取消請求。']],
    task: ['完成 useClock：每秒以 setNow(new Date()) 更新，並在卸載時清除計時器，回傳 now。', c`export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}`, ['setInterval', 'return () => clearInterval(timer)', '}, [])', 'return now'], '建立什麼就要清除什麼；沒有相依值時使用空陣列。'],
    quiz: ['下列哪一項最適合使用 useEffect？', ['計算購物車總金額', '按下按鈕後送出表單', '篩選清單內容', '訂閱瀏覽器的連線狀態事件'], 3, '前三項分別屬於渲染計算與事件處理；訂閱外部系統才需要 Effect。'],
    test: { cases: ['掛載後應依時間更新。', '卸載後必須清除計時器，不能留下任何計時工作。', '較慢的舊請求回來時，不能覆蓋新的結果。'], code: t`import { useEffect, useState } from 'react';
import { act } from '@testing-library/react';

function Seconds() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setN(v => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <p>{n} 秒</p>;
}
function Course({ id, load }) {
  const [name, setName] = useState('載入中');
  useEffect(() => {
    let ignore = false;
    load(id).then(result => { if (!ignore) setName(result); });
    return () => { ignore = true; };
  }, [id, load]);
  return <p>{name}</p>;
}
afterEach(() => vi.useRealTimers());

test('每秒更新', () => {
  vi.useFakeTimers();
  render(<Seconds />);
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByText('3 秒')).toBeTruthy();
});

test('卸載後清除計時器', () => {
  vi.useFakeTimers();
  render(<Seconds />).unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test('忽略較晚回來的舊結果', async () => {
  const resolvers = {};
  const load = id => new Promise(resolve => { resolvers[id] = resolve; });
  const { rerender } = render(<Course id="A" load={load} />);
  rerender(<Course id="B" load={load} />);
  await act(async () => { resolvers.B('課程 B'); });
  await act(async () => { resolvers.A('課程 A'); });
  expect(screen.getByText('課程 B')).toBeTruthy();
});`, debug: '在 Effect 與清除函式各加一行 console.log，確認建立與清除是否成對出現；開發模式多一次成對的紀錄是正常的。\n\n相依陣列的警告不要用註解關閉；它通常指出 Effect 用到了舊的值。', quiz: ['開發模式下，為什麼 Effect 會執行兩次？', ['StrictMode 檢查清除函式是否完整', '瀏覽器重複載入', '相依陣列寫錯', 'useEffect 本來就會執行兩次'], 0, '正式版只執行一次；若第二次出現問題，通常是清除不完整。'] }
  },
  'refs-dom': {
    why: 'ref 是一個在多次渲染之間保持不變的物件，內容放在 current。它與狀態的差別是：修改 ref 不會觸發重新渲染。因此只要這個值會顯示在畫面上，就應該使用狀態；計時器編號、上一次的值或 DOM 節點，才適合使用 ref。\n\n多數畫面以資料描述即可，但有些操作必須直接使用 DOM，例如設定焦點、捲動到某處、測量尺寸、控制影片播放，或串接非 React 的套件。把 ref 傳給 JSX 元素，React 會在建立 DOM 後填入節點，移除時設為 null。\n\n不要在渲染過程中讀寫 ref.current，因為渲染可能重複執行或中斷；應該在事件處理函式或 Effect 中使用。React 19 起，自訂元件可直接把 ref 當成一般 prop 接收，不再需要 forwardRef。想限制外部能做的操作時，使用 useImperativeHandle 只公開少數方法。',
    code: c`// src/App.jsx
import { useImperativeHandle, useRef, useState } from 'react';

// React 19：ref 是一般的 prop
function SearchInput({ ref, label }) {
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current.focus(),
    clear: () => { inputRef.current.value = ''; }
  }), []);
  return <label>{label} <input ref={inputRef} /></label>;
}

export default function App() {
  const search = useRef(null);
  const clicks = useRef(0);                 // 改變時不會更新畫面
  const [shown, setShown] = useState(0);
  const [focused, setFocused] = useState('無');

  return (
    <div onFocus={e => setFocused(e.target.tagName)}>
      <SearchInput ref={search} label="關鍵字" />
      <button onClick={() => search.current.focus()}>移到搜尋框</button>
      <button onClick={() => { clicks.current += 1; }}>只改 ref</button>
      <button onClick={() => setShown(clicks.current)}>顯示次數</button>
      <p>畫面上的次數：{shown}／目前焦點：{focused}</p>
    </div>
  );
}`,
    out: '關鍵字 移到搜尋框 只改 ref 顯示次數\n畫面上的次數：0／目前焦點：無\n▶ 按「移到搜尋框」\n關鍵字 移到搜尋框 只改 ref 顯示次數\n畫面上的次數：0／目前焦點：INPUT\n▶ 按 2 次「只改 ref」\n關鍵字 移到搜尋框 只改 ref 顯示次數\n畫面上的次數：0／目前焦點：BUTTON\n▶ 按「顯示次數」\n關鍵字 移到搜尋框 只改 ref 顯示次數\n畫面上的次數：2／目前焦點：BUTTON',
    walk: ['按兩次「只改 ref」，畫面上的次數沒有更新，但值已經保存。', '設定狀態觸發渲染後，才顯示出 2。', 'useImperativeHandle 讓外部只能呼叫 focus 與 clear，拿不到整個 DOM 節點。', 'focus 寫在點擊事件中，此時 DOM 一定已經存在。'],
    traps: [['ref.current 是 null', '在渲染過程中讀取，或元素因條件判斷尚未顯示。改在事件或 Effect 中讀取，並考慮元素不存在的情況。'], ['修改 ref 之後，畫面沒有變化', 'ref 不會觸發渲染。需要顯示的資料請使用 useState。']],
    task: ['完成 FocusField：以 ref 保存 input，按下「開始輸入」按鈕時將焦點移到輸入框。', c`export function FocusField() {
  const inputRef = useRef(null);
  return (
    <>
      <input ref={inputRef} aria-label="內容" />
      <button type="button" onClick={() => inputRef.current?.focus()}>開始輸入</button>
    </>
  );
}`, ['useRef(null)', 'ref={inputRef}', 'inputRef.current?.focus()'], '在點擊事件中才讀取 current。'],
    quiz: ['計時器的編號只供之後清除使用，不會顯示，應該存在哪裡？', ['useState', 'useRef', '元件外的全域變數', 'localStorage'], 1, '改變編號不需要重新渲染；放在全域變數則會被多個元件共用而互相覆蓋。'],
    test: { cases: ['按下按鈕後，焦點應在輸入框。', '元素沒有顯示時按下按鈕，不能發生錯誤。', '修改 ref 不應觸發重新渲染。'], code: t`import { useRef } from 'react';

function FocusField({ hidden = false }) {
  const inputRef = useRef(null);
  return <>
    {!hidden && <input ref={inputRef} aria-label="內容" />}
    <button onClick={() => inputRef.current?.focus()}>開始輸入</button>
  </>;
}
function Clicks({ onRender }) {
  const clicks = useRef(0);
  onRender();
  return <button onClick={() => { clicks.current += 1; }}>計數</button>;
}

test('移動焦點', async () => {
  render(<FocusField />);
  await userEvent.click(screen.getByRole('button'));
  expect(document.activeElement).toBe(screen.getByLabelText('內容'));
});

test('元素不存在時不出錯', async () => {
  render(<FocusField hidden />);
  await userEvent.click(screen.getByRole('button'));
  expect(screen.queryByLabelText('內容')).toBeNull();
});

test('修改 ref 不重新渲染', async () => {
  const onRender = vi.fn();
  render(<Clicks onRender={onRender} />);
  await userEvent.click(screen.getByRole('button'));
  expect(onRender).toHaveBeenCalledTimes(1);
});`, debug: '焦點沒有移動時，用 document.activeElement 查看目前焦點，並確認元素沒有 disabled 或隱藏。\n\n自訂元件收不到 ref 時，確認它有解構 ref 並傳給 DOM 元素；React 18 以前必須使用 forwardRef。', quiz: ['React 19 中，自訂元件要如何接收 ref？', ['一定要使用 class 元件', '無法接收', '直接從 props 解構 ref', '使用 document.querySelector'], 2, 'React 19 起 ref 是一般的 prop，不再需要以 forwardRef 包裝。'] }
  },
  'lifting-composition': {
    why: '兩個元件需要顯示同一份資料時，把狀態移到它們最近的共同上層，再以 props 往下傳，稱為狀態提升。資料只有一個擁有者，就不會出現兩份內容不一致的問題。\n\n元件因此分成兩類：受控元件由上層決定內容（例如 open 與 onToggle），非受控元件自己保存狀態。可重用元件做成受控的，彈性較大，因為使用者能決定何時改變。\n\n狀態也不要提升過高。放在最上層會讓整棵樹一起重新渲染，還會讓中間元件傳遞自己用不到的 props。遇到層層傳遞時，先考慮以 children 組合：上層直接建立需要資料的元件，中間的版面元件只負責擺放位置，問題往往就消失了，不必馬上使用 Context。',
    code: c`// src/App.jsx
import { useState } from 'react';

function Panel({ title, open, onToggle, children }) {
  return (
    <section>
      <button aria-expanded={open} onClick={onToggle}>{title}</button>
      {open && <div>{children}</div>}
    </section>
  );
}

// 版面元件不需要知道 user，資料不必經過它
function Layout({ header, children }) {
  return <><header>{header}</header><main>{children}</main></>;
}

export default function App() {
  const [user] = useState({ name: '小美' });
  const [openId, setOpenId] = useState('intro');     // 兩個面板共用的唯一狀態
  const toggle = id => setOpenId(current => (current === id ? null : id));

  return (
    <Layout header={<p>你好，{user.name}</p>}>
      <Panel title="簡介" open={openId === 'intro'} onToggle={() => toggle('intro')}>課程介紹</Panel>
      <Panel title="作業" open={openId === 'work'} onToggle={() => toggle('work')}>本週作業</Panel>
      <p>展開：{openId ?? '全部收合'}</p>
    </Layout>
  );
}`,
    out: '你好，小美\n簡介\n課程介紹\n作業\n展開：intro\n▶ 按「作業」\n你好，小美\n簡介\n作業\n本週作業\n展開：work\n▶ 按「作業」\n你好，小美\n簡介\n作業\n展開：全部收合',
    walk: ['openId 只有一個值，兩個面板不可能同時展開。', 'Panel 不保存狀態，是否展開完全由上層決定。', 'aria-expanded 讓螢幕閱讀器知道面板目前的狀態。', 'user 直接用在 header 中，Layout 不需要增加 user 參數。'],
    traps: [['以 useState(props.value) 複製 props，之後 props 改變卻沒有更新', '初始值只在掛載時使用一次。直接使用 props；若要在切換資料時重設狀態，給元件不同的 key。'], ['一個 prop 要穿過好幾層才用到', '先用 children 或傳入元素的方式組合。許多距離遙遠的元件都需要時，再使用 Context。']],
    task: ['完成受控的 Toggle：接收 open 與 onToggle，按鈕在開啟時顯示「關閉」，否則顯示「開啟」，並設定 aria-expanded。', c`export function Toggle({ open, onToggle }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle}>
      {open ? '關閉' : '開啟'}
    </button>
  );
}`, ['onClick={onToggle}', 'aria-expanded={open}', "open ? '關閉' : '開啟'"], '元件不需要 useState，狀態由上層提供。'],
    quiz: ['兩個同層元件需要共用選取的項目，狀態應放在哪裡？', ['各自保存一份再同步', '其中一個元件，另一個讀取 DOM', '每次都重新載入頁面', '最近的共同上層元件'], 3, '單一來源避免兩份資料不一致；放在最近的上層可以減少不必要的渲染。'],
    test: { cases: ['展開一個面板時，另一個要收合。', '再按一次已展開的面板，應全部收合。', '受控元件在上層沒有更新時，不能自行改變。'], code: t`import { useState } from 'react';

function Panel({ title, open, onToggle, children }) {
  return <section><button aria-expanded={open} onClick={onToggle}>{title}</button>{open && <p>{children}</p>}</section>;
}
function Accordion() {
  const [openId, setOpenId] = useState('a');
  const toggle = id => setOpenId(now => (now === id ? null : id));
  return <>
    <Panel title="A" open={openId === 'a'} onToggle={() => toggle('a')}>內容 A</Panel>
    <Panel title="B" open={openId === 'b'} onToggle={() => toggle('b')}>內容 B</Panel>
  </>;
}

test('一次只展開一個', async () => {
  render(<Accordion />);
  await userEvent.click(screen.getByRole('button', { name: 'B' }));
  expect(screen.getByText('內容 B')).toBeTruthy();
  expect(screen.queryByText('內容 A')).toBeNull();
});

test('再按一次全部收合', async () => {
  render(<Accordion />);
  await userEvent.click(screen.getByRole('button', { name: 'A' }));
  expect(screen.queryByText(/內容/)).toBeNull();
});

test('受控元件不自行改變', async () => {
  const onToggle = vi.fn();
  render(<Panel title="A" open={false} onToggle={onToggle}>內容</Panel>);
  await userEvent.click(screen.getByRole('button'));
  expect(onToggle).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
});`, debug: '兩處畫面不一致時，搜尋同一份資料是否存在兩個 useState；刪除其中一個，改由 props 傳入。\n\n切換項目後仍留著舊的輸入內容時，為元件加上 key={item.id}，讓 React 重新建立它。', quiz: ['切換學生後，希望表單內的狀態全部重設，最簡單的做法是什麼？', ['為每個欄位寫 Effect', '重新整理頁面', '給表單 key={student.id}', '把所有狀態設為全域'], 2, 'key 改變時，React 會移除舊元件並建立新的，內部狀態自然重設。'] }
  }
};
