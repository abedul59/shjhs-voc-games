import { code as c } from '../code.js';
import { unitTest as u } from './vitest.js';

export default {
  'nuxt-structure': {
    why: 'Nuxt 是以 Vue 建立完整網站的框架，提供路由、伺服器渲染、API 與建置工具。Nuxt 4 將前端程式放在 app 資料夾，後端放在 server，兩邊共用的程式放在 shared，靜態檔案放在 public。\n\napp/pages 的檔案自動成為路由：index.vue 是首頁，courses/[id].vue 是動態路由，[...slug].vue 接收多層路徑。圓括號資料夾例如 (admin) 只用來分組，不會出現在網址。app/layouts 放共用外框，app/middleware 放導覽前的檢查。\n\ncomponents、composables 與 utils 內的檔案會自動匯入，Vue 的 ref、computed 也是。元件名稱包含資料夾，因此 components/course/Card.vue 要寫成 <CourseCard>。definePageMeta 在建置時就會讀取，內容不能使用元件內的變數。建立專案使用 npm create nuxt@latest，並以 npm run dev 啟動。',
    code: c`<!-- 檔案：app/app.vue -->
<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
<!-- 檔案：app/layouts/default.vue -->
<template>
  <div>
    <nav>
      <NuxtLink to="/">首頁</NuxtLink>
      <NuxtLink to="/courses/2">課程二</NuxtLink>
      <NuxtLink to="/admin">後台</NuxtLink>
    </nav>
    <main><slot /></main>
  </div>
</template>
<!-- 檔案：app/layouts/plain.vue -->
<template><main>簡易版面 <slot /></main></template>
<!-- 檔案：app/components/course/Card.vue -->
<script setup>
defineProps({ title: { type: String, required: true } });
</script>

<template><article>📘 {{ title }}</article></template>
// 檔案：app/composables/useRole.js
export const useRole = () => useState('role', () => 'guest');      // 每個請求各自獨立
// 檔案：app/middleware/admin.js
export default defineNuxtRouteMiddleware(() => {
  if (useRole().value !== 'admin') return navigateTo('/login');
});
<!-- 檔案：app/pages/index.vue -->
<template>
  <h1>學習首頁</h1>
</template>
<!-- 檔案：app/pages/courses/[id].vue -->
<script setup>
definePageMeta({ validate: route => /^\d+$/.test(route.params.id) });

const route = useRoute();
const title = computed(() => ´課程 §{route.params.id}´);
useHead({ title });
</script>

<template><CourseCard :title="title" /></template>
<!-- 檔案：app/pages/login.vue -->
<script setup>
definePageMeta({ layout: 'plain' });
const role = useRole();
async function login() {
  role.value = 'admin';
  await navigateTo('/admin');
}
</script>

<template><button type="button" @click="login">登入</button></template>
<!-- 檔案：app/pages/admin.vue -->
<script setup>
definePageMeta({ middleware: 'admin' });
</script>

<template><h1>後台首頁</h1></template>
<!-- 檔案：app/error.vue -->
<script setup>
const { error } = defineProps({ error: Object });
</script>

<template>
  <h1>{{ error.status === 404 ? '找不到頁面' : '發生錯誤' }}</h1>
  <button type="button" @click="clearError({ redirect: '/' })">回首頁</button>
</template>`,
    out: '首頁 課程二 後台\n學習首頁\n▶ 按「課程二」\n首頁 課程二 後台\n📘 課程 2\n▶ 查看 head\ntitle：課程 2\n▶ 按「後台」\n簡易版面 登入\n▶ 按「登入」\n首頁 課程二 後台\n後台首頁\n▶ 開啟 /courses/abc\n找不到頁面\n回首頁\n▶ 按「回首頁」\n首頁 課程二 後台\n學習首頁',
    walk: ['元件、Composable 與 computed 都沒有寫 import，由 Nuxt 自動處理。', 'validate 不通過時顯示 404，而不是進入頁面後才出錯。', '未登入時 middleware 導向 /login，並套用另一個版面。', 'NuxtRouteAnnouncer 不會顯示在畫面上，切換頁面時由讀屏唸出新標題。', 'error.vue 取代整個畫面；clearError 清除錯誤並回到首頁。'],
    traps: [['把 components 等資料夾放在專案根目錄，Nuxt 4 找不到元件', '前端資料夾都要移到 app 底下；server、public 與 shared 留在根目錄。'], ['頁面有兩個根元素，切換動畫失效或出現警告', '每個頁面使用單一根元素，註解也不要放在外層。']],
    task: ['完成 app/pages/courses/[id].vue：以 useRoute() 取得 id，用 computed 建立「課程 〈id〉」，交給 useHead 當標題，並顯示在 <h1>。', c`<script setup>
const route = useRoute();
const title = computed(() => ´課程 §{route.params.id}´);
useHead({ title });
</script>

<template>
  <h1>{{ title }}</h1>
</template>`, ['const route = useRoute()', 'computed(() =>', 'route.params.id', 'useHead({ title })', '<h1>{{ title }}</h1>'], '把 computed 直接交給 useHead，id 改變時標題也會更新。'],
    quiz: ['app/components/course/Card.vue 在模板中的預設名稱是什麼？', ['<Card>', '<course-Card-vue>', '<CourseCard>', '<AppCard>'], 2, '元件名稱由資料夾與檔名組成，避免不同資料夾的同名檔案衝突。'],
    test: { cases: ['數字 id 應通過驗證。', '最長的合法 id 仍可使用。', '文字、負數與過長的 id 都要拒絕。'], code: u`// 可放在 app/utils/courseRoute.js，再由 definePageMeta 的 validate 使用相同規則
const isCourseId = id => /^[1-9]\d{0,8}$/.test(id);

test('接受課程編號', () => {
  expect(isCourseId('42')).toBe(true);
});

test('長度邊界', () => {
  expect(isCourseId('999999999')).toBe(true);
  expect(isCourseId('1000000000')).toBe(false);
});

test.each(['', '0', 'abc', '-1', '1.5', '1/edit'])('拒絕 %j', id => {
  expect(isCourseId(id)).toBe(false);
});`, debug: '找不到元件時，開啟 .nuxt/components.d.ts 搜尋名稱，可看到 Nuxt 實際使用的名稱。\n\n新增資料夾後沒有反應，重新啟動開發伺服器。若 app/pages 是專案中第一次建立，更需要重新啟動。', quiz: ['validate 回傳 false 時，使用者會看到什麼？', ['空白頁', '404 錯誤頁', '登入頁', '上一頁'], 1, 'Nuxt 會停止載入該頁面，並顯示 404。'] }
  },
  'nuxt-rendering-data': {
    why: '第一次開啟網頁時，Nuxt 先在伺服器執行元件並回傳完整 HTML，使用者很快就能看到內容，搜尋引擎也能讀取。接著瀏覽器下載 JavaScript，把事件接到現有畫面上，這個過程稱為 hydration。之後切換頁面就只在瀏覽器進行。\n\n元件會執行兩次，因此兩邊第一次產生的畫面必須相同。目前時間、亂數、視窗寬度與 localStorage 都會造成 hydration mismatch，應在 onMounted 後才使用，或以 <ClientOnly> 包住。\n\n載入頁面資料使用 useFetch 或 useAsyncData：伺服器取得的結果會隨頁面傳給瀏覽器，不必再請求一次。直接在 setup 中 await $fetch 則會請求兩次。$fetch 適合用在點擊按鈕、送出表單等操作。網址與 query 傳入 ref 或 getter 時，改變後會自動重新載入。',
    code: c`// 檔案：server/api/courses.get.js
let requests = 0;
const titles = ['Vue', 'Nuxt', 'Pinia', 'Nitro', 'Vite'];

export default defineEventHandler(async event => {
  const { page = '1', q = '' } = getQuery(event);
  if (q === 'error') throw createError({ status: 503, message: '服務忙碌' });
  await new Promise(resolve => setTimeout(resolve, 100));
  const found = titles.filter(title => title.toLowerCase().includes(String(q).toLowerCase()));
  return { rows: found.slice((page - 1) * 2, page * 2), total: found.length, requests: ++requests };
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const page = ref(1);
const q = ref('');
const { data, status, error, refresh } = await useFetch('/api/courses', { query: { page, q } });

const time = ref('');                                    // 伺服器與瀏覽器先顯示相同內容
onMounted(() => { time.value = '已掛載'; });
const place = import¤.meta.server ? '伺服器' : '瀏覽器';    // 只用於紀錄，不直接顯示
const renderedOn = useState('renderedOn', () => place);
</script>

<template>
  <div>
    <p>首次產生於{{ renderedOn }}，{{ time || '尚未掛載' }}</p>
    <label>搜尋 <input v-model.lazy="q"></label>
    <p v-if="status === 'pending'">載入中</p>
    <p v-else-if="error">{{ error.data?.message ?? '載入失敗' }} <button type="button" @click="refresh()">重試</button></p>
    <template v-else>
      <ul><li v-for="title in data.rows" :key="title">{{ title }}</li></ul>
      <p>共 {{ data.total }} 筆，伺服器收到 {{ data.requests }} 次請求</p>
    </template>
    <button type="button" @click="page += 1">下一頁</button>
  </div>
</template>`,
    out: '首次產生於伺服器，已掛載\n搜尋\nVue\nNuxt\n共 5 筆，伺服器收到 1 次請求\n下一頁\n▶ 按「下一頁」\n首次產生於伺服器，已掛載\n搜尋\nPinia\nNitro\n共 5 筆，伺服器收到 2 次請求\n下一頁\n▶ 在「搜尋」輸入「error」\n首次產生於伺服器，已掛載\n搜尋\nPinia\nNitro\n共 5 筆，伺服器收到 2 次請求\n下一頁\n▶ 按鍵 Tab\n首次產生於伺服器，已掛載\n搜尋\n服務忙碌 重試\n下一頁',
    walk: ['伺服器與瀏覽器都執行了元件，但 API 只收到 1 次請求。', 'renderedOn 由伺服器決定並帶到瀏覽器，因此兩邊相同。', '修改 page 後，useFetch 自動重新載入。', '.lazy 讓搜尋文字在離開欄位後才生效；錯誤以 error 保存，頁面其他部分仍能操作。'],
    traps: [['Console 出現 Hydration text content mismatch', '兩邊第一次的畫面不同。把時間、亂數或瀏覽器資料移到 onMounted。'], ['const { data } = await $fetch(...) 寫在 setup，API 被呼叫兩次', '頁面資料改用 useFetch；$fetch 留給使用者操作。']],
    task: ['以 useFetch 取得 /api/courses：query 含 page 這個 ref，取出 data、status 與 error，並在載入中、失敗與成功時分別顯示「載入中」、「載入失敗」與課程數量。', c`<script setup>
const page = ref(1);
const { data, status, error } = await useFetch('/api/courses', { query: { page } });
</script>

<template>
  <p v-if="status === 'pending'">載入中</p>
  <p v-else-if="error">載入失敗</p>
  <p v-else>共 {{ data.length }} 門課程</p>
</template>`, ["await useFetch('/api/courses'", 'query: { page }', "status === 'pending'", 'v-else-if="error"', 'data.length'], '傳入 page 本身而不是 page.value，改變時才會重新載入。'],
    quiz: ['使用者按下「保存」時，最適合使用哪一個？', ['useFetch', '在 onMounted 呼叫 useAsyncData', '<ClientOnly>', '$fetch'], 3, 'useFetch 用於載入頁面資料；操作觸發的請求使用 $fetch。'],
    test: { cases: ['伺服器產生的 HTML 應包含資料。', '兩個請求的狀態不能互相影響。', '兩邊首次畫面不同時，必須能被發現。'], code: u`import { createSSRApp, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';

const Page = {
  props: ['title'],
  setup(props) {
    const clicks = ref(0);                       // 狀態在 setup 內建立
    clicks.value += 1;
    return () => h('p', ´§{props.title}：§{clicks.value}´);
  }
};

test('HTML 含有資料', async () => {
  expect(await renderToString(createSSRApp(Page, { title: 'Vue' }))).toBe('<p>Vue：1</p>');
});

test('每個請求各自獨立', async () => {
  const pages = await Promise.all(['甲', '乙'].map(title => renderToString(createSSRApp(Page, { title }))));
  expect(pages).toEqual(['<p>甲：1</p>', '<p>乙：1</p>']);
});

test('不穩定的內容會造成差異', async () => {
  let n = 0;
  const Unstable = { render: () => h('p', ´編號 §{++n}´) };
  const [server, browser] = [await renderToString(createSSRApp(Unstable)), await renderToString(createSSRApp(Unstable))];
  expect(server).not.toBe(browser);
});`, debug: '在瀏覽器選「檢視網頁原始碼」，可看到伺服器實際產生的 HTML；開發者工具的 Elements 則是執行後的結果。\n\n懷疑重複請求時，在 API 中輸出一行紀錄，並比較伺服器終端機與瀏覽器 Network。', quiz: ['為什麼狀態不能宣告在模組最外層？', ['檔案會太長', '多個使用者的請求會共用同一份', 'ref 不允許', '會影響樣式'], 1, '伺服器程序會同時服務許多人，模組只載入一次。'] }
  },
  'nuxt-server': {
    why: 'server/api 內的檔案自動成為 API，檔名可以指定方法，例如 courses.get.js 與 courses.post.js；[id].js 為動態參數。回傳物件會自動轉成 JSON。伺服器程式不會傳到瀏覽器，因此資料庫連線與金鑰只能放在這裡。\n\n設定值寫在 nuxt.config 的 runtimeConfig，並由 NUXT_ 開頭的環境變數覆寫：apiSecret 對應 NUXT_API_SECRET。public 內的值會送到瀏覽器，其餘只有伺服器能讀取。\n\n伺服器不能相信任何輸入。參數、query 與 body 都要驗證，並以 createError 回傳正確狀態碼：400 格式錯誤、401 未登入、403 無權限、404 找不到、409 衝突。未預期的錯誤在正式站只回傳一般訊息。這裡使用自動匯入的 defineEventHandler；Nuxt 4.7 起也能從 nuxt/server 匯入 defineHandler，寫法更接近 Nuxt 5，但兩套輔助函式不可混用。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  runtimeConfig: {
    apiSecret: '',                                  // NUXT_API_SECRET，只有伺服器可讀
    public: { siteName: '學習網站' }                 // 瀏覽器也看得到
  }
});
// 檔案：server/utils/courses.js
const courses = new Map([[1, { id: 1, title: 'Vue' }]]);      // 練習用，重新啟動就會清空
let nextId = 2;

