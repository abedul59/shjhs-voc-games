import { code as c } from '../code.js';
import { unitTest as u } from './vitest.js';

export default {
  'js-first-step': {
    why: 'JavaScript 可在兩個地方執行：瀏覽器，以及 Node.js。語法相同，但能使用的功能不同。瀏覽器有 document、window，可操作畫面；Node.js 沒有畫面，但能讀寫檔案。Nuxt 專案的同一份元件會先在伺服器執行，再到瀏覽器執行，因此從第一天就要分清楚程式跑在哪裡。\n\n宣告變數優先使用 const，需要重新指定時才用 let，不使用舊式的 var。const 只限制變數不能改指向別的值，物件的內容仍可修改。\n\n比較使用 === 與 !==，不會偷偷轉換型別。組合文字使用反引號的模板字串，並以 §{} 放入運算式。執行時的錯誤訊息會列出檔名與行號，從第一行開始讀，通常就能找到原因。'.replaceAll('§', '$'),
    code: c`// 存成 hello.mjs，在終端機執行：node hello.mjs
const name = '小安';
let minutes = 25;
minutes += 5;                                  // let 可以重新指定

console.log(´§{name} 今天學了 §{minutes} 分鐘´);

const course = { title: 'Vue', done: false };
course.done = true;                            // 修改內容可以
console.log(course);

try {
  // 示範：const 不能重新指定（eval 只用於展示錯誤，正式程式請勿使用）
  eval('const total = 1; total = 2;');
} catch (error) {
  console.log(´§{error.name}：§{error.message}´);
}

console.log(1 === '1', 1 == '1');              // 請使用 ===
console.log(0.1 + 0.2 === 0.3, Math.abs(0.1 + 0.2 - 0.3) < Number.EPSILON);

// 同一份程式判斷自己在哪裡執行
console.log('document' in globalThis ? '瀏覽器' : 'Node.js');`,
    out: "小安 今天學了 30 分鐘\n{ title: 'Vue', done: true }\nTypeError：Assignment to constant variable.\nfalse true\nfalse true\nNode.js",
    walk: ['minutes 使用 let，因此可以加 5；name 不會改變，使用 const。', '修改 course.done 成功，重新指定 const 變數則拋出 TypeError。', "1 == '1' 會先轉型再比較，所以得到 true；=== 不會。", '小數以二進位近似儲存，比較時要容許極小誤差；金額則改用整數「分」計算。'],
    traps: [['把 document.querySelector 寫在會於伺服器執行的地方，出現 document is not defined', '伺服器沒有畫面。改在 onMounted 中使用，後面的生命週期課會說明。'], ['以為 const 物件完全不能修改', 'const 只固定變數的指向。需要凍結內容時使用 Object.freeze，而且它只凍結第一層。']],
    task: ['建立 name 與 goal 兩個 const，並用模板字串輸出「我是〈name〉，目標是〈goal〉」。', c`const name = '小安';
const goal = '完成第一個 Nuxt 網站';
console.log(´我是§{name}，目標是§{goal}´);`, ['const name =', 'const goal =', 'console.log(`', '${name}', '${goal}'], '模板字串使用鍵盤左上角的反引號，不是單引號。'],
    quiz: ['下列哪一行會拋出錯誤？', ['const a = {}; a.x = 1;', 'let b = 1; b = 2;', 'const d = [1]; d.push(2);', 'const e = 1; e = 2;'], 3, 'const 變數不能重新指定；修改物件或陣列的內容則可以。'],
    test: { cases: ['一般姓名與分鐘數應組成完整句子。', '姓名前後空白要去除，0 分鐘仍須顯示 0。', '空白姓名應拋出清楚的錯誤。'], code: u`function summary(name, minutes) {
  const cleaned = name.trim();
  if (!cleaned) throw new Error('請輸入姓名');
  return ´§{cleaned}學了 §{minutes} 分鐘´;
}

test('組成句子', () => {
  expect(summary('小安', 30)).toBe('小安學了 30 分鐘');
});

test('邊界：空白與 0', () => {
  expect(summary(' 小安 ', 0)).toBe('小安學了 0 分鐘');
});

test('拒絕空白姓名', () => {
  expect(() => summary('  ', 10)).toThrow('請輸入姓名');
});`, debug: '出現 ReferenceError 時，檢查變數名稱大小寫，以及是否在宣告之前就使用。\n\n輸出與預期看似相同卻失敗時，用 JSON.stringify 印出兩邊的值，就能看見多餘的空白或換行。', quiz: ['測試「會拋出錯誤」時，為什麼要寫 expect(() => fn()) 而不是 expect(fn())？', ['讓測試變快', '避免使用 const', '要由 expect 來呼叫，才接得到錯誤', '因為 fn 是非同步'], 2, '直接寫 fn() 會在進入 expect 之前就拋出，測試會直接失敗。'] }
  },
  'js-types': {
    why: 'JavaScript 的值有型別，變數沒有。原始型別包括 string、number、boolean、undefined、null、bigint 與 symbol，指定時會複製值；物件、陣列與函式則是參考，兩個變數可能指向同一份資料。\n\n在條件判斷中，false、0、""、null、undefined 與 NaN 會被視為假，其餘都是真，連空陣列也是真。因此「沒有填」與「填了 0」不能都用 || 處理：a || b 在 a 是任何假值時就取 b；a ?? b 只在 a 是 null 或 undefined 時才取 b。\n\n表單、網址與 localStorage 的內容都是文字，計算前要明確轉換。Number("") 會得到 0，Number("12px") 會得到 NaN，而 NaN 不等於任何值，包括自己，要用 Number.isNaN 或 Number.isFinite 檢查。',
    code: c`console.log(typeof 'a', typeof 1, typeof undefined, typeof null, typeof []);
console.log(Array.isArray([]), null === null);

const settings = { volume: 0, nickname: '', theme: undefined };
console.log(settings.volume || 50, settings.volume ?? 50);
console.log(settings.theme ?? 'light', settings.profile?.name ?? '未設定');

console.log(['', '12px', ' 42 ', null, undefined].map(Number));
console.log(Number.parseInt('12px', 10), Number.isFinite(Number('12px')));
console.log([] ? '空陣列是真' : '空陣列是假');

function toMinutes(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;   // 沒填不等於 0
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 ? value : null;
}
console.log(['30', '0', '', '1.5', '-1', 'abc'].map(toMinutes));

const first = { tags: ['vue'] };
const same = first;                              // 同一份資料
const copy = structuredClone(first);             // 完整複製
same.tags.push('nuxt');
console.log(first.tags, copy.tags);`,
    out: "string number undefined object object\ntrue true\n50 0\nlight 未設定\n[ 0, NaN, 42, 0, NaN ]\n12 false\n空陣列是真\n[ 30, 0, null, null, null, null ]\n[ 'vue', 'nuxt' ] [ 'vue' ]",
    walk: ['typeof null 是 "object"，這是歷史遺留問題，判斷 null 要用 === null。', '音量 0 是有效設定；|| 會誤換成 50，?? 則保留 0。', 'Number(null) 得到 0、Number(undefined) 得到 NaN，因此轉換前先確認輸入。', 'structuredClone 連內層陣列都複製，之後的修改不會互相影響。'],
    traps: [['數量填 0 卻被換成預設值', '使用了 ||。改用 ??，只處理 null 與 undefined。'], ['if (value === NaN) 永遠不成立', 'NaN 不等於自己。使用 Number.isNaN(value)。']],
    task: ['完成 parsePage(value)：把網址參數轉成整數頁碼；不是整數或小於 1 時回傳 1。', c`function parsePage(value) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}`, ['Number(value)', 'Number.isInteger(page)', 'page >= 1', ': 1'], 'Number.isInteger 對 NaN 與小數都回傳 false。'],
    quiz: ['const x = 0; 執行 x ?? 10 會得到什麼？', ['0', '10', 'null', 'NaN'], 0, '?? 只在左邊是 null 或 undefined 時才使用右邊。'],
    test: { cases: ['正常數字文字應轉換成功。', '空字串不能被當成 0，而 "0" 必須保留為 0。', '小數、負數與其他文字都回傳 null。'], code: u`function toMinutes(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

test('轉換數字文字', () => {
  expect(toMinutes(' 30 ')).toBe(30);
});

test('分辨 0 與沒填', () => {
  expect(toMinutes('0')).toBe(0);
  expect(toMinutes('')).toBeNull();
  expect(toMinutes(undefined)).toBeNull();
});

test.each(['1.5', '-1', 'abc', '12px', 'Infinity'])('拒絕 %s', text => {
  expect(toMinutes(text)).toBeNull();
});`, debug: '畫面出現 NaN 時，從顯示的地方往回找第一個 Number 或數學運算，印出它的輸入與 typeof。\n\n出現「Cannot read properties of undefined」表示點號左邊沒有值，錯誤訊息的括號內會寫出正在讀取哪個屬性。', quiz: ['為什麼測試要同時包含 "0" 和 ""？', ['兩者長度不同', '為了增加測試數量', 'Vitest 規定要有兩個值', 'Number 會把兩者都轉成 0，但意義不同'], 3, '有填 0 與沒填是不同情況，這正是最容易出錯的邊界。'] }
  },
  'js-collections': {
    why: '物件以名稱存放資料，陣列以順序存放資料，後端回傳的內容大多是「物件的陣列」。解構可以直接取出需要的欄位，展開運算子則用來建立新的物件或陣列。\n\n陣列方法各有用途：map 逐一轉換、filter 挑選、find 找第一個、some 與 every 檢查條件、reduce 累計成一個值。它們不會修改原陣列，可以接續使用。\n\n「不修改原資料，而是產生新資料」稱為不可變更新。它讓其他地方持有的舊資料不會突然改變，也方便比較差異與復原。sort 與 reverse 會直接修改原陣列，請改用 toSorted 與 toReversed。展開只複製第一層，要修改內層時，每一層都需展開。',
    code: c`const courses = [
  { id: 1, title: 'Vue', stage: 'basic', minutes: 45 },
  { id: 2, title: 'Nuxt', stage: 'app', minutes: 90 },
  { id: 3, title: 'JavaScript', stage: 'basic', minutes: 60 }
];

const [{ title, ...rest }] = courses;                // 解構第一門課
console.log(title, rest);

const basic = courses.filter(c => c.stage === 'basic').map(c => c.title);
const total = courses.reduce((sum, c) => sum + c.minutes, 0);
console.log(basic, total, courses.find(c => c.id === 9));

// 不可變更新：新增、修改、刪除
const added = [...courses, { id: 4, title: 'Pinia', stage: 'app', minutes: 30 }];
const edited = courses.map(c => (c.id === 2 ? { ...c, minutes: 120 } : c));
const removed = courses.filter(c => c.id !== 1);
console.log(added.length, edited[1].minutes, removed.length, '原資料', courses.length, courses[1].minutes);

const sorted = courses.toSorted((a, b) => b.minutes - a.minutes);
console.log(sorted.map(c => c.title), courses[0].title);

const groups = Object.groupBy(courses, c => c.stage);
for (const [stage, items] of Object.entries(groups)) console.log(stage, items.length);

const state = { user: { name: '小安', prefs: { dark: false } } };
const next = { ...state, user: { ...state.user, prefs: { ...state.user.prefs, dark: true } } };
console.log(state.user.prefs.dark, next.user.prefs.dark);`,
    out: "Vue { id: 1, stage: 'basic', minutes: 45 }\n[ 'Vue', 'JavaScript' ] 195 undefined\n4 120 2 原資料 3 90\n[ 'Nuxt', 'JavaScript', 'Vue' ] Vue\nbasic 2\napp 1\nfalse true",
    walk: ['...rest 收集沒有被解構的欄位。', 'find 找不到時回傳 undefined，使用前要先確認。', '三種更新都產生新陣列，原本的 courses 沒有改變。', '修改內層的 dark 時，user 與 prefs 都需要展開。'],
    traps: [['顯示清單前呼叫 courses.sort()，其他頁面的順序也變了', 'sort 會改變原陣列。使用 toSorted，或先以 [...courses] 複製。'], ['reduce 沒有給初始值，空陣列時拋出 TypeError', '永遠提供第二個參數，例如 0。']],
    task: ['完成 average(scores)：先篩選 60 分以上的成績，再計算平均；沒有及格成績時回傳 0。', c`function average(scores) {
  const passed = scores.filter(score => score >= 60);
  if (passed.length === 0) return 0;
  return passed.reduce((sum, score) => sum + score, 0) / passed.length;
}`, ['scores.filter(', 'score >= 60', 'passed.length === 0', '.reduce(', '/ passed.length'], '沒有資料時除以 0 會得到 NaN，因此先檢查長度。'],
    quiz: ['哪個方法會直接修改原本的陣列？', ['map', 'toSorted', 'sort', 'filter'], 2, 'sort 就地排序；toSorted 才會回傳新陣列。'],
    test: { cases: ['修改指定課程，其他課程保持不變。', '找不到 id 時內容應與原本相同。', '凍結原資料，任何直接修改都會拋出錯誤。'], code: u`const rename = (courses, id, title) => courses.map(c => (c.id === id ? { ...c, title } : c));
const freeze = list => Object.freeze(list.map(item => Object.freeze({ ...item })));
const courses = freeze([{ id: 1, title: 'Vue' }, { id: 2, title: 'Nuxt' }]);

test('只修改指定項目', () => {
  const next = rename(courses, 2, 'Nuxt 4');
  expect(next[1]).toEqual({ id: 2, title: 'Nuxt 4' });
  expect(next[0]).toBe(courses[0]);
});

test('找不到 id', () => {
  expect(rename(courses, 9, 'x')).toEqual(courses);
});

test('原資料沒有被修改', () => {
  rename(courses, 1, 'React');
  expect(courses[0].title).toBe('Vue');
  expect(() => { courses[0].title = 'x'; }).toThrow(TypeError);
});`, debug: '資料「自己改變」時，用 Object.freeze 凍結來源，會在真正動手修改的那一行拋出錯誤。\n\nconsole.log 印出的物件在開發者工具展開時，顯示的是展開當下的內容；要保留當時的狀態，請印出 structuredClone(value)。', quiz: ['toBe 和 toEqual 的差別是什麼？', ['toBe 檢查是否為同一個物件，toEqual 比較內容', '沒有差別', 'toEqual 只能比較數字', 'toBe 只能用於非同步'], 0, 'next[0] 使用 toBe，可證明沒有被修改的項目仍是同一個物件。'] }
  },
  'js-functions': {
    why: '函式把一段工作命名，輸入用參數、結果用 return。函式也是值，可以存進變數、傳給其他函式，或由函式回傳。只依參數計算、不修改外部資料的稱為純函式，最容易測試與重複使用。\n\n函式會記得宣告時能看見的變數，稱為閉包。每次呼叫外層函式都會產生獨立的一份變數，後面要學的 Vue Composable 就是利用這個特性，讓每個元件有自己的狀態。\n\n箭頭函式較短，而且沒有自己的 this。程式變多後以 ES Module 拆成檔案：export 公開內容，import 使用內容；沒有 export 的變數外部無法存取。一個模組只會執行一次，因此模組最外層的變數由所有匯入者共用，在伺服器上這代表所有使用者共用，必須特別小心。',
    code: c`function formatCourse({ title, minutes = 30 }, { locale = 'zh-TW' } = {}) {
  return ´§{title}（§{new Intl.NumberFormat(locale).format(minutes)} 分鐘）´;
}
console.log(formatCourse({ title: 'Vue', minutes: 1200 }), formatCourse({ title: 'Nuxt' }));

// 閉包：每次呼叫都有自己的 count
function createCounter(start = 0) {
  let count = start;
  return { increment: () => (count += 1), read: () => count };
}
const a = createCounter();
const b = createCounter(10);
a.increment(); a.increment(); b.increment();
console.log(a.read(), b.read(), a.count);

// 函式當參數：組合小步驟
const pipe = (...steps) => input => steps.reduce((value, step) => step(value), input);
const toSlug = pipe(s => s.trim(), s => s.toLowerCase(), s => s.replace(/\s+/g, '-'));
console.log(toSlug('  Nuxt Server API '));

// this 由「如何呼叫」決定
const timer = {
  label: '番茄鐘',
  regular() { return this?.label; }
};
const detached = timer.regular;
console.log(timer.regular(), detached());

// 模組：以 data: 網址示範 export 與 import
const module = await import('data:text/javascript,let hits=0; export const hit=()=>++hits;');
const again = await import('data:text/javascript,let hits=0; export const hit=()=>++hits;');
module.hit();
console.log(again.hit(), module === again);`,
    out: 'Vue（1,200 分鐘） Nuxt（30 分鐘）\n2 11 undefined\nnuxt-server-api\n番茄鐘 undefined\n2 true',
    walk: ['參數解構加上預設值，呼叫者只需要提供必要資料。', 'a 與 b 各有自己的 count，外部無法直接讀取。', '方法離開物件後單獨呼叫，this 就不再是原本的物件。', '兩次匯入取得同一個模組，因此 hits 累加到 2。'],
    traps: [['把目前登入者存在伺服器模組的最外層變數，使用者看到別人的資料', '模組由所有請求共用。使用者資料要放在請求範圍，例如 event.context。'], ['onclick 寫成 save()，畫面一出現就執行', '加上括號代表立即呼叫。傳遞函式時只寫 save，或寫 () => save(id)。']],
    task: ['完成 createCounter()：回傳一個函式，每次呼叫得到比前次多 1 的數字，從 1 開始。', c`function createCounter() {
  let count = 0;
  return () => {
    count += 1;
    return count;
  };
}`, ['function createCounter()', 'let count = 0', 'return () =>', 'count += 1'], '把 count 放在外層函式內、回傳函式之外。'],
    quiz: ['兩次呼叫 createCounter() 得到的計數器，會共用 count 嗎？', ['會，因為名稱相同', '只有在瀏覽器會', '會，但只共用第一次的值', '不會，每次呼叫都建立新的變數'], 3, '閉包記住的是該次呼叫所建立的變數。'],
    test: { cases: ['計數器依序增加，slug 轉換正確。', '兩個計數器互不影響，空字串也能處理。', '缺少必要欄位時應拋出錯誤，不能產生 undefined 文字。'], code: u`function createCounter() {
  let count = 0;
  return () => (count += 1);
}
function label({ title }) {
  if (!title) throw new TypeError('缺少 title');
  return ´課程：§{title}´;
}

test('依序增加', () => {
  const next = createCounter();
  expect([next(), next(), next()]).toEqual([1, 2, 3]);
});

test('各自獨立', () => {
  const [a, b] = [createCounter(), createCounter()];
  a();
  expect(b()).toBe(1);
});

test('缺少欄位', () => {
  expect(label({ title: 'Vue' })).toBe('課程：Vue');
  expect(() => label({})).toThrow('缺少 title');
});`, debug: '出現「x is not a function」時，印出 typeof x。常見原因是匯入名稱與匯出不同，或預設匯出與具名匯出混用。\n\n出現「Cannot access before initialization」，通常是兩個檔案互相匯入。把共用部分移到第三個檔案。', quiz: ['測試時一再得到上一個測試留下的計數，最可能的原因是什麼？', ['Vitest 太慢', '計數變數放在模組最外層', '使用了箭頭函式', '沒有使用 async'], 1, '模組變數會被同一檔案的測試共用；由函式建立狀態就能各自獨立。'] }
  },
  'js-async': {
    why: '網路請求、計時器與讀檔都要等待。JavaScript 不會停下來，而是先回傳 Promise，代表「之後才會有的結果」。Promise 有等待中、成功與失敗三種狀態，成功或失敗後就不再改變。\n\nasync 函式一定回傳 Promise；await 會等待結果，並讓錯誤可以用 try/catch 處理。彼此獨立的工作應使用 Promise.all 同時進行；若允許部分失敗，則改用 Promise.allSettled。\n\nfetch 只有在網路中斷時才會拋出錯誤，收到 404 或 500 仍算成功，因此一定要檢查 response.ok。等待也需要期限，可傳入 AbortSignal.timeout；使用者離開或重新搜尋時，則以 AbortController 取消舊請求。Nuxt 的 $fetch 會自動解析 JSON，並在 4xx、5xx 時拋出錯誤。',
    code: c`import { createServer } from 'node:http';

// 建立本機練習用伺服器，不需要連到外部網站
const server = createServer((req, res) => {
  if (req.url === '/slow') return setTimeout(() => res.end('{}'), 2000);
  const ok = req.url === '/courses/1';
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
  setTimeout(() => res.end(JSON.stringify(ok ? { title: 'Vue' } : { message: '找不到' })), 100);
});
await new Promise(resolve => server.listen(0, resolve));
const base = ´http://localhost:§{server.address().port}´;

async function getJson(path, options) {
  const response = await fetch(base + path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(´HTTP §{response.status}：§{body.message}´);
  return body;
}

console.log(await getJson('/courses/1'));

try {
  await getJson('/courses/9');
} catch (error) {
  console.log(error.message);
}

const startedAt = Date.now();
await Promise.all([1, 1, 1].map(id => getJson(´/courses/§{id}´)));
console.log('同時進行', Date.now() - startedAt < 250 ? '約 0.1 秒' : '太慢');

const results = await Promise.allSettled([getJson('/courses/1'), getJson('/courses/9')]);
console.log(results.map(r => r.status));

try {
  await getJson('/slow', { signal: AbortSignal.timeout(200) });
} catch (error) {
  console.log(error.name);
} finally {
  server.closeAllConnections();
  server.close();
}`,
    out: "{ title: 'Vue' }\nHTTP 404：找不到\n同時進行 約 0.1 秒\n[ 'fulfilled', 'rejected' ]\nTimeoutError",
    walk: ['檢查 response.ok 後，404 才會進入 catch。', '三個各需 0.1 秒的請求同時進行，總時間仍約 0.1 秒。', 'allSettled 等待全部結束，並分別告知成功或失敗。', '超過 200 毫秒的請求被取消，錯誤名稱是 TimeoutError。'],
    traps: [['忘記 await，畫面顯示 [object Promise]', '呼叫 async 函式得到的是 Promise，要加上 await 才會取得結果。'], ['在 forEach 中使用 await，後面的程式先執行', 'forEach 不會等待。改用 for...of 依序執行，或 Promise.all 搭配 map。']],
    task: ['完成 loadCourse(id)：請求 /api/courses/〈id〉，response.ok 為 false 時拋出「載入失敗」，成功則回傳 JSON。', c`async function loadCourse(id) {
  const response = await fetch(´/api/courses/§{encodeURIComponent(id)}´);
  if (!response.ok) throw new Error('載入失敗');
  return response.json();
}`, ['async function loadCourse(id)', 'await fetch(', 'if (!response.ok)', "throw new Error('載入失敗')", 'response.json()'], '網址中的變數以 encodeURIComponent 處理，避免特殊字元改變路徑。'],
    quiz: ['伺服器回傳 500，fetch 會發生什麼事？', ['自動重試', '拋出錯誤', '正常完成，但 response.ok 是 false', '回傳 null'], 2, 'fetch 只在連不上伺服器時失敗，狀態碼要自行檢查。'],
    test: { cases: ['成功時回傳解析後的資料。', '特殊字元的 id 要正確編碼。', '404 與網路中斷都必須成為錯誤。'], code: u`async function loadCourse(id, fetcher = fetch) {
  const response = await fetcher(´/api/courses/§{encodeURIComponent(id)}´);
  if (!response.ok) throw new Error('載入失敗');
  return response.json();
}

test('回傳資料', async () => {
  const fetcher = vi.fn(async () => Response.json({ title: 'Vue' }));
  await expect(loadCourse(1, fetcher)).resolves.toEqual({ title: 'Vue' });
});

test('編碼特殊字元', async () => {
  const fetcher = vi.fn(async () => Response.json({}));
  await loadCourse('a/b?c', fetcher);
  expect(fetcher).toHaveBeenCalledWith('/api/courses/a%2Fb%3Fc');
});

test('失敗時拋出錯誤', async () => {
  await expect(loadCourse(9, async () => new Response('', { status: 404 }))).rejects.toThrow('載入失敗');
  await expect(loadCourse(9, async () => { throw new TypeError('fetch failed'); })).rejects.toThrow('fetch failed');
});`, debug: '先看開發者工具的 Network 分頁：沒有出現請求，問題在前端；有請求但狀態碼錯誤，問題在網址、權限或伺服器。\n\n出現 Unexpected token "<" 表示收到的是 HTML 而不是 JSON，通常是網址錯誤而得到 404 頁面。', quiz: ['expect(promise).rejects.toThrow() 前面漏寫 await 會怎樣？', ['測試可能在檢查完成前就結束並顯示通過', '一定會失敗', '自動補上 await', '改為同步執行'], 0, '非同步檢查要 await，否則測試不會等待結果。'] }
  },
  'js-prototypes-classes': {
    why: 'class 用來建立一組具有相同方法的物件。constructor 設定初始資料，方法只有一份，放在 prototype 上，由所有實例共用。讀取屬性時先找物件本身，找不到再沿著 prototype 往上找。\n\n以 # 開頭的欄位是真正私有的，外部無法存取，可確保資料只經由方法修改。get 可以把計算結果當屬性讀取，static 屬於類別本身而不是實例。\n\nextends 建立子類別，自訂錯誤類別是最常見的用途。在 Vue 與 Nuxt 專案中，元件邏輯多以函式與 Composable 撰寫，class 較適合錯誤類別、需要保護規則的資料模型與第三方套件。要注意類別實例經過 JSON 傳到瀏覽器後只剩普通物件，方法會消失。',
    code: c`class Course {
  #progress = 0;                              // 外部無法直接存取
  static count = 0;

  constructor(title) {
    this.title = title;
    Course.count += 1;
  }

  study(percent) {
    if (!(percent > 0)) throw new ProgressError('進度必須大於 0', percent);
    this.#progress = Math.min(100, this.#progress + percent);
    return this;                              // 可以接續呼叫
  }

  get done() { return this.#progress === 100; }
  toJSON() { return { title: this.title, progress: this.#progress }; }
}

class ProgressError extends Error {
  name = 'ProgressError';
  constructor(message, value) {
    super(message);
    this.value = value;
  }
}

const vue = new Course('Vue').study(70).study(50);
const nuxt = new Course('Nuxt');
console.log(vue.done, nuxt.done, Course.count);
console.log(vue.study === nuxt.study, Object.hasOwn(vue, 'study'));
console.log(JSON.stringify(vue));

const received = JSON.parse(JSON.stringify(vue));
console.log(received.done, received instanceof Course);

try {
  nuxt.study(-5);
} catch (error) {
  console.log(error instanceof ProgressError, ´§{error.name}：§{error.message}（§{error.value}）´);
}

const study = nuxt.study;                     // 離開物件後遺失 this
try { study(10); } catch (error) { console.log(error.name); }`,
    out: 'true false 2\ntrue false\n{"title":"Vue","progress":100}\nundefined false\ntrue ProgressError：進度必須大於 0（-5）\nTypeError',
    walk: ['兩個實例的 study 是同一個函式，來自 prototype。', 'toJSON 決定轉成 JSON 時要包含什麼，私有欄位預設不會輸出。', '還原後的物件沒有 done，也不再是 Course。', '自訂錯誤保留 value，呼叫者能依類別分別處理。'],
    traps: [['把 this.save 直接傳給事件或計時器，執行時 this 是 undefined', '改傳 () => this.save()。'], ['從 API 取得資料後呼叫 course.study()，出現 is not a function', 'JSON 不包含方法。重新建立 Course 實例，或改用接收普通物件的函式。']],
    task: ['建立 Counter 類別：私有欄位 #value 從 0 開始，increment() 加 1，並以 get value() 讀取。', c`class Counter {
  #value = 0;

  increment() {
    this.#value += 1;
  }

  get value() {
    return this.#value;
  }
}`, ['class Counter', '#value = 0', 'increment()', 'this.#value += 1', 'get value()'], '私有欄位的宣告與使用都要加上 #。'],
    quiz: ['建立 1000 個 Course 實例，study 方法會有幾份？', ['1000 份', '1 份', '每 100 個一份', '0 份'], 1, '方法放在 prototype，由所有實例共用。'],
    test: { cases: ['累加進度並標記完成。', '超過 100 時維持 100，兩個實例互不影響。', '無效進度拋出自訂錯誤，且原進度不變。'], code: u`class ProgressError extends Error { name = 'ProgressError'; }
class Course {
  #progress = 0;
  study(percent) {
    if (!(percent > 0)) throw new ProgressError('進度必須大於 0');
    this.#progress = Math.min(100, this.#progress + percent);
    return this;
  }
  get progress() { return this.#progress; }
}

test('累加進度', () => {
  expect(new Course().study(30).study(20).progress).toBe(50);
});

test('上限與獨立狀態', () => {
  const [a, b] = [new Course(), new Course()];
  a.study(80).study(80);
  expect([a.progress, b.progress]).toEqual([100, 0]);
});

test('拒絕無效進度', () => {
  const course = new Course().study(10);
  expect(() => course.study(0)).toThrow(ProgressError);
  expect(() => course.study(NaN)).toThrow(ProgressError);
  expect(course.progress).toBe(10);
});`, debug: '方法內的 this 不正確時，找出「呼叫」它的那一行：點號左邊是誰，this 就是誰；沒有點號就是 undefined。\n\n以 console.dir(object) 展開 [[Prototype]]，可看見方法實際位於哪一層。', quiz: ['為什麼條件寫成 !(percent > 0)，而不是 percent <= 0？', ['執行比較快', '語法規定', '可以改變 this', 'NaN 的任何比較都是 false，後者會放行'], 3, '反過來要求「必須大於 0」，就能一併拒絕 NaN 與 undefined。'] }
  },
  'js-map-set-iterators': {
    why: 'Set 存放不重複的值，適合「已選取的課程」；Map 以任何型別當鍵，並保留加入順序，適合依 id 快速查詢。兩者的 has、get 幾乎不受資料量影響，而陣列的 includes、find 需要逐一比對。經常查詢大量資料時，先建立 Map 會快很多。\n\n普通物件的鍵只能是字串或 symbol，還可能與內建屬性衝突，因此鍵來自使用者時應改用 Map。新版 Set 直接提供 union、intersection 與 difference 等集合運算。\n\n可以用 for...of 走訪的物件稱為可迭代物件。產生器函式 function* 以 yield 一次提供一個值，需要時才計算，適合分頁資料或非常長的序列，不必先放進記憶體。Map 與 Set 不能直接轉成 JSON，傳送前要先轉成陣列。',
    code: c`const courses = [{ id: 1, title: 'Vue' }, { id: 2, title: 'Nuxt' }, { id: 3, title: 'Pinia' }];

const byId = new Map(courses.map(course => [course.id, course]));
console.log(byId.get(2).title, byId.has(9), byId.size);

const counts = new Map();
for (const word of ['vue', 'nuxt', 'vue', 'constructor']) counts.set(word, (counts.get(word) ?? 0) + 1);
console.log([...counts]);
console.log({}['constructor'] === undefined);           // 普通物件有內建屬性

const mine = new Set([1, 2]);
const yours = new Set([2, 3]);
console.log([...mine.union(yours)], [...mine.intersection(yours)], [...mine.difference(yours)]);
console.log([...new Set(['vue', 'vue', 'nuxt'])]);

// 產生器：需要時才產生下一頁
let requests = 0;
function* pages(items, size) {
  for (let i = 0; i < items.length; i += size) {
    requests += 1;
    yield items.slice(i, i + size);
  }
}
for (const page of pages(courses, 1)) {
  if (page[0].id === 2) break;                           // 找到就停止
}
console.log('只產生', requests, '頁');

console.log(JSON.stringify({ selected: mine }), JSON.stringify({ selected: [...mine] }));`,
    out: 'Nuxt false 3\n[ [ \'vue\', 2 ], [ \'nuxt\', 1 ], [ \'constructor\', 1 ] ]\nfalse\n[ 1, 2, 3 ] [ 2 ] [ 1 ]\n[ \'vue\', \'nuxt\' ]\n只產生 2 頁\n{"selected":{}} {"selected":[1,2]}',
    walk: ['先建立 Map，之後依 id 查詢就不必每次 find。', '以物件統計文字時，constructor 會讀到內建屬性；Map 沒有這個問題。', '迴圈提早結束，第三頁不會被產生。', 'Set 直接轉 JSON 會變成空物件，要先展開成陣列。'],
    traps: [['set.has({ id: 1 }) 永遠是 false', '物件比較的是是否為同一個。改存 id 這類原始值。'], ['產生器走訪一次後再走訪，得到空結果', '迭代器用完就結束。重新呼叫函式，或先以 [...values] 存成陣列。']],
    task: ['完成產生器 range(count)：依序產生 0 到 count - 1。', c`function* range(count) {
  for (let value = 0; value < count; value += 1) {
    yield value;
  }
}`, ['function* range(count)', 'value < count', 'yield value'], '[...range(3)] 應該得到 [0, 1, 2]。'],
    quiz: ['有一萬門課程，要依 id 查詢數千次，哪種做法較合適？', ['每次使用 find', '每次 JSON.parse', '先建立以 id 為鍵的 Map', '轉成字串後搜尋'], 2, 'Map 建立一次後，每次查詢幾乎是固定時間。'],
    test: { cases: ['切換選取：沒有就加入，有就移除。', '空集合與連續切換兩次回到原狀。', '傳入的 Set 不能被修改。'], code: u`function toggle(selected, id) {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

test('加入與移除', () => {
  expect(toggle(new Set([1]), 2)).toEqual(new Set([1, 2]));
  expect(toggle(new Set([1, 2]), 1)).toEqual(new Set([2]));
});

test('空集合與切換兩次', () => {
  const once = toggle(new Set(), 5);
  expect([...once]).toEqual([5]);
  expect(toggle(once, 5).size).toBe(0);
});

test('不修改原集合', () => {
  const original = new Set([1]);
  expect(toggle(original, 1)).not.toBe(original);
  expect(original.has(1)).toBe(true);
});`, debug: '查不到 Map 中明明存在的資料時，比較兩邊的 typeof。網址參數是文字 "1"，與數字 1 是不同的鍵。\n\n開發者工具能直接展開 Map 與 Set；若在 API 回應中看到 {}，就是忘記轉成陣列。', quiz: ['map.get("1") 得到 undefined，但鍵中有 1，原因是什麼？', ['Map 已滿', '鍵的型別不同', '需要 await', 'Map 只能存一次'], 1, 'Map 以類似 === 的方式比較鍵，文字與數字不相等。'] }
  },
  'js-event-loop': {
    why: 'JavaScript 一次只執行一段程式。同步程式全部跑完後，才會處理等待中的工作：先清空 microtask（Promise 的後續與 queueMicrotask），再執行一個 task（計時器、點擊、網路事件），接著瀏覽器才有機會更新畫面。\n\n因此長時間的同步計算會讓整個畫面卡住，加上 async 也沒有幫助。應切成小段並讓出執行權，或移到 Web Worker。Vue 也利用 microtask 合併更新：同一段程式修改多次狀態，畫面只更新一次，需要讀取新畫面時要 await nextTick()。\n\n非同步的另一個難題是競速：先送出的搜尋可能較晚回來，蓋掉新的結果。可行的做法是取消舊請求，或用編號確認只採用最後一次。',
    code: c`const log = [];
setTimeout(() => log.push('4 計時器'), 0);
Promise.resolve().then(() => log.push('3 Promise'));
log.push('1 同步');
await (async () => { log.push('2 async 函式開頭也是同步'); })();
await new Promise(resolve => setTimeout(resolve, 5));
console.log(log);

// 同步計算會延後所有計時器
let delay = 0;
const planned = performance.now() + 10;
setTimeout(() => { delay = performance.now() - planned; }, 10);
const until = performance.now() + 80;
while (performance.now() < until);
await new Promise(resolve => setTimeout(resolve, 0));
console.log('計時器被延後', delay > 50);

// 競速：較慢的舊搜尋不能覆蓋新結果
const search = (word, ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => resolve(´§{word} 的結果´), ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); });
});

let shown = '';
let controller;
async function run(word, ms) {
  controller?.abort();                         // 取消上一次
  const current = controller = new AbortController();
  try {
    shown = await search(word, ms, current.signal);
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
  }
}
await Promise.all([run('vu', 50), run('vue', 10)]);
console.log(shown);

const winner = await Promise.any([search('A', 30), search('B', 5)]);
console.log(winner);`,
    out: "[ '1 同步', '2 async 函式開頭也是同步', '3 Promise', '4 計時器' ]\n計時器被延後 true\nvue 的結果\nB 的結果",
    walk: ['async 函式在第一個 await 之前都是同步執行。', 'Promise 的後續在計時器之前執行，即使計時器設為 0。', '忙碌迴圈佔用 80 毫秒，原定 10 毫秒的計時器只能等待。', '第二次搜尋取消第一次，因此只顯示 vue 的結果。'],
    traps: [['以 setTimeout(fn, 0) 猜測資料或畫面已準備好', '時間長短無法保證。等待真正的 Promise，或在 Vue 中 await nextTick()。'], ['取消請求後畫面顯示「載入失敗」', '使用者主動取消不是錯誤，要排除 AbortError。']],
    task: ['完成 loadPage(id)：同時取得課程與留言（fetchCourse(id)、fetchComments(id)），回傳 { course, comments }。', c`async function loadPage(id) {
  const [course, comments] = await Promise.all([
    fetchCourse(id),
    fetchComments(id)
  ]);
  return { course, comments };
}`, ['const [course, comments]', 'await Promise.all([', 'fetchCourse(id)', 'fetchComments(id)', 'return { course, comments }'], '逐一 await 會讓兩段等待時間相加。'],
    quiz: ['下列哪一個最先執行？', ['setTimeout(fn, 0)', '目前這段同步程式的下一行', 'Promise.resolve().then(fn)', '點擊事件'], 1, '同步程式全部完成後，才會輪到 microtask 與 task。'],
    test: { cases: ['只有最後一次搜尋會更新結果。', '舊請求較晚完成時也不能覆蓋。', '最後一次失敗要回報，舊請求的失敗則忽略。'], code: u`function latest(task, onResult) {
  let version = 0;
  return async (...args) => {
    const mine = ++version;
    try {
      const value = await task(...args);
      if (mine === version) onResult({ value });
    } catch (error) {
      if (mine === version) onResult({ error: error.message });
    }
  };
}
const wait = (word, ms, fail) => new Promise((resolve, reject) => setTimeout(() => (fail ? reject(new Error(word)) : resolve(word)), ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('顯示單次結果', async () => {
  const results = [];
  latest(wait, r => results.push(r))('vue', 10);
  await vi.runAllTimersAsync();
  expect(results).toEqual([{ value: 'vue' }]);
});

test('舊結果較晚回來', async () => {
  const results = [];
  const search = latest(wait, r => results.push(r));
  search('舊', 100);
  search('新', 10);
  await vi.runAllTimersAsync();
  expect(results).toEqual([{ value: '新' }]);
});

test('只回報最後一次的失敗', async () => {
  const results = [];
  const search = latest(wait, r => results.push(r));
  search('舊錯誤', 5, true);
  search('新錯誤', 10, true);
  await vi.runAllTimersAsync();
  expect(results).toEqual([{ error: '新錯誤' }]);
});`, debug: '畫面偶爾顯示舊資料時，在 Network 把速度調成 Slow 並快速連續操作，比較請求送出與完成的順序。\n\n畫面卡住時，用 Performance 錄製，尋找超過 50 毫秒的長工作。', quiz: ['使用假計時器測試的好處是什麼？', ['測試不必真的等待，順序也固定', '讓網路變快', '可以略過檢查', '自動修正錯誤'], 0, '時間由測試控制，結果每次都相同，也不受電腦快慢影響。'] }
  },
  'typescript-foundation': {
    why: 'TypeScript 在 JavaScript 上加入型別說明，由編輯器與檢查工具在執行前找出拼錯欄位、漏傳參數與忘記處理空值等錯誤。Nuxt 內建支援，檔案使用 .ts，元件寫 <script setup lang="ts">，並會自動產生路由與 API 的型別。\n\n多數型別可以自動推斷，只需標註函式參數、公開的資料格式與空陣列。以 type 或 interface 描述物件，用 ? 表示可省略，用 | 表示「其中一種」。Partial、Pick、Omit 能從既有型別產生新型別，避免重複維護。\n\n型別只存在於開發階段，執行時會被移除。外部資料寫成 as Course 只是要求檢查工具相信你，並沒有真的檢查，因此 API、表單與 localStorage 的內容仍須在執行時驗證。Nuxt 開發時不會自動做完整檢查，請安裝 typescript 與 vue-tsc，再執行 npx nuxt typecheck。',
    code: c`// 存成 course.ts，以 node course.ts 執行；型別檢查使用 npx tsc --noEmit --strict course.ts
type Status = 'draft' | 'published';

interface Course {
  id: number;
  title: string;
  status: Status;
  teacher?: string;
}

type NewCourse = Omit<Course, 'id'>;
type CoursePatch = Partial<NewCourse>;

const courses: Course[] = [];                            // 空陣列需要標註

function create(input: NewCourse): Course {
  const course = { id: courses.length + 1, ...input };
  courses.push(course);
  return course;
}

function update(id: number, patch: CoursePatch): Course | undefined {
  const course = courses.find(item => item.id === id);
  return course && Object.assign(course, patch);
}

const label: Record<Status, string> = { draft: '草稿', published: '已發布' };

create({ title: 'Vue', status: 'draft' });
const updated = update(1, { status: 'published' });
console.log(updated?.title, updated && label[updated.status]);
console.log(updated?.teacher?.toUpperCase() ?? '未指定老師');
console.log(update(9, { title: 'x' }));

// @ts-expect-error 檢查工具會指出 'done' 不是允許的狀態
create({ title: 'Nuxt', status: 'done' });

const fromApi = JSON.parse('{"id":"1"}') as Course;       // 沒有真的檢查
console.log(typeof fromApi.id, fromApi.title);`,
    out: 'Vue 已發布\n未指定老師\nundefined\nstring undefined',
    walk: ['Omit 與 Partial 從 Course 產生新增與修改的格式，欄位改變時會一起更新。', 'Record<Status, string> 要求每個狀態都有文字，新增狀態時漏寫會立即報錯。', 'update 可能回傳 undefined，使用前必須處理。', 'as Course 沒有轉換資料，id 執行時其實是文字。'],
    traps: [['遇到錯誤就加 any 或 as，錯誤訊息消失但執行時失敗', '不確定的資料先標為 unknown，檢查後再使用。'], ['開發伺服器能執行，就以為型別正確', '開發與建置只移除型別。請在 CI 執行 npx nuxt typecheck。']],
    task: ['定義 Progress 介面：lessonId 為 string、minutes 為 number、notes 可省略且為 string；並完成 total(items: Progress[]): number，加總 minutes。', c`interface Progress {
  lessonId: string;
  minutes: number;
  notes?: string;
}

function total(items: Progress[]): number {
  return items.reduce((sum, item) => sum + item.minutes, 0);
}`, ['interface Progress', 'lessonId: string', 'minutes: number', 'notes?: string', 'items: Progress[]', '): number'], '可省略的欄位在名稱後加上 ?。'],
    quiz: ['const user = data as User; 在執行時做了什麼？', ['檢查所有欄位', '把文字轉成數字', '什麼都沒做', '移除多餘欄位'], 2, 'as 只影響型別檢查，執行前就會被移除。'],
    test: { cases: ['符合格式的外部資料可以使用。', '省略選填欄位仍然有效。', '欄位型別錯誤時必須拒絕，不能只靠 as。'], code: u`interface Course { id: number; title: string; teacher?: string }

function isCourse(value: unknown): value is Course {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'number' && typeof item.title === 'string'
    && (item.teacher === undefined || typeof item.teacher === 'string');
}

test('接受正確資料', () => {
  expect(isCourse({ id: 1, title: 'Vue', teacher: '林老師' })).toBe(true);
});

test('選填欄位可以省略', () => {
  expect(isCourse({ id: 0, title: '' })).toBe(true);
});

test.each([null, 'x', {}, { id: '1', title: 'Vue' }, { id: 1, title: 'Vue', teacher: 3 }])('拒絕 %j', value => {
  expect(isCourse(value)).toBe(false);
});`, debug: '型別錯誤訊息很長時，先看最後一行，通常會寫出是哪個欄位不相容。\n\n編輯器找不到自動匯入或路由型別時，執行 npx nuxt prepare 重新產生 .nuxt 內的型別檔。', quiz: ['為什麼 value 的型別使用 unknown 而不是 any？', ['unknown 執行較快', 'any 已被移除', 'unknown 會自動轉換', 'unknown 必須先檢查才能使用'], 3, 'any 會關閉檢查；unknown 則強迫先確認內容。'] }
  },
  'typescript-narrowing-generics': {
    why: '一個值可能有多種型別時，TypeScript 會依 if、typeof、in 或 === 的檢查結果，在該區塊中縮小可能範圍，稱為 narrowing。\n\n描述請求狀態時，最好使用可辨識聯集：每種狀態都有相同名稱的 status 欄位，並只包含該狀態真正擁有的資料。如此就不可能出現「載入中卻同時有錯誤」的矛盾，也能以 never 確認所有情況都已處理。\n\n泛型 <T> 是型別的參數，讓函式能處理多種資料，又保留輸入與輸出的關係。例如 first<T>(items: T[]) 傳入課程陣列就回傳課程。以 extends 可限制 T 必須具備哪些欄位，keyof T 則表示 T 的欄位名稱。只出現一次的泛型通常沒有作用，不必為了泛型而泛型。',
    code: c`// 存成 state.ts，以 node state.ts 執行
type LoadState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };

function describe<T>(state: LoadState<T[]>): string {
  switch (state.status) {
    case 'loading': return '載入中';
    case 'success': return state.data.length ? ´共 §{state.data.length} 筆´ : '沒有資料';
    case 'error': return ´失敗：§{state.message}´;
    default: return assertNever(state);                  // 漏掉任何狀態就會報錯
  }
}
function assertNever(value: never): never {
  throw new Error(´未處理的狀態 §{JSON.stringify(value)}´);
}

console.log(describe({ status: 'loading' }));
console.log(describe({ status: 'success', data: [] }), describe({ status: 'success', data: [1, 2] }));
console.log(describe({ status: 'error', message: '逾時' }));

function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map(item => item[key]);
}
const courses = [{ id: 1, title: 'Vue' }, { id: 2, title: 'Nuxt' }];
const titles: string[] = pluck(courses, 'title');
console.log(titles);
// @ts-expect-error 沒有 price 這個欄位
pluck(courses, 'price');

function indexById<T extends { id: number }>(items: T[]): Map<number, T> {
  return new Map(items.map(item => [item.id, item]));
}
console.log(indexById(courses).get(2)?.title);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
console.log(errorMessage(new Error('網路中斷')), errorMessage('文字'));

const config = { theme: 'dark', size: 2 } satisfies Record<string, string | number>;
console.log(config.theme.toUpperCase());                 // 仍知道是文字`,
    out: "載入中\n沒有資料 共 2 筆\n失敗：逾時\n[ 'Vue', 'Nuxt' ]\nNuxt\n網路中斷 文字\nDARK",
    walk: ['進入 success 分支後，才能讀取 state.data。', '日後新增第四種狀態時，assertNever 那一行會立即出現型別錯誤。', 'K extends keyof T 讓欄位名稱拼錯時就報錯，回傳型別也正確。', 'satisfies 檢查格式，同時保留 theme 是文字的資訊。'],
    traps: [['以 loading、error、data 三個獨立欄位描述狀態，出現互相矛盾的組合', '改用帶有 status 的可辨識聯集。'], ['用 if (value) 縮小範圍，結果 0 或空字串也被排除', '要排除空值時寫 value !== undefined 或 value != null。']],
    task: ['完成泛型函式 first<T>(items: T[])：回傳第一個元素，空陣列時回傳 undefined，並標註回傳型別。', c`function first<T>(items: T[]): T | undefined {
  return items[0];
}`, ['function first<T>', 'items: T[]', 'T | undefined', 'return items[0]'], '空陣列的第一個元素不存在，回傳型別要包含 undefined。'],
    starter: '// TODO：完成 first<T>(items: T[])，空陣列時回傳 undefined\n',
    quiz: ['可辨識聯集最重要的好處是什麼？', ['讓不合理的狀態組合無法表達', '縮短檔名', '自動發送請求', '執行速度加倍'], 0, '每種狀態只有自己該有的欄位，錯誤在開發階段就會被發現。'],
    test: { cases: ['依狀態顯示對應文字。', '空資料與 0 都是有效內容，不能當成沒有。', '執行時收到未知狀態應拋出錯誤。'], code: u`type State<T> = { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; message: string };

function show(state: State<number>): string {
  switch (state.status) {
    case 'loading': return '載入中';
    case 'success': return ´§{state.data} 分´;
    case 'error': return state.message;
    default: throw new Error(´未知狀態：§{(state as { status: string }).status}´);
  }
}

test('各狀態的文字', () => {
  expect(show({ status: 'loading' })).toBe('載入中');
  expect(show({ status: 'error', message: '逾時' })).toBe('逾時');
});

test('0 分是有效資料', () => {
  expect(show({ status: 'success', data: 0 })).toBe('0 分');
});

test('未知狀態', () => {
  const broken = { status: 'done' } as unknown as State<number>;
  expect(() => show(broken)).toThrow('未知狀態：done');
});`, debug: '把滑鼠停在變數上，可看到該位置目前縮小成什麼型別。若仍是聯集，表示前面的檢查沒有生效。\n\n在回呼函式中縮小範圍失效時，先把值存進 const 變數，再於回呼中使用。', quiz: ['已經有型別檢查，為什麼仍要測試未知狀態？', ['型別檢查太慢', '測試規定要有三個', '資料可能來自版本不同的伺服器', '讓型別變成 any'], 2, '型別只在開發階段有效，執行時的外部資料仍可能不符。'] }
  }
};
