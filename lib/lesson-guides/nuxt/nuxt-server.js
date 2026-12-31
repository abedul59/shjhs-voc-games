import { code as c } from '../code.js';
import { unitTest as u } from './vitest.js';

export default {
  'nitro-storage-tasks': {
    why: 'Nuxt 的伺服器部分由 Nitro 執行。useStorage 提供統一的鍵值儲存介面，開發時可使用記憶體或檔案，正式環境改用 Redis 等服務，只需更換 nitro.storage 的設定，程式碼不必修改。未設定時資料存在記憶體，重新啟動就會消失，多台主機之間也不會共用。\n\ndefineCachedFunction 與 defineCachedEventHandler 會保存計算結果。maxAge 為有效秒數；swr: true 會先回傳舊資料，同時在背景更新。key 必須包含所有影響結果的條件。\n\nTasks 用來執行資料整理、寄送提醒等背景工作，檔案放在 server/tasks，可由程式觸發或依 cron 時間執行。這仍是實驗功能，需要開啟 experimental.tasks；無伺服器平台不會一直執行，要使用平台自己的排程呼叫。工作可能重複或中途失敗，因此要能安全地重新執行。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  nitro: {
    experimental: { tasks: true },
    storage: { data: { driver: 'fsLite', base: './.data/progress' } },      // 正式環境可改為 redis
    scheduledTasks: { '0 3 * * *': ['progress:summary'] }                   // 每天 03:00
  }
});
// 檔案：server/api/progress/[id].put.js
import { z } from 'zod';
const schema = z.object({ percent: z.number().int().min(0).max(100) });

export default defineEventHandler(async event => {
  const id = getRouterParam(event, 'id');
  if (!/^[a-z0-9-]{1,30}$/.test(id)) throw createError({ status: 400, message: '編號格式錯誤' });
  const { percent } = await readValidatedBody(event, schema.parse);
  await useStorage('data').setItem(´progress:§{id}´, { percent });
  return { id, percent };
});
// 檔案：server/tasks/progress/summary.js
export default defineTask({
  meta: { name: 'progress:summary', description: '計算平均進度' },
  async run() {
    const storage = useStorage('data');
    const keys = await storage.getKeys('progress');
    const items = await Promise.all(keys.map(key => storage.getItem(key)));
    const average = items.length ? Math.round(items.reduce((sum, item) => sum + item.percent, 0) / items.length) : 0;
    await storage.setItem('summary', { count: items.length, average });       // 重複執行也只會覆蓋
    return { result: { count: items.length, average } };
  }
});
// 檔案：server/api/summary.post.js
export default defineEventHandler(async () => (await runTask('progress:summary')).result);
// 檔案：server/api/report.get.js
let calculations = 0;
const buildReport = defineCachedFunction(async locale => {
  calculations += 1;
  return { locale, calculations };
}, { name: 'report', getKey: locale => locale, maxAge: 60, swr: false });

export default defineEventHandler(event => buildReport(getQuery(event).locale === 'en' ? 'en' : 'zh'));
<!-- 檔案：app/pages/index.vue -->
<template><p>背景工作練習</p></template>`,
    out: '背景工作練習\n▶ 請求 PUT /api/progress/vue {"percent":80}\n200\n{"id":"vue","percent":80}\n▶ 請求 PUT /api/progress/nuxt {"percent":45}\n200\n{"id":"nuxt","percent":45}\n▶ 請求 POST /api/summary\n200\n{"count":2,"average":63}\n▶ 請求 GET /api/report\n200\n{"locale":"zh","calculations":1}\n▶ 請求 GET /api/report\n200\n{"locale":"zh","calculations":1}\n▶ 請求 GET /api/report?locale=en\n200\n{"locale":"en","calculations":2}',
    walk: ['冒號用來分層，getKeys("progress") 只列出該類資料。', '統計工作每次覆蓋同一筆結果，重複執行不會累加。', '第二次相同語言的報表使用快取，沒有重新計算。', '不同語言有不同 key，因此不會取得錯誤內容。'],
    traps: [['部署到多台主機後，進度時有時無', '記憶體或本機檔案沒有共用。改用 Redis、資料庫等外部儲存。'], ['任何人都能呼叫觸發背景工作的 API', '加入登入檢查，或以只有排程服務知道的金鑰驗證。範例為求簡潔而省略。']],
    task: ['完成 API：以 useStorage("cache") 將 { percent: 50 } 存到 "progress:1"，再讀出並回傳。', c`export default defineEventHandler(async () => {
  const storage = useStorage('cache');
  await storage.setItem('progress:1', { percent: 50 });
  return storage.getItem('progress:1');
});`, ["useStorage('cache')", "await storage.setItem('progress:1'", 'percent: 50', "storage.getItem('progress:1')"], '寫入與讀取都是非同步操作。'],
    quiz: ['背景工作為什麼要能安全地重複執行？', ['讓程式碼變短', '為了使用更多記憶體', 'cron 只支援一次', '失敗重試或排程重疊時，不能產生重複結果'], 3, '例如寄信前先記錄已寄送的對象，重試時就不會重複寄出。'],
    test: { cases: ['統計所有進度並保存結果。', '沒有資料時平均為 0。', '重複執行兩次，結果必須相同。'], code: u`import { createStorage } from 'unstorage';