export const listCourses = () => [...courses.values()];
export const findCourse = id => courses.get(id);
export function addCourse(title) {
  if (listCourses().some(course => course.title === title)) return null;
  const course = { id: nextId++, title };
  courses.set(course.id, course);
  return course;
}
// 檔案：server/api/courses/index.get.js
export default defineEventHandler(() => listCourses());
// 檔案：server/api/courses/index.post.js
import { z } from 'zod';
const schema = z.object({ title: z.string().trim().min(1, '請輸入名稱').max(50, '名稱最多 50 個字') });

export default defineEventHandler(async event => {
  const { apiSecret } = useRuntimeConfig(event);
  if (!apiSecret || getHeader(event, 'authorization') !== ´Bearer §{apiSecret}´) {
    throw createError({ status: 401, message: '請先登入' });
  }
  const body = await readValidatedBody(event, value => schema.safeParse(value));
  if (!body.success) throw createError({ status: 400, message: '資料錯誤', data: { title: body.error.issues[0].message } });
  const course = addCourse(body.data.title);
  if (!course) throw createError({ status: 409, message: '課程名稱重複' });
  setResponseStatus(event, 201);
  return course;
});
// 檔案：server/api/courses/[id].get.js
export default defineEventHandler(event => {
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isInteger(id)) throw createError({ status: 400, message: '編號必須是整數' });
  const course = findCourse(id);
  if (!course) throw createError({ status: 404, message: '找不到課程' });
  return course;
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { public: { siteName } } = useRuntimeConfig();
const { data } = await useFetch('/api/courses');
</script>

<template><div><h1>{{ siteName }}</h1><p>{{ data.length }} 門課程</p></div></template>`,
    out: '學習網站\n1 門課程\n▶ 請求 GET /api/courses/1\n200\n{"id":1,"title":"Vue"}\n▶ 請求 GET /api/courses/9\n404\n{"message":"找不到課程"}\n▶ 請求 GET /api/courses/abc\n400\n{"message":"編號必須是整數"}\n▶ 請求 POST /api/courses {"title":"Nuxt"}\n401\n{"message":"請先登入"}\n▶ 請求 POST /api/courses {"title":" "} [authorization=Bearer demo-secret]\n400\n{"message":"資料錯誤","data":{"title":"請輸入名稱"}}\n▶ 請求 POST /api/courses {"title":"Nuxt"} [authorization=Bearer demo-secret]\n201\n{"id":2,"title":"Nuxt"}\n▶ 請求 POST /api/courses {"title":"Nuxt"} [authorization=Bearer demo-secret]\n409\n{"message":"課程名稱重複"}',
    walk: ['執行時設定 NUXT_API_SECRET=demo-secret，不必重新建置。', '先檢查身分再處理內容，未登入者得不到任何資料細節。', '方括號代表附加的標頭；結果為求簡潔，只列出錯誤的 message 與 data。', 'server/utils 的函式同樣自動匯入，API 檔案只負責處理 HTTP。'],
    traps: [['把金鑰寫在 runtimeConfig.public，任何人都能在瀏覽器看到', '移到 public 外層，只在伺服器使用，並立即更換已外洩的金鑰。'], ['statusText 使用中文，出現 Invalid character 或文字遺失', 'statusText 只能使用英文與數字。說明文字放在 message。']],
    task: ['建立 server/api/health.get.js：回傳 { ready: true, now }，now 為目前時間的 ISO 文字。', c`export default defineEventHandler(() => {
  return { ready: true, now: new Date().toISOString() };
});`, ['export default defineEventHandler(', 'ready: true', 'new Date().toISOString()'], '直接回傳物件，Nuxt 會轉成 JSON。'],
    quiz: ['哪個環境變數會覆寫 runtimeConfig.apiSecret？', ['API_SECRET', 'NUXT_API_SECRET', 'NUXT_PUBLIC_API_SECRET', 'VITE_API_SECRET'], 1, '名稱以 NUXT_ 開頭，駝峰式改為大寫與底線。'],
    test: { cases: ['有效請求回傳 201 與新課程。', '名稱剛好 50 個字可以通過。', '未登入回傳 401，格式錯誤回傳 400，而且都不能新增資料。'], code: u`import { createApp, createError, createRouter, defineEventHandler, getHeader, readBody, setResponseStatus, toWebHandler } from 'h3';

function setup() {
  const saved = [];
  const router = createRouter().post('/courses', defineEventHandler(async event => {
    if (getHeader(event, 'authorization') !== 'Bearer secret') throw createError({ status: 401, message: '請先登入' });
    const title = String((await readBody(event))?.title ?? '').trim();
    if (!title || title.length > 50) throw createError({ status: 400, message: '名稱錯誤' });
    saved.push(title);
    setResponseStatus(event, 201);
    return { title };
  }));
  const handler = toWebHandler(createApp().use(router));
  const post = (body, token = 'secret') => handler(new Request('http://localhost/courses', {
    method: 'POST', headers: { authorization: ´Bearer §{token}´, 'content-type': 'application/json' }, body: JSON.stringify(body)
  }));
  return { saved, post };
}

test('新增課程', async () => {
  const { post } = setup();
  const response = await post({ title: ' Nuxt ' });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ title: 'Nuxt' });
});

