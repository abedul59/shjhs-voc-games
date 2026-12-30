import { code as c } from '../code.js';
import { uiTest as t, unitTest as u } from './vitest.js';

export default {
  'next-app-router': {
    why: 'React 本身只負責畫面，路由、伺服器端渲染、打包與圖片處理都要另外安排。Next.js 把這些整合成一套框架，並以資料夾決定網址：app/courses/page.jsx 就是 /courses。\n\n資料夾本身不會產生頁面，裡面有 page.jsx 才能開啟；其他檔名各有固定用途：layout.jsx 是共用外框，loading.jsx 是載入畫面，error.jsx 是錯誤畫面，not-found.jsx 是找不到的畫面。元件與測試可以和頁面放在同一個資料夾，不會變成網址。\n\n預設所有元件都在伺服器執行，因此頁面可以是 async 函式並直接讀取資料，使用者收到的 HTML 已經包含內容。頁面之間以 <Link> 切換，只更新改變的部分，並預先取得畫面上可見的連結。以 npx create-next-app@latest 建立專案後，npm run dev 用於開發；上線前必須執行 npm run build，因為它會檢查開發時不一定出現的錯誤。',
    code: c`// 檔案：app/layout.jsx（最外層，必須包含 html 與 body）
import Link from 'next/link';

export const metadata = { title: '學習平台' };

export default function RootLayout({ children }) {
  return (
    <html lang="zh-Hant">
      <body>
        <nav><Link href="/">首頁</Link> <Link href="/courses">課程</Link></nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
// 檔案：app/page.jsx（網址 /）
export default function HomePage() {
  return <h1>歡迎學習</h1>;
}
// 檔案：app/courses/page.jsx（網址 /courses）
import { CourseItem } from './CourseItem';

async function getCourses() {               // 可改成資料庫或 API
  return [{ id: 1, title: 'React' }, { id: 2, title: 'Next.js' }];
}

export default async function CoursesPage() {
  const courses = await getCourses();
  return <><h1>課程</h1><ul>{courses.map(c => <CourseItem key={c.id} title={c.title} />)}</ul></>;
}
// 檔案：app/courses/CourseItem.jsx（一般元件，不會成為網址）
export function CourseItem({ title }) {
  return <li>{title}</li>;
}
// 檔案：app/not-found.jsx
export default function NotFound() {
  return <h1>找不到這個頁面</h1>;
}`,
    out: '▶ 開啟 /\n首頁 課程\n歡迎學習\n▶ 按「課程」\n首頁 課程\n課程\nReact\nNext.js\n▶ 開啟 /courses/CourseItem\n首頁 課程\n找不到這個頁面',
    walk: ['RootLayout 包住所有頁面，切換時導覽列不會重新建立。', 'CoursesPage 是 async 元件，直接等待資料，不需要 useEffect。', 'CourseItem.jsx 不是 page，因此 /courses/CourseItem 顯示找不到。', '<Link> 在瀏覽器中切換；使用一般 <a> 則會重新載入整頁。'],
    traps: [['建立 app/about.jsx，開啟 /about 卻是 404', '只有名為 page 的檔案會成為網址。改成 app/about/page.jsx。'], ['在頁面使用 useState，建置時出現錯誤', '預設是伺服器元件。把需要互動的部分獨立成檔案，並在第一行加上 "use client"。']],
    task: ['完成 app/lessons/page.jsx 的預設匯出：async 函式 LessonsPage，等待 getLessons()，並以 ul 列出 lesson.title。', c`import { getLessons } from '@/lib/lessons';

export default async function LessonsPage() {
  const lessons = await getLessons();
  return (
    <ul>
      {lessons.map(lesson => <li key={lesson.id}>{lesson.title}</li>)}
    </ul>
  );
}`, ['export default async function LessonsPage', 'await getLessons()', 'lessons.map', 'key={lesson.id}'], '伺服器元件可以直接 await，不需要 useEffect。'],
    quiz: ['要建立網址 /about，應新增哪個檔案？', ['app/about.jsx', 'app/about/index.html', 'pages.config.js', 'app/about/page.jsx'], 3, 'App Router 以資料夾對應網址，資料夾中的 page 檔案才是頁面內容。'],
    test: { cases: ['等待資料後，應列出所有課程。', '沒有課程時顯示說明。', '取得資料失敗時應拋出錯誤，交給 error.jsx 處理。'], code: t`import Link from 'next/link';

async function CoursesPage({ load }) {
  const courses = await load();
  if (!courses.length) return <p>尚無課程</p>;
  return <ul>{courses.map(c => <li key={c.id}><Link href={'/courses/' + c.id}>{c.title}</Link></li>)}</ul>;
}

test('列出課程與連結', async () => {
  render(await CoursesPage({ load: async () => [{ id: 1, title: 'React' }] }));
  expect(screen.getByRole('link', { name: 'React' }).getAttribute('href')).toBe('/courses/1');
});

test('沒有課程', async () => {
  render(await CoursesPage({ load: async () => [] }));
  expect(screen.getByText('尚無課程')).toBeTruthy();
});

test('錯誤向外傳遞', async () => {
  const load = async () => { throw new Error('資料庫離線'); };
  await expect(CoursesPage({ load })).rejects.toThrow('資料庫離線');
});`, debug: '開發時正常、建置失敗，先看 next build 訊息中的檔案路徑；常見原因是在建置期間呼叫了不存在的 API 或缺少環境變數。\n\n頁面 404 時，檢查資料夾與檔名大小寫；Linux 伺服器會區分大小寫。', quiz: ['為什麼上線前一定要執行 next build？', ['開發模式會自動上線', '建置能發現開發時未必出現的渲染與匯入問題', '可以加快開發速度', '建置才會安裝套件'], 1, '建置會預先渲染頁面並檢查伺服器與瀏覽器程式的界線。'] }
  },
  'next-routing-layouts': {
    why: '課程有上百筆時，不可能逐一建立資料夾。以方括號命名的資料夾是動態路由，例如 [slug]，實際值由 params 取得。從 Next.js 15 起，params 與 searchParams 都是 Promise，必須先 await。\n\nlayout 可以層層套用：每個資料夾的 layout 包住底下的頁面，在同一個 layout 內切換時，它的狀態會保留。以圓括號命名的資料夾（例如 (admin)）只用來分組與套用不同外框，不會出現在網址。\n\ngenerateStaticParams 可以在建置時先產生已知的頁面，其他網址則在第一次造訪時才產生。找不到資料時呼叫 notFound()，會回應 404 並顯示最近的 not-found.jsx。網址由使用者控制，因此 slug 與查詢參數都要當成不可信的輸入，先驗證再使用，頁碼也要限制範圍。',
    code: c`// 檔案：lib/courses.js
const courses = [{ slug: 'react', title: 'React' }, { slug: 'nextjs', title: 'Next.js' }];
export const getCourses = async () => courses;
export const getCourse = async slug => courses.find(c => c.slug === slug) ?? null;
// 檔案：app/courses/layout.jsx（只套用在 /courses 底下）
import Link from 'next/link';
import { getCourses } from '../../lib/courses';

export default async function CoursesLayout({ children }) {
  const courses = await getCourses();
  return (
    <div>
      <aside>{courses.map(c => <Link key={c.slug} href={´/courses/§{c.slug}´}>{c.title}</Link>)}</aside>
      <section>{children}</section>
    </div>
  );
}
// 檔案：app/courses/page.jsx
export default async function CoursesPage({ searchParams }) {
  const { page } = await searchParams;
  const current = Math.max(1, Number.parseInt(page, 10) || 1);
  return <p>課程列表，第 {current} 頁</p>;
}
// 檔案：app/courses/[slug]/page.jsx
import { notFound } from 'next/navigation';
import { getCourse, getCourses } from '../../../lib/courses';

export async function generateStaticParams() {
  return (await getCourses()).map(({ slug }) => ({ slug }));
}

export default async function CoursePage({ params }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();
  return <h1>{course.title}</h1>;
}
// 檔案：app/courses/[slug]/not-found.jsx
export default function NotFound() { return <p>沒有這門課程</p>; }`,
    out: '▶ 開啟 /courses\nReactNext.js\n課程列表，第 1 頁\n▶ 開啟 /courses?page=3\nReactNext.js\n課程列表，第 3 頁\n▶ 開啟 /courses?page=-5\nReactNext.js\n課程列表，第 1 頁\n▶ 按「Next.js」\nReactNext.js\nNext.js\n▶ 開啟 /courses/vue\nReactNext.js\n沒有這門課程',
    walk: ['側邊欄寫在 layout，切換課程時不會重新建立。', '頁碼可能是文字、負數或沒有提供，因此先轉換並限制最小值。', 'react 與 nextjs 在建置時就產生完成。', 'notFound 之後的程式不會執行，畫面顯示同資料夾的 not-found。'],
    traps: [['params.slug 是 undefined，並出現 params is a Promise 的提示', 'params 必須先 await。改成 const { slug } = await params。'], ['/courses/new 被當成課程代號', '固定名稱的資料夾優先於動態路由；建立 app/courses/new/page.jsx，並禁止使用者以 new 作為代號。']],
    task: ['完成 CoursePage：等待 params 取得 slug，以 getCourse(slug) 查詢；沒有資料時呼叫 notFound()，否則顯示標題。', c`import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/courses';

export default async function CoursePage({ params }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();
  return <h1>{course.title}</h1>;
}`, ['await params', 'await getCourse(slug)', 'notFound()', '{course.title}'], 'notFound 會中止渲染，之後就能安全讀取 course。'],
    quiz: ['app/(admin)/reports/page.jsx 的網址是什麼？', ['/admin/reports', '/reports', '/(admin)/reports', '/admin'], 1, '圓括號的資料夾只用來分組，不會出現在網址。'],
    test: { cases: ['有效的 slug 應顯示課程名稱。', '頁碼不合法時使用第 1 頁。', '不存在的課程應觸發 404。'], code: t`import { notFound } from 'next/navigation';

const getCourse = async slug => (slug === 'react' ? { title: 'React' } : null);
async function CoursePage({ params }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();
  return <h1>{course.title}</h1>;
}
const pageNumber = value => Math.max(1, Number.parseInt(value, 10) || 1);

test('顯示課程', async () => {
  render(await CoursePage({ params: Promise.resolve({ slug: 'react' }) }));
  expect(screen.getByRole('heading').textContent).toBe('React');
});

test('頁碼的邊界', () => {
  expect(['3', '0', '-5', 'abc', undefined].map(pageNumber)).toEqual([3, 1, 1, 1, 1]);
});

test('不存在的課程', async () => {
  const open = () => CoursePage({ params: Promise.resolve({ slug: 'vue' }) });
  await expect(open()).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
});`, debug: '出現 404 時，先印出 await params 的結果，確認資料夾名稱與解構的欄位一致。\n\nlayout 收不到 searchParams，這是刻意的設計，因為切換查詢參數時 layout 不會重新渲染；在 page 讀取，或於用戶端使用 useSearchParams。', quiz: ['為什麼要驗證網址中的 page 參數？', ['使用者可以任意修改網址', 'Next.js 不支援數字', '讓網址變短', '避免使用資料庫'], 0, '網址是外部輸入，負數或極大的頁碼都可能造成錯誤或沉重的查詢。'] }
  },
  'server-client-components': {
    why: '伺服器元件只在伺服器執行，能直接讀取資料庫與密鑰，程式碼也不會送到瀏覽器；但不能使用狀態、事件與瀏覽器 API。用戶端元件以 "use client" 標示，可以互動，程式碼則會下載到瀏覽器。它們第一次仍會在伺服器產生 HTML，之後在瀏覽器接手，稱為 hydration。\n\n"use client" 標示的是界線：從這個檔案開始，它匯入的所有模組都屬於用戶端。因此界線應該盡量靠近需要互動的地方，例如只把收藏按鈕設為用戶端，而不是整個頁面。需要在用戶端外框裡放伺服器內容時，以 children 傳入即可。\n\n由伺服器傳給用戶端的 props 會經過序列化並出現在網頁原始碼中，所以不能傳函式（Server Action 除外），也絕不能傳入密碼、內部欄位等資料。在存取資料的檔案加上 import "server-only"，一旦被用戶端匯入，建置就會失敗。',
    code: c`// 檔案：lib/courses.js
import 'server-only';                       // 用戶端匯入時，建置立即失敗

const rows = [{ id: 1, title: 'React', teacher_salary: 50000 }];
export async function getCourse(id) {
  const row = rows.find(r => r.id === id);
  return row ? { id: row.id, title: row.title } : null;   // 只回傳可以公開的欄位
}
// 檔案：app/FavoriteButton.jsx
'use client';
import { useState } from 'react';

export function FavoriteButton({ courseId }) {
  const [saved, setSaved] = useState(false);
  return <button aria-pressed={saved} onClick={() => setSaved(!saved)}>{saved ? '已收藏' : '收藏'} {courseId}</button>;
}
// 檔案：app/Collapse.jsx
'use client';
import { useState } from 'react';

export function Collapse({ title, children }) {
  const [open, setOpen] = useState(false);
  return <div><button onClick={() => setOpen(!open)}>{title}</button>{open && children}</div>;
}
// 檔案：app/page.jsx（伺服器元件）
import { getCourse } from '../lib/courses';
import { Collapse } from './Collapse';
import { FavoriteButton } from './FavoriteButton';

async function Outline() {                  // 仍在伺服器執行
  return <p>大綱：JSX、狀態、Effect</p>;
}

export default async function Page() {
  const course = await getCourse(1);
  return (
    <>
      <h1>{course.title}</h1>
      <FavoriteButton courseId={course.id} />
      <Collapse title="顯示大綱"><Outline /></Collapse>
    </>
  );
}`,
    out: '▶ 開啟 /\nReact\n收藏 1\n顯示大綱\n▶ 按「收藏 1」\nReact\n已收藏 1\n顯示大綱\n▶ 按「顯示大綱」\nReact\n已收藏 1\n顯示大綱\n大綱：JSX、狀態、Effect',
    walk: ['只有兩個小元件的程式碼送到瀏覽器，頁面與資料讀取都留在伺服器。', 'getCourse 只回傳公開欄位，teacher_salary 不會出現在網頁中。', 'Outline 以 children 傳給用戶端元件，仍由伺服器產生。', '兩個檔案第一行都是 "use client"，才能使用 useState。'],
    traps: [['畫面出現 Hydration failed', '伺服器與瀏覽器第一次渲染的內容不同，常見於 Date.now()、Math.random() 或讀取 localStorage。改在 Effect 中讀取，或由伺服器傳入固定值。'], ['把整筆資料庫紀錄傳給用戶端元件', '所有欄位都會出現在網頁原始碼。先挑選需要的公開欄位。']],
    task: ['完成用戶端元件 LikeButton：第一行宣告 "use client"，以 useState(initial) 保存數量，點擊時加一。', c`'use client';
import { useState } from 'react';

export function LikeButton({ initial }) {
  const [likes, setLikes] = useState(initial);
  return <button type="button" onClick={() => setLikes(n => n + 1)}>喜歡 {likes}</button>;
}`, ["'use client'", 'useState(initial)', 'onClick', 'setLikes(n => n + 1)'], '"use client" 必須在 import 之前。'],
    quiz: ['為什麼不建議把 "use client" 加在最外層的 layout？', ['layout 不支援中文', '會讓資料庫變慢', '會讓底下匯入的大量元件都送到瀏覽器', '會使網址改變'], 2, '界線越高，需要下載與執行的程式越多，也失去直接讀取資料的能力。'],
    test: { cases: ['點擊後按鈕應更新狀態。', '用戶端外框要能顯示傳入的 children。', '公開資料不能包含內部欄位。'], code: t`import { useState } from 'react';
import 'server-only';

function LikeButton({ initial }) {
  const [likes, setLikes] = useState(initial);
  return <button onClick={() => setLikes(n => n + 1)}>喜歡 {likes}</button>;
}
function Collapse({ children }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(!open)}>大綱</button>{open && children}</>;
}
const toPublic = ({ id, title }) => ({ id, title });

test('互動後更新', async () => {
  render(<LikeButton initial={2} />);
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('button').textContent).toBe('喜歡 3');
});

test('children 可以是伺服器產生的內容', async () => {
  const Outline = async () => <p>JSX</p>;
  render(<Collapse>{await Outline()}</Collapse>);
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByText('JSX')).toBeTruthy();
});

test('只保留公開欄位', () => {
  const row = { id: 1, title: 'React', teacher_salary: 50000 };
  expect(toPublic(row)).toEqual({ id: 1, title: 'React' });
});`, debug: '確認資料是否外洩，可在瀏覽器「檢視原始碼」中搜尋欄位名稱；傳給用戶端元件的 props 都會出現在那裡。\n\n測試環境載入 server-only 會拋出錯誤，需在 vitest 設定中以 alias 換成空檔案。', quiz: ['用戶端元件的程式第一次會在哪裡執行？', ['只在瀏覽器', '只在資料庫', '不會執行', '先在伺服器產生 HTML，再於瀏覽器接手'], 3, '因此在渲染過程直接讀取 window 會出錯；瀏覽器 API 應在 Effect 或事件中使用。'] }
  },
  'next-data-cache': {
    why: '每次請求都查詢資料庫，內容最新但較慢；全部快取則很快，卻可能顯示舊資料。Next.js 16 啟用 cacheComponents 後，資料預設不快取，由開發者以 "use cache" 明確標示可以重用的函式或元件，意圖因此比較清楚。\n\n快取需要回答兩個問題。第一，可以用多久：以 cacheLife("hours") 等設定有效時間。第二，資料改變時如何更新：以 cacheTag("courses") 加上標籤，之後讓標籤失效。在 Server Action 中使用 updateTag，使用者會立刻看到自己的修改；其他情況用 revalidateTag("courses", "max")，先提供舊內容並在背景更新。\n\n每次都不同的內容要放在 Suspense 中，頁面的固定部分便能先送出。函式的參數會成為快取鍵，因此與使用者有關的資料必須把使用者 id 當參數傳入，而且 "use cache" 內部不能直接讀取 cookies，避免把某人的資料提供給其他人。',
    code: c`// 檔案：next.config.mjs
export default { cacheComponents: true };
// 檔案：lib/courses.js
import { cacheLife, cacheTag } from 'next/cache';

// 模擬資料庫，並記錄真正讀取的次數
export const db = globalThis.demoDb ??= { titles: ['React'], reads: 0 };

export async function getCourses() {
  'use cache';
  cacheLife('hours');
  cacheTag('courses');
  db.reads += 1;
  return { titles: [...db.titles], reads: db.reads };
}
// 檔案：app/actions.js
'use server';
import { updateTag } from 'next/cache';
import { db } from '../lib/courses';

export async function addCourse() {
  db.titles.push('Next.js');
  updateTag('courses');                    // 使用者立刻看到新內容
}
// 檔案：app/page.jsx
import { Suspense } from 'react';
import { connection } from 'next/server';
import { getCourses } from '../lib/courses';
import { addCourse } from './actions';

async function CourseList() {
  await connection();                      // 等到有請求時才執行
  const { titles, reads } = await getCourses();
  return <p>{titles.join('、')}（資料庫讀取 {reads} 次）</p>;
}

export default function Page() {
  return (
    <>
      <h1>課程</h1>
      <Suspense fallback={<p>讀取中…</p>}><CourseList /></Suspense>
      <form action={addCourse}><button>新增課程</button></form>
    </>
  );
}`,
    out: '▶ 開啟 /\n課程\nReact（資料庫讀取 1 次）\n新增課程\n▶ 開啟 /?again=1\n課程\nReact（資料庫讀取 1 次）\n新增課程\n▶ 按「新增課程」\n課程\nReact、Next.js（資料庫讀取 2 次）\n新增課程',
    walk: ['第二次開啟頁面時沒有讀取資料庫，仍是 1 次。', '新增後標籤失效，因此重新讀取一次，並顯示新課程。', '標題可以預先產生，只有 CourseList 等待資料。', 'db 只是示範；正式環境的多個伺服器不共用記憶體，必須使用資料庫。'],
    traps: [['新增資料後，列表仍顯示舊內容', '沒有讓標籤失效，或標籤名稱不同。把名稱集中成常數，並在修改成功後呼叫 updateTag。'], ['在 "use cache" 函式中讀取 cookies() 而發生錯誤', '在外層讀取後，把需要的值當成參數傳入，它也會成為快取鍵的一部分。']],
    task: ['完成 getLessons(courseId)：標示 "use cache"，有效期間為 hours，標籤為 lessons 加上連字號與 courseId，並回傳 db.lessons.findMany 的結果。', c`import { cacheLife, cacheTag } from 'next/cache';

export async function getLessons(courseId) {
  'use cache';
  cacheLife('hours');
  cacheTag(´lessons-§{courseId}´);
  return db.lessons.findMany({ courseId });
}`, ["'use cache'", "cacheLife('hours')", 'cacheTag(`lessons-${courseId}`)', 'findMany({ courseId })'], '以課程區分標籤，修改一門課時不必讓全部失效。'],
    quiz: ['使用者在 Server Action 儲存後，希望立刻看到新內容，應使用什麼？', ["updateTag('courses')", "cacheLife('max')", 'localStorage.clear()', "revalidateTag('courses', 'max')"], 0, 'updateTag 讓下一次讀取等待新資料；revalidateTag 搭配 max 會先提供舊內容，再於背景更新。'],
    test: { cases: ['儲存成功後，應使正確的標籤失效。', '驗證失敗時，不能讓快取失效。', '資料庫失敗時也不能失效，錯誤要向外傳遞。'], code: u`import { updateTag } from 'next/cache';
vi.mock('next/cache', () => ({ updateTag: vi.fn() }));

async function renameCourse(db, id, title) {
  if (!title.trim()) return { error: '請輸入名稱' };
  await db.rename(id, title.trim());
  updateTag('courses');
  updateTag(´course-§{id}´);
  return { ok: true };
}
beforeEach(() => vi.clearAllMocks());

test('成功後讓標籤失效', async () => {
  const db = { rename: vi.fn(async () => {}) };
  expect(await renameCourse(db, 7, ' React ')).toEqual({ ok: true });
  expect(db.rename).toHaveBeenCalledWith(7, 'React');
  expect(updateTag.mock.calls).toEqual([['courses'], ['course-7']]);
});

test('驗證失敗', async () => {
  const db = { rename: vi.fn() };
  expect(await renameCourse(db, 7, '  ')).toEqual({ error: '請輸入名稱' });
  expect(updateTag).not.toHaveBeenCalled();
});

test('資料庫失敗', async () => {
  const db = { rename: async () => { throw new Error('連線中斷'); } };
  await expect(renameCourse(db, 7, 'React')).rejects.toThrow('連線中斷');
  expect(updateTag).not.toHaveBeenCalled();
});`, debug: '開發模式的快取行為與正式版不同，請以 next build 後的 next start 確認；設定 NEXT_PRIVATE_DEBUG_CACHE=1 可以顯示快取紀錄。\n\n建置時提示在 Suspense 之外存取資料，表示有內容既沒有快取也沒有替代畫面；依情況加上 "use cache" 或 Suspense。', quiz: ['快取某位使用者的個人資料時，最重要的是什麼？', ['使用最長的有效時間', '讓使用者 id 成為快取鍵的一部分', '不要加上標籤', '存放在全域變數'], 1, '少了使用者 id，不同人可能共用同一份結果，造成個資外洩。'] }
  },
  'server-actions': {
    why: 'Server Action 是在伺服器執行、可由表單直接呼叫的函式，以 "use server" 標示。不必另外建立 API 與撰寫 fetch，而且在 JavaScript 尚未載入時，表單仍能送出。\n\n最需要注意的是：每個匯出的 action 都是公開的網路端點。任何人都能以任意參數呼叫，即使畫面上沒有顯示按鈕。因此每個 action 都要依序完成四件事：確認身分、驗證輸入、確認有權操作這筆資料，最後才寫入。隱藏欄位中的 userId 也能被竄改，身分一定要從伺服器端的 session 取得。\n\n預期的錯誤（例如名稱太短）以回傳值表達，由 useActionState 顯示；非預期的錯誤則拋出，交給 error.jsx。寫入成功後使快取失效，再視需要 redirect。redirect 以拋出例外實作，不要放在 try 區塊內，否則會被 catch 攔截。',
    code: c`// 檔案：lib/notes.js
export const notes = globalThis.demoNotes ??= [];
// 檔案：app/actions.js
'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { notes } from '../lib/notes';

const noteSchema = z.object({
  title: z.string().trim().min(2, '標題至少 2 個字').max(20, '標題最多 20 個字')
});
const getCurrentUser = async () => ({ id: 'u1' });      // 實際專案由 session 取得

export async function createNote(previousState, formData) {
  const user = await getCurrentUser();
  if (!user) return { error: '請先登入' };

  const result = noteSchema.safeParse({ title: formData.get('title') });
  if (!result.success) return { error: result.error.issues[0].message, title: formData.get('title') };

  notes.push({ id: notes.length + 1, title: result.data.title, ownerId: user.id });
  revalidatePath('/');
  return { message: ´已新增「§{result.data.title}」´ };
}
// 檔案：app/NoteForm.jsx
'use client';
import { useActionState } from 'react';
import { createNote } from './actions';

export function NoteForm() {
  const [state, action, pending] = useActionState(createNote, {});
  return (
    <form action={action}>
      <label>標題 <input name="title" defaultValue={state.title} /></label>
      <button disabled={pending}>新增</button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}
// 檔案：app/page.jsx
import { notes } from '../lib/notes';
import { NoteForm } from './NoteForm';

export const dynamic = 'force-dynamic';
export default function Page() {
  return <><NoteForm /><p>共 {notes.length} 則：{notes.map(n => n.title).join('、') || '尚無筆記'}</p></>;
}`,
    out: '▶ 開啟 /\n標題 新增\n共 0 則：尚無筆記\n▶ 在「標題」輸入「A」\n標題 新增\n共 0 則：尚無筆記\n▶ 按「新增」\n標題 新增\n標題至少 2 個字\n共 0 則：尚無筆記\n▶ 在「標題」輸入「 複習 Hook 」\n標題 新增\n標題至少 2 個字\n共 0 則：尚無筆記\n▶ 按「新增」\n標題 新增\n已新增「複習 Hook」\n共 1 則：複習 Hook',
    walk: ['驗證在伺服器進行，直接呼叫 action 也無法略過。', 'ownerId 來自伺服器取得的使用者，不接受表單傳入的值。', '驗證後使用 result.data，它已經去除前後空白。', 'revalidatePath 讓頁面重新取得資料，因此筆數立即更新。'],
    traps: [['信任 formData.get("userId") 來決定操作對象', '隱藏欄位可以被修改。身分由 session 取得，並查詢資料是否屬於該使用者。'], ['redirect 沒有作用，反而顯示儲存失敗', 'redirect 會拋出特殊例外，被 catch 攔截。移到 try/catch 之後。']],
    task: ['完成 deleteNote(id)：以 getCurrentUser() 確認登入；db.notes.delete 的條件必須同時包含 id 與 ownerId，完成後呼叫 revalidatePath("/notes")。', c`'use server';
import { revalidatePath } from 'next/cache';

export async function deleteNote(id) {
  const user = await getCurrentUser();
  if (!user) throw new Error('請先登入');
  await db.notes.delete({ id, ownerId: user.id });
  revalidatePath('/notes');
}`, ["'use server'", 'await getCurrentUser()', 'ownerId: user.id', "revalidatePath('/notes')"], '刪除條件同時比對擁有者，便無法刪除別人的資料。'],
    quiz: ['刪除按鈕只對管理員顯示，Server Action 還需要檢查權限嗎？', ['不需要，畫面已經隱藏', '只有開發時需要', '需要，任何人都能直接呼叫這個端點', '只要停用按鈕即可'], 2, '畫面只影響顯示；伺服器端的檢查才是真正的保護。'],
    test: { cases: ['有效輸入應以目前使用者的身分儲存。', '長度剛好 2 與 20 個字應通過，1 與 21 個字應拒絕。', '未登入，或表單帶有他人的 userId 時，都不能冒用身分。'], code: u`import { z } from 'zod';

const schema = z.object({ title: z.string().trim().min(2).max(20) });
const makeCreate = ({ getUser, save }) => async (previous, formData) => {
  const user = await getUser();
  if (!user) return { error: '請先登入' };
  const result = schema.safeParse({ title: formData.get('title') });
  if (!result.success) return { error: '標題長度不正確' };
  await save({ title: result.data.title, ownerId: user.id });
  return { ok: true };
};
const form = values => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };

test('以目前使用者儲存', async () => {
  const save = vi.fn();
  const create = makeCreate({ getUser: async () => ({ id: 'u1' }), save });
  expect(await create({}, form({ title: ' React ', userId: 'u2' }))).toEqual({ ok: true });
  expect(save).toHaveBeenCalledWith({ title: 'React', ownerId: 'u1' });
});

test('長度邊界', () => {
  const valid = n => schema.safeParse({ title: 'x'.repeat(n) }).success;
  expect([1, 2, 20, 21].map(valid)).toEqual([false, true, true, false]);
});

test('未登入', async () => {
  const save = vi.fn();
  const create = makeCreate({ getUser: async () => null, save });
  expect(await create({}, form({ title: 'React' }))).toEqual({ error: '請先登入' });
  expect(save).not.toHaveBeenCalled();
});`, debug: '送出後沒有反應時，查看終端機中的伺服器錯誤；正式環境只會在瀏覽器顯示代碼（digest），詳細內容在伺服器紀錄。\n\nformData.get 得到 null，表示欄位缺少 name 屬性；id 不會被送出。', quiz: ['測試為什麼要在表單中故意放入別人的 userId？', ['讓資料更完整', '檢查中文編碼', '測試網路速度', '證明伺服器不會相信用戶端提供的身分'], 3, '攻擊者能任意修改請求內容，測試應該模擬這種情況。'] }
  },
  'route-handlers': {
    why: 'Route Handler 讓 Next.js 提供一般的 HTTP API：在 app/api/courses/route.js 匯出 GET、POST 等函式，接收標準的 Request，回傳 Response。適合手機 App、第三方 Webhook 或外部系統使用。若資料只供自己的頁面使用，伺服器元件直接呼叫函式、表單使用 Server Action 會更簡單，不需要多繞一次網路。\n\n好的 API 有一致的回應格式與正確的狀態碼：新增成功 201、輸入錯誤 400、尚未登入 401、沒有權限 403、找不到 404。錯誤訊息要能幫助使用者修正，但不能包含 SQL 或堆疊內容。\n\n接收 Webhook 時，任何人都能送出假的請求，因此要以原始內容計算 HMAC 簽章，並用固定時間的方式比較。對方逾時會重送相同事件，所以要記錄事件 id，避免重複處理。GET 不應修改資料，因為瀏覽器與搜尋引擎可能自動呼叫。',
    code: c`// 檔案：lib/store.js
export const courses = globalThis.demoCourses ??= [{ id: 1, title: 'React' }];
// 檔案：app/api/courses/route.js
import { z } from 'zod';
import { courses } from '../../../lib/store';

const inputSchema = z.object({ title: z.string().trim().min(2).max(50) });
const problem = (status, message) => Response.json({ error: message }, { status });

export async function GET(request) {
  const query = new URL(request.url).searchParams.get('q')?.toLowerCase() ?? '';
  return Response.json({ data: courses.filter(c => c.title.toLowerCase().includes(query)) });
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return problem(400, 'JSON 格式錯誤'); }
  const input = inputSchema.safeParse(body);
  if (!input.success) return problem(400, '標題需為 2 到 50 個字');
  const course = { id: courses.length + 1, title: input.data.title };
  courses.push(course);
  return Response.json({ data: course }, { status: 201 });
}
// 檔案：app/api/courses/[id]/route.js
import { courses } from '../../../../lib/store';

export async function GET(request, { params }) {
  const { id } = await params;
  const course = courses.find(c => c.id === Number(id));
  return course
    ? Response.json({ data: course })
    : Response.json({ error: '找不到課程' }, { status: 404 });
}
// 檔案：app/page.jsx（從瀏覽器呼叫，方便觀察回應）
'use client';
import { useState } from 'react';

export default function Page() {
  const [result, setResult] = useState('尚未呼叫');
  async function post(body) {
    const response = await fetch('/api/courses', { method: 'POST', body });
    setResult(´§{response.status} §{await response.text()}´);
  }
  return <><button onClick={() => post('{"title":"Next.js"}')}>新增</button>
    <button onClick={() => post('{錯誤')}>格式錯誤</button><p>{result}</p></>;
}`,
    out: '▶ 開啟 /api/courses\n{"data":[{"id":1,"title":"React"}]}\n▶ 開啟 /\n新增 格式錯誤\n尚未呼叫\n▶ 按「新增」\n新增 格式錯誤\n201 {"data":{"id":2,"title":"Next.js"}}\n▶ 按「格式錯誤」\n新增 格式錯誤\n400 {"error":"JSON 格式錯誤"}\n▶ 開啟 /api/courses?q=next\n{"data":[{"id":2,"title":"Next.js"}]}\n▶ 開啟 /api/courses/99\n{"error":"找不到課程"}',
    walk: ['GET 依網址的 q 篩選，沒有提供時回傳全部。', 'request.json() 遇到錯誤格式會拋出例外，因此轉換成 400。', '新增成功使用 201，並回傳建立的資料。', '[id] 的 params 與頁面相同，必須先 await。'],
    traps: [['同一個資料夾同時有 page.jsx 與 route.js，建置失敗', '同一個網址只能擇一。API 通常放在 app/api 底下。'], ['Webhook 簽章一直不相符', '先執行 request.json() 再重新轉成字串，內容已經不同。使用 await request.text() 取得原始內容計算。']],
    task: ['完成 POST：以 request.json() 取得內容；title 不是字串或去除空白後為空時回傳 400，否則回傳 201 與 { title }。', c`export async function POST(request) {
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (!title) return Response.json({ error: '請提供 title' }, { status: 400 });
  return Response.json({ title }, { status: 201 });
}`, ['export async function POST(request)', 'request.json()', 'status: 400', 'status: 201'], '先確認型別再呼叫 trim，避免非字串造成 500。'],
    quiz: ['頁面自己需要的資料，在伺服器元件中最適合怎麼取得？', ['fetch 自己的 /api', '直接呼叫取得資料的函式', '使用 Webhook', '以 useEffect 載入'], 1, '伺服器元件本來就在伺服器，直接呼叫可以省去一次網路往返。'],
    test: { cases: ['有效請求應回傳 201 與建立的資料。', '簽章只要有一個字元不同就必須拒絕。', '重複送來的相同事件只能處理一次。'], code: u`import { createHmac, timingSafeEqual } from 'node:crypto';

const sign = body => createHmac('sha256', 'secret').update(body).digest('hex');
function makeWebhook(handle) {
  const seen = new Set();                  // 正式環境改存資料庫，並設定唯一限制
  return async function POST(request) {
    const body = await request.text();
    const actual = Buffer.from(request.headers.get('x-signature') ?? '');
    const expected = Buffer.from(sign(body));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return new Response(null, { status: 401 });
    const event = JSON.parse(body);
    if (!seen.has(event.id)) { seen.add(event.id); await handle(event); }
    return Response.json({ received: true });
  };
}
const send = (handler, signature, body = '{"id":"e1"}') =>
  handler(new Request('http://test/hook', { method: 'POST', body, headers: { 'x-signature': signature ?? sign(body) } }));

test('處理有效事件', async () => {
  const handle = vi.fn();
  const response = await send(makeWebhook(handle));
  expect(response.status).toBe(200);
  expect(handle).toHaveBeenCalledWith({ id: 'e1' });
});

test('拒絕錯誤的簽章', async () => {
  const handle = vi.fn();
  const wrong = sign('{"id":"e1"}').replace(/.$/, last => (last === '0' ? '1' : '0'));
  expect((await send(makeWebhook(handle), wrong)).status).toBe(401);
  expect((await send(makeWebhook(handle), '')).status).toBe(401);
  expect(handle).not.toHaveBeenCalled();
});

test('重複事件只處理一次', async () => {
  const handle = vi.fn();
  const handler = makeWebhook(handle);
  await send(handler);
  expect((await send(handler)).status).toBe(200);
  expect(handle).toHaveBeenCalledTimes(1);
});`, debug: 'Route Handler 就是一般函式，可以在測試中直接建立 Request 呼叫，不必啟動伺服器。\n\n以 curl -i 檢查時，先看狀態碼與 content-type；收到 HTML 通常代表網址錯誤或被導向登入頁。', quiz: ['對方重送相同的 Webhook 時，應該回傳什麼？', ['500，讓對方繼續重試', '404', '200，但不重複處理', '不回應'], 2, '回傳成功讓對方停止重送；以事件 id 去除重複，避免重複扣款或寄信。'] }
  },
  'next-auth': {
    why: '身分驗證確認「你是誰」，授權決定「你能做什麼」。登入成功後，伺服器建立 session，並把識別資料放在 cookie。cookie 應設定 httpOnly（JavaScript 讀不到）、secure（只經由 HTTPS 傳送）、sameSite（降低跨站請求風險）與有效期限。\n\n正式專案建議使用成熟方案，例如 Auth.js、Better Auth 或代管的身分服務，不要自行設計密碼機制。不過仍需理解原理：下面的範例以 HMAC 簽章，讓使用者無法竄改 cookie 內容。密碼必須以 Argon2 或 bcrypt 等慢速雜湊保存。\n\n授權檢查要放在最靠近資料的地方，也就是讀取或修改資料的函式中，稱為資料存取層。proxy.js（舊稱 middleware）只適合快速導向登入頁，不能當成唯一防線；layout 在頁面切換時不會重新執行，也不適合檢查權限。使用者能看到自己的訂單，不代表能看到別人的，因此查詢條件必須包含擁有者。',
    code: c`// 檔案：lib/session.js
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const sign = value => createHmac('sha256', process.env.SESSION_SECRET).update(value).digest('base64url');

export async function createSession(user) {
  const body = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + 3600_000 })).toString('base64url');
  (await cookies()).set('session', ´§{body}.§{sign(body)}´, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600, secure: process¤.env.NODE_ENV === 'production'
  });
}
export async function getUser() {
  const [body = '', signature = ''] = ((await cookies()).get('session')?.value ?? '').split('.');
  const actual = Buffer.from(signature);
  const expected = Buffer.from(sign(body));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const user = JSON.parse(Buffer.from(body, 'base64url').toString());
  return user.exp > Date.now() ? user : null;
}
// 檔案：lib/reports.js（資料存取層：每次讀取都檢查權限）
import 'server-only';
import { getUser } from './session';

export async function getReport() {
  const user = await getUser();
  if (!user) return { denied: '請先登入' };
  if (user.role !== 'admin') return { denied: '權限不足' };
  return { total: 42 };
}
// 檔案：app/actions.js
'use server';
import { redirect } from 'next/navigation';
import { createSession } from '../lib/session';

export async function login(formData) {     // 示範帳號；實際專案要驗證密碼
  const accounts = { teacher: 'admin', student: 'member' };
  const name = String(formData.get('name'));
  if (Object.hasOwn(accounts, name)) await createSession({ name, role: accounts[name] });
  redirect('/report');
}
// 檔案：app/page.jsx
import { login } from './actions';
export default function Page() {
  return <form action={login}><button name="name" value="student">學生登入</button><button name="name" value="teacher">老師登入</button></form>;
}
// 檔案：app/report/page.jsx
import { getReport } from '../../lib/reports';
export default async function ReportPage() {
  const report = await getReport();
  return <p>{report.denied ?? ´共 §{report.total} 人完成´}</p>;
}`,
    out: '▶ 開啟 /report\n請先登入\n▶ 開啟 /\n學生登入 老師登入\n▶ 按「學生登入」\n權限不足\n▶ 開啟 /\n學生登入 老師登入\n▶ 按「老師登入」\n共 42 人完成',
    walk: ['cookie 內容可以被看見，但沒有 SESSION_SECRET 就無法產生正確的簽章。', '以 timingSafeEqual 比較，避免由回應時間猜測簽章。', '權限檢查在 getReport 中，任何頁面使用它都受到保護。', '學生已登入但角色不符，因此是「權限不足」，不是「請先登入」。'],
    traps: [['只在 proxy.js 檢查登入，Server Action 仍可被直接呼叫', 'proxy 只負責導向。每個讀取與修改資料的函式都要重新檢查。'], ['網址 /orders/12 改成 /orders/13，就看到別人的訂單', '只檢查登入，沒有檢查擁有者。查詢條件加入 userId，找不到時回傳 404。']],
    task: ['完成 requireRole(user, role)：沒有使用者時拋出「請先登入」，角色不符時拋出「權限不足」，通過時回傳 user。', c`export function requireRole(user, role) {
  if (!user) throw new Error('請先登入');
  if (user.role !== role) throw new Error('權限不足');
  return user;
}`, ['!user', '請先登入', 'user.role !== role', '權限不足', 'return user'], '先確認身分，再確認權限。'],
    quiz: ['session cookie 為什麼要設定 httpOnly？', ['讓 cookie 不會過期', '讓網頁中的 JavaScript 無法讀取', '讓 cookie 變小', '只能在 HTTP 使用'], 1, '即使頁面出現 XSS 漏洞，攻擊程式也不能直接取走 session。'],
    test: { cases: ['正確簽章的資料應能讀出使用者。', '剛好到期時必須失效。', '竄改內容後，必須拒絕。'], code: u`import { createHmac } from 'node:crypto';

const sign = body => createHmac('sha256', 'test-secret').update(body).digest('base64url');
const encode = user => { const b = Buffer.from(JSON.stringify(user)).toString('base64url'); return b + '.' + sign(b); };
function decode(token, now) {
  const [body = '', signature] = (token ?? '').split('.');
  if (signature !== sign(body)) return null;
  const user = JSON.parse(Buffer.from(body, 'base64url').toString());
  return user.exp > now ? user : null;
}
const token = encode({ id: 'u1', role: 'member', exp: 1000 });

test('讀出使用者', () => {
  expect(decode(token, 999)).toMatchObject({ id: 'u1', role: 'member' });
});

test('到期時間的邊界', () => {
  expect(decode(token, 1000)).toBeNull();
  expect(decode(undefined, 0)).toBeNull();
});

test('竄改角色', () => {
  const [, signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ id: 'u1', role: 'admin', exp: 9999 })).toString('base64url');
  expect(decode(forged + '.' + signature, 0)).toBeNull();
});`, debug: '登入後仍顯示未登入，先在開發者工具的 Application 面板確認 cookie 是否存在；在非 HTTPS 的網址設定 secure，瀏覽器不會保存。\n\n權限問題應以「未登入、一般使用者、其他使用者、管理員」四種身分各測一次。', quiz: ['權限檢查最可靠的位置是哪裡？', ['導覽列是否顯示連結', '用戶端的 useEffect', '只在最外層 layout', '讀取與修改資料的伺服器函式'], 3, '所有路徑最後都會經過這裡，不會因為新增頁面或 API 而遺漏。'] }
  },
  'next-database': {
    why: '伺服器元件與 Server Action 可以直接使用資料庫，但有三件事要先處理。第一是注入攻擊：輸入值必須以參數傳入，不能拼接到 SQL。第二是連線數：無伺服器環境可能同時啟動許多執行個體，要使用連線池，開發時則把連線保存在 globalThis，避免重新載入時不斷新增。\n\n第三是交易。報名課程需要「減少名額」與「建立報名紀錄」兩個步驟，若只完成一個，資料就會不一致。交易保證全部成功或全部還原。只有一個名額卻兩人同時報名時，先查詢再更新會產生競態；應該把條件寫進同一個 UPDATE，並檢查影響的列數。\n\nPrisma、Drizzle 等 ORM 提供型別與 migration，讓查詢較不易出錯，但仍要了解產生的 SQL。常見問題是 N+1：查詢 100 門課程後，又逐一查詢老師，共執行 101 次；應以 join 或 include 一次取得。資料庫本身的唯一限制與外鍵則是最後防線。',
    code: c`// 檔名 enroll.mjs，以 Node.js 內建的 SQLite 執行：node enroll.mjs
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(':memory:');
db.exec(´
  CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL, seats INTEGER NOT NULL CHECK (seats >= 0));
  CREATE TABLE enrollments (course_id INTEGER REFERENCES courses(id), user_id TEXT, UNIQUE (course_id, user_id));
  INSERT INTO courses VALUES (1, 'React', 2), (2, 'Next.js', 5);
´);

function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}

function enroll(courseId, userId) {
  return transaction(() => {
    // 檢查與更新是同一個敘述，不會有兩人同時搶到最後一個名額
    const { changes } = db.prepare('UPDATE courses SET seats = seats - 1 WHERE id = ? AND seats > 0').run(courseId);
    if (changes === 0) throw new Error('名額已滿');
    db.prepare('INSERT INTO enrollments VALUES (?, ?)').run(courseId, userId);
  });
}
const attempt = (...args) => { try { enroll(...args); return '成功'; } catch (e) { return e.message.includes('UNIQUE') ? '重複報名' : e.message; } };
const seats = () => db.prepare('SELECT seats FROM courses WHERE id = 1').get().seats;

console.log('u1', attempt(1, 'u1'), '剩餘', seats());
console.log('u1', attempt(1, 'u1'), '剩餘', seats());   // 名額已還原
console.log('u2', attempt(1, 'u2'), '剩餘', seats());
console.log('u3', attempt(1, 'u3'), '剩餘', seats());

// 惡意內容只被當成文字
const input = "x' OR '1'='1";
console.log('查詢結果', db.prepare('SELECT * FROM courses WHERE title = ?').all(input).length);

// 一次取得人數，避免逐門課查詢
const rows = db.prepare(´
  SELECT c.title, COUNT(e.user_id) AS total FROM courses c
  LEFT JOIN enrollments e ON e.course_id = c.id GROUP BY c.id ORDER BY c.id
´).all();
console.log(rows.map(r => ´§{r.title} §{r.total} 人´).join('、'));`,
    out: 'u1 成功 剩餘 1\nu1 重複報名 剩餘 1\nu2 成功 剩餘 0\nu3 名額已滿 剩餘 0\n查詢結果 0\nReact 2 人、Next.js 0 人',
    walk: ['u1 第二次報名時，名額已先減少，但因唯一限制失敗而還原，仍是 1。', 'seats > 0 寫在 UPDATE 條件中，由 changes 判斷是否成功。', '問號是參數，輸入內容不會變成 SQL 語法。', 'LEFT JOIN 讓沒有人報名的課程也會出現，人數為 0。'],
    traps: [['先查詢 seats > 0，再執行更新，結果超賣', '兩個請求可能同時通過檢查。把條件放進 UPDATE，或鎖定該列。'], ['在交易中呼叫外部付款 API', '交易會長時間占用連線與鎖定。先完成資料庫交易，再以待處理紀錄（outbox）執行外部工作。']],
    task: ['完成 findCourse(db, id)：以參數化查詢取得 courses 中指定 id 的 id 與 title，沒有資料時回傳 null。', c`export function findCourse(db, id) {
  const row = db.prepare('SELECT id, title FROM courses WHERE id = ?').get(id);
  return row ?? null;
}`, ['db.prepare(', 'WHERE id = ?', '.get(id)', '?? null'], '以問號作為參數位置，不要把 id 拼進字串。'],
    quiz: ['多人同時搶最後一個名額，哪一種做法比較可靠？', ['先查詢名額，再另外更新', '在畫面上停用按鈕', '以 WHERE seats > 0 更新，並檢查影響列數', '重複查詢三次'], 2, '檢查與修改由資料庫一次完成，中間不會被其他請求插入。'],
    test: { cases: ['報名成功時，名額與紀錄都要更新。', '最後一個名額只能成功一次。', '第二步失敗時，第一步必須還原。'], code: u`import { createRequire } from 'node:module';

const { DatabaseSync } = createRequire(import¤.meta.url)('node:sqlite');
function setup(seats) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE courses (id INTEGER PRIMARY KEY, seats INTEGER); CREATE TABLE enrollments (course_id, user_id, UNIQUE (course_id, user_id))');
  db.prepare('INSERT INTO courses VALUES (1, ?)').run(seats);
  const state = () => [db.prepare('SELECT seats FROM courses').get().seats, db.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n];
  return { db, state };
}
function enroll(db, userId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('UPDATE courses SET seats = seats - 1 WHERE id = 1 AND seats > 0').run().changes === 0) throw new Error('名額已滿');
    db.prepare('INSERT INTO enrollments VALUES (1, ?)').run(userId);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

test('兩個步驟都完成', () => {
  const { db, state } = setup(2);
  enroll(db, 'u1');
  expect(state()).toEqual([1, 1]);
});

test('最後一個名額', () => {
  const { db, state } = setup(1);
  enroll(db, 'u1');
  expect(() => enroll(db, 'u2')).toThrow('名額已滿');
  expect(state()).toEqual([0, 1]);
});

test('失敗時還原', () => {
  const { db, state } = setup(5);
  enroll(db, 'u1');
  expect(() => enroll(db, 'u1')).toThrow('UNIQUE');
  expect(state()).toEqual([4, 1]);
});`, debug: '開啟 ORM 的查詢紀錄，觀察一次請求執行了幾個 SQL；數量隨資料筆數增加，就是 N+1 問題。\n\n出現 too many connections 時，檢查是否每次請求都建立新的連線，以及交易是否在錯誤時沒有釋放。', quiz: ['已有交易與程式檢查，為什麼還要設定 UNIQUE？', ['加快畫面渲染', '讓資料自動翻譯', '資料庫會自動新增欄位', '作為最後防線，避免並行或其他程式寫入重複資料'], 3, '不論資料來自哪個程式，資料庫限制都會生效。'] }
  },
  'streaming-suspense': {
    why: '頁面需要三份資料，其中一份很慢；若全部等待才回應，使用者會長時間看到空白。Streaming 讓伺服器先送出已完成的 HTML，較慢的區塊稍後再補上，中間顯示 Suspense 的替代內容。\n\n做法是把資料讀取移到真正需要它的元件內，再以 Suspense 分別包住。在頁面最上層 await 所有資料，會使整頁一起等待。彼此無關的資料要同時開始：放在不同的 Suspense 中，或以 Promise.all 讀取；依序 await 會把時間相加，稱為瀑布式請求。\n\nloading.jsx 是套用在整個路由的 Suspense，適合當作基本保底；更細的邊界能先顯示重要內容。替代內容的高度應接近實際內容，避免版面跳動。串流開始後，HTTP 狀態碼已經送出，無法再改成 404，因此資料是否存在應在 Suspense 之外先確認。每個區塊再搭配錯誤邊界，單一服務失敗就不會影響整頁。',
    code: c`// 檔案：lib/slow.js
const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
export async function getSummary() { await wait(500); return '完成 12 課'; }
export async function getRanking() { await wait(1500); return ['小美', '小明']; }
// 檔案：app/page.jsx
import { Suspense } from 'react';
import { connection } from 'next/server';
import { getRanking, getSummary } from '../lib/slow';

async function Summary() {
  await connection();                      // 每次請求才執行，不在建置時產生
  return <p>{await getSummary()}</p>;
}
async function Ranking() {
  await connection();
  const names = await getRanking();
  return <ol>{names.map(name => <li key={name}>{name}</li>)}</ol>;
}

export default function DashboardPage() {
  return (
    <>
      <h1>學習報表</h1>
      <Suspense fallback={<p>摘要載入中…</p>}><Summary /></Suspense>
      <Suspense fallback={<p>排名載入中…</p>}><Ranking /></Suspense>
    </>
  );
}`,
    out: '▶ 開啟 /\n學習報表\n摘要載入中…\n排名載入中…\n▶ 等待 0.9 秒\n學習報表\n完成 12 課\n排名載入中…\n▶ 等待 1.2 秒\n學習報表\n完成 12 課\n小美\n小明',
    walk: ['標題不需要等待任何資料，因此最先出現。', '摘要約 0.5 秒完成，不受 1.5 秒的排名影響。', '兩個元件同時開始，總時間約等於最慢的 1.5 秒，而不是相加。', '清單的編號由瀏覽器產生。'],
    traps: [['已經加上 Suspense，畫面仍然整頁一起等待', '資料在頁面最上層就 await。移到 Suspense 內的子元件。'], ['本機能逐步顯示，上線後卻一次出現', '中間的反向代理緩衝了回應。關閉該路徑的緩衝，或確認平台支援串流。']],
    task: ['完成 ReportPage：先顯示 <h1>報表</h1>，再以 Suspense 包住 <Chart />，等待時顯示 <p>圖表載入中…</p>。', c`import { Suspense } from 'react';
import { Chart } from './Chart';

export default function ReportPage() {
  return (
    <>
      <h1>報表</h1>
      <Suspense fallback={<p>圖表載入中…</p>}>
        <Chart />
      </Suspense>
    </>
  );
}`, ['<h1>報表</h1>', '<Suspense fallback=', '<Chart />'], '資料由 Chart 自行讀取，頁面本身不需要 await。'],
    quiz: ['兩份互不相關的資料各需 1 秒，依序 await 會花多久？', ['約 0.5 秒', '約 1 秒', '約 2 秒', '不需要等待'], 2, '依序執行時間會相加；使用 Promise.all 或分開的 Suspense，約 1 秒即可。'],
    test: { cases: ['較快的內容應先顯示，不必等待較慢的內容。', '兩份資料應同時開始讀取。', '單一區塊失敗時，其他區塊仍要顯示。'], code: t`import { Component, Suspense, use } from 'react';
import { act } from '@testing-library/react';

const Part = ({ promise }) => <p>{use(promise)}</p>;
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p>無法顯示</p> : this.props.children; }
}
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('先顯示已完成的區塊', async () => {
  const fast = defer(); const slow = defer();
  await act(async () => { render(<>
    <Suspense fallback={<p>等待 A</p>}><Part promise={fast.promise} /></Suspense>
    <Suspense fallback={<p>等待 B</p>}><Part promise={slow.promise} /></Suspense></>); });
  await act(async () => fast.resolve('摘要'));
  expect(screen.getByText('摘要')).toBeTruthy();
  expect(screen.getByText('等待 B')).toBeTruthy();
});

test('同時開始讀取', async () => {
  const started = [];
  const load = name => { started.push(name); return new Promise(() => {}); };
  Promise.all([load('摘要'), load('排名')]);
  expect(started).toEqual(['摘要', '排名']);
});

test('單一區塊失敗', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const failed = Promise.reject(new Error('逾時'));
  failed.catch(() => {});
  await act(async () => { render(<><h1>報表</h1><Boundary><Suspense><Part promise={failed} /></Suspense></Boundary></>); });
  expect(screen.getByRole('heading')).toBeTruthy();
  expect(await screen.findByText('無法顯示')).toBeTruthy();
  vi.restoreAllMocks();
});`, debug: '以 curl -N 網址觀察回應是否分段出現；瀏覽器的 Network 面板可查看文件的 Waiting 與 Content Download 時間。\n\n替代畫面一閃而過也會干擾使用者；很快就能完成的內容，不必另外設置邊界。', quiz: ['為什麼應在 Suspense 之外先確認課程是否存在？', ['Suspense 不能查詢資料', '開始串流後，狀態碼已送出，無法再改成 404', '可以避免使用資料庫', '這樣不需要錯誤處理'], 1, '搜尋引擎與快取依狀態碼判斷；太晚才發現不存在，會變成內容是「找不到」的 200 回應。'] }
  },
  'metadata-images': {
    why: '分享連結時顯示的標題、說明與圖片，來自網頁 head 中的 metadata。Next.js 可以匯出 metadata 物件，或以 generateMetadata 依資料產生；在最外層 layout 設定 title.template 與 metadataBase，各頁面就只需要提供自己的部分。canonical 指出內容的正式網址，避免不同參數的網址被視為重複內容。\n\n圖片通常是頁面中最大的檔案。<Image> 會依螢幕提供適合的尺寸與現代格式，並延遲載入畫面外的圖片。width 與 height 用來預留空間，避免載入後把文字往下推；使用 fill 時，父層必須有固定比例。sizes 告訴瀏覽器圖片實際會顯示多寬，省略時可能下載過大的檔案。\n\n首屏最大的圖片應加上 preload（Next.js 16 起取代 priority），其餘維持延遲載入。外部圖片的網域必須在設定檔中列出，避免他人利用你的網站處理任意圖片。alt 要描述內容；純裝飾圖片則使用空字串。',
    code: c`// 檔案：next.config.mjs
export default { images: { remotePatterns: [new URL('https://images.example.com/courses/**')] } };
// 檔案：app/layout.jsx
export const metadata = {
  metadataBase: new URL('https://learn.example.com'),
  title: { default: '學習平台', template: '%s｜學習平台' },
  description: '從基礎到專案的程式課程'
};
export default function RootLayout({ children }) {
  return <html lang="zh-Hant"><body>{children}</body></html>;
}
// 檔案：app/page.jsx
export default function HomePage() { return <h1>首頁</h1>; }
// 檔案：app/courses/[slug]/page.jsx
import Image from 'next/image';
import { notFound } from 'next/navigation';

const courses = { react: { title: 'React 入門', summary: '學會元件與狀態', image: '/react.png' } };
const getCourse = async slug => (Object.hasOwn(courses, slug) ? courses[slug] : null);

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) return { title: '找不到課程' };
  return {
    title: course.title,
    description: course.summary,
    alternates: { canonical: ´/courses/§{slug}´ },
    openGraph: { images: [course.image] }
  };
}

export default async function CoursePage({ params }) {
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  return (
    <article>
      <h1>{course.title}</h1>
      <Image src={course.image} alt="元件樹示意圖" width={1200} height={630} preload
        sizes="(max-width: 768px) 100vw, 768px" style={{ width: '100%', height: 'auto' }} />
      <p>{course.summary}</p>
    </article>
  );
}`,
    out: '▶ 開啟 /\n首頁\n▶ 查看 head\ntitle：學習平台\ndescription：從基礎到專案的程式課程\n▶ 開啟 /courses/react?ref=mail\nReact 入門\n學會元件與狀態\n▶ 查看 head\ntitle：React 入門｜學習平台\ndescription：學會元件與狀態\ncanonical：https://learn.example.com/courses/react\nog:image：https://learn.example.com/react.png',
    walk: ['課程頁只提供標題，template 自動加上網站名稱。', 'canonical 與 og:image 使用 metadataBase 補成完整網址。', '網址帶有 ?ref=mail，canonical 仍指向不含參數的正式網址。', '首屏圖片使用 preload，sizes 說明寬螢幕最多顯示 768 像素。'],
    traps: [['圖片載入後，文字突然往下移動', '沒有預留空間。提供 width 與 height，或讓 fill 的父層具有固定 aspect-ratio。'], ['每一張圖片都加上 preload', '重要檔案反而互相競爭頻寬。只用在首屏最大的圖片。']],
    task: ['完成 generateMetadata：等待 params 取得 slug，以 getCourse(slug) 查詢，回傳 title、description（使用 summary）與 alternates.canonical。', c`export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = await getCourse(slug);
  return {
    title: course.title,
    description: course.summary,
    alternates: { canonical: ´/courses/§{slug}´ }
  };
}`, ['await params', 'await getCourse(slug)', 'title: course.title', 'description: course.summary', 'canonical:'], 'canonical 使用不含查詢參數的路徑。'],
    quiz: ['<Image> 的 sizes 主要有什麼作用？', ['設定圖片檔案的上限', '讓圖片變清晰', '決定圖片格式', '告訴瀏覽器圖片的實際顯示寬度，以選擇適合的檔案'], 3, '沒有提供時，瀏覽器可能以整個螢幕寬度為準，下載過大的圖片。'],
    test: { cases: ['應依課程產生標題與正式網址。', '不存在的課程也要有合理的標題，不能拋出錯誤。', '圖片必須具有替代文字與預留尺寸。'], code: t`import Image from 'next/image';

const courses = { react: { title: 'React', summary: '元件' } };
async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = Object.hasOwn(courses, slug) ? courses[slug] : null;
  if (!course) return { title: '找不到課程' };
  return { title: course.title, description: course.summary, alternates: { canonical: '/courses/' + slug } };
}
const meta = slug => generateMetadata({ params: Promise.resolve({ slug }) });

test('產生 metadata', async () => {
  expect(await meta('react')).toEqual({ title: 'React', description: '元件', alternates: { canonical: '/courses/react' } });
});

test('不存在的課程', async () => {
  expect(await meta('constructor')).toEqual({ title: '找不到課程' });
});

test('圖片的替代文字與尺寸', () => {
  render(<Image src="/a.png" alt="元件樹" width={1200} height={630} />);
  const image = screen.getByRole('img', { name: '元件樹' });
  expect([image.getAttribute('width'), image.getAttribute('height')]).toEqual(['1200', '630']);
  expect(image.getAttribute('loading')).toBe('lazy');
});`, debug: '分享預覽沒有更新時，社群平台可能保存了舊資料；使用平台的偵錯工具重新擷取，並確認圖片網址是完整且公開的。\n\n以 Lighthouse 查看 LCP 元素與 CLS；LCP 是圖片時，檢查是否延遲載入以及 sizes 是否正確。', quiz: ['純裝飾用的圖片，alt 應該怎麼寫？', ['省略 alt', 'alt=""', 'alt="圖片"', 'alt="裝飾圖片.png"'], 1, '空字串讓螢幕閱讀器略過；完全省略時，可能會讀出檔名。'] }
  },
  'gatsby-foundations': {
    why: 'Gatsby 是以 React 建立靜態網站的框架：建置時讀取所有資料並產生 HTML，部署到 CDN 後不需要伺服器運算，因此速度快、維運簡單，適合文件、部落格與形象網站。內容更新時，則需要重新建置。\n\nsrc/pages 底下的檔案會自動成為頁面。數量由資料決定的頁面，在 gatsby-node 的 createPages 中以範本建立，並透過 context 傳入每頁的參數。頁面切換使用 Gatsby 的 Link，它會在連結出現時預先取得資料；頁面的標題等資訊則匯出 Head 元件。\n\n目前 Gatsby 的新功能發展已趨緩，選擇前要確認所需外掛仍在維護。本課以 Gatsby 5 與 React 18 為準。維護既有網站時，理解「建置階段」與「瀏覽器階段」的差別最重要：元件會在 Node.js 中先執行一次，直接使用 window 會使建置失敗。',
    code: c`// 檔案：gatsby-config.mjs
export default { siteMetadata: { title: '課程文件', siteUrl: 'https://docs.example.com' } };
// 檔案：gatsby-node.mjs（建置時執行）
import path from 'node:path';

const lessons = [{ slug: 'jsx', title: 'JSX' }, { slug: 'hook', title: 'Hook' }];

export const createPages = async ({ actions }) => {
  lessons.forEach((lesson, index) => {
    actions.createPage({
      path: ´/lessons/§{lesson.slug}/´,
      component: path.resolve('src/templates/lesson.jsx'),
      context: { ...lesson, next: lessons[index + 1] ?? null }   // 傳給範本的資料
    });
  });
};
// 檔案：src/pages/index.jsx（網址 /）
import * as React from 'react';
import { Link } from 'gatsby';

export default function HomePage() {
  return <main><h1>課程文件</h1><Link to="/lessons/jsx/">開始閱讀</Link></main>;
}
export const Head = () => <title>首頁｜課程文件</title>;
// 檔案：src/pages/404.jsx
import * as React from 'react';
export default function NotFound() { return <h1>找不到頁面</h1>; }
// 檔案：src/templates/lesson.jsx
import * as React from 'react';
import { Link } from 'gatsby';

export default function LessonTemplate({ pageContext }) {
  const [width, setWidth] = React.useState(null);
  React.useEffect(() => setWidth(window.innerWidth), []);   // 只在瀏覽器執行
  return (
    <main>
      <h1>{pageContext.title}</h1>
      <p>視窗寬度 {width ?? '讀取中'}</p>
      {pageContext.next ? <Link to={´/lessons/§{pageContext.next.slug}/´}>下一課</Link> : <p>已是最後一課</p>}
    </main>
  );
}
export const Head = ({ pageContext }) => <title>{´§{pageContext.title}｜課程文件´}</title>;`,
    out: '▶ 開啟 /\n課程文件\n開始閱讀\n▶ 按「開始閱讀」\nJSX\n視窗寬度 1280\n下一課\n▶ 按「下一課」\nHook\n視窗寬度 1280\n已是最後一課\n▶ 查看 head\ntitle：Hook｜課程文件',
    walk: ['createPage 為每一課產生獨立的 HTML，網址由 path 決定。', 'context 的內容由 pageContext 取得，也能當成 GraphQL 查詢變數。', 'window 只在 useEffect 使用，建置時先顯示「讀取中」。', 'Head 匯出的內容會放進該頁的 head。'],
    traps: [['建置時出現 window is not defined', '元件在 Node.js 渲染時存取瀏覽器物件。移到 useEffect，或先檢查 typeof¤ window。'], ['站內使用 <a href>，每次都重新載入整頁', '改用 Gatsby 的 Link；外部網址才使用 <a>。']],
    task: ['在 createPages 中，為 posts 的每一筆呼叫 createPage：路徑為 /posts/ 加上 slug 與結尾斜線，範本為 src/templates/post.jsx，context 傳入 slug。', c`import path from 'node:path';

export const createPages = async ({ actions }) => {
  posts.forEach(post => {
    actions.createPage({
      path: ´/posts/§{post.slug}/´,
      component: path.resolve('src/templates/post.jsx'),
      context: { slug: post.slug }
    });
  });
};`, ['actions.createPage', 'path: `/posts/${post.slug}/`', "path.resolve('src/templates/post.jsx')", 'slug: post.slug'], '範本需要絕對路徑，因此使用 path.resolve。'],
    quiz: ['Gatsby 網站的內容修改後，通常需要做什麼才會出現在網站上？', ['使用者清除 cookie', '重新建置並部署', '重新啟動瀏覽器', '修改網域'], 1, 'HTML 在建置時產生；多數網站會由 CMS 的 Webhook 自動觸發建置。'],
    test: { cases: ['每筆資料都應建立正確路徑的頁面。', '最後一課沒有下一課。', '重複的 slug 會互相覆蓋，建置時應立即失敗。'], code: u`function buildPages(lessons, createPage) {
  const seen = new Set();
  lessons.forEach((lesson, index) => {
    if (seen.has(lesson.slug)) throw new Error('重複的 slug：' + lesson.slug);
    seen.add(lesson.slug);
    createPage({ path: ´/lessons/§{lesson.slug}/´, context: { slug: lesson.slug, next: lessons[index + 1]?.slug ?? null } });
  });
}
const run = slugs => { const createPage = vi.fn(); buildPages(slugs.map(slug => ({ slug })), createPage); return createPage.mock.calls.map(([page]) => page); };

test('建立每一課的頁面', () => {
  expect(run(['jsx', 'hook']).map(p => p.path)).toEqual(['/lessons/jsx/', '/lessons/hook/']);
});

test('下一課的邊界', () => {
  expect(run(['jsx', 'hook']).map(p => p.context.next)).toEqual(['hook', null]);
  expect(run([])).toEqual([]);
});

test('重複的 slug', () => {
  expect(() => run(['jsx', 'jsx'])).toThrow('重複的 slug：jsx');
});`, debug: '開發正常但建置失敗時，使用 gatsby build 後的 gatsby serve 重現；gatsby develop 預設不會在 Node.js 渲染所有頁面。\n\n出現不合理的舊資料時，先執行 gatsby clean 清除 .cache 與 public。', quiz: ['為什麼 Gatsby 的 createPages 只需要在建置時執行？', ['頁面是預先產生的靜態檔案', '瀏覽器不支援函式', 'React 要求如此', '資料庫會自動更新'], 0, '所有頁面在部署前就已完成，使用者造訪時直接取得檔案。'] }
  },
  'gatsby-data-graphql': {
    why: 'Gatsby 把各種來源的資料（Markdown、CMS、圖片）集中成一個資料層，再以 GraphQL 查詢。source 外掛負責讀取來源，transformer 外掛負責轉換格式，例如把 Markdown 變成可查詢的標題與 HTML。元件不必知道資料來自檔案還是 CMS。\n\n頁面與範本使用 page query：匯出一個 graphql 查詢，結果由 data 這個 prop 取得，並可以使用 pageContext 中的值當變數。一般元件則使用 useStaticQuery，但不能接受變數。這些查詢都在建置時執行，瀏覽器收到的是結果，不會真的送出 GraphQL 請求。\n\n資料欄位的型別預設由內容推論；當某個欄位在所有文件中都不存在，查詢就會失敗。以 createSchemaCustomization 明確定義型別，可以避免內容稍有變動就無法建置。開發時可在 http://localhost:8000/___graphql 試寫查詢。',
    code: c`// 檔案：gatsby-config.mjs
export default {
  plugins: [
    { resolve: 'gatsby-source-filesystem', options: { name: 'lessons', path: './content' } },
    'gatsby-transformer-remark'
  ]
};
// 檔案：gatsby-node.mjs
import path from 'node:path';

export const createSchemaCustomization = ({ actions }) => actions.createTypes(´
  type MarkdownRemark implements Node { frontmatter: Frontmatter }
  type Frontmatter { slug: String!, title: String!, level: String }
´);
export const createPages = async ({ graphql, actions, reporter }) => {
  const result = await graphql('{ allMarkdownRemark { nodes { frontmatter { slug } } } }');
  if (result.errors) reporter.panicOnBuild('查詢課程失敗', result.errors);
  for (const { frontmatter } of result.data.allMarkdownRemark.nodes) {
    actions.createPage({
      path: ´/lessons/§{frontmatter.slug}/´, component: path.resolve('src/templates/lesson.jsx'), context: { slug: frontmatter.slug }
    });
  }
};
// 檔案：src/pages/index.jsx
import * as React from 'react';
import { graphql, Link } from 'gatsby';

export default function HomePage({ data }) {
  const { totalCount, nodes } = data.allMarkdownRemark;
  return <main><h1>共 {totalCount} 課</h1><ul>{nodes.map(({ frontmatter: f }) => (
    <li key={f.slug}><Link to={´/lessons/§{f.slug}/´}>{f.title}</Link>（{f.level ?? '未分級'}）</li>
  ))}</ul></main>;
}
export const query = graphql´
  query { allMarkdownRemark(sort: { frontmatter: { title: ASC } }) { totalCount nodes { frontmatter { slug title level } } } }
´;
// 檔案：src/templates/lesson.jsx
import * as React from 'react';
import { graphql } from 'gatsby';

export default function LessonTemplate({ data }) {
  const { html, frontmatter } = data.markdownRemark;
  return <article><h1>{frontmatter.title}</h1><div dangerouslySetInnerHTML={{ __html: html }} /></article>;
}
export const query = graphql´
  query ($slug: String!) { markdownRemark(frontmatter: { slug: { eq: $slug } }) { html frontmatter { title } } }
´;
// 檔案：content/hook.md（這一行僅為標示，實際檔案由 --- 開始）
---
slug: hook
title: Hook
---
以 **use** 開頭的函式。
// 檔案：content/jsx.md（這一行僅為標示，實際檔案由 --- 開始）
---
slug: jsx
title: JSX
level: 初階
---
描述畫面的語法。`,
    out: '▶ 開啟 /\n共 2 課\nHook（未分級）\nJSX（初階）\n▶ 按「Hook」\nHook\n以 use 開頭的函式。',
    walk: ['filesystem 讀取 content 資料夾，remark 把 Markdown 轉成可查詢的節點。', 'slug 由 createPage 的 context 傳入，自動成為查詢變數 $slug。', 'level 在型別中定義為可省略，缺少時得到 null 而不是建置失敗。', 'html 由自己維護的 Markdown 產生；若內容來自外部使用者，必須先過濾。'],
    traps: [['刪除最後一篇有 level 的文章後，建置失敗', '型別由內容推論，欄位消失了。以 createSchemaCustomization 明確定義。'], ['在一般元件匯出 page query，卻收不到 data', '只有頁面與範本能使用 page query。一般元件改用 useStaticQuery，或由頁面傳入 props。']],
    task: ['完成 PostsPage 的查詢 query：從 allMarkdownRemark 取得 totalCount，以及每個 node 的 frontmatter.slug 與 title。', c`import { graphql } from 'gatsby';

export const query = graphql´
  query {
    allMarkdownRemark {
      totalCount
      nodes {
        frontmatter { slug title }
      }
    }
  }
´;`, ['export const query', 'allMarkdownRemark', 'totalCount', 'nodes', 'frontmatter { slug title }'], '頁面的查詢必須匯出，Gatsby 才會在建置時執行。'],
    quiz: ['使用者開啟 Gatsby 頁面時，GraphQL 查詢在哪裡執行？', ['使用者的瀏覽器', 'CDN 節點', '建置時就已執行完成', '每次都由伺服器執行'], 2, '查詢結果在建置時寫入頁面資料，瀏覽器不需要 GraphQL 伺服器。'],
    test: { cases: ['應將查詢結果轉換成清單。', '可省略的欄位缺少時，要有預設值。', '查詢出現錯誤時，必須中止建置。'], code: u`const toLessons = data => data.allMarkdownRemark.nodes.map(({ frontmatter: f }) => ({ to: ´/lessons/§{f.slug}/´, title: f.title, level: f.level ?? '未分級' }));
async function createPages({ graphql, reporter, createPage }) {
  const result = await graphql();
  if (result.errors) { reporter.panicOnBuild('查詢失敗', result.errors); return; }
  toLessons(result.data).forEach(createPage);
}
const data = { allMarkdownRemark: { nodes: [
  { frontmatter: { slug: 'jsx', title: 'JSX', level: '初階' } }, { frontmatter: { slug: 'hook', title: 'Hook', level: null } }
] } };

test('轉換查詢結果', () => {
  expect(toLessons(data)[0]).toEqual({ to: '/lessons/jsx/', title: 'JSX', level: '初階' });
});

test('缺少分級與沒有資料', () => {
  expect(toLessons(data)[1].level).toBe('未分級');
  expect(toLessons({ allMarkdownRemark: { nodes: [] } })).toEqual([]);
});

test('查詢錯誤時中止', async () => {
  const reporter = { panicOnBuild: vi.fn() }; const createPage = vi.fn();
  await createPages({ graphql: async () => ({ errors: ['欄位不存在'] }), reporter, createPage });
  expect(reporter.panicOnBuild).toHaveBeenCalledWith('查詢失敗', ['欄位不存在']);
  expect(createPage).not.toHaveBeenCalled();
});`, debug: '出現 Cannot query field 時，在 ___graphql 查看實際的 schema；欄位不存在通常是 front matter 拼字錯誤或外掛未載入。\n\n數量不正確時，確認 filesystem 的 path，並檢查是否有草稿沒有過濾。', quiz: ['createSchemaCustomization 的主要用途是什麼？', ['改變網站顏色', '明確定義資料型別，不依賴內容推論', '加快瀏覽器速度', '建立登入功能'], 1, '型別固定後，即使內容暫時缺少某個欄位，查詢仍能正常執行。'] }
  },
  'next-gatsby-comparison': {
    why: 'Next.js 與 Gatsby 都使用 React，也都能預先產生頁面，差別在於「內容何時產生」與「是否需要伺服器」。Gatsby 的重點是建置時產生整個網站，並以資料層整合多個來源；Next.js 則讓每個頁面甚至每個元件，各自選擇預先產生、定時更新或依請求執行。\n\n比較時不要只看效能分數，而要列出需求：內容多久更新一次、是否需要登入與個人化、有多少頁面、團隊能否維護伺服器、需要的外掛是否仍有更新。頁面極多時，全站重新建置會很慢，Next.js 可以只產生需要的頁面。若內容很少變動且沒有登入，靜態網站的維運成本最低；此時 Next.js 的 output: "export" 或 Astro 也都是選項。\n\n由於 Gatsby 的發展已經趨緩，新專案多半優先考慮 Next.js 或 Astro。既有的 Gatsby 網站若穩定且符合需求，不必為了新而重寫；需要遷移時，可以逐頁進行，並保留原本網址或設定 301 轉址。',
    code: c`// compare.mjs，以 node compare.mjs 執行
const rules = [
  { when: n => n.login, choose: 'Next.js', reason: '登入與個人化需要伺服器' },
  { when: n => n.updateMinutes < 60, choose: 'Next.js', reason: '內容經常更新，可只更新單一頁面' },
  { when: n => n.pages > 10000, choose: 'Next.js', reason: '頁面極多，避免全站重新建置' },
  { when: n => n.existing === 'gatsby', choose: '保留 Gatsby', reason: '現有網站符合需求，持續更新套件即可' },
  { when: () => true, choose: '靜態網站', reason: '可用 Next.js 靜態輸出或 Astro' }
];

function recommend(needs) {
  const matched = rules.filter(rule => rule.when(needs));
  const [first] = matched;
  return { choose: first.choose, reasons: matched.filter(r => r.choose === first.choose).map(r => r.reason) };
}

const projects = {
  線上學習平台: { login: true, updateMinutes: 5, pages: 800 },
  既有產品文件: { login: false, updateMinutes: 10080, pages: 200, existing: 'gatsby' },
  新的活動網站: { login: false, updateMinutes: 43200, pages: 12 }
};
for (const [name, needs] of Object.entries(projects)) {
  const { choose, reasons } = recommend(needs);
  console.log(´§{name}：§{choose}（§{reasons.join('；')}）´);
}

// 建置時間估算：全站重建與只更新變動頁面
const minutes = (pages, msPerPage) => (pages * msPerPage / 60000).toFixed(1);
console.log(´20000 頁全站重建約 §{minutes(20000, 50)} 分鐘，更新 1 頁約 §{50} 毫秒´);`,
    out: '線上學習平台：Next.js（登入與個人化需要伺服器；內容經常更新，可只更新單一頁面）\n既有產品文件：保留 Gatsby（現有網站符合需求，持續更新套件即可）\n新的活動網站：靜態網站（可用 Next.js 靜態輸出或 Astro）\n20000 頁全站重建約 16.7 分鐘，更新 1 頁約 50 毫秒',
    walk: ['規則由最重要的需求開始排列，第一個符合的決定建議。', '所有支持同一結論的理由都會列出，方便團隊討論。', '既有網站的條件排在功能需求之後：需要登入時仍應考慮遷移。', '每頁 50 毫秒只是示範數字，應以自己的專案實際測量。'],
    traps: [['只依首頁的 Lighthouse 分數選擇框架', '兩者都能得到高分。更新頻率、維運能力與長期維護對專案影響更大。'], ['遷移後搜尋流量大幅下降', '網址改變卻沒有轉址。先匯出所有舊網址，逐一對應並設定 301。']],
    task: ['完成 chooseFramework(needs)：需要 login 或 realtime 時回傳「Next.js」，否則 existing 為 "gatsby" 時回傳「保留 Gatsby」，其他回傳「靜態網站」。', c`export function chooseFramework({ login = false, realtime = false, existing = null }) {
  if (login || realtime) return 'Next.js';
  if (existing === 'gatsby') return '保留 Gatsby';
  return '靜態網站';
}`, ['login || realtime', "return 'Next.js'", "existing === 'gatsby'", '保留 Gatsby', '靜態網站'], '先檢查一定需要伺服器的條件。'],
    quiz: ['一個穩定的 Gatsby 文件網站，每月更新一次且沒有新需求，最合理的做法是什麼？', ['立即全部重寫', '加入登入功能', '改用資料庫', '保留並定期更新套件，評估維護風險'], 3, '重寫有成本與風險；沒有需求時，先維持安全更新並持續觀察即可。'],
    test: { cases: ['需要登入的專案應建議具有伺服器的方案。', '更新間隔剛好 60 分鐘的分類必須明確。', '遷移後，每個舊網址都要有對應的新網址。'], code: u`const needsServer = n => n.login || n.updateMinutes < 60;
function checkRedirects(oldUrls, newUrls, redirects) {
  const available = new Set(newUrls);
  return oldUrls.filter(url => !available.has(url) && !available.has(redirects[url]));
}

test('登入需要伺服器', () => {
  expect(needsServer({ login: true, updateMinutes: 9999 })).toBe(true);
});

test('更新頻率的邊界', () => {
  expect([59, 60].map(updateMinutes => needsServer({ login: false, updateMinutes }))).toEqual([true, false]);
});

test('找出沒有轉址的舊網址', () => {
  const missing = checkRedirects(['/', '/docs/a/', '/blog/b/', '/old/'], ['/', '/docs/a', '/posts/b'], { '/docs/a/': '/docs/a', '/blog/b/': '/posts/b', '/old/': '/gone' });
  expect(missing).toEqual(['/old/']);
});`, debug: '比較效能時，使用相同的內容、圖片與主機，並多次測量取中位數；只跑一次的結果容易受網路影響。\n\n遷移前從 sitemap 與伺服器紀錄收集實際網址，不要只依賴目前的導覽列。', quiz: ['遷移網站時，舊網址改變應使用哪一種轉址？', ['301 永久轉址', '404', '前端 setTimeout 跳轉', '500'], 0, '永久轉址讓使用者與搜尋引擎找到新位置，並轉移原有的搜尋評價。'] }
  }
};
