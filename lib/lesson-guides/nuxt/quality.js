import { code as c } from '../code.js';
import { unitTest as u, vueTest as t } from './vitest.js';

export default {
  testing: {
    why: '測試的目的是在修改程式後，快速知道原本的功能是否仍然正常。純函式與 Composable 用單元測試，速度最快、數量最多；元件測試確認輸入、操作與輸出；端對端測試開啟真正的瀏覽器，只保護登入、付款等最重要的流程。\n\n元件測試要像使用者一樣操作：以按鈕名稱或標籤尋找元素，檢查看得到的結果與發出的事件，不要檢查內部變數。外部請求以假函式取代，讓測試不受網路影響，但也要另外驗證真正的 API。\n\nNuxt 的自動匯入在一般 Vitest 中不存在。與 Nuxt 無關的邏輯應明確匯入，直接測試；需要 useFetch、路由或外掛時，安裝 @nuxt/test-utils，使用 mountSuspended、mockNuxtImport 與 registerEndpoint。建議以 Vitest 的 projects 分開 unit 與 nuxt 兩組，日常只跑快速的一組，提交時再全部執行。',
    code: t`// 檔案：useSaver.js
import { readonly, ref } from 'vue';

export function useSaver(save) {
  const status = ref('idle');
  async function run(value) {
    if (status.value === 'saving') return;
    status.value = 'saving';
    try { await save(value); status.value = 'saved'; }
    catch { status.value = 'failed'; }
  }
  return { status: readonly(status), run };
}
<!-- 檔案：NoteForm.vue -->
<script setup>
import { ref } from 'vue';
import { useSaver } from './useSaver.js';
const { save } = defineProps({ save: { type: Function, required: true } });
const text = ref('');
const { status, run } = useSaver(value => save(value));
</script>

<template>
  <form @submit.prevent="run(text)">
    <label>筆記 <input v-model.trim="text"></label>
    <button :disabled="!text || status === 'saving'">保存</button>
    <p role="status">{{ { idle: '', saving: '保存中', saved: '已保存', failed: '保存失敗' }[status] }}</p>
  </form>
</template>
// 檔案：NoteForm.test.js
import NoteForm from './NoteForm.vue';
import { useSaver } from './useSaver.js';

test('Composable：重複呼叫只保存一次', async () => {
  let finish;
  const save = vi.fn(() => new Promise(resolve => { finish = resolve; }));
  const { status, run } = useSaver(save);
  const first = run('a');
  run('b');
  expect(status.value).toBe('saving');
  finish();
  await first;
  expect(save).toHaveBeenCalledTimes(1);
  expect(status.value).toBe('saved');
});

test('元件：輸入後保存', async () => {
  const save = vi.fn().mockResolvedValue();
  render(NoteForm, { props: { save } });
  await userEvent.type(screen.getByLabelText('筆記'), '重點');
  await userEvent.click(screen.getByRole('button', { name: '保存' }));
  expect(save).toHaveBeenCalledWith('重點');
  expect((await screen.findByRole('status')).textContent).toBe('已保存');
});

test('元件：失敗時保留內容', async () => {
  render(NoteForm, { props: { save: vi.fn().mockRejectedValue(new Error('斷線')) } });
  const input = screen.getByLabelText('筆記');
  await userEvent.type(input, '重點{Enter}');
  expect(screen.getByRole('status').textContent).toBe('保存失敗');
  expect(input.value).toBe('重點');
});`,
    out: '✓ Composable：重複呼叫只保存一次\n✓ 元件：輸入後保存\n✓ 元件：失敗時保留內容',
    walk: ['第一個測試自行決定請求何時完成，因此能檢查保存中的狀態。', '第二個測試以標籤與按鈕名稱操作，與使用者看到的一致。', '第三個測試讓假函式失敗，不需要真的中斷網路。', '這些測試不需要啟動 Nuxt，通常一秒內就能完成。'],
    traps: [['出現 ref is not defined 或 useFetch is not defined', '一般 Vitest 沒有自動匯入。明確匯入 Vue 函式；需要 Nuxt 功能時，改在 nuxt 測試環境執行。'], ['測試檢查 wrapper.vm.count 等內部變數，重新整理程式後大量失敗', '改為檢查畫面與事件，內部寫法改變也不會影響。']],
    task: ['完成測試：以 mount(SaveButton) 掛載元件，await 觸發按鈕的 click，並確認 emitted("save") 的長度為 1。', c`test('點擊時發出 save', async () => {
  const wrapper = mount(SaveButton);
  await wrapper.get('button').trigger('click');
  expect(wrapper.emitted('save')).toHaveLength(1);
});`, ['mount(SaveButton)', "await wrapper.get('button').trigger('click')", "wrapper.emitted('save')", 'toHaveLength(1)'], 'trigger 會等待畫面更新，因此要加上 await。'],
    quiz: ['哪一種功能最適合以端對端測試保護？', ['數字格式化', '每個按鈕的顏色', '單一工具函式', '使用者登入並完成報名'], 3, '端對端測試較慢，應留給跨越多個部分的重要流程。'],
    test: { cases: ['成功載入時顯示資料。', '沒有資料時顯示提示，而不是空白。', '載入失敗後可以重試並恢復。'], code: t`<!-- 檔案：CourseList.vue -->
<script setup>
import { onMounted, ref } from 'vue';
const { load } = defineProps({ load: { type: Function, required: true } });
const rows = ref(null);
const failed = ref(false);
async function run() {
  failed.value = false;
  try { rows.value = await load(); } catch { failed.value = true; }
}
onMounted(run);
</script>

<template>
  <p v-if="failed" role="alert">載入失敗 <button type="button" @click="run">重試</button></p>
  <p v-else-if="!rows">載入中</p>
  <p v-else-if="!rows.length">沒有課程</p>
  <ul v-else><li v-for="row in rows" :key="row.id">{{ row.title }}</li></ul>
</template>
// 檔案：CourseList.test.js
import CourseList from './CourseList.vue';

test('顯示資料', async () => {
  render(CourseList, { props: { load: async () => [{ id: 1, title: 'Vue' }] } });
  expect(screen.queryByText('載入中')).not.toBeNull();
  expect((await screen.findByRole('listitem')).textContent).toBe('Vue');
});

test('沒有資料', async () => {
  render(CourseList, { props: { load: async () => [] } });
  expect(await screen.findByText('沒有課程')).toBeTruthy();
});

test('失敗後重試', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('忙碌')).mockResolvedValueOnce([{ id: 1, title: 'Nuxt' }]);
  render(CourseList, { props: { load } });
  await userEvent.click(await screen.findByRole('button', { name: '重試' }));
  expect((await screen.findByRole('listitem')).textContent).toBe('Nuxt');
  expect(screen.queryByRole('alert')).toBeNull();
});`, debug: '找不到元素時，呼叫 screen.debug() 印出目前畫面，通常會發現還在載入中，此時應改用 findBy。\n\n測試有時成功、有時失敗，多半是依賴真實時間、網路或前一個測試的資料。', quiz: ['getBy 與 findBy 有什麼不同？', ['findBy 會等待元素出現', 'getBy 只能找按鈕', 'findBy 不會失敗', '兩者完全相同'], 0, 'findBy 回傳 Promise，在期限內反覆尋找，適合非同步畫面。'] }
  },
  'production-quality': {
    why: '正式網站至少要顧到速度、無障礙與安全。速度先看 Core Web Vitals：主要內容多久出現（LCP）、操作後多久反應（INP）、版面是否跳動（CLS）。圖片要設定寬高並壓縮，首屏圖片不要延遲載入；大型元件在需要時才下載，Nuxt 可在名稱前加 Lazy。\n\n無障礙從正確的 HTML 開始：操作用 <button>，導覽用連結，欄位要有標籤。所有功能都要能只用鍵盤完成，焦點位置要看得見。對話框使用原生 <dialog> 的 showModal()，瀏覽器會限制焦點、支援 Esc，並在關閉後把焦點還給原按鈕。動態訊息放在 role="status" 區塊，讀屏才會主動唸出。\n\nVue 會跳脫 {{ }} 的內容，但 v-html 不會，不能放入使用者輸入；網址也要檢查，避免 javascript: 連結。Nuxt 可在 routeRules 設定 Content-Security-Policy 等安全標頭。自動檢查工具只能找到部分問題，仍需要實際以鍵盤與讀屏操作。',
    code: c`<!-- 檔案：src/App.vue -->
<script setup>
import { computed, ref, useTemplateRef } from 'vue';

const courses = ref([{ id: 1, title: 'Vue', link: 'https://vuejs.org' }, { id: 2, title: '<b>Nuxt</b>', link: 'javascript:alert(1)' }]);
const target = ref(null);
const message = ref('');
const dialog = useTemplateRef('dialog');

function safeLink(value) {
  try { return ['http:', 'https:'].includes(new URL(value).protocol) ? value : undefined; }
  catch { return undefined; }
}
const rows = computed(() => courses.value.map(course => ({ ...course, href: safeLink(course.link) })));

function ask(course) {
  target.value = course;
  dialog.value.showModal();
}
function closed() {
  if (dialog.value.returnValue === 'delete') {
    courses.value = courses.value.filter(course => course.id !== target.value.id);
    message.value = '已刪除課程';
  }
  dialog.value.returnValue = '';
}
</script>

<template>
  <main>
    <h1>課程管理</h1>
    <ul>
      <li v-for="course in rows" :key="course.id">
        <a v-if="course.href" :href="course.href" target="_blank" rel="noopener">{{ course.title }}</a>
        <span v-else>{{ course.title }}（連結無效）</span>
        <button type="button" :aria-label="´刪除§{course.title}´" @click="ask(course)">刪除</button>
      </li>
    </ul>
    <p role="status">{{ message }}</p>
    <dialog ref="dialog" aria-labelledby="dialog-title" @close="closed">
      <h2 id="dialog-title">確定刪除？</h2>
      <form method="dialog">
        <button value="cancel" autofocus>取消</button>
        <button value="delete">確定刪除</button>
      </form>
    </dialog>
  </main>
</template>

<style>
:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
</style>`,
    out: '課程管理\nVue 刪除\n<b>Nuxt</b>（連結無效） 刪除\n▶ 按「刪除Vue」\n課程管理\nVue 刪除\n<b>Nuxt</b>（連結無效） 刪除\n確定刪除？\n取消 確定刪除\n▶ 按鍵 Escape\n課程管理\nVue 刪除\n<b>Nuxt</b>（連結無效） 刪除\n▶ 按鍵 Enter\n課程管理\nVue 刪除\n<b>Nuxt</b>（連結無效） 刪除\n確定刪除？\n取消 確定刪除\n▶ 按「確定刪除」\n課程管理\n<b>Nuxt</b>（連結無效） 刪除\n已刪除課程',
    walk: ['Esc 關閉對話框，沒有刪除任何資料。', '關閉後焦點回到原按鈕，因此直接按 Enter 就會再次開啟。', '預設焦點放在「取消」，避免誤觸危險操作。', '含有標籤的名稱只顯示文字；javascript: 連結則不會產生。'],
    traps: [['以 <div @click> 當按鈕，鍵盤無法操作', '使用 <button type="button">，焦點、Enter 與空白鍵都由瀏覽器支援。'], ['role="status" 的整個區塊以 v-if 一起出現，讀屏沒有唸出', '讓空的區塊一直存在，只改變裡面的文字。']],
    task: ['顯示保存訊息：以一直存在且 role="status" 的段落顯示 message，並提供按鈕，點擊時呼叫 save。', c`<template>
  <button type="button" @click="save">保存</button>
  <p role="status">{{ message }}</p>
</template>`, ['type="button"', '@click="save"', '<p role="status">{{ message }}</p>'], '不要在這個段落加上 v-if。'],
    quiz: ['哪一項會造成 XSS 風險？', ['{{ comment }}', ':title="comment"', 'v-html="comment"', 'v-text="comment"'], 2, 'v-html 直接插入 HTML；其他方式都會當成文字處理。'],
    test: { cases: ['只用鍵盤完成刪除，並宣告結果。', '取消或按 Esc 後，焦點回到原按鈕。', '危險的連結不能成為可點擊的網址。'], code: c`import { expect, test } from '@playwright/test';

test('只用鍵盤刪除', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '刪除Vue' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '取消' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('已刪除課程');
});

test('關閉後焦點回到原按鈕', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: '刪除Vue' });
  await button.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button).toBeFocused();
});

test('不產生危險連結', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('連結無效')).toBeVisible();
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
});`, debug: '從頁面開頭連續按 Tab，確認焦點順序與畫面一致。焦點消失時，在 Console 輸入 document.activeElement 查看位置。\n\n以 Lighthouse 檢查速度時，要使用正式建置並多測幾次，單次分數會受到電腦狀態影響。', quiz: ['為什麼這裡使用端對端測試？', ['比單元測試快', '不需要啟動網站', '可以取代所有測試', '焦點與原生對話框需要真正的瀏覽器'], 3, 'jsdom 對 dialog、焦點與版面的支援並不完整。'] }
  },
  'seo-structured-data': {
    why: '搜尋引擎與社群網站主要讀取伺服器回傳的 HTML，因此標題、描述與內容要在伺服器渲染時就存在。Nuxt 使用 useSeoMeta 設定常見的 meta，並以 useHead 設定 link 與結構化資料；傳入函式或 computed，資料改變時就會更新。\n\n每頁應有獨特的標題與描述。canonical 指出主要網址，避免篩選參數產生大量重複頁面；og:title、og:description 與 og:image 決定分享預覽，圖片必須是完整網址。後台與搜尋結果頁可設定 robots 為 noindex；robots.txt 只控制爬取，不能用來保護資料。\n\nJSON-LD 以固定格式描述課程、文章或麵包屑，內容必須與畫面相符。使用者輸入放進 script 時，要處理 < 字元。不存在的內容必須回傳真正的 404，而不是顯示「找不到」卻仍是 200。網站地圖列出可公開索引的網址。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  app: { head: { htmlAttrs: { lang: 'zh-Hant' }, titleTemplate: '%s｜學習網站' } },
  runtimeConfig: { public: { siteUrl: 'https://learn.example' } }
});
// 檔案：server/utils/courses.js
export const courses = [
  { slug: 'vue', title: 'Vue 入門', summary: '從元件開始學習', published: true },
  { slug: 'draft', title: '草稿', summary: '尚未公開', published: false }
];
// 檔案：server/api/courses/[slug].get.js
export default defineEventHandler(event => {
  const course = courses.find(item => item.slug === getRouterParam(event, 'slug') && item.published);
  if (!course) throw createError({ status: 404, message: '找不到課程' });
  return course;
});
// 檔案：server/routes/sitemap.xml.get.js
const escapeXml = text => text.replace(/[<>&'"]/g, char => ´&#§{char.charCodeAt(0)};´);

export default defineEventHandler(event => {
  const { siteUrl } = useRuntimeConfig(event).public;
  setHeader(event, 'content-type', 'application/xml; charset=utf-8');
  const urls = ['/', ...courses.filter(item => item.published).map(item => ´/courses/§{item.slug}´)];
  return ´<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">§{urls.map(url => ´<url><loc>§{escapeXml(siteUrl + url)}</loc></url>´).join('')}</urlset>´;
});
<!-- 檔案：app/pages/courses/[slug].vue -->
<script setup>
const route = useRoute();
const { public: { siteUrl } } = useRuntimeConfig();
const { data: course, error } = await useFetch(() => ´/api/courses/§{route.params.slug}´);
if (error.value) throw createError({ status: error.value.status, message: '找不到課程', fatal: true });

const url = computed(() => ´§{siteUrl}/courses/§{course.value.slug}´);
useSeoMeta({
  title: () => course.value.title,
  description: () => course.value.summary,
  ogTitle: () => course.value.title,
  ogDescription: () => course.value.summary,
  ogImage: ´§{siteUrl}/share.png´
});
useHead({
  link: [{ rel: 'canonical', href: url }],
  script: [{
    type: 'application/ld+json',
    innerHTML: () => JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Course',
      name: course.value.title, description: course.value.summary, url: url.value,
      provider: { '@type': 'Organization', name: '學習網站' }
    }).replaceAll('<', '\\u003c')
  }]
});
</script>