test('長度邊界', async () => {
  const { post } = setup();
  expect((await post({ title: 'a'.repeat(50) })).status).toBe(201);
  expect((await post({ title: 'a'.repeat(51) })).status).toBe(400);
});

test('拒絕時不新增', async () => {
  const { post, saved } = setup();
  expect((await post({ title: 'Nuxt' }, 'wrong')).status).toBe(401);
  expect((await post({})).status).toBe(400);
  expect(saved).toEqual([]);
});`, debug: '先以瀏覽器開啟或 curl 呼叫 API，把前端排除。回傳 HTML 表示路徑不符，請求落到頁面路由；回傳 405 則表示檔名的方法不同。\n\nruntimeConfig 是空值時，確認環境變數以 NUXT_ 開頭，且設定檔中已宣告該欄位。', quiz: ['測試拒絕的情況時，為什麼還要檢查 saved？', ['確認狀態碼是數字', '加快測試', '確認錯誤訊息的語言', '確認沒有先寫入資料才回傳錯誤'], 3, '只檢查狀態碼，可能漏掉「已經保存但回報失敗」的錯誤。'] }
  },
  'nuxt-layers-modules': {
    why: 'Layer 是一個可被其他專案沿用的 Nuxt 專案，包含元件、頁面、版面、API 與設定，適合多個網站共用設計或功能。放在 layers 資料夾的項目會自動載入；也可以用 extends 指定本機路徑、npm 套件或 Git 儲存庫。遇到同名檔案時，主專案優先於 layer。\n\nModule 則在建置階段執行，可修改設定、加入元件、外掛或 API，@pinia/nuxt、@nuxt/image 都是 module。專案的 modules 資料夾會自動載入，也可用 defineNuxtModule 建立，並透過 @nuxt/kit 的 addComponent、addPlugin、addServerHandler 加入功能。\n\n簡單判斷：要共用一般檔案時用 layer；需要依設定產生內容或調整建置時用 module。app.config 適合可公開、會在執行中讀取的介面設定，各層會合併；需要由環境變數改變或不能公開的設定則放在 runtimeConfig。',
    code: c`// 檔案：layers/brand/nuxt.config.js
