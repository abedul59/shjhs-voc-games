import { code as c } from '../code.js';
import { unitTest as u, vueTest as t } from './vitest.js';

export default {
  'forms-validation': {
    why: 'v-model 把輸入框與狀態連在一起。加上 .trim 會去除前後空白，.number 會嘗試轉成數字，.lazy 則在離開欄位時才更新。\n\n驗證分兩層：瀏覽器端提供即時提示，讓使用者少走冤枉路；伺服器端才是真正的防線，因為任何人都能略過畫面直接送出請求。兩邊可共用同一份規則，在 Nuxt 中放進 shared 資料夾即可。Zod 等工具能同時描述格式、錯誤訊息與型別。\n\n每個輸入都要有 <label>。錯誤訊息以 aria-describedby 連到欄位，並設定 aria-invalid，讀屏使用者才知道哪裡出錯。不要一開始就顯示紅字，應在送出或離開欄位後才顯示。送出期間停用按鈕，避免重複送出；失敗時保留輸入內容，並把焦點移到第一個錯誤欄位。',
    code: c`// 檔案：src/schema.js
import { z } from 'zod';

export const signupSchema = z.object({
  email: z.string().trim().email('請輸入正確的 Email'),
  password: z.string().min(8, '密碼至少 8 個字'),
  confirm: z.string()
}).refine(data => data.password === data.confirm, { path: ['confirm'], message: '兩次密碼不同' });

export function validate(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data, errors: {} };
  const errors = {};
  for (const issue of result.error.issues) errors[issue.path[0]] ??= issue.message;   // 每欄只留第一個
  return { data: null, errors };
}
<!-- 檔案：src/App.vue -->
<script setup>
import { nextTick, reactive, ref, useTemplateRef } from 'vue';
import { signupSchema, validate } from './schema.js';

const fields = [['email', 'Email', 'email'], ['password', '密碼', 'password'], ['confirm', '再次輸入', 'password']];
const form = reactive({ email: '', password: '', confirm: '' });
const errors = ref({});
const saving = ref(false);
const message = ref('');
const formElement = useTemplateRef('formElement');

async function signup(data) {                                  // 模擬伺服器再次檢查
  await new Promise(resolve => setTimeout(resolve, 200));
  if (data.email === 'used@example.com') return { errors: { email: '這個 Email 已註冊' } };
  return { ok: true };
}

async function submit() {
  message.value = '';
  const checked = validate(signupSchema, form);
  errors.value = checked.errors;
  if (checked.data) {
    saving.value = true;
    try {
      const result = await signup(checked.data);
      errors.value = result.errors ?? {};
      if (result.ok) message.value = '註冊完成';
    } catch {
      message.value = '連線失敗，請再試一次';
    } finally {
      saving.value = false;
    }
  }
  await nextTick();
  formElement.value.querySelector('[aria-invalid=true]')?.focus();
}
</script>

<template>
  <form ref="formElement" novalidate @submit.prevent="submit">
    <div v-for="[name, label, type] in fields" :key="name">
      <label :for="name">{{ label }}</label>
      <input
        :id="name" v-model="form[name]" :type="type"
        :aria-invalid="Boolean(errors[name])" :aria-describedby="errors[name] ? ´§{name}-error´ : undefined"
      >
      <p v-if="errors[name]" :id="´§{name}-error´">{{ errors[name] }}</p>
    </div>
    <button :disabled="saving">{{ saving ? '送出中' : '註冊' }}</button>
    <p role="status">{{ message }}</p>
  </form>
</template>`,
    out: 'Email\n密碼\n再次輸入\n註冊\n▶ 按「註冊」\nEmail\n請輸入正確的 Email\n密碼\n密碼至少 8 個字\n再次輸入\n註冊\n▶ 在「Email」輸入「used@example.com」\nEmail\n請輸入正確的 Email\n密碼\n密碼至少 8 個字\n再次輸入\n註冊\n▶ 在「密碼」輸入「password1」\nEmail\n請輸入正確的 Email\n密碼\n密碼至少 8 個字\n再次輸入\n註冊\n▶ 按「註冊」\nEmail\n密碼\n再次輸入\n兩次密碼不同\n註冊\n▶ 在「再次輸入」輸入「password1」\nEmail\n密碼\n再次輸入\n兩次密碼不同\n註冊\n▶ 按「註冊」\nEmail\n這個 Email 已註冊\n密碼\n再次輸入\n註冊\n▶ 在「Email」輸入「new@example.com」\nEmail\n這個 Email 已註冊\n密碼\n再次輸入\n註冊\n▶ 按「註冊」\nEmail\n密碼\n再次輸入\n註冊\n註冊完成',
    walk: ['一開始沒有錯誤訊息，送出後才顯示。', '格式都正確後，仍由伺服器判斷 Email 是否已註冊，並使用相同的顯示方式。', '伺服器收到的是 checked.data，也就是已去除空白的內容。', 'finally 確保成功或失敗後，按鈕都會恢復。'],
    traps: [['只在瀏覽器驗證，資料庫仍出現錯誤格式', '伺服器必須以同一份規則重新驗證。'], ['v-model.number 清空後得到空字串，計算出現錯誤', '無法轉換時會保留原本文字。送出前仍要檢查型別。']],
    task: ['完成 validateLogin({ email, password })：回傳錯誤物件。Email 去除空白後必須含有 "@"，否則 email 為「Email 格式錯誤」；密碼少於 8 個字時 password 為「密碼至少 8 個字」。', c`function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim().includes('@')) errors.email = 'Email 格式錯誤';
  if (password.length < 8) errors.password = '密碼至少 8 個字';
  return errors;
}`, ['email.trim()', ".includes('@')", 'password.length < 8', 'return errors'], '不要修剪密碼，空白也可能是密碼的一部分。'],
    quiz: ['為什麼瀏覽器已經驗證，伺服器仍要再驗證一次？', ['伺服器比較快', 'Vue 的規定', '任何人都能不經畫面直接送出請求', '為了顯示動畫'], 2, '瀏覽器端的檢查只能改善體驗，不能當成安全防線。'],
    test: { cases: ['正確資料應通過，並去除 Email 空白。', '密碼剛好 8 個字應通過，7 個字則否。', '同時有多個錯誤時，每欄都要有訊息。'], code: u`import { z } from 'zod';

const schema = z.object({
  email: z.string().trim().email('Email 格式錯誤'),
  password: z.string().min(8, '密碼至少 8 個字')
});
function validate(input) {
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data, errors: {} };
  const errors = {};
  for (const issue of result.error.issues) errors[issue.path[0]] ??= issue.message;
  return { data: null, errors };
}

test('通過並整理資料', () => {
  expect(validate({ email: ' a@example.com ', password: 'password' }).data.email).toBe('a@example.com');
});

test('密碼長度邊界', () => {
  expect(validate({ email: 'a@example.com', password: '12345678' }).errors).toEqual({});
  expect(validate({ email: 'a@example.com', password: '1234567' }).errors.password).toBe('密碼至少 8 個字');
});

test('回報所有欄位', () => {
  expect(validate({ email: 'x', password: '' })).toEqual({
    data: null, errors: { email: 'Email 格式錯誤', password: '密碼至少 8 個字' }
  });
});`, debug: '表單送出後沒有反應，先在 submit 第一行輸出 errors。常見原因是某個沒有顯示錯誤的欄位未通過。\n\n在 Network 查看實際送出的內容；若數字變成文字，檢查 input 的型別與 .number。', quiz: ['為什麼規則要獨立成函式，而不寫在元件內？', ['縮短網址', '讓畫面更快', '避免使用 label', '可單獨測試，前後端也能共用'], 3, '純函式不需要畫面就能測試各種輸入。'] }
  },
  'pinia-state': {
    why: 'Pinia 用來管理多個頁面或元件共用的狀態，例如購物車、登入者資訊。只有單一元件使用的狀態留在元件內；能放在網址的篩選條件放在網址；來自伺服器的資料則優先使用 useFetch。不要把所有資料都放進 store。\n\n以 defineStore("名稱", () => { … }) 建立，寫法與元件相同：ref 是狀態，computed 是衍生值，函式是操作，最後 return 需要公開的內容。狀態必須全部回傳，否則 DevTools 與伺服器渲染無法正確運作。\n\n使用時呼叫 useCartStore() 取得 store。需要解構狀態時使用 storeToRefs，否則會失去追蹤；函式可以直接解構。在 Nuxt 中安裝 @pinia/nuxt 後，每個請求都有獨立的 store，伺服器產生的狀態也會自動帶到瀏覽器。',
    code: c`// 檔案：src/cart.js
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export const useCartStore = defineStore('cart', () => {
  const items = ref([]);
  const count = computed(() => items.value.reduce((sum, item) => sum + item.quantity, 0));
  const total = computed(() => items.value.reduce((sum, item) => sum + item.price * item.quantity, 0));

  function add(course) {
    const found = items.value.find(item => item.id === course.id);
    if (found) found.quantity += 1;
    else items.value.push({ ...course, quantity: 1 });
  }
  function remove(id) { items.value = items.value.filter(item => item.id !== id); }

  return { items, count, total, add, remove };
});
<!-- 檔案：src/CartBadge.vue -->
<script setup>
import { storeToRefs } from 'pinia';
import { useCartStore } from './cart.js';
const { count } = storeToRefs(useCartStore());
</script>

<template><p>購物車 {{ count }} 件</p></template>
<!-- 檔案：src/App.vue -->
<script setup>
import CartBadge from './CartBadge.vue';
import { useCartStore } from './cart.js';

const cart = useCartStore();
const courses = [{ id: 1, title: 'Vue', price: 800 }, { id: 2, title: 'Nuxt', price: 1200 }];
</script>

<template>
  <CartBadge />
  <button v-for="course in courses" :key="course.id" type="button" @click="cart.add(course)">加入{{ course.title }}</button>
  <ul>
    <li v-for="item in cart.items" :key="item.id">
      {{ item.title }} × {{ item.quantity }}
      <button type="button" @click="cart.remove(item.id)">移除{{ item.title }}</button>
    </li>
  </ul>
  <p>合計 {{ cart.total }} 元</p>
</template>
// 檔案：src/main.js
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).use(createPinia()).mount('#app');`,
    out: '購物車 0 件\n加入Vue 加入Nuxt\n合計 0 元\n▶ 按 2 次「加入Vue」\n購物車 2 件\n加入Vue 加入Nuxt\nVue × 2 移除Vue\n合計 1600 元\n▶ 按「加入Nuxt」\n購物車 3 件\n加入Vue 加入Nuxt\nVue × 2 移除Vue\nNuxt × 1 移除Nuxt\n合計 2800 元\n▶ 按「移除Vue」\n購物車 1 件\n加入Vue 加入Nuxt\nNuxt × 1 移除Nuxt\n合計 1200 元',
    walk: ['CartBadge 沒有收到任何 props，仍與 App 使用同一份購物車。', '同一課程再次加入時只增加數量。', 'count 與 total 是 computed，不會與 items 不一致。', '畫面上的合計只供參考，結帳時由伺服器以資料庫價格重新計算。'],
    traps: [['const { count } = useCartStore()，數字一直停在 0', '解構失去追蹤。狀態與 computed 使用 storeToRefs。'], ['出現「getActivePinia() was called but there was no active Pinia」', '在安裝 Pinia 之前就呼叫 store。不要在模組最外層呼叫，改在 setup 或函式內。']],
    task: ['以 defineStore 建立 id 為 "courses" 的 useCourseStore：items 初始為空陣列、count 計算數量、add(course) 新增課程，並全部回傳。', c`export const useCourseStore = defineStore('courses', () => {
  const items = ref([]);
  const count = computed(() => items.value.length);
  function add(course) {
    items.value.push(course);
  }
  return { items, count, add };
});`, ["defineStore('courses'", 'const items = ref([])', 'computed(() => items.value.length)', 'items.value.push(course)', 'return { items, count, add }'], '寫法與元件的 setup 相同，最後記得 return。'],
    quiz: ['哪一種狀態最適合放進 Pinia？', ['多個頁面共用的購物車', '單一按鈕是否展開', '目前的頁碼與搜尋文字', '能由其他狀態算出的合計'], 0, '真正跨頁面共用的狀態才需要 store。'],
    test: { cases: ['加入相同課程時累加數量，合計正確。', '每個測試使用新的 Pinia，從空購物車開始。', '移除不存在的課程不應影響其他項目。'], code: u`import { createPinia, defineStore, setActivePinia } from 'pinia';
import { computed, ref } from 'vue';

const useCart = defineStore('cart', () => {
  const items = ref([]);
  const total = computed(() => items.value.reduce((sum, x) => sum + x.price * x.quantity, 0));
  function add(course) {
    const found = items.value.find(x => x.id === course.id);
    if (found) found.quantity += 1;
    else items.value.push({ ...course, quantity: 1 });
  }
  function remove(id) { items.value = items.value.filter(x => x.id !== id); }
  return { items, total, add, remove };
});
beforeEach(() => setActivePinia(createPinia()));

test('累加數量與合計', () => {
  const cart = useCart();
  cart.add({ id: 1, price: 800 });
  cart.add({ id: 1, price: 800 });
  expect(cart.items).toHaveLength(1);
  expect(cart.total).toBe(1600);
});

test('每次從空的開始', () => {
  expect(useCart().total).toBe(0);
});

test('移除不存在的項目', () => {
  const cart = useCart();
  cart.add({ id: 1, price: 800 });
  cart.remove(9);
  expect(cart.items).toHaveLength(1);
});`, debug: '在 Vue DevTools 的 Pinia 分頁可查看每個 store 的狀態與每次操作的時間順序。\n\n測試結果受順序影響時，確認 beforeEach 有建立新的 Pinia。', quiz: ['為什麼 beforeEach 要呼叫 setActivePinia(createPinia())？', ['加快編譯', '連線到伺服器', '讓每個測試有全新的 store', '自動產生資料'], 2, 'store 在同一個 Pinia 中只會建立一次，沿用就會殘留資料。'] }
  },
  'routing-data': {
    why: '網址是最好的共享狀態：可以加入書籤、分享給別人，按上一頁也能回到先前的畫面。因此課程 id 放在路徑，搜尋文字、篩選與頁碼放在 query。\n\nVue Router 將路徑對應到元件。:id 是動態參數，以 useRoute() 讀取目前網址，以 useRouter() 導覽。連結使用 <RouterLink>，讀屏與開新分頁才能正常運作。push 會新增歷史紀錄，replace 則取代目前這筆，適合打字搜尋。\n\n同一元件切換不同 id 時不會重新建立，因此資料必須監看參數改變。query 的值都是文字，也可能重複成陣列，使用前要檢查。畫面必須分別處理載入中、錯誤、沒有資料與成功四種狀態。Nuxt 會由檔案自動產生路由，並以 useFetch 處理資料，讀取網址的方式則完全相同。',
    code: c`// 檔案：src/query.js
export function readQuery(query) {
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  const page = Number(query.page);
  return { q, page: Number.isInteger(page) && page > 0 ? page : 1 };
}
<!-- 檔案：src/ListPage.vue -->
<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { readQuery } from './query.js';

const titles = ['Vue 入門', 'Vue 元件', 'Vue 效能', 'Nuxt 入門', 'Pinia'];
const [route, router] = [useRoute(), useRouter()];
const state = computed(() => readQuery(route.query));
const text = ref(state.value.q);
watch(() => state.value.q, q => { text.value = q; });               // 按上一頁時同步輸入框

const found = computed(() => titles.map((title, i) => ({ id: i + 1, title })).filter(c => c.title.includes(state.value.q)));
const rows = computed(() => found.value.slice((state.value.page - 1) * 2, state.value.page * 2));

const search = () => router.push({ query: { ...route.query, q: text.value || undefined, page: undefined } });
</script>

<template>
  <form @submit.prevent="search"><label>搜尋 <input v-model="text"></label><button>查詢</button></form>
  <p v-if="rows.length === 0">沒有符合的課程</p>
  <ul><li v-for="c in rows" :key="c.id"><RouterLink :to="´/courses/§{c.id}´">{{ c.title }}</RouterLink></li></ul>
  <p>第 {{ state.page }} 頁，共 {{ found.length }} 筆</p>
  <RouterLink v-if="state.page * 2 < found.length" :to="{ query: { ...route.query, page: state.page + 1 } }">下一頁</RouterLink>
</template>
<!-- 檔案：src/CoursePage.vue -->
<script setup>
import { onWatcherCleanup, ref, watch } from 'vue';
const { id } = defineProps({ id: String });
const data = ref(null);
const error = ref('');

function load(courseId, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => (Number(courseId) <= 5 ? resolve({ title: ´課程 §{courseId}´ }) : reject(new Error('找不到課程'))), 100);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); });
  });
}
watch(() => id, async value => {
  const controller = new AbortController();
  onWatcherCleanup(() => controller.abort());
  [data.value, error.value] = [null, ''];
  try { data.value = await load(value, controller.signal); }
  catch (reason) { if (!controller.signal.aborted) error.value = reason.message; }
}, { immediate: true });
</script>

<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <h1 v-else-if="data">{{ data.title }}</h1>
  <p v-else>載入中</p>
  <RouterLink :to="´/courses/§{Number(id) + 1}´">下一門</RouterLink>
</template>
<!-- 檔案：src/App.vue -->
<template><RouterView /></template>
// 檔案：src/main.js
import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import CoursePage from './CoursePage.vue';
import ListPage from './ListPage.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: ListPage },
    { path: '/courses/:id(\\d+)', component: CoursePage, props: true },
    { path: '/:path(.*)*', component: { template: '' , render: () => '找不到頁面' } }
  ]
});
createApp(App).use(router).mount('#app');`,
    out: '搜尋 查詢\nVue 入門\nVue 元件\n第 1 頁，共 5 筆\n下一頁\n▶ 按「下一頁」\n搜尋 查詢\nVue 效能\nNuxt 入門\n第 2 頁，共 5 筆\n下一頁\n▶ 在「搜尋」輸入「入門」\n搜尋 查詢\nVue 效能\nNuxt 入門\n第 2 頁，共 5 筆\n下一頁\n▶ 按「查詢」\n搜尋 查詢\nVue 入門\nNuxt 入門\n第 1 頁，共 2 筆\n▶ 上一頁\n搜尋 查詢\nVue 效能\nNuxt 入門\n第 2 頁，共 5 筆\n下一頁\n▶ 開啟 /courses/5\n課程 5\n下一門\n▶ 按「下一門」\n找不到課程\n下一門\n▶ 開啟 /?page=abc&q=Pinia\n搜尋 查詢\nPinia\n第 1 頁，共 1 筆\n▶ 開啟 /courses/abc\n找不到頁面',
    walk: ['搜尋時移除 page，避免停留在不存在的頁數。', '按上一頁即回到先前的頁數與搜尋文字。', '從課程 5 切換到 6 仍是同一個元件，由 watch 重新載入。', '無效頁碼當作第 1 頁；不是數字的課程 id 不符合路由，顯示找不到頁面。'],
    traps: [['切換 /courses/1 到 /courses/2，內容沒有改變', '元件被重複使用。監看參數，或在 RouterView 加上 :key。'], ['點擊 <div @click="router.push()">，無法用鍵盤或開新分頁', '導覽使用 <RouterLink>，Nuxt 則使用 <NuxtLink>。']],
    task: ['完成 updateSearch(q)：以 router.push 更新 query，保留其他條件，更新 q，並把 page 設為 1。', c`function updateSearch(q) {
  return router.push({
    query: { ...route.query, q, page: 1 }
  });
}`, ['router.push(', '...route.query', 'q, page: 1'], '先展開原有條件，再覆寫 q 與 page。'],
    quiz: ['搜尋條件放在網址的主要好處是什麼？', ['重新整理、分享與上一頁都能保留畫面', '讓資料更安全', '不必處理錯誤', '可以存放密碼'], 0, '網址是使用者可保存與分享的狀態；敏感資料則不能放在網址。'],
    test: { cases: ['正常讀取搜尋文字與頁碼。', '缺少參數時使用預設值。', '重複參數、負數與文字頁碼都不能造成錯誤。'], code: u`function readQuery(query) {
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  const page = Number(query.page);
  return { q, page: Number.isInteger(page) && page > 0 ? page : 1 };
}

test('讀取條件', () => {
  expect(readQuery({ q: ' vue ', page: '3' })).toEqual({ q: 'vue', page: 3 });
});

test('預設值', () => {
  expect(readQuery({})).toEqual({ q: '', page: 1 });
});

test.each(['abc', '-1', '0', '1.5', ['2', '3'], null])('無效頁碼 %j', page => {
  expect(readQuery({ q: ['a', 'b'], page })).toEqual({ q: '', page: 1 });
});`, debug: '網址改變但畫面沒變，先在模板顯示 {{ $route.fullPath }}。若文字有更新，問題就在資料沒有監看參數。\n\n重新整理後得到伺服器的 404，表示主機沒有把所有路徑導向 index.html；使用 Nuxt 時由伺服器處理，不會有這個問題。', quiz: ['?q=a&q=b 會讓 route.query.q 變成什麼？', ['"a"', '"a,b"', 'undefined', '["a", "b"]'], 3, '重複參數會變成陣列，直接呼叫字串方法就會出錯。'] }
  },
  'pinia-persistence': {
    why: 'Action 可以是非同步函式，把載入、錯誤與更新集中在一起。樂觀更新先改變畫面再送出請求，失敗時復原，操作感覺更快；但必須保留原本的值，才能正確還原。\n\n需要在重新整理後保留的資料可寫入 localStorage，但它只存在於瀏覽器、容量有限，任何同網站的程式都能讀取，不能存放密碼或登入憑證。讀出的內容可能是舊版格式或已毀損，因此要加上版本編號，並在格式不符時安全地使用預設值。\n\n在伺服器渲染的網站中，伺服器讀不到 localStorage，第一次畫面必須使用預設值，等掛載後才還原，否則會出現 hydration 不一致。需要伺服器也能讀取的偏好設定（例如主題），應改用 Cookie；Nuxt 提供 useCookie。需要跨裝置同步的資料，則應存進資料庫。',
    code: c`// 檔案：src/storage.js
export function loadState(storage, key, { version, migrate, fallback }) {
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (!saved) return fallback();
    if (saved.version === version) return saved.data;
    return migrate(saved) ?? fallback();
  } catch {
    return fallback();                                    // 毀損或被封鎖
  }
}
export function saveState(storage, key, version, data) {
  try { storage.setItem(key, JSON.stringify({ version, data })); return true; }
  catch { return false; }                                 // 空間不足或無痕模式
}
// 檔案：src/progress.js
import { defineStore } from 'pinia';
import { ref, toRaw, watch } from 'vue';
import { loadState, saveState } from './storage.js';

const migrate = saved => (saved.version === 1 ? Object.fromEntries(saved.data.map(id => [id, 100])) : null);

export const useProgressStore = defineStore('progress', () => {
  const progress = ref({});
  const error = ref('');

  function restore() {                                    // 在 onMounted 呼叫
    progress.value = loadState(localStorage, 'progress', { version: 2, migrate, fallback: () => ({}) });
    watch(progress, value => saveState(localStorage, 'progress', 2, value), { deep: true });
  }
  async function update(id, percent, send) {
    const before = structuredClone(toRaw(progress.value));
    progress.value[id] = percent;                         // 樂觀更新
    error.value = '';
    try { await send(id, percent); }
    catch { progress.value = before; error.value = '保存失敗，已復原'; }
  }
  return { progress, error, restore, update };
});
<!-- 檔案：src/App.vue -->
<script setup>
import { onMounted } from 'vue';
import { useProgressStore } from './progress.js';

const store = useProgressStore();
onMounted(store.restore);

const ok = () => new Promise(resolve => setTimeout(resolve, 50));
const broken = () => new Promise((_, reject) => setTimeout(reject, 50));
const plant = value => { localStorage.setItem('progress', value); };
</script>

<template>
  <p>Vue：{{ store.progress.vue ?? 0 }}%，Nuxt：{{ store.progress.nuxt ?? 0 }}%</p>
  <button type="button" @click="store.update('vue', 50, ok)">Vue 50%</button>
  <button type="button" @click="store.update('vue', 80, broken)">保存失敗</button>
  <button type="button" @click="plant('{&quot;version&quot;:1,&quot;data&quot;:[&quot;nuxt&quot;]}')">放入舊版</button>
  <button type="button" @click="plant('{壞掉')">放入毀損</button>
  <p>{{ store.error }}</p>
</template>
// 檔案：src/main.js
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).use(createPinia()).mount('#app');`,
    out: 'Vue：0%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損\n▶ 按「Vue 50%」\nVue：50%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損\n▶ 重新整理\nVue：50%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損\n▶ 按「保存失敗」\nVue：50%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損\n保存失敗，已復原\n▶ 按「放入舊版」\nVue：50%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損\n保存失敗，已復原\n▶ 重新整理\nVue：0%，Nuxt：100%\nVue 50% 保存失敗 放入舊版 放入毀損\n▶ 按「放入毀損」\nVue：0%，Nuxt：100%\nVue 50% 保存失敗 放入舊版 放入毀損\n▶ 重新整理\nVue：0%，Nuxt：0%\nVue 50% 保存失敗 放入舊版 放入毀損',
    walk: ['重新整理後，50% 由 localStorage 還原。', '保存失敗時先短暫顯示 80%，隨後復原成 50%。', '第 1 版只記錄完成的課程清單，migrate 將它轉換成百分比。', '內容毀損時使用預設值，網站仍可正常開啟。'],
    traps: [['在 store 初始值直接讀取 localStorage，Nuxt 出現 localStorage is not defined', '伺服器沒有它。改在 onMounted 還原，或使用 Cookie。'], ['連續快速更新，第一筆失敗時連第二筆也被復原', '整份復原會覆蓋後來的修改。可改為只復原該欄位，或讓同一筆資料的更新依序送出。']],
    task: ['完成 store 的 clear()：把 items 設回空陣列，並移除 localStorage 中 "cart" 的資料。', c`function clear() {
  items.value = [];
  localStorage.removeItem('cart');
}`, ['function clear()', 'items.value = []', "localStorage.removeItem('cart')"], '狀態與保存的內容都要清除，否則重新整理後又會出現。'],
    quiz: ['登入憑證為什麼不應存放在 localStorage？', ['容量太小', '頁面上任何惡意指令碼都能讀取', '重新整理會消失', '只能存數字'], 1, '登入憑證應使用 HttpOnly Cookie，讓 JavaScript 無法讀取。'],
    test: { cases: ['保存後可以還原相同內容。', '舊版資料會轉換成新格式。', '毀損或無法寫入時使用預設值，不拋出錯誤。'], code: u`function load(storage, { version, migrate, fallback }) {
  try {
    const saved = JSON.parse(storage.getItem('k'));
    if (!saved) return fallback();
    return saved.version === version ? saved.data : migrate(saved) ?? fallback();
  } catch { return fallback(); }
}
function save(storage, version, data) {
  try { storage.setItem('k', JSON.stringify({ version, data })); return true; } catch { return false; }
}
const fake = (value = null) => ({ value, getItem() { return this.value; }, setItem(_, next) { this.value = next; } });
const options = { version: 2, migrate: s => (s.version === 1 ? { ids: s.data } : null), fallback: () => ({ ids: [] }) };

test('保存與還原', () => {
  const storage = fake();
  expect(save(storage, 2, { ids: [1] })).toBe(true);
  expect(load(storage, options)).toEqual({ ids: [1] });
});

test('轉換舊版與未知版本', () => {
  expect(load(fake('{"version":1,"data":[3]}'), options)).toEqual({ ids: [3] });
  expect(load(fake('{"version":99,"data":[3]}'), options)).toEqual({ ids: [] });
});

test('毀損或無法寫入', () => {
  expect(load(fake('{壞掉'), options)).toEqual({ ids: [] });
  const full = { setItem() { throw new Error('QuotaExceededError'); } };
  expect(save(full, 2, {})).toBe(false);
});`, debug: '重新整理後資料消失，先在開發者工具的 Application → Local Storage 確認內容是否存在。存在但沒有還原，檢查版本編號。\n\n只在正式站出錯時，可能是使用者保留了舊格式。把該內容加入測試，再補上轉換規則。', quiz: ['為什麼保存的資料要加上版本編號？', ['縮小容量', '加密內容', '格式改變時能辨認並轉換舊資料', '讓瀏覽器同步到其他裝置'], 2, '使用者的瀏覽器可能保留數個月前的格式。'] }
  },
  'router-guards': {
    why: '導覽守衛在切換頁面前執行，用來檢查登入、權限，或提醒尚未保存。router.beforeEach 對所有頁面生效；路由的 meta 可標示需要的權限，由同一個守衛統一處理。守衛回傳 false 取消導覽，回傳位置則改到別處，不回傳或回傳 true 則繼續。舊教學使用的 next() 已不建議使用，很容易漏掉或重複呼叫。\n\n導向登入頁時，把原本網址放進 redirect 參數，登入後即可返回；但返回前必須確認它是站內路徑，否則攻擊者能製作連結，把使用者帶到假網站。\n\n離開頁面的確認使用 onBeforeRouteLeave；關閉分頁或重新整理則要監聽 beforeunload。最重要的是，前端守衛只影響畫面流程，任何人都能直接呼叫 API，真正的權限檢查一定在伺服器。Nuxt 將守衛寫成 app/middleware 中的檔案，觀念相同。',
    code: c`// 檔案：src/auth.js
import { ref } from 'vue';
export const user = ref(null);

export function safeRedirect(value, fallback = '/') {
  if (typeof value !== 'string') return fallback;
  const base = 'https://site.invalid';
  try {
    const url = new URL(value, base);
    return value.startsWith('/') && url.origin === base ? url.pathname + url.search + url.hash : fallback;
  } catch { return fallback; }
}
<!-- 檔案：src/LoginPage.vue -->
<script setup>
import { useRoute, useRouter } from 'vue-router';
import { safeRedirect, user } from './auth.js';
const [route, router] = [useRoute(), useRouter()];
function login(role) {
  user.value = { role };
  router.replace(safeRedirect(route.query.redirect));
}
</script>

<template>
  <h1>登入</h1>
  <button type="button" @click="login('student')">學生登入</button>
  <button type="button" @click="login('admin')">管理員登入</button>
</template>
<!-- 檔案：src/EditPage.vue -->
<script setup>
import { ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
const text = ref('');
const pending = ref(null);
let confirmed = false;

onBeforeRouteLeave(to => {
  if (!text.value || confirmed) return true;
  pending.value = to.fullPath;
  return false;
});
</script>

<template>
  <h1>編輯課程</h1>
  <label>內容 <input v-model="text"></label>
  <p v-if="pending">尚未保存，確定離開？ <RouterLink :to="pending" @click.capture="confirmed = true">放棄並離開</RouterLink></p>
</template>
<!-- 檔案：src/App.vue -->
<template><RouterLink to="/">首頁</RouterLink> <RouterLink to="/edit?id=3">編輯</RouterLink><RouterView /></template>
// 檔案：src/main.js
import { createApp, h } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { user } from './auth.js';
import EditPage from './EditPage.vue';
import LoginPage from './LoginPage.vue';

const text = message => ({ render: () => h('h1', message) });
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: text('首頁內容') },
    { path: '/login', component: LoginPage },
    { path: '/forbidden', component: text('權限不足') },
    { path: '/edit', component: EditPage, meta: { role: 'admin' } }
  ]
});
router.beforeEach(to => {
  if (!to.meta.role) return true;
  if (!user.value) return { path: '/login', query: { redirect: to.fullPath } };
  if (user.value.role !== to.meta.role) return '/forbidden';
});
createApp(App).use(router).mount('#app');`,
    out: '首頁 編輯\n首頁內容\n▶ 按「編輯」\n首頁 編輯\n登入\n學生登入 管理員登入\n▶ 按「學生登入」\n首頁 編輯\n權限不足\n▶ 開啟 /login?redirect=//evil.example\n首頁 編輯\n登入\n學生登入 管理員登入\n▶ 按「管理員登入」\n首頁 編輯\n首頁內容\n▶ 按「編輯」\n首頁 編輯\n編輯課程\n內容\n▶ 在「內容」輸入「草稿」\n首頁 編輯\n編輯課程\n內容\n▶ 按「首頁」\n首頁 編輯\n編輯課程\n內容\n尚未保存，確定離開？ 放棄並離開\n▶ 按「放棄並離開」\n首頁 編輯\n首頁內容',
    walk: ['未登入時導向登入頁，並記住原本要前往的 /edit?id=3。', '學生登入後返回原頁，但權限不足，因此再導向說明頁。', '//evil.example 看似路徑，實際上是其他網站，safeRedirect 改回首頁。', '有未保存內容時先取消導覽，確認後才離開。'],
    traps: [['未登入時不斷重複導向登入頁', '登入頁本身也被守衛攔下。確認它不需要權限。'], ['只隱藏管理按鈕並加上前端守衛，學生仍能刪除資料', 'API 沒有檢查權限。每個伺服器端點都要驗證身分與角色。']],
    task: ['完成全域守衛 router.beforeEach：目標路由的 meta.requiresAdmin 為 true，且 user.value?.role 不是 "admin" 時，回傳 "/forbidden"。', c`router.beforeEach(to => {
  if (to.meta.requiresAdmin && user.value?.role !== 'admin') {
    return '/forbidden';
  }
});`, ['router.beforeEach(', 'to.meta.requiresAdmin', "user.value?.role !== 'admin'", "return '/forbidden'"], '符合條件時不必回傳任何內容，導覽就會繼續。'],
    quiz: ['前端守衛能保護資料安全嗎？', ['可以，使用者無法略過', '只要加上 async 就可以', '不行，仍須由伺服器檢查權限', '只在手機上可以'], 2, '守衛只控制畫面流程，請求可以繞過畫面直接送出。'],
    test: { cases: ['管理員可進入，學生會被導向說明頁。', '未登入時保留原網址與參數。', '外部網址不能作為登入後的目的地。'], code: u`import { createMemoryHistory, createRouter } from 'vue-router';

function safeRedirect(value) {
  const base = 'https://site.invalid';
  try {
    const url = new URL(value, base);
    return value.startsWith('/') && url.origin === base ? url.pathname + url.search : '/';
  } catch { return '/'; }
}
function setup(user) {
  const component = { render: () => null };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/login', '/forbidden'].map(path => ({ path, component })).concat({ path: '/admin', component, meta: { role: 'admin' } })
  });
  router.beforeEach(to => {
    if (!to.meta.role) return true;
    if (!user) return { path: '/login', query: { redirect: to.fullPath } };
    if (user.role !== to.meta.role) return '/forbidden';
  });
  return router;
}

test('依角色決定', async () => {
  for (const [role, path] of [['admin', '/admin'], ['student', '/forbidden']]) {
    const router = setup({ role });
    await router.push('/admin');
    expect(router.currentRoute.value.path).toBe(path);
  }
});

test('保留原網址', async () => {
  const router = setup(null);
  await router.push('/admin?tab=2');
  expect(router.currentRoute.value.query.redirect).toBe('/admin?tab=2');
});

test.each(['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])('拒絕 %s', value => {
  expect(safeRedirect(value)).toBe('/');
  expect(safeRedirect('/courses?id=1')).toBe('/courses?id=1');
});`, debug: '導覽停住沒有反應時，檢查守衛是否回傳 false，或等待的 Promise 沒有完成。\n\n使用 router.afterEach((to, from, failure) => console.log(failure)) 可得知導覽被取消或重複的原因。', quiz: ['為什麼要特別測試 "//evil.example"？', ['它是無效文字', '以 / 開頭，卻會連到其他網站', '瀏覽器會拒絕', '它代表首頁'], 1, '只檢查是否以 / 開頭，會誤放行這種網址。'] }
  }
};