<template><article><h1>{{ course.title }}</h1><p>{{ course.summary }}</p></article></template>
<!-- 檔案：app/pages/index.vue -->
<script setup>
useSeoMeta({ title: '首頁', description: '免費程式課程' });
</script>

<template><div><h1>課程</h1><NuxtLink to="/courses/vue">Vue 入門</NuxtLink></div></template>`,
    out: '課程\nVue 入門\n▶ 查看 head\nlang：zh-Hant\ntitle：首頁｜學習網站\ndescription：免費程式課程\n▶ 按「Vue 入門」\nVue 入門\n從元件開始學習\n▶ 查看 head\nlang：zh-Hant\ntitle：Vue 入門｜學習網站\ndescription：從元件開始學習\ncanonical：https://learn.example/courses/vue\nog:title：Vue 入門\nog:image：https://learn.example/share.png\n▶ 請求 GET /sitemap.xml\n200\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://learn.example/</loc></url><url><loc>https://learn.example/courses/vue</loc></url></urlset>\n▶ 請求 GET /api/courses/draft\n404\n{"message":"找不到課程"}',
    walk: ['titleTemplate 統一加上網站名稱。', '切換頁面後，標題、描述與 canonical 都跟著更新。', '草稿不在網站地圖，直接請求也只得到 404。', 'JSON-LD 中的 < 會轉換，避免內容提早結束 script。'],
    traps: [['只在 onMounted 設定標題，分享預覽仍是舊內容', '社群網站通常不執行 JavaScript。在 setup 中使用 useSeoMeta。'], ['不存在的課程顯示「找不到」，搜尋引擎仍然收錄', '回傳狀態碼仍是 200。以 createError 拋出 404。']],
    task: ['以 useSeoMeta 設定 title 為「Vue 課程」、description 為「從基礎到實戰」，並設定相同的 ogTitle。', c`useSeoMeta({
  title: 'Vue 課程',
  description: '從基礎到實戰',
  ogTitle: 'Vue 課程'
});`, ['useSeoMeta({', "title: 'Vue 課程'", "description: '從基礎到實戰'", "ogTitle: 'Vue 課程'"], '社群分享的欄位使用駝峰式名稱，例如 ogTitle。'],
    quiz: ['/courses?sort=new 與 /courses 內容幾乎相同，應如何處理？', ['刪除 sort 功能', '兩頁都設定 canonical 為 /courses', '把 sort 頁改為 500', '在標題加入亂數'], 1, 'canonical 告訴搜尋引擎哪一個是主要網址。'],
    test: { cases: ['產生完整網址與正確的課程資料。', '結尾斜線不應造成重複斜線。', '課程名稱含有 </script> 時不能跳出資料區塊。'], code: u`const joinUrl = (base, path) => new URL(path, base.endsWith('/') ? base : ´§{base}/´).href;