export default defineNuxtConfig({});
// 檔案：layers/brand/app/app.config.js
export default defineAppConfig({ brand: { name: '共用品牌', color: '藍色' } });
<!-- 檔案：layers/brand/app/components/BrandHeader.vue -->
<script setup>
const { brand } = useAppConfig();
</script>

<template><header>{{ brand.name }}（{{ brand.color }}）</header></template>
<!-- 檔案：layers/brand/app/components/BrandFooter.vue -->
<template><footer>共用頁尾</footer></template>
<!-- 檔案：layers/brand/app/pages/about.vue -->
<template><h1>共用的關於頁</h1></template>
// 檔案：app/app.config.js
export default defineAppConfig({ brand: { name: '學習網站' } });      // 只覆寫名稱
<!-- 檔案：app/components/BrandFooter.vue -->
<template><footer>自己的頁尾</footer></template>
// 檔案：modules/version.js
import { addServerHandler, addTypeTemplate, createResolver, defineNuxtModule } from '@nuxt/kit';

export default defineNuxtModule({
  meta: { name: 'version', configKey: 'version' },
  defaults: { route: '/api/version', number: '0.0.0' },
  setup(options, nuxt) {
    if (!options.route.startsWith('/')) throw new Error('version.route 必須以 / 開頭');
    const { resolve } = createResolver(import¤.meta.url);
    nuxt.options.runtimeConfig.public.version = options.number;
    addServerHandler({ route: options.route, handler: resolve('./runtime/version.get.js') });
  }
});
// 檔案：modules/runtime/version.get.js
import { defineEventHandler } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';