async function summarize(storage) {
  const keys = await storage.getKeys('progress');
  const items = await Promise.all(keys.map(key => storage.getItem(key)));
  const average = items.length ? Math.round(items.reduce((sum, x) => sum + x.percent, 0) / items.length) : 0;
  await storage.setItem('summary', { count: items.length, average });
  return storage.getItem('summary');
}

test('計算平均', async () => {
  const storage = createStorage();
  await storage.setItem('progress:1', { percent: 50 });
  await storage.setItem('progress:2', { percent: 100 });
  expect(await summarize(storage)).toEqual({ count: 2, average: 75 });
});

test('沒有資料', async () => {
  expect(await summarize(createStorage())).toEqual({ count: 0, average: 0 });
});

test('重複執行', async () => {
  const storage = createStorage();
  await storage.setItem('progress:1', { percent: 40 });
  const first = await summarize(storage);
  expect(await summarize(storage)).toEqual(first);
});`, debug: '開發時開啟 /_nitro/tasks 可查看已註冊的工作，並以 npx nitro task run 名稱 執行。找不到時，確認已開啟 experimental.tasks。\n\n快取沒有更新時，檢查 .nuxt/cache 或正式環境的 cache 儲存，以及 key 是否漏掉條件。', quiz: ['開發時可用、部署後每次重新啟動都遺失資料，原因最可能是什麼？', ['使用了 async', 'JSON 太大', '資料只存在記憶體', 'cron 格式錯誤'], 2, '未設定外部儲存時，程序結束資料就會消失。'] }
  },
  'nuxt-auth-rbac': {
    why: '驗證身分確認「你是誰」，授權決定「你能做什麼」。登入成功後，伺服器以 Cookie 保存 session；h3 的 useSession 會將內容加密並防止竄改，密碼至少需要 32 個字元。Cookie 應設定 httpOnly，讓 JavaScript 無法讀取，並設定 secure 與 sameSite。\n\nRBAC 依角色決定權限，建議以 can(user, "course:delete") 這種函式集中判斷，不要在各處比較角色名稱。未登入回傳 401，已登入但沒有權限則回傳 403。\n\n檢查必須放在每個伺服器 API，前端 middleware 與隱藏按鈕只改善操作體驗。Session 中的角色是登入當時的內容，停權需要立即生效時，應在請求時重新查詢資料庫。密碼要使用 scrypt 或 argon2 等慢速雜湊保存，登入也需限制嘗試次數。實際專案可使用 nuxt-auth-utils 模組，它已包含 session、密碼雜湊與第三方登入。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({ runtimeConfig: { sessionPassword: '' } });      // NUXT_SESSION_PASSWORD
// 檔案：shared/utils/permissions.js
const permissions = { admin: ['course:read', 'course:delete'], student: ['course:read'] };
export const can = (user, action) => Boolean(user && Object.hasOwn(permissions, user.role) && permissions[user.role].includes(action));
// 檔案：server/utils/auth.js
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password, salt = randomBytes(16)) {
  return ´§{salt.toString('hex')}:§{scryptSync(password, salt, 32).toString('hex')}´;
}
export function verifyPassword(password, saved) {
  const [salt, hash] = saved.split(':').map(part => Buffer.from(part, 'hex'));
  return timingSafeEqual(scryptSync(password, salt, 32), hash);
}

const users = new Map([
  ['amy', { id: 1, name: 'Amy', role: 'admin', password: hashPassword('admin-pass') }],
  ['bob', { id: 2, name: 'Bob', role: 'student', password: hashPassword('student-pass') }]
]);
const unknownUser = { password: hashPassword('unused') };       // 帳號不存在時也做相同運算

export function login(account, password) {
  const user = users.get(account) ?? unknownUser;
  return verifyPassword(password, user.password) && user.id ? { id: user.id, name: user.name, role: user.role } : null;
}
export const useAuthSession = event => useSession(event, {
  name: 'auth', password: useRuntimeConfig(event).sessionPassword, maxAge: 60 * 60 * 8,
  cookie: { httpOnly: true, sameSite: 'lax', secure: getRequestURL(event).hostname !== 'localhost' }
});
export async function requirePermission(event, action) {
  const { data } = await useAuthSession(event);
  if (!data.user) throw createError({ status: 401, message: '請先登入' });
  if (!can(data.user, action)) throw createError({ status: 403, message: '權限不足' });
  return data.user;
}
// 檔案：server/api/session.get.js
export default defineEventHandler(async event => ({ user: (await useAuthSession(event)).data.user ?? null }));
// 檔案：server/api/session.post.js
export default defineEventHandler(async event => {
  const { account, password } = await readBody(event);
  const user = typeof password === 'string' ? login(String(account), password) : null;
  if (!user) throw createError({ status: 401, message: '帳號或密碼錯誤' });
  await (await useAuthSession(event)).update({ user });
  return { user };
});
// 檔案：server/api/session.delete.js
export default defineEventHandler(async event => { await (await useAuthSession(event)).clear(); return { user: null }; });
// 檔案：server/api/courses/[id].delete.js
export default defineEventHandler(async event => {
  const user = await requirePermission(event, 'course:delete');
  return { message: ´§{user.name} 已刪除課程 §{getRouterParam(event, 'id')}´ };
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { data: session, refresh } = await useFetch('/api/session');
const message = ref('');

async function run(task) {
  message.value = '';
  try { message.value = (await task())?.message ?? ''; await refresh(); }
  catch (error) { message.value = ´§{error.status}：§{error.data?.message}´; }
}
const login = (account, password) => run(() => $fetch('/api/session', { method: 'POST', body: { account, password } }));
const logout = () => run(() => $fetch('/api/session', { method: 'DELETE' }));
const remove = () => run(() => $fetch('/api/courses/1', { method: 'DELETE' }));
</script>

<template>
  <div>
    <p>{{ session.user ? ´§{session.user.name}（§{session.user.role}）´ : '尚未登入' }}</p>
    <button type="button" @click="login('amy', 'admin-pass')">登入 Amy</button>
    <button type="button" @click="login('bob', 'student-pass')">登入 Bob</button>
    <button type="button" @click="login('amy', 'wrong')">密碼錯誤</button>
    <button type="button" @click="remove">直接刪除</button>
    <button v-if="can(session.user, 'course:delete')" type="button" @click="logout">管理員登出</button>
    <p>{{ message }}</p>
  </div>
</template>`,
    out: '尚未登入\n登入 Amy 登入 Bob 密碼錯誤 直接刪除\n▶ 按「直接刪除」\n尚未登入\n登入 Amy 登入 Bob 密碼錯誤 直接刪除\n401：請先登入\n▶ 按「密碼錯誤」\n尚未登入\n登入 Amy 登入 Bob 密碼錯誤 直接刪除\n401：帳號或密碼錯誤\n▶ 按「登入 Bob」\nBob（student）\n登入 Amy 登入 Bob 密碼錯誤 直接刪除\n▶ 按「直接刪除」\nBob（student）\n登入 Amy 登入 Bob 密碼錯誤 直接刪除\n403：權限不足\n▶ 按「登入 Amy」\nAmy（admin）\n登入 Amy 登入 Bob 密碼錯誤 直接刪除 管理員登出\n▶ 按「直接刪除」\nAmy（admin）\n登入 Amy 登入 Bob 密碼錯誤 直接刪除 管理員登出\nAmy 已刪除課程 1\n▶ 重新整理\nAmy（admin）\n登入 Amy 登入 Bob 密碼錯誤 直接刪除 管理員登出\n▶ 按「管理員登出」\n尚未登入\n登入 Amy 登入 Bob 密碼錯誤 直接刪除',
    walk: ['刪除按鈕故意對所有人顯示，證明真正的保護在伺服器。', '帳號不存在與密碼錯誤顯示相同訊息，不透露帳號是否存在。', 'can 放在 shared，畫面與伺服器使用相同規則。', '重新整理後仍為登入狀態，因為 session 保存在加密的 Cookie。'],
    traps: [['由瀏覽器傳送 role 欄位，伺服器直接相信', '角色只能來自 session 或資料庫，任何請求內容都能偽造。'], ['停用帳號後，使用者仍可操作數小時', 'Session 只記錄登入時的狀態。重要操作應重新查詢帳號，或保存可撤銷的 session 編號。']],
    task: ['完成 requireAdmin(event)：await requireUser(event) 取得使用者；角色不是 "admin" 時拋出 status 403、message「權限不足」；否則回傳使用者。', c`async function requireAdmin(event) {
  const user = await requireUser(event);
  if (user.role !== 'admin') {
    throw createError({ status: 403, message: '權限不足' });
  }
  return user;
}`, ['await requireUser(event)', "user.role !== 'admin'", 'throw createError(', 'status: 403', 'return user'], '要以 throw 拋出錯誤，只呼叫 createError 不會停止執行。'],
    quiz: ['已登入的學生呼叫管理員 API，應該回傳哪個狀態碼？', ['200', '403', '401', '500'], 1, '身分已確認但權限不足，使用 403；未登入才是 401。'],
    test: { cases: ['管理員可以刪除。', '未登入得到 401，學生得到 403。', '未知角色與原型上的名稱都不能取得權限。'], code: u`import { createApp, createError, defineEventHandler, getHeader, toWebHandler } from 'h3';

const permissions = { admin: ['course:delete'], student: [] };
const can = (user, action) => Boolean(user && Object.hasOwn(permissions, user.role) && permissions[user.role].includes(action));
const sessions = { a: { role: 'admin' }, s: { role: 'student' }, x: { role: 'constructor' } };

const handler = toWebHandler(createApp().use(defineEventHandler(event => {
  const user = sessions[getHeader(event, 'x-session')];
  if (!user) throw createError({ status: 401, message: '請先登入' });
  if (!can(user, 'course:delete')) throw createError({ status: 403, message: '權限不足' });
  return { ok: true };
})));
const status = async session => (await handler(new Request('http://localhost/', { headers: session ? { 'x-session': session } : {} }))).status;

test('管理員可以操作', async () => {
  expect(await status('a')).toBe(200);
});

test('分辨未登入與權限不足', async () => {
  expect(await status()).toBe(401);
  expect(await status('s')).toBe(403);
});

test('未知角色', async () => {
  expect(await status('x')).toBe(403);
  expect(can({ role: '__proto__' }, 'course:delete')).toBe(false);
});`, debug: '登入成功但下一個請求仍是 401，先查看回應是否有 Set-Cookie，再確認 Cookie 的 Secure 設定是否與目前的 http 或 https 相符。\n\n伺服器渲染時取得不到登入者，表示內部請求沒有帶上 Cookie。使用 useFetch 或 useRequestFetch，不要直接用 $fetch。', quiz: ['密碼為什麼要用 scrypt，而不是 SHA-256？', ['結果較短', '可以還原密碼', 'SHA-256 不能處理中文', '刻意較慢，讓大量猜測變得困難'], 3, '一般雜湊速度太快，資料外洩後容易被大量嘗試。'] }
  },
  'database-orm': {
    why: 'ORM 以程式描述資料表，並提供查詢函式與型別，也會自動處理參數，避免 SQL injection。這裡使用 Drizzle，寫法接近 SQL；資料庫以 libSQL（相容 SQLite）示範，改用 PostgreSQL 時觀念相同。\n\n規則應由資料庫保證：notNull 不可空白、unique 不重複、references 維持關聯。只在程式中先查詢再新增，兩個請求同時進行時仍可能重複。多個步驟必須一起成功或失敗時，使用 transaction。\n\n資料表的改變以 migration 檔案記錄並納入版本控制，由 npx drizzle-kit generate 產生、migrate 套用。正式環境採用先擴充再移除的方式：先新增欄位，讓新舊程式都能運作，確認後才刪除舊欄位。連線只能放在 server 內，並在模組中重複使用。清單查詢必須限制筆數，也要避免在迴圈中逐筆查詢。',
    code: c`// 檔案：server/db/schema.js
import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const courses = sqliteTable('courses', {
  id: integer().primaryKey({ autoIncrement: true }),
  title: text().notNull().unique(),
  seats: integer().notNull()
}, table => [check('seats_not_negative', sql´§{table.seats} >= 0´)]);

export const enrollments = sqliteTable('enrollments', {
  id: integer().primaryKey({ autoIncrement: true }),
  courseId: integer('course_id').notNull().references(() => courses.id),
  student: text().notNull()
});
// 檔案：server/db/index.js
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

const client = createClient({ url: 'file:./learning.db' });
export const db = drizzle(client);
// 練習用：正式專案請以 drizzle-kit 產生並套用 migration
export const ready = client.executeMultiple(´
  DROP TABLE IF EXISTS enrollments; DROP TABLE IF EXISTS courses;
  CREATE TABLE courses (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL UNIQUE, seats INTEGER NOT NULL CHECK (seats >= 0));
  CREATE TABLE enrollments (id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL REFERENCES courses(id), student TEXT NOT NULL);
´);
// 檔案：server/api/courses/index.get.js
import { count, eq } from 'drizzle-orm';
import { db, ready } from '../../db/index.js';
import { courses, enrollments } from '../../db/schema.js';

export default defineEventHandler(async () => {
  await ready;
  return db.select({ id: courses.id, title: courses.title, seats: courses.seats, enrolled: count(enrollments.id) })
    .from(courses).leftJoin(enrollments, eq(enrollments.courseId, courses.id))
    .groupBy(courses.id).orderBy(courses.id).limit(50);
});
// 檔案：server/api/courses/index.post.js
import { z } from 'zod';
import { db, ready } from '../../db/index.js';
import { courses } from '../../db/schema.js';

const schema = z.object({ title: z.string().trim().min(1).max(50), seats: z.number().int().min(0) });

export default defineEventHandler(async event => {
  await ready;
  const values = await readValidatedBody(event, schema.parse);
  const [course] = await db.insert(courses).values(values).onConflictDoNothing().returning();
  if (!course) throw createError({ status: 409, message: '課程名稱重複' });
  setResponseStatus(event, 201);
  return course;
});
// 檔案：server/api/courses/[id]/enroll.post.js
import { and, eq, gt, sql } from 'drizzle-orm';
import { db, ready } from '../../../db/index.js';
import { courses, enrollments } from '../../../db/schema.js';

export default defineEventHandler(async event => {
  await ready;
  const courseId = Number(getRouterParam(event, 'id'));
  const { student } = await readBody(event);
  await db.transaction(async tx => {
    const [course] = await tx.update(courses).set({ seats: sql´§{courses.seats} - 1´ })
      .where(and(eq(courses.id, courseId), gt(courses.seats, 0))).returning();
    if (!course) throw createError({ status: 409, message: '沒有名額' });
    if (!student) throw createError({ status: 400, message: '缺少學生姓名' });     // 交易會還原名額
    await tx.insert(enrollments).values({ courseId, student });
  });
  return { ok: true };
});
<!-- 檔案：app/pages/index.vue -->
<template><p>資料庫練習</p></template>`,
    out: `資料庫練習
▶ 請求 POST /api/courses {"title":"Vue","seats":1}
201
{"id":1,"title":"Vue","seats":1}
▶ 請求 POST /api/courses {"title":"Vue","seats":9}
409
{"message":"課程名稱重複"}
▶ 請求 POST /api/courses/1/enroll {"student":""}
400
{"message":"缺少學生姓名"}
▶ 請求 POST /api/courses/1/enroll {"student":"小安"}
200
{"ok":true}
▶ 請求 POST /api/courses/1/enroll {"student":"小玉"}
409
{"message":"沒有名額"}
▶ 請求 GET /api/courses
200
[{"id":1,"title":"Vue","seats":0,"enrolled":1}]`,
    walk: ['名稱重複由 unique 限制判斷，同時送出也不會產生兩筆。', '缺少姓名時已先扣除名額，但交易失敗後自動還原，因此小安仍能報名。', '「名額大於 0 才扣除」寫在同一個 UPDATE，避免超額。', 'leftJoin 與 count 一次取得人數，不必逐課查詢。'],
    traps: [['在瀏覽器元件匯入資料庫檔案，建置失敗或洩漏連線資訊', '只在 server 內使用資料庫，前端一律呼叫 API。'], ['直接修改已在正式環境執行過的 migration', '各環境會變得不同。改為新增一個 migration 修正。']],
    task: ['以 Drizzle 將 { title: "Vue 3" } 新增到 courses，使用 returning() 取得結果，並解構出第一筆 course。', c`const [course] = await db
  .insert(courses)
  .values({ title: 'Vue 3' })
  .returning();`, ['const [course] = await db', '.insert(courses)', "values({ title: 'Vue 3' })", '.returning()'], 'returning() 回傳陣列，即使只新增一筆。'],
    starter: '// TODO：新增課程並取出回傳的第一筆 course\n',
    quiz: ['兩個請求同時搶最後一個名額，如何避免超額？', ['先查詢再更新', '在前端停用按鈕', '把「名額大於 0」寫入 UPDATE 的條件', '增加等待時間'], 2, '由資料庫在同一步驟檢查並更新，才不會受請求順序影響。'],
    test: { cases: ['報名成功時名額減 1，並新增一筆紀錄。', '最後一個名額同時有兩人報名，只能成功一人。', '新增紀錄失敗時，名額必須還原。'], code: u`import { createClient } from '@libsql/client';
import { and, eq, gt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const courses = sqliteTable('courses', { id: integer().primaryKey(), seats: integer().notNull() });
const enrollments = sqliteTable('enrollments', { student: text().notNull() });

async function setup(seats) {
  const client = createClient({ url: ':memory:' });
  await client.execute('CREATE TABLE courses (id INTEGER PRIMARY KEY, seats INTEGER NOT NULL)');
  await client.execute('CREATE TABLE enrollments (student TEXT NOT NULL)');
  const db = drizzle(client);
  await db.insert(courses).values({ id: 1, seats });
  const enroll = student => db.batch([
    db.insert(enrollments).select(sql´SELECT §{student} FROM courses WHERE id = 1 AND seats > 0´),
    db.update(courses).set({ seats: sql´§{courses.seats} - 1´ }).where(and(eq(courses.id, 1), gt(courses.seats, 0)))
  ]);
  const state = async () => [(await db.select().from(courses))[0].seats, await db.$count(enrollments)];
  return { enroll, state };
}

test('報名成功', async () => {
  const { enroll, state } = await setup(3);
  await enroll('小安');
  expect(await state()).toEqual([2, 1]);
});

test('同時搶最後一個名額', async () => {
  const { enroll, state } = await setup(1);
  await Promise.all([enroll('小安'), enroll('小玉')]);
  expect(await state()).toEqual([0, 1]);
});

test('失敗時還原', async () => {
  const { enroll, state } = await setup(1);
  await expect(enroll(null)).rejects.toThrow();
  expect(await state()).toEqual([1, 0]);
});`, debug: '建立 drizzle 時加入 { logger: true }，可看到實際執行的 SQL 與參數。\n\n出現 no such table 時，確認 migration 已套用到「目前連線的資料庫」；開發與測試常使用不同檔案。', quiz: ['為什麼測試使用 :memory: 資料庫？', ['每次都從乾淨狀態開始，也不會動到正式資料', '記憶體容量比較大', '不需要 SQL', '可以略過限制'], 0, '獨立的資料庫讓測試可以重複執行，彼此也不影響。'] }
  },
  'file-object-storage': {
    why: '上傳檔案時，瀏覽器以 FormData 送出，伺服器以 readMultipartFormData 或 readFormData 讀取。檔名、副檔名與 Content-Type 都由使用者提供，不能直接相信。伺服器要限制大小、檢查檔案開頭的特徵位元組，並自行產生儲存名稱，避免覆蓋檔案或路徑跳脫。\n\n內容不應存在 public 或伺服器本機；多數平台重新部署後就會消失。正式環境使用 S3、R2 或 Supabase Storage 等物件儲存，資料庫只保存鍵值、原檔名、大小與擁有者。\n\n大型檔案不要經過 Nuxt 伺服器，改由伺服器確認權限後產生短時間有效的簽署網址，讓瀏覽器直接上傳。下載私人檔案前要重新檢查權限；使用者上傳的內容則加上 nosniff，並以 attachment 下載，避免惡意 HTML 或 SVG 在網站中執行。上傳到一半失敗時，也要清理沒有紀錄的檔案。',
    code: c`// 檔案：shared/utils/upload.js
export const MAX_BYTES = 1024 * 1024;                       // 1 MiB
const signatures = [['png', 'image/png', [0x89, 0x50, 0x4e, 0x47]], ['jpg', 'image/jpeg', [0xff, 0xd8, 0xff]]];

export function detectImage(bytes) {
  const found = signatures.find(([, , head]) => head.every((value, i) => bytes[i] === value));
  return found ? { extension: found[0], type: found[1] } : null;
}
// 檔案：nuxt.config.js
export default defineNuxtConfig({ nitro: { storage: { uploads: { driver: 'fsLite', base: './.data/uploads' } } } });
// 檔案：server/api/files/index.post.js
import { randomUUID } from 'node:crypto';

export default defineEventHandler(async event => {
  const length = Number(getHeader(event, 'content-length'));
  if (!length || length > MAX_BYTES + 10_000) throw createError({ status: 413, message: '檔案太大' });
  const part = (await readMultipartFormData(event))?.find(item => item.name === 'file' && item.filename);
  if (!part?.data.length) throw createError({ status: 400, message: '請選擇檔案' });
  if (part.data.length > MAX_BYTES) throw createError({ status: 413, message: '檔案太大' });
  const image = detectImage(part.data);
  if (!image) throw createError({ status: 415, message: '只接受 PNG 或 JPEG 圖片' });

  const key = ´§{randomUUID()}.§{image.extension}´;          // 不使用使用者提供的檔名
  await useStorage('uploads').setItemRaw(key, part.data);
  return { key, name: part.filename, size: part.data.length };
});
// 檔案：server/api/files/[key].get.js
export default defineEventHandler(async event => {
  const key = getRouterParam(event, 'key');
  if (!/^[0-9a-f-]{36}\.(png|jpg)$/.test(key)) throw createError({ status: 400, message: '檔案編號錯誤' });
  const data = await useStorage('uploads').getItemRaw(key);
  if (!data) throw createError({ status: 404, message: '找不到檔案' });
  setHeaders(event, {
    'content-type': detectImage(data).type, 'x-content-type-options': 'nosniff',
    'content-disposition': ´attachment; filename="§{key}"´
  });
  return data;
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const message = ref('尚未上傳');
const uploaded = ref(null);

async function upload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const body = new FormData();
  body.append('file', file);
  uploaded.value = null;
  try {
    uploaded.value = await $fetch('/api/files', { method: 'POST', body });
    const blob = await $fetch(´/api/files/§{uploaded.value.key}´, { responseType: 'blob' });
    message.value = ´§{uploaded.value.name}：已保存 §{blob.size} 位元組，§{blob.type}´;
  } catch (error) {
    message.value = error.data?.message ?? '上傳失敗';
  }
  event.target.value = '';                                   // 可再次選擇相同檔案
}
</script>

<template><div><label>圖片 <input type="file" accept="image/png,image/jpeg" @change="upload"></label><p role="status">{{ message }}</p></div></template>`,
    out: '圖片\n尚未上傳\n▶ 在「圖片」選擇檔案「真圖片.png」\n圖片\n真圖片.png：已保存 10 位元組，image/png\n▶ 在「圖片」選擇檔案「偽裝.png」\n圖片\n只接受 PNG 或 JPEG 圖片\n▶ 請求 GET /api/files/..%2F..%2Fpackage.json\n400\n{"message":"檔案編號錯誤"}\n▶ 請求 GET /api/files/00000000-0000-0000-0000-000000000000.png\n404\n{"message":"找不到檔案"}',
    walk: ['偽裝檔案的副檔名是 .png，但內容不是圖片，因此被拒絕。', '儲存名稱使用隨機 UUID，原檔名只作為顯示資料。', '下載時先檢查鍵值格式，無法讀取其他檔案。', '特徵位元組只是第一層檢查；對外公開的圖片最好再以影像套件重新輸出。'],
    traps: [['以 accept="image/*" 當成安全限制', 'accept 只影響檔案選擇視窗。伺服器仍須檢查內容。'], ['部署後，昨天上傳的圖片全部消失', '檔案存在主機本機。改用物件儲存服務。']],
    task: ['完成 isAllowedSize(file)：檔案必須大於 0，且不超過 5 MiB。', c`function isAllowedSize(file) {
  return file.size > 0 && file.size <= 5 * 1024 * 1024;
}`, ['file.size > 0', 'file.size <=', '5 * 1024 * 1024'], '1 MiB 是 1024 × 1024 位元組。'],
    quiz: ['判斷上傳內容是否為 PNG，哪種方式較可靠？', ['檢查副檔名', '檢查 Content-Type', '檢查檔名是否含 image', '檢查檔案開頭的特徵位元組'], 3, '名稱與類型都能任意修改；特徵位元組則來自實際內容。'],
    test: { cases: ['PNG 與 JPEG 能正確辨識。', '剛好等於上限可以通過，多 1 位元組則否。', '偽裝的 HTML 與空檔案都要拒絕。'], code: u`const MAX = 1024;
const signatures = [['image/png', [0x89, 0x50, 0x4e, 0x47]], ['image/jpeg', [0xff, 0xd8, 0xff]]];
function check(bytes) {
  if (bytes.length === 0) return { error: '空檔案' };
  if (bytes.length > MAX) return { error: '太大' };
  const found = signatures.find(([, head]) => head.every((value, i) => bytes[i] === value));
  return found ? { type: found[0] } : { error: '格式錯誤' };
}
const png = length => { const bytes = new Uint8Array(length); bytes.set([0x89, 0x50, 0x4e, 0x47]); return bytes; };

test('辨識格式', () => {
  expect(check(png(10))).toEqual({ type: 'image/png' });
  expect(check(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ type: 'image/jpeg' });
});

test('大小邊界', () => {
  expect(check(png(MAX))).toEqual({ type: 'image/png' });
  expect(check(png(MAX + 1))).toEqual({ error: '太大' });
});

test('拒絕偽裝與空檔案', () => {
  expect(check(new TextEncoder().encode('<script>'))).toEqual({ error: '格式錯誤' });
  expect(check(new Uint8Array())).toEqual({ error: '空檔案' });
});`, debug: 'readMultipartFormData 得到 undefined，通常是手動設定了 Content-Type。傳送 FormData 時不要自行設定，瀏覽器會加入必要的 boundary。\n\n正式站出現 413 但程式沒有紀錄，表示平台或代理伺服器先拒絕，請查看平台的請求大小上限，並改用簽署網址。', quiz: ['為什麼不使用原檔名當作儲存路徑？', ['中文不能保存', '可能覆蓋別人的檔案，或含有跳脫路徑的文字', '檔名太短', '瀏覽器不會傳送檔名'], 1, '由伺服器產生隨機鍵值，就能同時避免兩種問題。'] }
  },
  'realtime-websocket': {
    why: '一般請求只能由瀏覽器發起；WebSocket 建立後維持連線，雙方都能隨時傳送訊息，適合聊天與協作。若只需要伺服器通知瀏覽器，例如進度或公告，Server-Sent Events 更簡單，而且會自動重新連線。\n\nNitro 開啟 experimental.websocket 後，可在 server/routes 以 defineWebSocketHandler 處理 open、message 與 close。peer.subscribe 加入頻道，peer.publish 傳給同頻道的其他人。這是實驗功能，許多無伺服器平台不支援長時間連線，部署前要先確認；多台主機時，還需要 Redis 等服務轉送訊息。\n\n網路一定會中斷，因此要自動重連，並逐次延長等待時間、加入隨機差異，避免所有人同時重連。重連後以最後收到的序號補回遺漏訊息，並忽略重複內容。伺服器要驗證身分、檢查每則訊息的格式與大小，也要在連線時確認 Origin，防止其他網站借用使用者的登入狀態。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({ nitro: { experimental: { websocket: true } } });
// 檔案：server/routes/_ws.js
const history = [];
let sequence = 0;

export default defineWebSocketHandler({
  upgrade(request) {                                       // 建立連線前檢查來源
    const origin = request.headers.get('origin');
    if (!origin || new URL(origin).host !== request.headers.get('host')) return new Response('禁止連線', { status: 403 });
  },
  open(peer) { peer.subscribe('room'); },
  message(peer, message) {
    let input;
    try { input = JSON.parse(message.text()); } catch { return peer.send(JSON.stringify({ type: 'error', text: '格式錯誤' })); }

    if (input.type === 'sync') {                           // 補送遺漏的訊息
      return history.filter(item => item.id > input.after).forEach(item => peer.send(JSON.stringify(item)));
    }
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (!text || text.length > 200) return peer.send(JSON.stringify({ type: 'error', text: '訊息需為 1 到 200 個字' }));
    const item = { type: 'message', id: ++sequence, text };
    history.push(item);
    if (history.length > 100) history.shift();
    peer.send(JSON.stringify(item));
    peer.publish('room', JSON.stringify(item));            // 傳給其他人
  }
});
// 檔案：app/composables/useRoom.js
export function useRoom() {
  const status = ref('連線中');
  const messages = ref([]);
  const error = ref('');
  let socket;
  let timer;
  let attempts = 0;
  let closed = false;

  function connect() {
    socket = new WebSocket(´§{location.protocol === 'https:' ? 'wss' : 'ws'}://§{location.host}/_ws´);
    socket.onopen = () => {
      [status.value, attempts] = ['已連線', 0];
      socket.send(JSON.stringify({ type: 'sync', after: messages.value.at(-1)?.id ?? 0 }));
    };
    socket.onmessage = event => {
      const item = JSON.parse(event.data);
      if (item.type === 'error') { error.value = item.text; return; }
      if (item.id > (messages.value.at(-1)?.id ?? 0)) messages.value.push(item);      // 忽略重複
    };
    socket.onclose = () => {
      if (closed) return;
      status.value = '重新連線中';
      const delay = Math.min(10_000, 300 * 2 ** attempts++) * (0.5 + Math.random() / 2);
      timer = setTimeout(connect, delay);
    };
  }
  function send(text) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    error.value = '';
    socket.send(JSON.stringify({ type: 'message', text }));
    return true;
  }
  onMounted(connect);
  onUnmounted(() => { closed = true; clearTimeout(timer); socket?.close(1000, '離開頁面'); });
  return { status, messages, error, send, drop: () => socket.close() };
}
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { status, messages, error, send, drop } = useRoom();
const text = ref('');
function submit() { if (send(text.value)) text.value = ''; }
</script>

<template>
  <div>
    <p role="status">{{ status }}</p>
    <ul><li v-for="item in messages" :key="item.id">{{ item.id }}. {{ item.text }}</li></ul>
    <form @submit.prevent="submit"><label>訊息 <input v-model="text"></label><button>送出</button></form>
    <button type="button" @click="drop">模擬斷線</button>
    <p>{{ error }}</p>
  </div>
</template>`,
    out: '已連線\n訊息 送出\n模擬斷線\n▶ 在「訊息」輸入「大家好」\n已連線\n訊息 送出\n模擬斷線\n▶ 按「送出」\n已連線\n1. 大家好\n訊息 送出\n模擬斷線\n▶ 乙：開啟 /\n已連線\n1. 大家好\n訊息 送出\n模擬斷線\n▶ 按「模擬斷線」\n重新連線中\n1. 大家好\n訊息 送出\n模擬斷線\n▶ 乙：在「訊息」輸入「我是乙」\n已連線\n1. 大家好\n訊息 送出\n模擬斷線\n▶ 乙：按「送出」\n已連線\n1. 大家好\n2. 我是乙\n訊息 送出\n模擬斷線\n▶ 等待 1 秒\n已連線\n1. 大家好\n2. 我是乙\n訊息 送出\n模擬斷線\n▶ 按「送出」\n已連線\n1. 大家好\n2. 我是乙\n訊息 送出\n模擬斷線\n訊息需為 1 到 200 個字',
    walk: ['「乙：」代表第二個瀏覽器分頁，開啟後先補齊既有訊息。', '甲斷線時乙仍可傳送；甲重連後以序號取得第 2 則。', 'publish 不會傳回給自己，因此另外使用 peer.send。', '離開頁面時設定 closed 並清除計時器，避免繼續重連。'],
    traps: [['元件卸載後 Console 仍不斷出現重連', '在 onUnmounted 標記已關閉、清除計時器並關閉連線。'], ['正式站使用 ws:// 而連線被阻擋', 'HTTPS 網頁必須使用 wss://。依 location.protocol 決定。']],
    task: ['建立 WebSocket：掛載後連到 wss://example.com/ws，並在元件卸載時以代碼 1000、原因 "leave" 關閉。', c`let socket;

onMounted(() => {
  socket = new WebSocket('wss://example.com/ws');
});
onUnmounted(() => {
  socket?.close(1000, 'leave');
});`, ['onMounted(', "new WebSocket('wss://example.com/ws')", 'onUnmounted(', "close(1000, 'leave')"], '在 onMounted 內建立，伺服器渲染時才不會執行。'],
    starter: 'let socket;\n\n// TODO：掛載時連線，卸載時關閉\n',
    quiz: ['只需要由伺服器推送處理進度，較簡單的選擇是什麼？', ['Server-Sent Events', 'WebRTC', '每秒重新整理頁面', 'localStorage'], 0, 'SSE 為單向推送，使用一般 HTTP，瀏覽器也會自動重連。'],
    test: { cases: ['依序加入新訊息。', '重連時重複送達的訊息應忽略。', '等待時間有上限，且主動離開後不再重連。'], code: u`const append = (list, item) => (item.id > (list.at(-1)?.id ?? 0) ? [...list, item] : list);
const delay = (attempt, random) => Math.min(10_000, 300 * 2 ** attempt) * (0.5 + random / 2);

function reconnector(connect, random = () => 1) {
  let [attempt, timer, stopped] = [0, null, false];
  return {
    opened() { attempt = 0; },
    lost() { if (!stopped) timer = setTimeout(connect, delay(attempt++, random())); },
    stop() { stopped = true; clearTimeout(timer); }
  };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('加入訊息', () => {
  expect(append([{ id: 1 }], { id: 2 })).toEqual([{ id: 1 }, { id: 2 }]);
});

test('忽略重複', () => {
  const list = [{ id: 1 }, { id: 2 }];
  expect(append(list, { id: 2 })).toBe(list);
});

test('等待上限與停止', () => {
  expect([0, 1, 2, 20].map(n => delay(n, 1))).toEqual([300, 600, 1200, 10_000]);
  const connect = vi.fn();
  const link = reconnector(connect);
  link.lost();
  vi.advanceTimersByTime(300);
  expect(connect).toHaveBeenCalledTimes(1);
  link.lost();
  link.stop();
  vi.runAllTimers();
  expect(connect).toHaveBeenCalledTimes(1);
});`, debug: '在 Network 選擇 WS，可查看連線狀態碼與每則訊息。狀態不是 101 時，檢查平台是否支援、代理設定與 Origin。\n\n約一分鐘後固定斷線，通常是代理的閒置時限。定期傳送小訊息維持連線，並確認重連正常。', quiz: ['重連等待時間為什麼要加入隨機值？', ['讓訊息加密', '縮短網址', '避免大量使用者在同一時間一起重連', '產生訊息編號'], 2, '伺服器剛恢復時，同時湧入的連線可能再次造成中斷。'] }
  }
};
