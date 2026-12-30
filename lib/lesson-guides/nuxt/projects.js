import { code as c } from '../code.js';
import { unitTest as u, vueTest as t } from './vitest.js';

export default {
  'dashboard-project': {
    why: '這個專案整合元件、篩選與資料載入，做出學習儀表板。開始前先寫下使用者要完成的事：看到整體進度、找到下一門要學的課、依階段篩選。每個區塊只回答一個問題，元件自然就容易拆分。\n\n原始資料只有一份課程清單，總進度、各階段統計與篩選結果全部用 computed 計算。篩選條件放在網址，重新整理與分享都能保留。統計計算寫成純函式放在 shared，前後端與測試都能使用。\n\n簡單的長條圖用 HTML 與 CSS 就能完成，並以文字寫出數值，不要只靠顏色或長度表示。需要折線圖等複雜圖形時再加入圖表套件，並延後載入。畫面要處理載入中、失敗、沒有課程與篩選後無結果四種狀態。完成後可再加上每週學習時間與目標設定。',
    code: c`// 檔案：shared/utils/stats.js
export function summarize(courses) {
  const done = courses.filter(course => course.done).length;
  const minutes = courses.reduce((sum, course) => sum + course.minutes, 0);
  return { total: courses.length, done, minutes, percent: courses.length ? Math.round(done / courses.length * 100) : 0 };
}
export const byStage = courses => Object.entries(Object.groupBy(courses, course => course.stage))
  .map(([stage, items]) => ({ stage, ...summarize(items) }));
export function filterCourses(courses, { q = '', stage = '' }) {
  const word = q.trim().toLowerCase();
  return courses.filter(course => (!stage || course.stage === stage) && course.title.toLowerCase().includes(word));
}
// 檔案：server/api/courses.get.js
export default defineEventHandler(() => [
  { id: 1, title: 'JavaScript', stage: '基礎', minutes: 120, done: true },
  { id: 2, title: 'Vue 元件', stage: '基礎', minutes: 60, done: false },
  { id: 3, title: 'Nuxt 路由', stage: '應用', minutes: 45, done: false },
  { id: 4, title: 'Nuxt 部署', stage: '應用', minutes: 30, done: false }
]);
<!-- 檔案：app/components/ProgressBar.vue -->
<script setup>
defineProps({ label: { type: String, required: true }, percent: { type: Number, required: true } });
</script>

<template>
  <div>
    <span>{{ label }} {{ percent }}%</span>
    <div class="track" aria-hidden="true"><div class="bar" :style="{ width: ´§{percent}%´ }" /></div>
  </div>
</template>

<style scoped>
.track { height: 8px; background: #e2e8f0; }
.bar { height: 100%; background: #0f766e; }
</style>
<!-- 檔案：app/pages/index.vue -->
<script setup>
const [route, router] = [useRoute(), useRouter()];
const { data: courses, status, error, refresh } = await useFetch('/api/courses', { default: () => [] });

const text = value => (typeof value === 'string' ? value : '');
const filters = computed(() => ({ q: text(route.query.q), stage: text(route.query.stage) }));
const setFilter = patch => router.replace({ query: Object.fromEntries(Object.entries({ ...filters.value, ...patch }).filter(([, value]) => value)) });

const summary = computed(() => summarize(courses.value));
const stages = computed(() => byStage(courses.value));
const visible = computed(() => filterCourses(courses.value, filters.value));
const next = computed(() => courses.value.find(course => !course.done));
</script>

<template>
  <main>
    <h1>學習儀表板</h1>
    <p v-if="error" role="alert">載入失敗 <button type="button" @click="refresh()">重試</button></p>
    <p v-else-if="status === 'pending'">載入中</p>
    <p v-else-if="courses.length === 0">還沒有課程</p>
    <template v-else>
      <p>完成 {{ summary.done }} / {{ summary.total }}，共 {{ summary.minutes }} 分鐘</p>
      <p>下一門：{{ next?.title ?? '全部完成' }}</p>
      <ProgressBar v-for="item in stages" :key="item.stage" :label="item.stage" :percent="item.percent" />
      <label>搜尋 <input :value="filters.q" @input="setFilter({ q: $event.target.value })"></label>
      <button v-for="item in ['', ...stages.map(s => s.stage)]" :key="item" type="button" :aria-pressed="filters.stage === item" @click="setFilter({ stage: item })">{{ item || '全部' }}</button>
      <ul><li v-for="course in visible" :key="course.id">{{ course.done ? '✓' : '○' }} {{ course.title }}</li></ul>
      <p v-if="visible.length === 0">沒有符合的課程</p>
    </template>
  </main>
</template>`,
    out: '學習儀表板\n完成 1 / 4，共 255 分鐘\n下一門：Vue 元件\n基礎 50%\n應用 0%\n搜尋 全部 基礎 應用\n✓ JavaScript\n○ Vue 元件\n○ Nuxt 路由\n○ Nuxt 部署\n▶ 按「應用」\n學習儀表板\n完成 1 / 4，共 255 分鐘\n下一門：Vue 元件\n基礎 50%\n應用 0%\n搜尋 全部 基礎 應用\n○ Nuxt 路由\n○ Nuxt 部署\n▶ 在「搜尋」輸入「部署」\n學習儀表板\n完成 1 / 4，共 255 分鐘\n下一門：Vue 元件\n基礎 50%\n應用 0%\n搜尋 全部 基礎 應用\n○ Nuxt 部署\n▶ 重新整理\n學習儀表板\n完成 1 / 4，共 255 分鐘\n下一門：Vue 元件\n基礎 50%\n應用 0%\n搜尋 全部 基礎 應用\n○ Nuxt 部署\n▶ 按「基礎」\n學習儀表板\n完成 1 / 4，共 255 分鐘\n下一門：Vue 元件\n基礎 50%\n應用 0%\n搜尋 全部 基礎 應用\n沒有符合的課程',
    walk: ['統計與下一門課依全部課程計算，不受篩選影響。', '重新整理後仍保留階段與搜尋文字，因為條件存在網址。', '長條圖對讀屏隱藏，數值則以文字提供。', 'replace 避免每輸入一個字就新增一筆瀏覽紀錄。'],
    traps: [['另外保存 filteredCourses 並在多處手動更新，結果不同步', '只保存原始資料與條件，清單用 computed 計算。'], ['沒有課程時顯示 NaN%', '分母為 0 時先回傳 0。']],
    task: ['以 computed 建立 visibleCourses：課程的 stage 等於 stage.value（stage 為空時不限制），而且 title 包含 query.value。', c`const visibleCourses = computed(() => courses.value.filter(course =>
  (!stage.value || course.stage === stage.value) &&
  course.title.includes(query.value)
));`, ['const visibleCourses = computed(', 'courses.value.filter(', '!stage.value ||', 'course.stage === stage.value', 'course.title.includes(query.value)'], '兩個條件以 && 連接，第一個條件要加上括號。'],
    starter: '// TODO：以 computed 建立 visibleCourses，同時套用 stage 與 query\n',
    quiz: ['為什麼統計數字不應受到搜尋條件影響？', ['computed 不支援搜尋', '伺服器限制', '避免使用網址', '它回答的是「整體進度」，與找課程是不同問題'], 3, '先確認每個區塊要回答的問題，才能決定使用哪份資料。'],
    test: { cases: ['正確計算各階段與總進度。', '沒有課程時顯示 0，不出現 NaN。', '同時套用階段與不分大小寫的搜尋。'], code: u`const summarize = courses => {
  const done = courses.filter(course => course.done).length;
  return { total: courses.length, done, percent: courses.length ? Math.round(done / courses.length * 100) : 0 };
};
const filterCourses = (courses, { q = '', stage = '' }) => courses.filter(course =>
  (!stage || course.stage === stage) && course.title.toLowerCase().includes(q.trim().toLowerCase()));
const courses = [
  { title: 'Vue 元件', stage: '基礎', done: true },
  { title: 'Vue 效能', stage: '應用', done: false },
  { title: 'Nuxt 路由', stage: '應用', done: false }
];

test('計算進度', () => {
  expect(summarize(courses)).toEqual({ total: 3, done: 1, percent: 33 });
});

test('沒有課程', () => {
  expect(summarize([])).toEqual({ total: 0, done: 0, percent: 0 });
});

test('同時篩選', () => {
  expect(filterCourses(courses, { q: ' vue ', stage: '應用' }).map(x => x.title)).toEqual(['Vue 效能']);
  expect(filterCourses(courses, { stage: '不存在' })).toEqual([]);
});`, debug: '統計錯誤時，先以固定的小量資料測試純函式；若正確，問題就在 API 資料或條件傳遞。\n\n點選篩選後沒有反應，檢查網址是否改變，再查看 filters 這個 computed 是否讀取相同名稱。', quiz: ['把計算寫成純函式有什麼好處？', ['不必啟動網站就能測試所有情況', '圖表會變漂亮', '不需要資料', '會自動快取到資料庫'], 0, '沒有畫面與網路的依賴，測試快速又穩定。'] }
  },
  'crud-project': {
    why: '這個專案完成課程的新增、查詢、修改與刪除，並處理真實情況：格式錯誤、權限不足、兩人同時編輯，以及請求失敗。\n\n先決定 API 契約：GET 取得清單、POST 新增並回傳 201、PATCH 修改部分欄位、DELETE 刪除並回傳 204。欄位規則放在 shared，由表單與 API 共用。所有權限仍由伺服器檢查。\n\n兩人同時編輯時，後保存的人可能蓋掉前一人的內容。解法是替每筆資料加上 version，更新時一併送回；版本不符就回傳 409，讓使用者決定如何處理。編輯表單要使用資料的副本，取消時才不會影響清單。刪除前要確認，保存期間停用按鈕。練習以記憶體保存資料，正式專案改用資料庫，並把版本檢查寫在 UPDATE 的條件中。',
    code: c`// 檔案：shared/utils/course.js
import { z } from 'zod';
export const courseSchema = z.object({
  title: z.string().trim().min(1, '請輸入名稱').max(50, '名稱最多 50 個字'),
  minutes: z.number('請輸入分鐘數').int('分鐘數必須是整數').min(1, '至少 1 分鐘').max(600, '最多 600 分鐘')
});
export function fieldErrors(error) {
  const errors = {};
  for (const issue of error.issues) errors[issue.path[0]] ??= issue.message;
  return errors;
}
// 檔案：server/utils/repository.js
const rows = new Map([[1, { id: 1, title: 'Vue', minutes: 45, version: 1 }]]);
let nextId = 2;
export const repository = {
  list: () => [...rows.values()],
  create(data) { const row = { id: nextId++, ...data, version: 1 }; rows.set(row.id, row); return row; },
  update(id, version, data) {
    const row = rows.get(id);
    if (!row) return { status: 404 };
    if (row.version !== version) return { status: 409, row };
    const next = { ...row, ...data, version: version + 1 };
    rows.set(id, next);
    return { status: 200, row: next };
  },
  remove: id => rows.delete(id)
};
export async function readCourse(event) {
  const body = await readBody(event);
  const result = courseSchema.safeParse(body);
  if (!result.success) throw createError({ status: 400, message: '資料錯誤', data: fieldErrors(result.error) });
  return { data: result.data, version: body.version };
}
// 檔案：server/middleware/auth.js
export default defineEventHandler(event => {
  if (!event.path.startsWith('/api/') || event.method === 'GET') return;
  if (getCookie(event, 'demo-role') !== 'editor') throw createError({ status: 403, message: '權限不足' });      // 練習用；正式使用 session
});
// 檔案：server/api/courses/index.get.js
export default defineEventHandler(() => repository.list());
// 檔案：server/api/courses/index.post.js
export default defineEventHandler(async event => {
  const { data } = await readCourse(event);
  setResponseStatus(event, 201);
  return repository.create(data);
});
// 檔案：server/api/courses/[id].patch.js
export default defineEventHandler(async event => {
  const { data, version } = await readCourse(event);
  const result = repository.update(Number(getRouterParam(event, 'id')), version, data);
  if (result.status === 404) throw createError({ status: 404, message: '課程已刪除' });
  if (result.status === 409) throw createError({ status: 409, message: '內容已被其他人修改', data: { current: result.row } });
  return result.row;
});
// 檔案：server/api/courses/[id].delete.js
export default defineEventHandler(event => {
  if (!repository.remove(Number(getRouterParam(event, 'id')))) throw createError({ status: 404, message: '課程已刪除' });
  return sendNoContent(event);
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
useCookie('demo-role').value = 'editor';
const { data: courses, refresh } = await useFetch('/api/courses');
const empty = () => ({ id: null, title: '', minutes: 30, version: 0 });
const form = ref(empty());
const errors = ref({});
const message = ref('');
const saving = ref(false);

function edit(course) { form.value = { ...course }; errors.value = {}; }        // 使用副本
function reset() { form.value = empty(); errors.value = {}; }

async function save() {
  const checked = courseSchema.safeParse(form.value);
  errors.value = checked.success ? {} : fieldErrors(checked.error);
  if (!checked.success) return;
  saving.value = true;
  message.value = '';
  const { id, version } = form.value;
  try {
    await $fetch(id ? ´/api/courses/§{id}´ : '/api/courses', { method: id ? 'PATCH' : 'POST', body: { ...checked.data, version } });
    reset();
    message.value = '已保存';
    await refresh();
  } catch (error) {
    if (error.status === 400) errors.value = error.data.data;
    if (error.status === 409) form.value.version = error.data.data.current.version;      // 確認後可再次保存
    message.value = error.data?.message ?? '連線失敗';
  } finally { saving.value = false; }
}
async function remove(course) {
  try { await $fetch(´/api/courses/§{course.id}´, { method: 'DELETE' }); message.value = '已刪除'; }
  catch (error) { message.value = error.data?.message ?? '連線失敗'; }
  await refresh();
}
</script>

<template>
  <main>
    <form novalidate @submit.prevent="save">
      <label>名稱 <input v-model="form.title"></label> <span>{{ errors.title }}</span>
      <label>分鐘 <input v-model.number="form.minutes" type="number"></label> <span>{{ errors.minutes }}</span>
      <button :disabled="saving">{{ form.id ? '更新' : '新增' }}</button>
      <button v-if="form.id" type="button" @click="reset">取消</button>
    </form>
    <p role="status">{{ message }}</p>
    <ul>
      <li v-for="course in courses" :key="course.id">
        {{ course.title }} {{ course.minutes }} 分鐘
        <button type="button" @click="edit(course)">編輯{{ course.title }}</button>
        <button type="button" @click="remove(course)">刪除{{ course.title }}</button>
      </li>
    </ul>
  </main>
</template>`,
    out: '名稱 分鐘 新增\nVue 45 分鐘 編輯Vue 刪除Vue\n▶ 按「新增」\n名稱 請輸入名稱 分鐘 新增\nVue 45 分鐘 編輯Vue 刪除Vue\n▶ 在「名稱」輸入「Nuxt」\n名稱 請輸入名稱 分鐘 新增\nVue 45 分鐘 編輯Vue 刪除Vue\n▶ 按「新增」\n名稱 分鐘 新增\n已保存\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 按「編輯Vue」\n名稱 分鐘 更新 取消\n已保存\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 請求 PATCH /api/courses/1 {"title":"Vue 3","minutes":50,"version":1}\n403\n{"message":"權限不足"}\n▶ 乙：開啟 /\n名稱 分鐘 新增\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 乙：按「編輯Vue」\n名稱 分鐘 更新 取消\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 乙：在「分鐘」輸入「50」\n名稱 分鐘 更新 取消\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 乙：按「更新」\n名稱 分鐘 新增\n已保存\nVue 50 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 按「更新」\n名稱 分鐘 更新 取消\n內容已被其他人修改\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 按「取消」\n名稱 分鐘 新增\n內容已被其他人修改\nVue 45 分鐘 編輯Vue 刪除Vue\nNuxt 30 分鐘 編輯Nuxt 刪除Nuxt\n▶ 按「刪除Nuxt」\n名稱 分鐘 新增\n已刪除\nVue 50 分鐘 編輯Vue 刪除Vue',
    walk: ['表單與 API 使用同一份 courseSchema，規則不會不同步。', '乙先保存後，甲送出舊版本得到 409，沒有蓋掉乙的內容。', '編輯使用副本，按下取消後清單不受影響。', '沒有正確身分的請求得到 403，即使略過畫面也不能修改。'],
    traps: [['保存失敗後表單被清空，使用者要重新輸入', '只在成功後才重設表單。'], ['PATCH 直接把整個 body 寫入資料庫，使用者改了不該改的欄位', '只使用驗證後的 data，其他欄位會被移除。']],
    task: ['完成建立課程的 API：await requireAdmin(event) 後讀取 body；title 去除空白後為空就拋出 400「請輸入名稱」；成功時設定狀態 201，並回傳 await createCourse({ title })。', c`export default defineEventHandler(async event => {
  await requireAdmin(event);
  const body = await readBody(event);
  const title = String(body?.title ?? '').trim();
  if (!title) throw createError({ status: 400, message: '請輸入名稱' });
  setResponseStatus(event, 201);
  return await createCourse({ title });
});`, ['await requireAdmin(event)', 'await readBody(event)', '.trim()', 'status: 400', 'setResponseStatus(event, 201)', 'createCourse({ title })'], '先檢查權限，再讀取與驗證內容。'],
    quiz: ['更新時回傳 409，最合適的處理方式是什麼？', ['自動覆蓋對方內容', '登出使用者', '保留輸入內容，告知已被修改並讓使用者決定', '重試相同請求直到成功'], 2, '衝突需要由人判斷，且不能遺失正在編輯的內容。'],
    test: { cases: ['版本相符時更新，版本加 1。', '兩人使用相同版本，只有第一人成功。', '不存在的課程回傳 404，且不能意外新增。'], code: u`function createRepository(initial) {
  const rows = new Map(initial.map(row => [row.id, row]));
  return {
    get: id => rows.get(id),
    update(id, version, data) {
      const row = rows.get(id);
      if (!row) return { status: 404 };
      if (row.version !== version) return { status: 409, row };
      const next = { ...row, ...data, version: version + 1 };
      rows.set(id, next);
      return { status: 200, row: next };
    }
  };
}
const setup = () => createRepository([{ id: 1, title: 'Vue', version: 1 }]);

test('更新並增加版本', () => {
  expect(setup().update(1, 1, { title: 'Vue 3' })).toEqual({ status: 200, row: { id: 1, title: 'Vue 3', version: 2 } });
});

test('同時編輯', () => {
  const repository = setup();
  expect(repository.update(1, 1, { title: '甲' }).status).toBe(200);
  expect(repository.update(1, 1, { title: '乙' })).toMatchObject({ status: 409, row: { title: '甲' } });
  expect(repository.get(1).title).toBe('甲');
});

test('課程不存在', () => {
  const repository = setup();
  expect(repository.update(9, 1, { title: 'x' }).status).toBe(404);
  expect(repository.get(9)).toBeUndefined();
});`, debug: '每次更新都得到 409，檢查瀏覽器送出的 version 是數字還是文字，並確認保存後有重新取得資料。\n\n清單沒有更新時，先看 PATCH 是否成功，再確認 refresh 有執行。', quiz: ['為什麼不用「最後修改時間」由瀏覽器判斷衝突？', ['時間不能傳送', '時間格式太長', '只有伺服器在寫入當下檢查，才能避免兩個請求同時通過', '瀏覽器沒有時鐘'], 2, '檢查與寫入必須在同一步完成，否則中間仍可能插入其他修改。'] }
  },
  'deployment-project': {
    why: '這個專案把 Nuxt 網站可靠地送上正式環境。流程是：提交程式後自動安裝、型別檢查、測試與建置；部署到預覽環境驗證；確認後發布，並持續觀察。任何一步失敗就停止。\n\n同一份建置結果應能在各環境使用，差異由 NUXT_ 環境變數提供。啟動時檢查必要設定，缺少時立即失敗，比使用者操作時才出錯好得多。金鑰不能寫進程式庫。\n\nnuxt build 產生 .output，可用 node .output/server/index.mjs 執行，也能依平台自動選擇 preset。健康檢查分兩種：live 只表示程序仍在運作；ready 確認資料庫等依賴可用，失敗時平台暫停送入流量。資料庫 migration 要先於程式部署，並與上一版相容，才能快速回復。發布後執行 smoke test，實際開啟關鍵頁面；事先寫好回復步驟並演練。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  runtimeConfig: { databaseUrl: '', release: 'dev', public: { siteUrl: 'http://localhost:3000' } },
  routeRules: {
    '/**': { headers: { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY' } },
    '/api/**': { headers: { 'cache-control': 'no-store' } }
  }
});
// 檔案：shared/utils/config.js
export function checkConfig(config) {
  const problems = [];
  if (!/^(postgres|file):/.test(config.databaseUrl ?? '')) problems.push('NUXT_DATABASE_URL 未設定或格式錯誤');
  if (!URL.canParse(config.public?.siteUrl)) problems.push('NUXT_PUBLIC_SITE_URL 必須是完整網址');
  return problems;
}
// 檔案：server/plugins/config.js
export default defineNitroPlugin(() => {
  const problems = checkConfig(useRuntimeConfig());
  if (problems.length) console.error(´設定錯誤：§{problems.join('；')}´);      // ready 會阻止流量進入
});
// 檔案：server/utils/health.js
let databaseReady = true;
export const setDatabase = value => { databaseReady = value; };        // 練習用：模擬資料庫中斷
export async function pingDatabase() {
  if (!databaseReady) throw new Error('資料庫無法連線');
}
// 檔案：server/api/health/live.get.js
export default defineEventHandler(event => ({ status: 'ok', release: useRuntimeConfig(event).release }));
// 檔案：server/api/health/ready.get.js
export default defineEventHandler(async event => {
  const checks = { config: checkConfig(useRuntimeConfig(event)).length ? 'failed' : 'ok' };
  try { await pingDatabase(); checks.database = 'ok'; } catch { checks.database = 'failed'; }
  const ready = Object.values(checks).every(value => value === 'ok');
  setResponseStatus(event, ready ? 200 : 503);
  return { ready, checks };
});
// 檔案：server/api/demo/database.post.js
export default defineEventHandler(async event => { setDatabase((await readBody(event)).ready); return { ok: true }; });
<!-- 檔案：app/pages/index.vue -->
<template><main><h1>學習網站</h1></main></template>`,
    out: '學習網站\n▶ 請求 GET /api/health/live\n200\n{"status":"ok","release":"a1b2c3d"}\n▶ 請求 GET /api/health/ready\n200\n{"ready":true,"checks":{"config":"ok","database":"ok"}}\n▶ 請求 POST /api/demo/database {"ready":false}\n200\n{"ok":true}\n▶ 請求 GET /api/health/ready\n503\n{"ready":false,"checks":{"config":"ok","database":"failed"}}\n▶ 請求 GET /api/health/live\n200\n{"status":"ok","release":"a1b2c3d"}',
    walk: ['執行時設定 NUXT_DATABASE_URL 與 NUXT_RELEASE=a1b2c3d，不必重新建置。', '資料庫中斷時 ready 為 503，平台不再送入流量。', 'live 仍為 200，因此程序不會被反覆重新啟動。', 'release 使用提交編號，可立即確認目前執行哪個版本。demo 端點只供練習，不能部署。'],
    traps: [['live 也檢查資料庫，資料庫短暫中斷導致所有主機重新啟動', 'live 只確認程序本身，外部依賴放在 ready。'], ['在同一次發布移除資料庫欄位並更新程式，回復後立即故障', '分成多次：先新增、改用新欄位，確認穩定後才移除舊欄位。']],
    task: ['撰寫 GitHub Actions 的 jobs：check 工作在 ubuntu-latest 執行，依序 checkout、設定 Node 22、npm ci、npx nuxt typecheck、npm test、npm run build。', c`jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx nuxt typecheck
      - run: npm test
      - run: npm run build`, ['runs-on: ubuntu-latest', 'actions/checkout@', 'node-version: 22', 'run: npm ci', 'run: npx nuxt typecheck', 'run: npm test', 'run: npm run build'], '每個 run 失敗時，後面的步驟就不會執行。'],
    quiz: ['資料庫暫時無法連線時，live 與 ready 應如何回應？', ['live 正常、ready 失敗', '兩者都失敗', '兩者都正常', 'live 失敗、ready 正常'], 0, '程序沒有損壞，只是暫時不能接收流量。'],
    test: { cases: ['設定完整時沒有問題。', '同時缺少多項時，一次列出全部。', '依賴逾時必須視為未就緒，不能一直等待。'], code: u`function checkConfig(config) {
  const problems = [];
  if (!/^(postgres|file):/.test(config.databaseUrl ?? '')) problems.push('NUXT_DATABASE_URL');
  if (!URL.canParse(config.siteUrl)) problems.push('NUXT_PUBLIC_SITE_URL');
  return problems;
}
async function readiness(checks, timeout) {
  const entries = await Promise.all(Object.entries(checks).map(async ([name, check]) => {
    let timer;
    const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('逾時')), timeout); });
    try { await Promise.race([check(), limit]); return [name, 'ok']; } catch { return [name, 'failed']; } finally { clearTimeout(timer); }
  }));
  return { ready: entries.every(([, value]) => value === 'ok'), checks: Object.fromEntries(entries) };
}