export default defineEventHandler(event => ({ version: useRuntimeConfig(event).public.version }));
// 檔案：nuxt.config.js
export default defineNuxtConfig({ version: { number: '1.2.0' } });
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { public: { version } } = useRuntimeConfig();
</script>

<template><div><BrandHeader /><p>版本 {{ version }}</p><NuxtLink to="/about">關於</NuxtLink><BrandFooter /></div></template>`,
    out: '學習網站（藍色）\n版本 1.2.0\n關於\n自己的頁尾\n▶ 按「關於」\n共用的關於頁\n▶ 請求 GET /api/version\n200\n{"version":"1.2.0"}',
    walk: ['layers/brand 不必登記，Nuxt 會自動載入。', 'app.config 合併後，名稱取自主專案，顏色沿用 layer。', '同名的 BrandFooter 使用主專案版本，不必修改 layer。', 'module 在建置時加入 API，路徑可由 version.route 調整。'],
    traps: [['layer 內以 ~/ 匯入自己的檔案，實際指向主專案', '~ 代表主專案的 app。Layer 內使用相對路徑，或使用 #layers/brand 別名。'], ['module 的 setup 每次請求都希望執行，但只執行一次', 'setup 屬於建置階段。每次請求的邏輯要放在加入的 plugin 或 server handler。']],
    task: ['完成 defineNuxtModule：meta.name 為 "feature"，並在 setup 中把 nuxt.options.runtimeConfig.public.feature 設為 true。', c`export default defineNuxtModule({
  meta: { name: 'feature' },
  setup(options, nuxt) {
    nuxt.options.runtimeConfig.public.feature = true;
  }
});`, ['defineNuxtModule({', "name: 'feature'", 'setup(options, nuxt)', 'runtimeConfig.public.feature = true'], 'setup 的第一個參數是模組設定，第二個才是 nuxt。'],
    quiz: ['主專案與 layer 有同名元件時，會使用哪一個？', ['主專案', 'layer', '建置失敗', '兩個都顯示'], 0, '主專案優先，因此可以只覆寫需要改變的部分。'],
    test: { cases: ['主專案的設定覆寫 layer，其餘保留。', '沒有提供設定時使用預設值。', '錯誤的選項應在建置時立即失敗。'], code: u`import { defu } from 'defu';