function courseJsonLd(course, siteUrl) {
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Course', name: course.title, url: joinUrl(siteUrl, ´/courses/§{course.slug}´)
  }).replaceAll('<', '\\u003c');
}

test('產生課程資料', () => {
  const data = JSON.parse(courseJsonLd({ title: 'Vue', slug: 'vue' }, 'https://learn.example'));
  expect(data).toMatchObject({ '@type': 'Course', name: 'Vue', url: 'https://learn.example/courses/vue' });
});

test('處理結尾斜線', () => {
  expect(joinUrl('https://learn.example/', '/courses/vue')).toBe('https://learn.example/courses/vue');
});

test('無法跳出 script', () => {
  const title = '</script><script>alert(1)</script>';
  const text = courseJsonLd({ title, slug: 'x' }, 'https://learn.example');
  expect(text).not.toContain('</script');
  expect(JSON.parse(text).name).toBe(title);
});`, debug: '以「檢視網頁原始碼」確認伺服器回傳的 HTML 已有標題與 JSON-LD，不要只看 Elements。\n\n結構化資料以 Google Rich Results Test 檢查；社群平台會快取預覽，更新後要使用平台提供的除錯工具重新抓取。', quiz: ['robots.txt 禁止爬取 /admin，能保護後台資料嗎？', ['不能，任何人仍可直接開啟網址', '可以，搜尋引擎會加密', '可以，但只有手機', '只要使用 HTTPS 就可以'], 0, '保護資料要靠登入與權限檢查，robots.txt 甚至會公開路徑。'] }
  },
  i18n: {
    why: '多語網站要處理的不只是翻譯文字，還有網址、日期、數字、複數與排版方向。@nuxtjs/i18n 模組會產生各語言路由、載入翻譯檔並設定相關標籤。\n\n語言建議放進網址，例如預設為中文，英文使用 /en 開頭；網址可以分享，搜尋引擎也能分別收錄。翻譯檔放在 i18n/locales，以 $t("key") 顯示。句子要使用具名參數，不能在程式中拼接，因為各語言的順序不同。複數以 | 分隔不同形式。\n\n連結使用 NuxtLinkLocale 或 localePath，才會保留目前語言；切換語言則用 switchLocalePath。日期、數字與貨幣使用內建的 Intl，不要自行組合。伺服器與瀏覽器的時區可能不同，顯示日期時應指定 timeZone，避免 hydration 不一致。缺少的翻譯要有備用語言，並以測試檢查各語言的鍵是否一致。',
    code: c`// 檔案：nuxt.config.js
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n'],
  i18n: {
    baseUrl: 'https://learn.example',
    defaultLocale: 'zh',
    strategy: 'prefix_except_default',
    detectBrowserLanguage: false,
    locales: [
      { code: 'zh', language: 'zh-TW', name: '中文', file: 'zh.json' },
      { code: 'en', language: 'en', name: 'English', file: 'en.json' }
    ]
  }
});
// 檔案：i18n/locales/zh.json
{ "home": "首頁", "about": "關於", "greeting": "你好，{name}", "lessons": "沒有課程 | {n} 門課程 | {n} 門課程", "price": "價格：{value}" }
// 檔案：i18n/locales/en.json
{ "home": "Home", "about": "About", "greeting": "Hello, {name}", "lessons": "No lessons | {n} lesson | {n} lessons", "price": "Price: {value}" }
// 檔案：i18n/i18n.config.js
export default defineI18nConfig(() => ({ fallbackLocale: 'zh' }));
<!-- 檔案：app/app.vue -->
<script setup>
const { locale, locales } = useI18n();
const switchLocalePath = useSwitchLocalePath();
const head = useLocaleHead();
useHead(() => ({ htmlAttrs: { lang: head.value.htmlAttrs.lang }, link: head.value.link }));
</script>