test('設定完整', () => {
  expect(checkConfig({ databaseUrl: 'postgres://db/app', siteUrl: 'https://learn.example' })).toEqual([]);
});

test('列出所有問題', () => {
  expect(checkConfig({ databaseUrl: '', siteUrl: 'learn.example' })).toEqual(['NUXT_DATABASE_URL', 'NUXT_PUBLIC_SITE_URL']);
});

test('逾時視為未就緒', async () => {
  const result = await readiness({ cache: async () => {}, database: () => new Promise(() => {}) }, 20);
  expect(result).toEqual({ ready: false, checks: { cache: 'ok', database: 'failed' } });
});`, debug: '本機正常但部署失敗，先在本機執行 npm run build，再以 node .output/server/index.mjs 啟動，並使用相同的 Node 版本與環境變數。\n\n部署後設定沒有生效，確認名稱以 NUXT_ 開頭，並在變更後重新部署或重新啟動。', quiz: ['smoke test 的用途是什麼？', ['測試主機溫度', '取代單元測試', '產生資料庫', '發布後快速確認關鍵頁面真的可用'], 3, '建置成功不代表正式環境的設定、網路與資料庫都正確。'] }
  },
  'design-system': {
    why: '這個專案建立小型的設計系統，讓所有頁面使用一致的顏色、間距與元件。基礎是 design token：以用途命名的 CSS 變數，例如 --color-danger，而不是 --red。切換深色主題時只需替換變數。\n\n元件的公開介面越小越好。按鈕提供 variant、loading 與 disabled 即可，variant 只接受固定選項，並由元件保證無障礙：載入時不能重複點擊，並以 aria-busy 告知；欄位元件自動連結標籤、說明與錯誤訊息。useId 產生的編號在伺服器與瀏覽器相同，適合用來連結。\n\n原生屬性要能傳到真正的元素。元件只有一個根元素時會自動套用；根元素不是目標時，設定 inheritAttrs: false，再以 v-bind="$attrs" 指定位置。每個元件要有範例、鍵盤操作說明與測試，可用 Storybook 或 Histoire 展示。變更公開介面時依語意化版本發布，並提供遷移說明。',
    code: c`<!-- 檔案：src/BaseButton.vue -->