const resolveOptions = (user = {}) => {
  const options = defu(user, { route: '/api/version', number: '0.0.0' });
  if (!options.route.startsWith('/')) throw new Error('route 必須以 / 開頭');
  return options;
};

test('巢狀設定合併', () => {
  expect(defu({ brand: { name: '主專案' } }, { brand: { name: '共用', color: '藍' } }))
    .toEqual({ brand: { name: '主專案', color: '藍' } });
});

test('使用預設值', () => {
  expect(resolveOptions()).toEqual({ route: '/api/version', number: '0.0.0' });
});

test('拒絕錯誤選項', () => {
  expect(() => resolveOptions({ route: 'version' })).toThrow('必須以 / 開頭');
});`, debug: '執行 npx nuxt prepare 後查看 .nuxt/components.d.ts，可得知每個元件來自哪個 layer。\n\n陣列設定在合併時會接在一起，而不是取代。結果多出項目時，先檢查各層的 app.config。', quiz: ['多個專案要共用按鈕、版面與頁面，最簡單的方式是什麼？', ['複製檔案', '寫成 server middleware', '建立 layer', '放在 public'], 2, 'Layer 本身就是一般的 Nuxt 結構，不必另外學習建置 API。'] }
  },
  'nuxt-plugins-hooks': {
    why: 'app/plugins 的檔案會在建立 Vue 應用程式時執行，伺服器的每個請求與瀏覽器各執行一次。用途是安裝 Vue 套件、註冊指令，或提供共用工具。檔名加上 .client 或 .server 可限制執行位置；只有最外層的檔案會自動載入。\n\n以 provide 提供的內容，可用 useNuxtApp().$名稱 取得。外掛預設依檔名順序執行，並會等待非同步工作，因此緩慢的外掛會延後整個網站；彼此獨立時可設定 parallel: true。需要先後關係時以 name 與 dependsOn 說明，比檔名編號更清楚。\n\nHook 讓程式參與特定時間點。app:mounted、page:finish 屬於前端；server/plugins 則使用 request、beforeResponse 與 error 等 Nitro hook。能用一般函式或 Composable 完成的工作，就不需要外掛。',
    code: c`// 檔案：app/plugins/logger.js
export default defineNuxtPlugin({
  name: 'logger',
  setup() {
    const lines = useState('log', () => []);              // 伺服器的紀錄也會帶到瀏覽器
    return { provide: { log: text => lines.value.push(text) } };
  }
});
// 檔案：app/plugins/greet.js
export default defineNuxtPlugin({
  name: 'greet',
  dependsOn: ['logger'],                                  // 檔名較前面，仍會等待 logger
  setup(nuxtApp) {
    if (import¤.meta.server) nuxtApp.$log('伺服器準備完成');
    nuxtApp.hook('app:mounted', () => nuxtApp.$log('瀏覽器掛載完成'));
    return { provide: { greet: name => ´你好，§{name}´ } };
  }
});
// 檔案：app/plugins/width.client.js
export default defineNuxtPlugin(() => ({ provide: { hasWindow: () => 'innerWidth' in globalThis } }));
// 檔案：server/plugins/timing.js
export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('request', event => { event.context.requestId = 'req-1'; });
  nitroApp.hooks.hook('beforeResponse', event => setHeader(event, 'x-request-id', event.context.requestId));
});
// 檔案：server/api/id.get.js
export default defineEventHandler(event => ({ requestId: event.context.requestId }));
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { $greet, $hasWindow } = useNuxtApp();
const log = useState('log');
const width = ref('未檢查');
</script>

<template>
  <div>
    <h1>{{ $greet('Vue') }}</h1>
    <ul><li v-for="line in log" :key="line">{{ line }}</li></ul>
    <button type="button" @click="width = $hasWindow() ? '有視窗' : '沒有視窗'">檢查視窗</button>
    <p>{{ width }}</p>
  </div>