<template>
  <div>
    <nav>
      <NuxtLinkLocale to="/">{{ $t('home') }}</NuxtLinkLocale> <NuxtLinkLocale to="/about">{{ $t('about') }}</NuxtLinkLocale>
      <NuxtLink v-for="item in locales.filter(l => l.code !== locale)" :key="item.code" :to="switchLocalePath(item.code)">{{ item.name }}</NuxtLink>
    </nav>
    <NuxtPage />
  </div>
</template>
<!-- 檔案：app/pages/index.vue -->
<script setup>
const { localeProperties } = useI18n();
const language = computed(() => localeProperties.value.language);      // zh-TW 或 en
const count = ref(0);
const date = new Date('2026-12-31T20:00:00Z');
const formatDate = computed(() => new Intl.DateTimeFormat(language.value, { dateStyle: 'long', timeZone: 'Asia/Taipei' }).format(date));
const price = computed(() => new Intl.NumberFormat(language.value, { style: 'currency', currency: 'TWD', maximumFractionDigits: 0 }).format(1200));
</script>

<template>
  <div>
    <h1>{{ $t('greeting', { name: 'Amy' }) }}</h1>
    <p>{{ $t('lessons', count) }}</p>
    <button type="button" @click="count += 1">+1</button>
    <p>{{ formatDate }}</p>
    <p>{{ $t('price', { value: price }) }}</p>
  </div>