<script setup>
const { variant = 'primary', loading = false, disabled = false, type = 'button' } = defineProps({
  variant: { type: String, validator: value => ['primary', 'danger'].includes(value) },
  loading: Boolean, disabled: Boolean, type: String
});
</script>

<template>
  <button :type="type" :class="['button', variant]" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <slot />{{ loading ? '（處理中）' : '' }}
  </button>
</template>

<style scoped>
.button { padding: var(--space-2) var(--space-4); border: 0; border-radius: 6px; color: var(--color-on-action); background: var(--color-action); }
.danger { background: var(--color-danger); }
.button:disabled { opacity: .6; }
.button:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }
</style>
<!-- 檔案：src/BaseField.vue -->
<script setup>
import { useId } from 'vue';
defineOptions({ inheritAttrs: false });
const { label, hint = '', error = '' } = defineProps({ label: { type: String, required: true }, hint: String, error: String });
const model = defineModel({ type: String, default: '' });
const id = useId();
</script>

<template>
  <div>
    <label :for="id">{{ label }}</label>
    <input :id="id" v-model="model" v-bind="$attrs" :aria-invalid="Boolean(error)" :aria-describedby="hint || error ? ´§{id}-note´ : undefined">
    <p v-if="hint || error" :id="´§{id}-note´">{{ error || hint }}</p>
  </div>