</template>`,
    out: '你好，Vue\n伺服器準備完成\n瀏覽器掛載完成\n檢查視窗\n未檢查\n▶ 按「檢查視窗」\n你好，Vue\n伺服器準備完成\n瀏覽器掛載完成\n檢查視窗\n有視窗\n▶ 請求 GET /api/id\n200\n{"requestId":"req-1"}',
    walk: ['greet 使用 logger 提供的 $log，由 dependsOn 保證順序。', '伺服器紀錄以 useState 帶到瀏覽器，因此兩行都看得到。', '.client 外掛只在瀏覽器存在，點擊按鈕時才能呼叫。', 'Nitro 外掛在每次請求設定識別碼，API 由 event.context 取得。'],
    traps: [['伺服器渲染時出現 $hasWindow is not a function', '.client 外掛在伺服器不存在。只在 onMounted 或事件中使用。'], ['每個外掛都等待遠端請求，首頁變得很慢', '不必在第一次畫面使用的工作改到 app:mounted 後執行，或設定 parallel。']],
    task: ['建立 app/plugins/greet.js：以 provide 提供 greet(name)，回傳「你好，〈name〉」。', c`export default defineNuxtPlugin(() => {
  return {
    provide: {
      greet: name => ´你好，§{name}´
    }
  };
});`, ['export default defineNuxtPlugin(', 'provide: {', 'greet: name =>', '你好，${name}'], '使用時由 useNuxtApp() 取出 $greet，名稱前會自動加上 $。'],
    quiz: ['只能在瀏覽器執行的圖表套件，外掛檔名應該是什麼？', ['chart.server.js', 'chart.public.js', 'client/chart.js', 'chart.client.js'], 3, '.client 讓外掛只在瀏覽器執行，也不會進入伺服器程式。'],
    test: { cases: ['依相依順序執行外掛。', '沒有相依關係時維持原順序。', '缺少或循環相依必須回報錯誤。'], code: u`function sortPlugins(plugins) {
  const byName = new Map(plugins.map(plugin => [plugin.name, plugin]));
  const [sorted, visiting] = [[], new Set()];
  function visit(plugin) {
    if (sorted.includes(plugin)) return;
    if (visiting.has(plugin.name)) throw new Error(´循環相依：§{plugin.name}´);
    visiting.add(plugin.name);
    for (const name of plugin.dependsOn ?? []) {
      if (!byName.has(name)) throw new Error(´找不到外掛：§{name}´);
      visit(byName.get(name));
    }
    sorted.push(plugin);
  }
  plugins.forEach(visit);
  return sorted.map(plugin => plugin.name);
}

test('先執行相依的外掛', () => {
  expect(sortPlugins([{ name: 'greet', dependsOn: ['logger'] }, { name: 'logger' }])).toEqual(['logger', 'greet']);
});

test('維持原順序', () => {
  expect(sortPlugins([{ name: 'b' }, { name: 'a' }])).toEqual(['b', 'a']);
  expect(sortPlugins([])).toEqual([]);
});

test('回報錯誤的相依', () => {
  expect(() => sortPlugins([{ name: 'a', dependsOn: ['x'] }])).toThrow('找不到外掛：x');
  expect(() => sortPlugins([{ name: 'a', dependsOn: ['b'] }, { name: 'b', dependsOn: ['a'] }])).toThrow('循環相依');
});`, debug: '取得不到 $名稱 時，先在 nuxtApp 上列出 Object.keys(useNuxtApp()).filter(key => key.startsWith("$"))，再確認檔案位於 app/plugins 最外層。\n\n出現「A composable that requires access to the Nuxt instance was called outside」，表示在 await 或計時器之後才呼叫 Composable。先於 setup 開頭取得需要的內容。', quiz: ['為什麼用 dependsOn，而不只靠 01、02 開頭的檔名？', ['檔名不能有數字', '執行結果較小', '直接寫明關係，改檔名也不會失效', '伺服器不讀取檔名'], 2, '檔名順序看不出原因，日後移動檔案時容易出錯。'] }
  },
  'nuxt-data-cache': {
    why: 'useFetch 以 key 辨識資料，key 預設由網址與選項產生。多個元件使用相同 key 時共用同一份 data、status 與 error，只發送一次請求；因此相同 key 的處理方式也必須一致。自行使用 useAsyncData 時，key 應包含所有會影響結果的條件。\n\ntransform 與 pick 可只保留畫面需要的欄位，減少隨 HTML 傳送的 payload。lazy: true 讓導覽不必等待資料，但要自行處理載入中的畫面。回傳資料預設為淺層響應式，修改內部欄位畫面不會更新，應替換整個值。\n\n操作完成後，以 refreshNuxtData(key) 重新載入，或以 useNuxtData(key) 先更新畫面。getCachedData 可在瀏覽器切換頁面時使用先前結果，但一定要有期限，否則使用者會看到過期內容。伺服器端的共用快取則使用 defineCachedEventHandler 或 routeRules 的 swr，且不可快取含有個人資料的回應。',
    code: c`// 檔案：server/api/courses/index.get.js
let requests = 0;
export default defineEventHandler(() => {
  requests += 1;
  return allCourses().map(course => ({ ...course, internalNote: '不需要傳給畫面' })).concat({ id: 0, title: ´第 §{requests} 次請求´ });
});
// 檔案：server/api/courses/index.post.js
export default defineEventHandler(async event => {
  const { title } = await readBody(event);
  await new Promise(resolve => setTimeout(resolve, 150));
  if (title === '失敗') throw createError({ status: 500, message: '保存失敗' });
  allCourses().push({ id: allCourses().length + 1, title });
  return { ok: true };
});
// 檔案：server/utils/data.js
const courses = [{ id: 1, title: 'Vue' }];
export const allCourses = () => courses;
// 檔案：app/composables/useCourses.js
const LIFETIME = 60_000;

export const useCourses = () => useFetch('/api/courses', {
  key: 'courses',
  transform: rows => ({ savedAt: Date.now(), rows: rows.map(({ id, title }) => ({ id, title })) }),
  getCachedData(key, nuxtApp, { cause }) {
    if (cause === 'refresh:manual' || cause === 'refresh:hook') return;        // 主動更新時不用快取
    const saved = nuxtApp.payload.data[key];
    return saved && Date.now() - saved.savedAt < LIFETIME ? saved : undefined;
  }
});
<!-- 檔案：app/components/CourseCount.vue -->
<script setup>
const { data } = await useCourses();
</script>