</template>
<!-- 檔案：app/pages/about.vue -->
<template><h1>{{ $t('about') }}</h1></template>`,
    out: '首頁 關於 English\n你好，Amy\n沒有課程\n+1\n2027年1月1日\n價格：$1,200\n▶ 按「+1」\n首頁 關於 English\n你好，Amy\n1 門課程\n+1\n2027年1月1日\n價格：$1,200\n▶ 按「English」\nHome About 中文\nHello, Amy\nNo lessons\n+1\nJanuary 1, 2027\nPrice: NT$1,200\n▶ 按 2 次「+1」\nHome About 中文\nHello, Amy\n2 lessons\n+1\nJanuary 1, 2027\nPrice: NT$1,200\n▶ 按「About」\nHome About 中文\nAbout\n▶ 查看 head\nlang：en\ncanonical：https://learn.example/en/about\n▶ 按「中文」\n首頁 關於 English\n關於',
    walk: ['NuxtLinkLocale 在英文頁自動連到 /en/about。', '同一個 UTC 時間在台北已是隔年 1 月 1 日，因此必須指定時區。', '台幣在中文顯示 $，在英文顯示 NT$，由 Intl 決定。', 'useLocaleHead 產生 lang、canonical 與各語言的 hreflang 連結。'],
    traps: [['$t("hello") + name + $t("welcome")，其他語言語序錯誤', '把整句放進翻譯檔，並使用 {name} 參數。'], ['一般 NuxtLink 點擊後，英文使用者回到中文頁', '改用 NuxtLinkLocale，或以 localePath 產生網址。']],
    task: ['以 computed 建立 formatted：依 locale.value 格式化 date，使用 Intl.DateTimeFormat，設定 dateStyle 為 "medium"、timeZone 為 "Asia/Taipei"。', c`const formatted = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'medium',
  timeZone: 'Asia/Taipei'
}).format(date));`, ['computed(() =>', 'new Intl.DateTimeFormat(locale.value', "dateStyle: 'medium'", "timeZone: 'Asia/Taipei'", '.format(date)'], '讀取 locale.value 才會在切換語言後重新計算。'],
    starter: '// TODO：以 computed 建立 formatted，依目前語言格式化 date\n',
    quiz: ['為什麼不應以字串相加組成句子？', ['字串不能相加', '執行太慢', '會增加檔案數', '不同語言的詞序不同'], 3, '完整句子與具名參數讓譯者能自由調整順序。'],
    test: { cases: ['各語言的鍵與參數必須一致。', '依時區顯示跨日日期，並處理英文複數。', '缺少翻譯時要指出是哪一個鍵。'], code: u`const zh = { greeting: '你好，{name}', nav: { home: '首頁' } };
const en = { greeting: 'Hello, {name}', nav: { home: 'Home' } };

const flatten = (messages, prefix = '') => Object.entries(messages).flatMap(([key, value]) =>
  (typeof value === 'string' ? [[prefix + key, value]] : flatten(value, ´§{prefix}§{key}.´)));
const params = text => (text.match(/\{\w+\}/g) ?? []).toSorted().join();
function compare(base, other) {
  const target = new Map(flatten(other));
  return flatten(base).filter(([key, text]) => !target.has(key) || params(target.get(key)) !== params(text)).map(([key]) => key);
}

test('鍵與參數一致', () => {
  expect(compare(zh, en)).toEqual([]);
  expect(compare(en, zh)).toEqual([]);
});

test('時區與複數', () => {
  const format = timeZone => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date('2026-12-31T20:00:00Z'));
  expect([format('UTC'), format('Asia/Taipei')]).toEqual(['2026-12-31', '2027-01-01']);
  const rules = new Intl.PluralRules('en');
  expect([0, 1, 2].map(n => rules.select(n))).toEqual(['other', 'one', 'other']);
});