</template>
<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';
import BaseButton from './BaseButton.vue';
import BaseField from './BaseField.vue';

const [name, error, saving, dark, log] = [ref(''), ref(''), ref(false), ref(false), ref('')];
async function save() {
  error.value = name.value.trim() ? '' : '請輸入課程名稱';
  if (error.value) return;
  saving.value = true;
  await new Promise(resolve => setTimeout(resolve, 700));
  saving.value = false;
  log.value = ´已保存 §{name.value}´;
}
</script>

<template>
  <main :data-theme="dark ? 'dark' : 'light'">
    <BaseField v-model="name" label="課程名稱" hint="最多 50 個字" :error="error" maxlength="50" autocomplete="off" />
    <BaseButton :loading="saving" @click="save">保存</BaseButton>
    <BaseButton variant="danger" @click="name = ''">清空</BaseButton>
    <BaseButton @click="dark = !dark">{{ dark ? '使用淺色' : '使用深色' }}</BaseButton>
    <p role="status">{{ log }}</p>
  </main>
</template>

<style>
[data-theme=light] { --color-surface: #ffffff; --color-text: #0f172a; --color-action: #0f766e; --color-on-action: #ffffff; --color-danger: #b91c1c; --color-focus: #1d4ed8; }
[data-theme=dark] { --color-surface: #0f172a; --color-text: #f8fafc; --color-action: #5eead4; --color-on-action: #0f172a; --color-danger: #fca5a5; --color-focus: #93c5fd; }
main { --space-2: 8px; --space-4: 16px; padding: var(--space-4); background: var(--color-surface); color: var(--color-text); }
</style>`,
    out: '課程名稱\n最多 50 個字\n保存 清空 使用深色\n▶ 按「保存」\n課程名稱\n請輸入課程名稱\n保存 清空 使用深色\n▶ 在「課程名稱」輸入「Vue」\n課程名稱\n請輸入課程名稱\n保存 清空 使用深色\n▶ 按「保存」\n課程名稱\n最多 50 個字\n保存（處理中） 清空 使用深色\n▶ 等待 1 秒\n課程名稱\n最多 50 個字\n保存 清空 使用深色\n已保存 Vue\n▶ 按「使用深色」\n課程名稱\n最多 50 個字\n保存 清空 使用淺色\n已保存 Vue',
    walk: ['BaseField 自動連結標籤與說明，每個頁面不必重複處理。', 'maxlength 與 autocomplete 透過 $attrs 傳到真正的 input。', '載入時按鈕停用，並以 aria-busy 與文字說明狀態。', '切換主題只改變變數，元件樣式完全不必修改。'],
    traps: [['按鈕不斷增加 isRed、isBig、isRound 等屬性，組合互相衝突', '以少量 variant 描述用途，特殊情況另外建立元件。'], ['以 Math.random() 產生欄位 id，出現 hydration mismatch', '使用 useId()。']],
    task: ['完成載入按鈕：接收 Boolean prop loading；載入時停用按鈕、設定 aria-busy，文字顯示「處理中」，否則顯示 slot。', c`<script setup>
defineProps({ loading: Boolean });
</script>

<template>
  <button type="button" :disabled="loading" :aria-busy="loading">
    <span v-if="loading">處理中</span>
    <slot v-else />
  </button>
</template>`, ['loading: Boolean', ':disabled="loading"', ':aria-busy="loading"', '處理中', '<slot v-else />'], '同時提供停用、狀態屬性與可見文字。'],
    quiz: ['哪個 token 名稱較容易維護？', ['--dark-red-2', '--color-danger', '--b91c1c', '--button-3'], 1, '依用途命名，日後改變顏色時名稱仍然正確。'],
    test: { cases: ['欄位標籤、錯誤與輸入框正確連結。', '載入中的按鈕不能再次觸發。', '兩個相同欄位的編號不能重複。'], code: t`<!-- 檔案：BaseField.vue -->
<script setup>
import { useId } from 'vue';
defineOptions({ inheritAttrs: false });
defineProps({ label: String, error: String });
const id = useId();
</script>

<template>
  <label :for="id">{{ label }}</label>
  <input :id="id" v-bind="$attrs" :aria-invalid="Boolean(error)" :aria-describedby="error ? ´§{id}-e´ : undefined">
  <p v-if="error" :id="´§{id}-e´">{{ error }}</p>
</template>
<!-- 檔案：BaseButton.vue -->
<script setup>
defineProps({ loading: Boolean });
</script>

<template><button type="button" :disabled="loading" :aria-busy="loading"><slot /></button></template>
// 檔案：design.test.js
import { h } from 'vue';
import BaseButton from './BaseButton.vue';
import BaseField from './BaseField.vue';

test('連結標籤與錯誤', () => {
  render(BaseField, { props: { label: '名稱', error: '必填' }, attrs: { maxlength: 10 } });
  const input = screen.getByLabelText('名稱');
  expect(input.getAttribute('maxlength')).toBe('10');
  expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toBe('必填');
});

test('載入時不能點擊', async () => {
  const onClick = vi.fn();
  const { rerender } = render(BaseButton, { props: { loading: true }, attrs: { onClick }, slots: { default: '保存' } });
  const button = screen.getByRole('button', { name: '保存' });
  await userEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
  await rerender({ loading: false });
  await userEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('編號不重複', () => {
  render(() => [h(BaseField, { label: '甲' }), h(BaseField, { label: '乙' })]);
  expect(screen.getByLabelText('甲').id).not.toBe(screen.getByLabelText('乙').id);
});`, debug: '樣式沒有套用時，在 Elements 的 Computed 查看變數值；變數只對定義它的元素與其後代有效。\n\n屬性出現在錯誤的元素上，檢查元件是否有多個根元素，以及是否設定 inheritAttrs: false。', quiz: ['除了 :disabled 之外，為什麼還要顯示「處理中」？', ['disabled 在手機無效', '讓按鈕更寬', 'Vue 需要文字', '使用者才知道為什麼不能點擊'], 3, '狀態要能被看見與理解，不能只改變透明度。'] }
  },
  'content-project': {
    why: '這個專案建立由 Markdown 組成的部落格，適合文件、教學與公告。Nuxt Content 將 content 資料夾的檔案轉成可查詢的集合；在 content.config 以 schema 描述標題、日期與草稿狀態，格式不符時就能提早發現。\n\nqueryCollection 用來查詢、排序與篩選，<ContentRenderer> 負責顯示內容。Markdown 中也能使用 components/content 內的 Vue 元件，語法是 ::名稱。\n\n草稿不能只在清單中隱藏，單篇頁面也要檢查，否則知道網址的人仍能閱讀。找不到文章時回傳 404，每篇都要設定標題與描述。queryCollectionNavigation 可產生目錄，queryCollectionSearchSections 則提供搜尋資料。文章很少改變時，可用 nuxt generate 預先產生全部頁面。內容若由使用者提交，仍需審核與過濾；Markdown 中的 HTML 與元件都具有執行能力。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  modules: ['@nuxt/content'],
  content: { experimental: { sqliteConnector: 'native' } }        // 使用 Node 內建的 SQLite
});
// 檔案：content.config.js
import { defineCollection, defineContentConfig } from '@nuxt/content';
import { z } from 'zod';

export default defineContentConfig({
  collections: {
    blog: defineCollection({
      type: 'page',
      source: 'blog/*.md',
      schema: z.object({ date: z.string(), draft: z.boolean().default(false), tags: z.array(z.string()).default([]) })
    })
  }
});
<!-- 檔案：content/blog/vue.md -->
---
title: 認識 Vue
description: 從元件開始
date: 2026-01-10
tags: [vue]
---

## 第一個元件

使用 **ref** 保存狀態。

::note
記得加上 key。
::
<!-- 檔案：content/blog/nuxt.md -->
---
title: 認識 Nuxt
description: 建立完整網站
date: 2026-03-05
tags: [nuxt, vue]
---

以檔案建立路由。
<!-- 檔案：content/blog/secret.md -->
---
title: 尚未完成
description: 草稿
date: 2026-04-01
draft: true
---

不應公開的內容。
<!-- 檔案：app/components/content/Note.vue -->
<template><aside>提示：<slot /></aside></template>
<!-- 檔案：app/pages/index.vue -->
<script setup>
const route = useRoute();
const tag = computed(() => (typeof route.query.tag === 'string' ? route.query.tag : ''));
const { data: posts } = await useAsyncData('posts', () =>
  queryCollection('blog').where('draft', '=', false).order('date', 'DESC').select('path', 'title', 'date', 'tags').all());
const visible = computed(() => posts.value.filter(post => !tag.value || post.tags.includes(tag.value)));
</script>

<template>
  <main>
    <h1>文章</h1>
    <NuxtLink to="/">全部</NuxtLink> <NuxtLink to="/?tag=nuxt">nuxt</NuxtLink>
    <ul><li v-for="post in visible" :key="post.path">{{ post.date }} <NuxtLink :to="post.path">{{ post.title }}</NuxtLink></li></ul>
  </main>
</template>
<!-- 檔案：app/pages/blog/[slug].vue -->
<script setup>
const route = useRoute();
const { data: post } = await useAsyncData(() => ´post-§{route.path}´, () =>
  queryCollection('blog').path(route.path).where('draft', '=', false).first());
if (!post.value) throw createError({ status: 404, message: '找不到文章', fatal: true });
useSeoMeta({ title: () => post.value.title, description: () => post.value.description });
</script>

<template>
  <article>
    <h1>{{ post.title }}</h1>
    <ContentRenderer :value="post" />
  </article>
</template>
<!-- 檔案：app/error.vue -->
<script setup>
defineProps({ error: Object });
</script>

<template><main><h1>{{ error.status }}：{{ error.message }}</h1></main></template>`,
    out: '文章\n全部 nuxt\n2026-03-05 認識 Nuxt\n2026-01-10 認識 Vue\n▶ 按「nuxt」\n文章\n全部 nuxt\n2026-03-05 認識 Nuxt\n▶ 按「全部」\n文章\n全部 nuxt\n2026-03-05 認識 Nuxt\n2026-01-10 認識 Vue\n▶ 按「認識 Vue」\n認識 Vue\n第一個元件\n使用 ref 保存狀態。\n提示：記得加上 key。\n▶ 查看 head\ntitle：認識 Vue\ndescription：從元件開始\n▶ 開啟 /blog/secret\n404：找不到文章',
    walk: ['文章依日期由新到舊排列，草稿沒有出現。', '::note 使用 components/content/Note.vue 顯示提示區塊。', '直接開啟草稿網址得到 404，因為單篇查詢也排除草稿。', '日期使用 YYYY-MM-DD，依文字排序就等於依時間排序。'],
    traps: [['清單隱藏草稿，但搜尋引擎仍找到草稿', '單篇頁面、網站地圖、搜尋與 RSS 都要套用相同條件。'], ['日期寫成 2026/3/5，排序錯誤', '統一使用補零的 YYYY-MM-DD。']],
    task: ['以 queryCollection("blog") 查詢非草稿文章，依 date 由新到舊排序並取得全部，結果存為 posts。', c`const posts = await queryCollection('blog')
  .where('draft', '=', false)
  .order('date', 'DESC')
  .all();`, ["queryCollection('blog')", "where('draft', '=', false)", "order('date', 'DESC')", '.all()'], '最後呼叫 all() 才會真正執行查詢。'],
    starter: '// TODO：查詢非草稿文章，依日期由新到舊\n',
    quiz: ['在 Markdown 內容中使用 ::note 時，Nuxt Content 會做什麼？', ['加入 HTML 註解', '下載圖片', '顯示對應的 Vue 元件', '建立新頁面'], 2, '這種語法稱為 MDC，可在內容中安全地組合既有元件。'],
    test: { cases: ['只列出已發布文章，並由新到舊排序。', '相同日期時順序固定，沒有標籤也能處理。', '直接指定草稿或未來文章都不能取得。'], code: u`const isPublic = (post, today) => !post.draft && post.date <= today;
const listPosts = (posts, today, tag) => posts
  .filter(post => isPublic(post, today) && (!tag || (post.tags ?? []).includes(tag)))
  .toSorted((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
const findPost = (posts, today, path) => posts.find(post => post.path === path && isPublic(post, today)) ?? null;
const posts = [
  { path: '/blog/vue', date: '2026-01-10', tags: ['vue'] },
  { path: '/blog/nuxt', date: '2026-03-05', tags: ['vue', 'nuxt'] },
  { path: '/blog/draft', date: '2026-02-01', draft: true },
  { path: '/blog/future', date: '2027-01-01' }
];
const paths = list => list.map(post => post.path);

test('排序與篩選', () => {
  expect(paths(listPosts(posts, '2026-12-01'))).toEqual(['/blog/nuxt', '/blog/vue']);
  expect(paths(listPosts(posts, '2026-12-01', 'nuxt'))).toEqual(['/blog/nuxt']);
});

test('相同日期與沒有標籤', () => {
  const same = [{ path: '/b', date: '2026-01-01' }, { path: '/a', date: '2026-01-01' }];
  expect(paths(listPosts(same, '2026-01-01'))).toEqual(['/a', '/b']);
  expect(listPosts(same, '2026-01-01', 'vue')).toEqual([]);
});

test('不能取得未公開文章', () => {
  expect(findPost(posts, '2026-12-01', '/blog/draft')).toBeNull();
  expect(findPost(posts, '2026-12-01', '/blog/future')).toBeNull();
});`, debug: '新增檔案後查不到，先檢查 content.config 的 source 是否包含該路徑，再刪除 .nuxt 並重新啟動，讓內容索引重建。\n\nfrontmatter 出現格式錯誤時，檢查冒號後是否有空白，以及含有冒號的標題是否加上引號。', quiz: ['為什麼排序要加入 path 作為第二條件？', ['日期相同時，每次結果仍保持相同順序', '讓網址更短', '避免使用標籤', '加快下載'], 0, '沒有固定順序時，分頁可能重複或遺漏文章。'] }
  },
  'commerce-project': {
    why: '這個專案處理商品、購物車、訂單與付款，重點是金額正確，而且每筆訂單只成立一次。\n\n瀏覽器只傳送商品編號與數量，價格由伺服器從資料庫取得，並以整數「元」或「分」計算，避免小數誤差。訂單要保存當時的品名與單價，日後調價不影響舊訂單。\n\n網路逾時或重複點擊會造成重複送出，因此每次結帳產生一個 idempotency key；相同 key 只建立一筆訂單，內容不同則拒絕。庫存扣除與建立訂單必須在同一個資料庫交易中。\n\n付款結果以金流服務傳來的 webhook 為準，不能相信瀏覽器回到成功頁。Webhook 要用原始內容驗證簽章，並檢查金額；同一事件可能送達多次或順序不同，處理必須可重複。卡號由金流服務的頁面處理，不經過自己的伺服器。範例以本機程式模擬金流，沒有真的收款。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({ runtimeConfig: { apiSecret: '' } });      // 金流的 webhook 金鑰
// 檔案：server/utils/shop.js
import { createHmac, timingSafeEqual } from 'node:crypto';

const products = new Map([['vue', { title: 'Vue 課程', price: 800, stock: 5 }], ['nuxt', { title: 'Nuxt 課程', price: 1200, stock: 1 }]]);
const orders = new Map();
const requests = new Map();
const handledEvents = new Set();

export const listProducts = () => [...products].map(([id, product]) => ({ id, ...product }));
export const getOrder = id => orders.get(id);

export function createOrder(key, items) {
  const content = JSON.stringify(items);
  const previous = requests.get(key);
  if (previous) {
    if (previous.content !== content) throw createError({ status: 422, message: '相同編號的內容不同' });
    return orders.get(previous.orderId);
  }
  const lines = items.map(({ id, quantity }) => {
    const product = products.get(id);
    if (!product) throw createError({ status: 400, message: '商品不存在' });
    if (product.stock < quantity) throw createError({ status: 409, message: ´§{product.title}庫存不足´ });
    return { id, title: product.title, price: product.price, quantity };       // 保存當時的價格
  });
  lines.forEach(line => { products.get(line.id).stock -= line.quantity; });    // 正式專案放在資料庫交易
  const order = { id: ´order-§{orders.size + 1}´, lines, total: lines.reduce((sum, line) => sum + line.price * line.quantity, 0), status: 'pending' };
  orders.set(order.id, order);
  requests.set(key, { content, orderId: order.id });
  return order;
}
export const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('hex');
export function verify(text, signature, secret) {
  const expected = Buffer.from(sign(text, secret), 'hex');
  const received = Buffer.from(String(signature), 'hex');
  return Boolean(secret) && received.length === expected.length && timingSafeEqual(received, expected);
}
export function applyPayment(event) {
  if (handledEvents.has(event.id)) return '重複事件';
  const order = orders.get(event.orderId);
  if (!order || order.total !== event.amount) throw createError({ status: 400, message: '訂單或金額不符' });
  if (order.status === 'pending') order.status = event.type === 'paid' ? 'paid' : 'failed';
  handledEvents.add(event.id);
  return '已處理';
}
// 檔案：server/api/products.get.js
export default defineEventHandler(() => listProducts());
// 檔案：server/api/orders/index.post.js
import { z } from 'zod';
const schema = z.object({ items: z.array(z.object({ id: z.string(), quantity: z.number().int().min(1).max(10) })).min(1).max(20) });

export default defineEventHandler(async event => {
  const key = getHeader(event, 'idempotency-key');
  if (!/^[\w-]{8,64}$/.test(key ?? '')) throw createError({ status: 400, message: '缺少請求編號' });
  const { items } = await readValidatedBody(event, schema.parse);
  if (new Set(items.map(item => item.id)).size !== items.length) throw createError({ status: 400, message: '商品重複' });
  return createOrder(key, items);
});
// 檔案：server/api/orders/[id].get.js
export default defineEventHandler(event => {
  const order = getOrder(getRouterParam(event, 'id'));        // 正式專案還要確認訂單屬於登入者
  if (!order) throw createError({ status: 404, message: '找不到訂單' });
  return order;
});
// 檔案：server/api/webhooks/payment.post.js
export default defineEventHandler(async event => {
  const text = await readRawBody(event);                       // 簽章必須以原始內容計算
  if (!verify(text ?? '', getHeader(event, 'x-signature'), useRuntimeConfig(event).apiSecret)) {
    throw createError({ status: 401, message: '簽章錯誤' });
  }
  return { result: applyPayment(JSON.parse(text)) };
});
// 檔案：server/api/demo/pay.post.js
export default defineEventHandler(async event => {              // 模擬金流服務傳送 webhook，不能部署
  const order = getOrder((await readBody(event)).orderId);
  const text = JSON.stringify({ id: ´event-§{order.id}´, type: 'paid', orderId: order.id, amount: order.total });
  return $fetch('/api/webhooks/payment', { method: 'POST', body: text, headers: { 'content-type': 'application/json', 'x-signature': sign(text, useRuntimeConfig(event).apiSecret) } });
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { data: products, refresh } = await useFetch('/api/products');
const cart = ref({});
const order = ref(null);
const message = ref('');
let key = '';

function add(id) { cart.value[id] = (cart.value[id] ?? 0) + 1; key = ''; }        // 內容改變就換新編號
async function checkout() {
  key ||= crypto.randomUUID();
  message.value = '';
  const items = Object.entries(cart.value).map(([id, quantity]) => ({ id, quantity }));
  try {
    order.value = await $fetch('/api/orders', { method: 'POST', headers: { 'idempotency-key': key }, body: { items } });
    await refresh();
  } catch (error) { message.value = error.data?.message ?? '請再試一次，不會重複建立訂單'; }
}
async function pay() {
  message.value = (await $fetch('/api/demo/pay', { method: 'POST', body: { orderId: order.value.id } })).result;
  order.value = await $fetch(´/api/orders/§{order.value.id}´);
}
</script>

<template>
  <main>
    <p v-for="product in products" :key="product.id">
      {{ product.title }} {{ product.price }} 元，剩 {{ product.stock }}
      <button type="button" @click="add(product.id)">加入{{ product.title }}</button> × {{ cart[product.id] ?? 0 }}
    </p>
    <button type="button" @click="checkout">結帳</button>
    <p v-if="order">{{ order.id }}：{{ order.total }} 元，{{ order.status }} <button type="button" @click="pay">模擬付款</button></p>
    <p role="status">{{ message }}</p>
  </main>
</template>`,
    out: 'Vue 課程 800 元，剩 5 加入Vue 課程 × 0\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 0\n結帳\n▶ 按 2 次「加入Vue 課程」\nVue 課程 800 元，剩 5 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 0\n結帳\n▶ 按 2 次「結帳」\nVue 課程 800 元，剩 3 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 0\n結帳\norder-1：1600 元，pending 模擬付款\n▶ 請求 POST /api/webhooks/payment {"id":"fake","type":"paid","orderId":"order-1","amount":1600} [x-signature=00]\n401\n{"message":"簽章錯誤"}\n▶ 按「模擬付款」\nVue 課程 800 元，剩 3 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 0\n結帳\norder-1：1600 元，paid 模擬付款\n已處理\n▶ 按「模擬付款」\nVue 課程 800 元，剩 3 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 0\n結帳\norder-1：1600 元，paid 模擬付款\n重複事件\n▶ 按 2 次「加入Nuxt 課程」\nVue 課程 800 元，剩 3 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 2\n結帳\norder-1：1600 元，paid 模擬付款\n重複事件\n▶ 按「結帳」\nVue 課程 800 元，剩 3 加入Vue 課程 × 2\nNuxt 課程 1200 元，剩 1 加入Nuxt 課程 × 2\n結帳\norder-1：1600 元，paid 模擬付款\nNuxt 課程庫存不足',
    walk: ['連按兩次結帳仍只有 order-1，庫存也只扣 2。', '偽造的 webhook 因簽章錯誤而被拒絕，訂單仍為 pending。', '相同付款事件第二次送達時，不再改變訂單。', '一項庫存不足時整筆不成立，Vue 的庫存也沒有被扣除。'],
    traps: [['API 接受瀏覽器傳來的 price 或 total', '任何人都能改成 1 元。只接受商品編號與數量。'], ['readBody 後再以 JSON.stringify 驗證簽章，偶爾失敗', '空白與順序可能不同。使用 readRawBody 取得原始內容。']],
    task: ['完成 cartTotal(items)：以整數分計算，加總每項 priceInCents 乘以 quantity。', c`function cartTotal(items) {
  return items.reduce((sum, item) => sum + item.priceInCents * item.quantity, 0);
}`, ['function cartTotal(items)', 'items.reduce(', 'item.priceInCents * item.quantity', ', 0)'], '初始值 0 讓空購物車也能得到正確結果。'],
    quiz: ['什麼時候才能把訂單標示為已付款？', ['使用者開啟成功頁', '收到並驗證金流的通知', '按下付款按鈕', '購物車清空時'], 1, '瀏覽器畫面可以偽造或中斷，伺服器驗證的通知才可靠。'],
    test: { cases: ['依伺服器價格計算總額。', '相同請求編號重送時，回傳同一筆訂單。', '竄改內容或簽章的通知都要拒絕。'], code: u`import { createHmac, timingSafeEqual } from 'node:crypto';

const prices = { vue: 800, nuxt: 1200 };
function createShop() {
  const requests = new Map();
  return (key, items) => {
    if (!requests.has(key)) {
      if (items.some(item => !Object.hasOwn(prices, item.id))) throw new Error('商品不存在');
      requests.set(key, { id: requests.size + 1, total: items.reduce((sum, item) => sum + prices[item.id] * item.quantity, 0) });
    }
    return requests.get(key);
  };
}
const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('hex');
function verify(text, signature, secret) {
  const [a, b] = [Buffer.from(sign(text, secret), 'hex'), Buffer.from(String(signature), 'hex')];
  return a.length === b.length && timingSafeEqual(a, b);
}

test('忽略瀏覽器的價格', () => {
  expect(createShop()('k1', [{ id: 'vue', quantity: 2, price: 1 }]).total).toBe(1600);
});

test('重送請求', () => {
  const order = createShop();
  expect(order('k1', [{ id: 'vue', quantity: 1 }])).toBe(order('k1', [{ id: 'vue', quantity: 1 }]));
  expect(order('k2', [{ id: 'nuxt', quantity: 1 }]).id).toBe(2);
});

test('驗證簽章', () => {
  const signature = sign('{"amount":800}', 'secret');
  expect(verify('{"amount":800}', signature, 'secret')).toBe(true);
  expect(verify('{"amount":1}', signature, 'secret')).toBe(false);
  expect(verify('{"amount":800}', undefined, 'secret')).toBe(false);
});`, debug: '付款成功但訂單沒有更新，先在金流後台查看 webhook 的狀態碼與回應內容，再以事件編號搜尋日誌。\n\n總額差 1 元時，檢查是否使用小數計算折扣或稅額，並明確規定在哪一步四捨五入。', quiz: ['idempotency key 應該在什麼時候換新？', ['每次重試', '每秒鐘', '開啟頁面時固定不變', '購物車內容改變，形成新的結帳時'], 3, '重試要沿用原編號才能避免重複；不同內容則是另一筆訂單。'] }
  },
  'collaboration-project': {
    why: '這個專案讓多人同時編輯同一份待辦清單，並看到誰在線上。伺服器是唯一的順序來源：每個操作先送到伺服器，取得遞增的序號後，再廣播給所有人。\n\n瀏覽器只套用下一個連續序號；序號重複就忽略，出現缺口則重新取得完整狀態。傳送「把項目 3 標為完成」這種小操作，比傳送整份清單更不容易互相覆蓋。每個操作另有唯一編號，重送時不會執行兩次。\n\n這裡使用 Server-Sent Events 接收更新、一般 POST 傳送操作，不需要 WebSocket，瀏覽器也會自動重新連線。在線狀態是暫時資料，以最後活動時間判斷，不存入資料庫。多人同時編輯長篇文字時，應使用 Yjs 這類 CRDT 套件，不要自行設計合併方式。部署多台主機時，需要 Redis 等服務轉送事件，並確認平台支援長時間連線。',
    code: c`// 檔案：shared/utils/board.js
export function applyOperation(items, { type, id, title }) {
  if (type === 'add') return items.some(item => item.id === id) ? items : [...items, { id, title, done: false }];
  if (type === 'toggle') return items.map(item => (item.id === id ? { ...item, done: !item.done } : item));
  if (type === 'remove') return items.filter(item => item.id !== id);
  return items;
}
export function receive(state, event) {
  if (event.version <= state.version) return { state, action: '忽略' };
  if (event.version !== state.version + 1) return { state, action: '重新同步' };
  return { state: { version: event.version, items: applyOperation(state.items, event.operation) }, action: '套用' };
}
// 檔案：server/utils/room.js
let state = { version: 0, items: [{ id: 'a', title: '準備簡報', done: false }] };
const handled = new Set();
const listeners = new Map();

export const getState = () => ({ ...state, online: listeners.size });
function broadcast(type, data) { for (const push of listeners.values()) push(type, data); }
export function join(id, push) { listeners.set(id, push); broadcast('online', { online: listeners.size }); }
export function leave(id) { listeners.delete(id); broadcast('online', { online: listeners.size }); }
export function submit(operationId, operation) {
  if (handled.has(operationId)) return state.version;
  handled.add(operationId);
  state = { version: state.version + 1, items: applyOperation(state.items, operation) };
  broadcast('operation', { version: state.version, operation });
  return state.version;
}
// 檔案：server/api/board/index.get.js
export default defineEventHandler(() => getState());
// 檔案：server/api/board/operations.post.js
import { z } from 'zod';
const schema = z.object({
  operationId: z.uuid(),
  operation: z.discriminatedUnion('type', [
    z.object({ type: z.literal('add'), id: z.uuid(), title: z.string().trim().min(1).max(100) }),
    z.object({ type: z.enum(['toggle', 'remove']), id: z.string().max(36) })
  ])
});
export default defineEventHandler(async event => {              // 正式專案先確認使用者是成員
  const { operationId, operation } = await readValidatedBody(event, schema.parse);
  return { version: submit(operationId, operation) };
});
// 檔案：server/api/board/events.get.js
import { randomUUID } from 'node:crypto';
export default defineEventHandler(async event => {
  const stream = createEventStream(event);
  const id = randomUUID();
  stream.onClosed(() => leave(id));
  join(id, (type, data) => stream.push({ event: type, data: JSON.stringify(data) }));
  return stream.send();
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { data } = await useFetch('/api/board');
const state = shallowRef({ version: data.value.version, items: data.value.items });
const online = ref(0);
const status = ref('連線中');
const title = ref('');
let source;

async function sync() {
  const latest = await $fetch('/api/board');
  if (latest.version >= state.value.version) state.value = { version: latest.version, items: latest.items };
}
onMounted(() => {
  source = new EventSource('/api/board/events');
  source.onopen = () => { status.value = '已連線'; sync(); };                 // 補上中斷期間的更新
  source.onerror = () => { status.value = '重新連線中'; };
  source.addEventListener('online', event => { online.value = JSON.parse(event.data).online; });
  source.addEventListener('operation', event => {
    const result = receive(state.value, JSON.parse(event.data));
    if (result.action === '重新同步') sync(); else state.value = result.state;
  });
});
onUnmounted(() => source?.close());

const send = operation => $fetch('/api/board/operations', { method: 'POST', body: { operationId: crypto.randomUUID(), operation } });
async function add() {
  if (!title.value.trim()) return;
  await send({ type: 'add', id: crypto.randomUUID(), title: title.value });
  title.value = '';
}
</script>

<template>
  <main>
    <p>{{ status }}，{{ online }} 人在線</p>
    <form @submit.prevent="add"><label>新項目 <input v-model="title"></label><button>加入</button></form>
    <ul>
      <li v-for="item in state.items" :key="item.id">
        {{ item.done ? '✓' : '○' }} {{ item.title }}
        <button type="button" @click="send({ type: 'toggle', id: item.id })">切換{{ item.title }}</button>
      </li>
    </ul>
    <p>版本 {{ state.version }}</p>
  </main>
</template>`,
    out: '已連線，1 人在線\n新項目 加入\n○ 準備簡報 切換準備簡報\n版本 0\n▶ 乙：開啟 /\n已連線，2 人在線\n新項目 加入\n○ 準備簡報 切換準備簡報\n版本 0\n▶ 乙：按「切換準備簡報」\n已連線，2 人在線\n新項目 加入\n✓ 準備簡報 切換準備簡報\n版本 1\n▶ 在「新項目」輸入「預約教室」\n已連線，2 人在線\n新項目 加入\n✓ 準備簡報 切換準備簡報\n版本 1\n▶ 按「加入」\n已連線，2 人在線\n新項目 加入\n✓ 準備簡報 切換準備簡報\n○ 預約教室 切換預約教室\n版本 2\n▶ 乙：等待 0.1 秒\n已連線，2 人在線\n新項目 加入\n✓ 準備簡報 切換準備簡報\n○ 預約教室 切換預約教室\n版本 2',
    walk: ['「乙：」代表第二個分頁，開啟後兩邊都顯示 2 人在線。', '乙切換項目後，甲沒有操作也收到更新。', '兩人分別修改不同內容，都能保留。', '操作者也等待廣播才更新畫面，因此所有人套用的順序完全相同。'],
    traps: [['「切換完成」因重試執行兩次，狀態又變回來', '以操作編號去除重複；也可改為傳送明確的目標狀態 done: true。'], ['正式站每隔幾十秒就中斷，或更新一次全部到達', '代理有逾時或緩衝。定期傳送心跳，並關閉此路徑的緩衝。']],
    task: ['完成 canApply(currentVersion, event)：只有事件版本剛好是目前版本加 1 時回傳 true。', c`function canApply(currentVersion, event) {
  return event.version === currentVersion + 1;
}`, ['function canApply(currentVersion, event)', 'event.version === currentVersion + 1'], '較小表示重複，較大則表示中間有遺漏。'],
    quiz: ['目前版本是 5，收到版本 8 的操作時應怎麼做？', ['直接套用', '重新取得完整狀態', '忽略所有後續更新', '把版本改成 6'], 1, '缺少 6 與 7，直接套用會讓不同人的畫面不一致。'],
    test: { cases: ['依序套用操作，得到相同結果。', '重複事件不改變狀態，缺口要求重新同步。', '同一操作重送兩次，只能執行一次。'], code: u`const apply = (items, op) => (op.type === 'add' ? [...items, { id: op.id, done: false }]
  : items.map(item => (item.id === op.id ? { ...item, done: !item.done } : item)));
function receive(state, event) {
  if (event.version <= state.version) return { state, action: '忽略' };
  if (event.version !== state.version + 1) return { state, action: '重新同步' };
  return { state: { version: event.version, items: apply(state.items, event.operation) }, action: '套用' };
}
function createServer() {
  const [events, handled] = [[], new Set()];
  return {
    events,
    submit(id, operation) {
      if (handled.has(id)) return;
      handled.add(id);
      events.push({ version: events.length + 1, operation });
    }
  };
}
const start = { version: 0, items: [] };

test('依序套用', () => {
  const server = createServer();
  server.submit('1', { type: 'add', id: 'a' });
  server.submit('2', { type: 'toggle', id: 'a' });
  const result = server.events.reduce((state, event) => receive(state, event).state, start);
  expect(result).toEqual({ version: 2, items: [{ id: 'a', done: true }] });
});

test('重複與缺口', () => {
  const state = { version: 5, items: [] };
  const event = version => ({ version, operation: { type: 'add', id: 'x' } });
  expect(receive(state, event(5))).toEqual({ state, action: '忽略' });
  expect(receive(state, event(7))).toEqual({ state, action: '重新同步' });
});

test('重送操作', () => {
  const server = createServer();
  server.submit('same', { type: 'toggle', id: 'a' });
  server.submit('same', { type: 'toggle', id: 'a' });
  expect(server.events).toHaveLength(1);
});`, debug: '兩個畫面不同時，先比較版本號。版本相同但內容不同，表示操作函式讀取了時間、亂數等不固定的值。\n\n在 Network 選取 events 請求，EventStream 分頁會列出每一則收到的事件。', quiz: ['為什麼由伺服器決定操作順序？', ['每台電腦收到訊息的時間不同，需要單一依據', '瀏覽器不能計算', '可以不檢查權限', '節省螢幕空間'], 0, '所有人依相同順序套用相同操作，結果才會一致。'] }
  },
  'saas-capstone': {
    why: '總整專案把前面的內容組合成多組織共用的 SaaS。最重要的規則是租戶隔離：任何資料都屬於某個組織，查詢時必須同時帶上組織編號。不要在每個 API 自行記得加條件，而是由 requireTenant 確認成員身分後，回傳只能存取該組織資料的 repository。\n\n資源不屬於自己時回傳 404 而不是 403，避免透露它存在。角色依「使用者在該組織」決定，同一人在不同組織可以有不同角色。資料庫可再啟用 PostgreSQL 的 Row Level Security，作為第二層保護。\n\n方案限制必須在伺服器寫入時檢查，並與新增放在同一交易，避免同時送出而超額。重要操作要寫入稽核紀錄。上線前依序確認：租戶隔離測試、備份與還原演練、監控與警報、付款通知、資料匯出與刪除流程。先完成一條完整的使用流程，再逐步增加功能。',
    code: c`// 檔案：shared/utils/plans.js
export const plans = { free: { courses: 2 }, pro: { courses: 100 } };
const roles = { owner: ['course:create', 'audit:read'], member: ['course:create'], viewer: [] };
export const allows = (role, action) => Object.hasOwn(roles, role) && roles[role].includes(action);
// 檔案：server/utils/tenant.js
const organizations = new Map([['north', { name: '北區學校', plan: 'free' }], ['south', { name: '南區學校', plan: 'pro' }]]);
const memberships = [
  { user: 'amy', organization: 'north', role: 'owner' }, { user: 'amy', organization: 'south', role: 'viewer' },
  { user: 'bob', organization: 'south', role: 'owner' }
];
const courses = [{ id: 1, organization: 'north', title: 'Vue' }, { id: 2, organization: 'south', title: '南區機密課程' }];
const audits = [];

function repositoryFor(organization) {                       // 所有存取都已限定組織
  return {
    list: () => courses.filter(course => course.organization === organization).map(({ id, title }) => ({ id, title })),
    find: id => courses.find(course => course.organization === organization && course.id === id),
    create(title) { const course = { id: courses.length + 1, organization, title }; courses.push(course); return { id: course.id, title }; },
    audit(user, action, target) { audits.push({ organization, user, action, target }); },
    audits: () => audits.filter(item => item.organization === organization).map(({ user, action, target }) => ({ user, action, target }))
  };
}
export function requireTenant(event, action) {
  const user = getCookie(event, 'demo-user');                 // 練習用；正式專案由加密的 session 取得
  if (!user) throw createError({ status: 401, message: '請先登入' });
  const id = getRouterParam(event, 'organization');
  const membership = memberships.find(item => item.user === user && item.organization === id);
  if (!membership) throw createError({ status: 404, message: '找不到組織' });
  if (action && !allows(membership.role, action)) throw createError({ status: 403, message: '權限不足' });
  return { user, role: membership.role, organization: organizations.get(id), repository: repositoryFor(id) };
}
// 檔案：server/api/[organization]/index.get.js
export default defineEventHandler(event => {
  const { role, organization, repository } = requireTenant(event);
  return { name: organization.name, plan: organization.plan, role, limit: plans[organization.plan].courses, courses: repository.list() };
});
// 檔案：server/api/[organization]/courses/index.post.js
export default defineEventHandler(async event => {
  const { user, organization, repository } = requireTenant(event, 'course:create');
  const title = String((await readBody(event))?.title ?? '').trim();
  if (!title || title.length > 50) throw createError({ status: 400, message: '名稱需為 1 到 50 個字' });
  if (repository.list().length >= plans[organization.plan].courses) throw createError({ status: 402, message: '已達方案上限，請升級' });
  const course = repository.create(title);
  repository.audit(user, 'course:create', title);
  setResponseStatus(event, 201);
  return course;
});
// 檔案：server/api/[organization]/courses/[id].get.js
export default defineEventHandler(event => {
  const { repository } = requireTenant(event);
  const course = repository.find(Number(getRouterParam(event, 'id')));
  if (!course) throw createError({ status: 404, message: '找不到課程' });
  return { id: course.id, title: course.title };
});
// 檔案：server/api/[organization]/audits.get.js
export default defineEventHandler(event => requireTenant(event, 'audit:read').repository.audits());
<!-- 檔案：app/pages/index.vue -->
<script setup>
useCookie('demo-user').value = 'amy';
const organization = ref('north');
const { data, refresh } = await useFetch(() => ´/api/§{organization.value}´, { headers: { cookie: 'demo-user=amy' } });
const title = ref('');
const message = ref('');
const lookup = ref('');

async function run(task) {
  message.value = '';
  try { message.value = await task(); } catch (error) { message.value = ´§{error.status}：§{error.data?.message}´; }
}
const create = () => run(async () => {
  await $fetch(´/api/§{organization.value}/courses´, { method: 'POST', body: { title: title.value } });
  title.value = '';
  await refresh();
  return '已新增';
});
const peek = () => run(async () => (await $fetch(´/api/§{organization.value}/courses/2´)).title);
const audits = () => run(async () => (await $fetch(´/api/§{organization.value}/audits´)).map(item => ´§{item.user} §{item.action} §{item.target}´).join('；'));
</script>

<template>
  <main>
    <button type="button" @click="organization = 'north'">北區</button>
    <button type="button" @click="organization = 'south'">南區</button>
    <h1>{{ data.name }}（{{ data.plan }}，{{ data.role }}）</h1>
    <ul><li v-for="course in data.courses" :key="course.id">{{ course.title }}</li></ul>
    <p>課程 {{ data.courses.length }} / {{ data.limit }}</p>
    <form @submit.prevent="create"><label>新課程 <input v-model="title"></label><button>新增</button></form>
    <button type="button" @click="peek">讀取課程 2</button>
    <button type="button" @click="audits">稽核紀錄</button>
    <p role="status">{{ message }}</p>
  </main>
</template>`,
    out: '北區 南區\n北區學校（free，owner）\nVue\n課程 1 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n▶ 按「讀取課程 2」\n北區 南區\n北區學校（free，owner）\nVue\n課程 1 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n404：找不到課程\n▶ 在「新課程」輸入「Nuxt」\n北區 南區\n北區學校（free，owner）\nVue\n課程 1 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n404：找不到課程\n▶ 按「新增」\n北區 南區\n北區學校（free，owner）\nVue\nNuxt\n課程 2 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n已新增\n▶ 在「新課程」輸入「Pinia」\n北區 南區\n北區學校（free，owner）\nVue\nNuxt\n課程 2 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n已新增\n▶ 按「新增」\n北區 南區\n北區學校（free，owner）\nVue\nNuxt\n課程 2 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\n402：已達方案上限，請升級\n▶ 按「稽核紀錄」\n北區 南區\n北區學校（free，owner）\nVue\nNuxt\n課程 2 / 2\n新課程 新增\n讀取課程 2 稽核紀錄\namy course:create Nuxt\n▶ 按「南區」\n北區 南區\n南區學校（pro，viewer）\n南區機密課程\n課程 1 / 100\n新課程 新增\n讀取課程 2 稽核紀錄\namy course:create Nuxt\n▶ 按「稽核紀錄」\n北區 南區\n南區學校（pro，viewer）\n南區機密課程\n課程 1 / 100\n新課程 新增\n讀取課程 2 稽核紀錄\n403：權限不足\n▶ 請求 GET /api/north\n401\n{"message":"請先登入"}',
    walk: ['Amy 在北區是 owner、在南區只是 viewer，權限依組織而不同。', '課程 2 屬於南區；從北區讀取時得到 404，看不出它是否存在。', '免費方案第 3 門課由伺服器拒絕，與畫面是否停用按鈕無關。', '稽核紀錄同樣經過 repository，只能看到自己組織的操作。'],
    traps: [['API 以 findCourse(id) 查詢，之後才想起要檢查組織', '讓查詢函式本身就限定組織，忘記檢查時也不會洩漏。'], ['相信請求內容中的 organizationId', '組織必須與登入者的成員資格比對，不能只看請求。']],
    task: ['完成 getCourse(tenant, id)：以 await db.findCourse(id) 取得課程；不存在或 course.tenantId 不等於 tenant.id 時，拋出 status 404、message「找不到課程」；否則回傳課程。', c`async function getCourse(tenant, id) {
  const course = await db.findCourse(id);
  if (!course || course.tenantId !== tenant.id) {
    throw createError({ status: 404, message: '找不到課程' });
  }
  return course;
}`, ['await db.findCourse(id)', '!course ||', 'course.tenantId !== tenant.id', 'status: 404', 'return course'], '不存在與不屬於自己，要回傳完全相同的錯誤。'],
    quiz: ['讀取其他組織的課程時，為什麼回傳 404 而不是 403？', ['404 比較快', '403 只能用於登入', '避免透露該課程存在', '讓瀏覽器快取'], 2, '403 等於承認資源存在，攻擊者可以逐一嘗試編號。'],
    test: { cases: ['成員只能看到自己組織的資料。', '剛好達到方案上限時不能再新增。', '以其他組織的課程編號讀取，結果必須與不存在相同。'], code: u`import { createError } from 'h3';

function createService({ courses, memberships, limits }) {
  return (user, organization) => {
    const member = memberships.find(m => m.user === user && m.organization === organization);
    const missing = () => createError({ status: 404, message: '找不到' });
    if (!member) throw missing();
    const mine = () => courses.filter(course => course.organization === organization);
    return {
      list: mine,
      get(id) { const course = mine().find(item => item.id === id); if (!course) throw missing(); return course; },
      create(title) {
        if (member.role !== 'owner') throw createError({ status: 403, message: '權限不足' });
        if (mine().length >= limits[organization]) throw createError({ status: 402, message: '已達上限' });
        courses.push({ id: courses.length + 1, organization, title });
      }
    };
  };
}
const setup = () => createService({
  courses: [{ id: 1, organization: 'a', title: 'Vue' }, { id: 2, organization: 'b', title: '機密' }],
  memberships: [{ user: 'amy', organization: 'a', role: 'owner' }, { user: 'cat', organization: 'a', role: 'viewer' }],
  limits: { a: 2, b: 9 }
});
const failure = fn => { try { fn(); return null; } catch (error) { return [error.statusCode, error.message]; } };

test('只看到自己的組織', () => {
  expect(setup()('amy', 'a').list().map(course => course.title)).toEqual(['Vue']);
  expect(failure(() => setup()('amy', 'b'))).toEqual([404, '找不到']);
});

test('方案上限與角色', () => {
  const service = setup();
  service('amy', 'a').create('Nuxt');
  expect(failure(() => service('amy', 'a').create('Pinia'))).toEqual([402, '已達上限']);
  expect(failure(() => service('cat', 'a').create('x'))).toEqual([403, '權限不足']);
});

test('跨組織讀取', () => {
  const amy = setup()('amy', 'a');
  expect(failure(() => amy.get(2))).toEqual(failure(() => amy.get(999)));
});`, debug: '懷疑資料外洩時，以兩個組織的帳號對每個 API 交叉測試，並把結果寫成自動測試，新增 API 時一起執行。\n\n方案限制偶爾失效，通常是同時送出造成。把計數與新增放進同一個交易，或由資料庫限制。', quiz: ['租戶隔離測試最重要的一項是什麼？', ['首頁能開啟', '以甲組織身分讀取乙組織的真實編號', '按鈕顏色正確', '文字已翻譯'], 1, '必須使用確實存在的資料，才能證明被正確阻擋。'] }
  }
};