<template><p>共 {{ data.rows.length }} 筆</p></template>
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { data } = await useCourses();
const message = ref('');

async function add(title) {
  const before = data.value;
  data.value = { ...before, rows: [...before.rows, { id: 'new', title: ´§{title}（保存中）´ }] };
  message.value = '';
  try {
    await $fetch('/api/courses', { method: 'POST', body: { title } });
    await refreshNuxtData('courses');
  } catch (error) {
    data.value = before;
    message.value = error.data?.message ?? '發生錯誤';
  }
}
</script>

<template>
  <div>
    <CourseCount />
    <ul><li v-for="row in data.rows" :key="row.id">{{ row.title }}</li></ul>
    <button type="button" @click="add('Nuxt')">新增</button>
    <button type="button" @click="add('失敗')">新增失敗</button>
    <NuxtLink to="/other">其他頁</NuxtLink>
    <p>{{ message }}</p>
  </div>
</template>
<!-- 檔案：app/pages/other.vue -->
<template><div>其他內容 <NuxtLink to="/">返回</NuxtLink></div></template>`,
    out: '共 2 筆\nVue\n第 1 次請求\n新增 新增失敗 其他頁\n▶ 按「其他頁」\n其他內容 返回\n▶ 按「返回」\n共 2 筆\nVue\n第 1 次請求\n新增 新增失敗 其他頁\n▶ 按「新增」\n共 3 筆\nVue\nNuxt\n第 2 次請求\n新增 新增失敗 其他頁\n▶ 按「新增失敗」\n共 3 筆\nVue\nNuxt\n第 2 次請求\n新增 新增失敗 其他頁\n保存失敗',
    walk: ['CourseCount 與頁面使用相同 key，合計只有 1 次請求。', '返回頁面時使用一分鐘內的資料，沒有再次請求。', '新增時先顯示「保存中」，成功後重新載入正式資料。', '保存失敗時恢復原本的清單，並顯示原因。'],
    traps: [['修改 data.value.rows[0].title 後畫面沒有更新', '預設為淺層響應式。替換整個 data.value，或設定 deep: true。'], ['useAsyncData("course", …) 用於不同 id，出現上一門課的資料', 'key 要包含條件，例如 () => ´course-§{id}´。'.replaceAll('´', '`').replaceAll('§', '$')]],
    task: ['以 useFetch 取得 /api/courses/1，key 為 "course-1"，並用 pick 只保留 id 與 title。', c`const { data } = await useFetch('/api/courses/1', {
  key: 'course-1',
  pick: ['id', 'title']
});`, ["await useFetch('/api/courses/1'", "key: 'course-1'", "pick: ['id', 'title']"], 'pick 接收欄位名稱的陣列，其他欄位不會進入 payload。'],
    starter: "// TODO：以 useFetch 取得課程，設定 key 與 pick\n",
    quiz: ['pick 能防止敏感欄位被使用者看到嗎？', ['能，資料已加密', '能，但只在手機上', '不能，瀏覽器直接請求 API 仍會得到全部欄位', '不能，因為它會刪除資料庫'], 2, '敏感欄位必須在 API 回傳前移除，pick 只減少傳送量。'],
    test: { cases: ['期限內使用快取，不再請求。', '剛好到期時應重新載入。', '載入失敗的結果不能保存。'], code: u`function createCache(load, { lifetime, now = Date.now }) {
  const saved = new Map();
  return async key => {
    const item = saved.get(key);
    if (item && now() - item.savedAt < lifetime) return item.promise;
    const promise = load(key);
    saved.set(key, { savedAt: now(), promise });
    try { return await promise; } catch (error) {
      if (saved.get(key)?.promise === promise) saved.delete(key);
      throw error;
    }
  };
}

test('同時請求只載入一次', async () => {
  const load = vi.fn(async key => key);
  const get = createCache(load, { lifetime: 100, now: () => 0 });
  await Promise.all([get('a'), get('a'), get('b')]);
  expect(load).toHaveBeenCalledTimes(2);
});

test('到期後重新載入', async () => {
  let time = 0;
  const load = vi.fn(async () => 'x');
  const get = createCache(load, { lifetime: 100, now: () => time });
  await get('a');
  time = 99;
  await get('a');
  expect(load).toHaveBeenCalledTimes(1);
  time = 100;
  await get('a');
  expect(load).toHaveBeenCalledTimes(2);
});

test('失敗不快取', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('忙碌')).mockResolvedValue('成功');
  const get = createCache(load, { lifetime: 100, now: () => 0 });
  await expect(get('a')).rejects.toThrow('忙碌');
  await expect(get('a')).resolves.toBe('成功');
});`, debug: '看到舊資料時，依序檢查 key、getCachedData、伺服器快取與 CDN。可先在 Network 查看是否真的送出請求，以及回應的 Cache-Control。\n\n出現「Incompatible options detected」警告，表示相同 key 使用了不同設定。把呼叫集中到同一個 Composable。', quiz: ['哪種回應不應放進所有人共用的伺服器快取？', ['我的學習進度', '公開課程列表', '網站公告', '常見問題'], 0, '個人資料若被共用，其他使用者就可能看見。'] }
  }
};