test('指出缺少的翻譯', () => {
  expect(compare(zh, { greeting: 'Hello', nav: {} })).toEqual(['greeting', 'nav.home']);
});`, debug: '畫面顯示 nav.home 這類鍵名，表示找不到翻譯。檢查鍵的大小寫、檔案位置是否為 i18n/locales，以及 locales 設定的 file。\n\n出現日期的 hydration mismatch 時，確認有指定 timeZone，並比較伺服器與瀏覽器的 locale。', quiz: ['伺服器在 UTC、使用者在台北，不指定 timeZone 會發生什麼事？', ['兩邊顯示的日期可能不同', '一定無法建置', '翻譯檔會消失', '自動改用英文'], 0, '伺服器先產生 UTC 日期，瀏覽器再以台北時間產生，造成不一致。'] }
  },
  'pwa-offline': {
    why: 'PWA 讓網站可安裝到桌面，並在離線時仍能使用部分功能。需要 HTTPS、manifest 說明名稱與圖示，以及 Service Worker 負責攔截請求。Service Worker 獨立於頁面執行，沒有 document，首次安裝後通常要到下次開啟才會接管請求。\n\n不同資源使用不同策略：檔名含有雜湊的 /_nuxt 檔案可永久使用快取；頁面先請求網路，失敗才使用快取；需要登入或即時性的 API 不快取。登出時要清除離線保存的個人資料。\n\n離線操作先放進本機佇列，恢復連線後再送出。每筆操作要有唯一編號，伺服器遇到相同編號就不重複處理。navigator.onLine 只表示有連到網路，不保證能連上伺服器，因此仍以實際請求結果為準。更新版本時應提示使用者重新整理，不要在輸入途中強制更新。實務上可使用 @vite-pwa/nuxt 模組產生 Service Worker。',
    code: c`// 檔案：public/sw.js
const CACHE = 'app-v1';

self.addEventListener('install', event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);      // 清除舊版
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {                  // 首次安裝時補存已載入的檔案
  if (Array.isArray(event.data?.urls)) event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(event.data.urls)));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location¤.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request, { ignoreVary: true });
    if (saved && url.pathname.startsWith('/_nuxt/')) return saved;         // 檔名含雜湊，內容不變
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch { return saved ?? Response.error(); }
  })());
});
// 檔案：app/plugins/pwa.client.js
export default defineNuxtPlugin(nuxtApp => {
  nuxtApp.hook('app:mounted', async () => {
    if (!('serviceWorker' in navigator)) return;
    await navigator.serviceWorker.register('/sw.js');
    const { active } = await navigator.serviceWorker.ready;
    const loaded = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/_nuxt/'));
    active.postMessage({ urls: ['/', ...new Set(loaded)] });
  });
});
// 檔案：app/composables/useOfflineQueue.js
export function useOfflineQueue(send) {
  const queue = ref([]);
  const status = ref('');
  let running = false;
  const save = () => localStorage.setItem('queue', JSON.stringify(queue.value));

  async function flush() {
    if (running) return;
    running = true;
    try {
      while (queue.value.length) {
        await send(queue.value[0]);                         // 依序送出，失敗就停止
        queue.value.shift();
        save();
      }
      status.value = '全部已同步';
    } catch { status.value = '等待連線'; } finally { running = false; }
  }
  function add(text) {
    queue.value.push({ id: crypto.randomUUID(), text });    // 編號供伺服器辨認重複
    save();
    return flush();
  }
  onMounted(() => {
    queue.value = JSON.parse(localStorage.getItem('queue') ?? '[]');
    window.addEventListener('online', flush);
    if (queue.value.length) flush();
  });
  onUnmounted(() => window.removeEventListener('online', flush));
  return { queue, status, add };
}
// 檔案：server/api/notes.post.js
const saved = new Map();
export default defineEventHandler(async event => {
  const { id, text } = await readBody(event);
  if (typeof id !== 'string' || typeof text !== 'string') throw createError({ status: 400, message: '格式錯誤' });
  if (!saved.has(id)) saved.set(id, text);                  // 相同編號只保存一次
  return { total: saved.size };
});
<!-- 檔案：app/pages/index.vue -->
<script setup>
const total = ref(0);
const { queue, status, add } = useOfflineQueue(async item => {
  total.value = (await $fetch('/api/notes', { method: 'POST', body: item })).total;
});
</script>

<template>
  <div>
    <h1>離線筆記</h1>
    <button type="button" @click="add('重點')">新增筆記</button>
    <p>待送 {{ queue.length }} 筆，伺服器 {{ total }} 筆</p>
    <p role="status">{{ status }}</p>
  </div>
</template>`,
    out: '離線筆記\n新增筆記\n待送 0 筆，伺服器 0 筆\n▶ 按「新增筆記」\n離線筆記\n新增筆記\n待送 0 筆，伺服器 1 筆\n全部已同步\n▶ 切換離線\n離線筆記\n新增筆記\n待送 0 筆，伺服器 1 筆\n全部已同步\n▶ 按 2 次「新增筆記」\n離線筆記\n新增筆記\n待送 2 筆，伺服器 1 筆\n等待連線\n▶ 重新整理\n離線筆記\n新增筆記\n待送 2 筆，伺服器 0 筆\n等待連線\n▶ 恢復連線\n離線筆記\n新增筆記\n待送 0 筆，伺服器 3 筆\n全部已同步',
    walk: ['首次載入後，把已使用的檔案交給 Service Worker 保存。', '離線重新整理仍能開啟頁面，等待中的 2 筆也還在。', '恢復連線時依序送出，伺服器共有 3 筆。', '回應遺失而重送時，伺服器以 id 辨認，不會產生重複筆記。'],
    traps: [['發布新版後，使用者一直看到舊頁面', '頁面使用了「快取優先」。頁面改為網路優先，並在 activate 清除舊快取。'], ['快取所有 API，換帳號後看到前一人的資料', '私人 API 不快取，登出時清除離線資料。']],
    task: ['完成 flushQueue()：依序處理 queue，await send(queue[0]) 成功後才以 shift() 移除，直到清空。', c`async function flushQueue() {
  while (queue.length > 0) {
    await send(queue[0]);
    queue.shift();
  }
}`, ['async function flushQueue()', 'while (queue.length', 'await send(queue[0])', 'queue.shift()'], '先送出再移除；若先移除，失敗時資料就會遺失。'],
    quiz: ['離線操作為什麼要附上唯一編號？', ['排序比較快', '回應遺失而重送時，伺服器能避免重複處理', '縮小資料', 'Service Worker 規定'], 1, '瀏覽器無法得知是請求沒送達，還是回應沒收到。'],
    test: { cases: ['依新增順序送出所有操作。', '中途失敗時，未完成的項目必須保留。', '重送相同編號不能產生重複資料。'], code: u`async function flush(queue, send) {
  while (queue.length) {
    try { await send(queue[0]); } catch { return false; }
    queue.shift();
  }
  return true;
}

test('依序送出', async () => {
  const [queue, sent] = [[{ id: 'a' }, { id: 'b' }], []];
  expect(await flush(queue, async item => { sent.push(item.id); })).toBe(true);
  expect(sent).toEqual(['a', 'b']);
  expect(queue).toEqual([]);
});

test('失敗時保留', async () => {
  const queue = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const send = vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new Error('離線'));
  expect(await flush(queue, send)).toBe(false);
  expect(queue.map(item => item.id)).toEqual(['b', 'c']);
});

test('重送不重複', async () => {
  const saved = new Map();
  let lost = true;
  const queue = [{ id: 'a', text: '重點' }];
  const send = async item => {
    saved.set(item.id, item.text);
    if (lost) { lost = false; throw new Error('回應遺失'); }
  };
  await flush(queue, send);
  await flush(queue, send);
  expect(saved.size).toBe(1);
  expect(queue).toEqual([]);
});`, debug: '在 Application → Service Workers 查看目前狀態，開發時可勾選 Update on reload，或按 Unregister 移除舊版。\n\n離線畫面空白時，到 Cache Storage 檢查 HTML 與 /_nuxt 檔案是否都已保存。', quiz: ['為什麼先送出成功，才從佇列移除？', ['執行較快', 'shift 是非同步', '為了加密', '避免送出失敗時遺失資料'], 3, '寧可重送並由編號去除重複，也不能遺失使用者的內容。'] }
  },
  'errors-observability': {
    why: '錯誤分為兩類。可預期的錯誤，例如格式不符或找不到資料，要給使用者清楚說明；未預期的錯誤只顯示一般訊息與查詢編號，細節留在伺服器日誌，避免洩漏路徑、SQL 或金鑰。\n\n為每個請求產生 request ID，寫入每一筆相關日誌，並放進回應。使用者提供這個編號時，就能找到完整過程。日誌使用 JSON 格式，方便搜尋；密碼、Cookie、個人資料必須移除。\n\nNuxt 前端可用 <NuxtErrorBoundary> 隔離單一區塊的錯誤，error.vue 處理整頁錯誤，vue:error hook 則負責回報。伺服器以 Nitro 的 error hook 集中記錄。除了日誌，還要觀察錯誤率、回應時間與流量，警報應以使用者受到的影響為準。常用的 Sentry 與 OpenTelemetry 都採用相同概念。',
    code: c`// 檔案：server/plugins/observability.js
import { randomUUID } from 'node:crypto';

const logs = [];
const SECRET = /password|token|cookie|authorization/i;
export const redact = data => JSON.parse(JSON.stringify(data, (key, value) => (SECRET.test(key) ? '[已隱藏]' : value)));
function write(entry) {
  const line = redact(entry);
  logs.push(line);
  if (!line.test) console.log(JSON.stringify(line));        // 正式環境由平台收集標準輸出
}

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('request', event => {
    const received = getHeader(event, 'x-request-id');
    event.context.requestId = /^[\w-]{8,64}$/.test(received ?? '') ? received : randomUUID();
    event.context.startedAt = performance.now();
    event.context.logs = logs;
    setHeader(event, 'x-request-id', event.context.requestId);
  });
  nitroApp.hooks.hook('error', (error, { event }) => {
    if ((error.status ?? error.statusCode ?? 500) < 500) return;                 // 預期的錯誤不發警報
    write({ level: 'error', test: true, requestId: event?.context.requestId, path: event?.path, message: error.cause?.message ?? error.message, data: error.cause?.details });
  });
});
// 檔案：server/api/report.get.js
export default defineEventHandler(event => {
  if (getQuery(event).mode === 'missing') throw createError({ status: 404, message: '找不到報表' });
  if (getQuery(event).mode === 'crash') {
    throw Object.assign(new Error('資料庫 db.internal 連線失敗'), { details: { user: 'app', password: 'secret123' } });
  }
  return { title: '本月報表' };
});
// 檔案：server/api/logs.get.js
export default defineEventHandler(event => event.context.logs.map(({ requestId, message, data }) => ({ requestId, message, data })));   // 練習用，正式站不可公開
<!-- 檔案：app/components/ReportCard.vue -->
<script setup>
const { mode } = defineProps({ mode: String });
const report = ref(null);
const problem = ref(null);
watch(() => mode, async value => {
  [report.value, problem.value] = [null, null];
  try { report.value = await $fetch('/api/report', { query: { mode: value }, retry: false, headers: { 'x-request-id': 'demo-request-1' } }); }
  catch (error) {
    const expected = error.status < 500;
    problem.value = expected ? error.data.message : ´系統忙碌，查詢編號 §{error.response.headers.get('x-request-id')}´;
  }
}, { immediate: true });
</script>

<template><p v-if="problem" role="alert">{{ problem }}</p><p v-else>{{ report?.title ?? '載入中' }}</p></template>
<!-- 檔案：app/components/BrokenChart.vue -->
<script setup>
const { fixed } = defineProps({ fixed: Boolean });
if (!fixed) throw new Error('圖表資料格式錯誤');
</script>

<template><p>圖表</p></template>
<!-- 檔案：app/pages/index.vue -->
<script setup>
const mode = ref('ok');
const showChart = ref(false);
const fixed = ref(false);
</script>

<template>
  <div>
    <button type="button" @click="mode = 'missing'">找不到</button>
    <button type="button" @click="mode = 'crash'">系統錯誤</button>
    <button type="button" @click="showChart = true">顯示圖表</button>
    <ReportCard :mode="mode" />
    <NuxtErrorBoundary v-if="showChart">
      <BrokenChart :fixed="fixed" />
      <template #error="{ clearBoundaryError }">
        <p>圖表無法顯示 <button type="button" @click="fixed = true; clearBoundaryError()">重試</button></p>
      </template>
    </NuxtErrorBoundary>
  </div>
</template>`,
    out: '找不到 系統錯誤 顯示圖表\n本月報表\n▶ 按「找不到」\n找不到 系統錯誤 顯示圖表\n找不到報表\n▶ 按「系統錯誤」\n找不到 系統錯誤 顯示圖表\n系統忙碌，查詢編號 demo-request-1\n▶ 按「顯示圖表」\n找不到 系統錯誤 顯示圖表\n系統忙碌，查詢編號 demo-request-1\n圖表無法顯示 重試\n▶ 按「重試」\n找不到 系統錯誤 顯示圖表\n系統忙碌，查詢編號 demo-request-1\n圖表\n▶ 請求 GET /api/logs\n200\n[{"requestId":"demo-request-1","message":"資料庫 db.internal 連線失敗","data":{"user":"app","password":"[已隱藏]"}}]',
    walk: ['找不到報表屬於預期情況，直接說明，也沒有寫入錯誤日誌。', '$fetch 的 GET 遇到 500 等錯誤時，預設會自動重試一次；retry: false 讓日誌只有一筆，便於對照。', '系統錯誤只提供查詢編號，畫面沒有出現主機名稱。', '圖表故障時，頁面其他部分仍可使用，並能單獨重試。', '日誌保留真正原因，但密碼已隱藏。範例固定請求編號以便對照，正式使用時由系統產生。'],
    traps: [['catch 之後沒有記錄也沒有顯示，使用者只說「沒反應」', '每個 catch 都要選擇：處理、重新拋出，或同時記錄並告知使用者。'], ['在 NuxtErrorBoundary 呼叫 clearError()，區塊沒有恢復', 'clearError 處理整頁錯誤。區塊使用插槽提供的 clearBoundaryError。']],
    task: ['完成 toPublicError(error, requestId)：狀態碼小於 500 時回傳 { status, message }；其他情況回傳 { status: 500, message: "系統忙碌", requestId }。', c`function toPublicError(error, requestId) {
  if (error.status && error.status < 500) {
    return { status: error.status, message: error.message };
  }
  return { status: 500, message: '系統忙碌', requestId };
}`, ['error.status < 500', 'status: error.status, message: error.message', 'status: 500', "message: '系統忙碌'", 'requestId'], '沒有狀態碼的例外一律視為未預期錯誤。'],
    quiz: ['使用者回報系統錯誤時，哪項資訊最能協助找到原因？', ['請求編號', '螢幕尺寸', '網站標題', '字型名稱'], 0, '請求編號能直接對應到伺服器日誌。'],
    test: { cases: ['預期的錯誤保留狀態碼與說明。', '沒有狀態碼的例外視為 500。', '日誌中任何層級的密碼與憑證都要隱藏。'], code: u`const toPublicError = (error, requestId) => (error.status && error.status < 500
  ? { status: error.status, message: error.message }
  : { status: 500, message: '系統忙碌', requestId });
const redact = data => JSON.parse(JSON.stringify(data, (key, value) => (/password|token|cookie|authorization/i.test(key) ? '[已隱藏]' : value)));

test('預期的錯誤', () => {
  expect(toPublicError(Object.assign(new Error('找不到'), { status: 404 }), 'r1')).toEqual({ status: 404, message: '找不到' });
});

test('未預期的例外', () => {
  const result = toPublicError(new Error('db.internal 密碼錯誤'), 'r1');
  expect(result).toEqual({ status: 500, message: '系統忙碌', requestId: 'r1' });
  expect(JSON.stringify(result)).not.toContain('db.internal');
});

test('隱藏機密', () => {
  const log = redact({ user: 'amy', headers: { Authorization: 'Bearer x' }, items: [{ accessToken: 'y', id: 1 }] });
  expect(log).toEqual({ user: 'amy', headers: { Authorization: '[已隱藏]' }, items: [{ accessToken: '[已隱藏]', id: 1 }] });
});`, debug: '前端顯示 500 但日誌沒有內容，先確認 Nitro 外掛位於 server/plugins 最外層，並在 error hook 第一行輸出測試文字。\n\n正式站的錯誤位置難以閱讀時，把 source map 上傳到錯誤追蹤服務，但不要公開提供下載。', quiz: ['404 為什麼通常不應觸發緊急警報？', ['404 不會傳到伺服器', '瀏覽器會自動修正', '多半是可預期的情況，警報過多會讓人忽略真正問題', '無法記錄 404'], 2, '可觀察 404 的異常增加，但不必每一次都通知。'] }
  }
};
