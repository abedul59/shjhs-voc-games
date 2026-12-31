import { code as c } from '../code.js';
import { unitTest as u, vueTest as t } from './vitest.js';

export default {
  'vue-first-component': {
    why: 'Vue 的核心想法是「畫面由狀態決定」。不必自己尋找並修改元素，只需改變資料，Vue 就會更新對應的畫面。\n\n一個 .vue 檔案稱為單檔元件：<script setup> 放邏輯，<template> 放畫面，<style scoped> 放只影響這個元件的樣式。在 <script setup> 宣告的變數與函式，模板都能直接使用。\n\nref(初始值) 建立可追蹤的狀態。程式中以 .value 讀寫，模板會自動取出值，不必寫 .value。{{ }} 顯示文字並自動跳脫 HTML，: 開頭綁定屬性，@ 開頭監聽事件。單獨練習 Vue 時以 npm create vue@latest 建立專案，再以 npm run dev 啟動；Nuxt 專案也使用完全相同的元件寫法，只是 ref、computed 等不必自行匯入。',
    code: c`<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';

const name = ref('Vue');
const minutes = ref(0);
const danger = '<b>不是粗體</b>';

function study(amount) {
  minutes.value += amount;              // 程式中需要 .value
}
</script>

<template>
  <h1>學習 {{ name }}</h1>
  <p :class="{ done: minutes >= 30 }" :title="´已學 §{minutes} 分鐘´">
    {{ minutes }} 分鐘{{ minutes >= 30 ? '，達成目標' : '' }}
  </p>
  <button type="button" @click="study(10)">加 10 分鐘</button>
  <button type="button" :disabled="minutes === 0" @click="minutes = 0">重設</button>
  <p>{{ danger }}</p>
</template>

<style scoped>
.done { color: green; font-weight: bold; }
</style>`,
    out: '學習 Vue\n0 分鐘\n加 10 分鐘 重設\n<b>不是粗體</b>\n▶ 按 3 次「加 10 分鐘」\n學習 Vue\n30 分鐘，達成目標\n加 10 分鐘 重設\n<b>不是粗體</b>\n▶ 按「重設」\n學習 Vue\n0 分鐘\n加 10 分鐘 重設\n<b>不是粗體</b>',
    walk: ['study 只修改 minutes，文字、class 與按鈕狀態都一起更新。', ':disabled 收到 true 時加上屬性，false 時移除。', '{{ }} 將標籤當成一般文字，避免插入惡意 HTML。', 'scoped 樣式不會影響其他元件的 .done。'],
    traps: [['寫 let count = 0，按下後畫面不變', '普通變數不會被追蹤。改用 const count = ref(0)，並修改 count.value。'], ['在程式中寫 count++，出現 Assignment to constant variable', '少了 .value。模板中才會自動取出。']],
    task: ['建立計數器元件：以 ref 保存 count，畫面顯示「次數：{{ count }}」，按鈕點擊後加一。', c`<script setup>
import { ref } from 'vue';

const count = ref(0);
</script>

<template>
  <p>次數：{{ count }}</p>
  <button type="button" @click="count += 1">加一</button>
</template>`, ['const count = ref(0)', '次數：{{ count }}', '@click="count += 1"'], '模板內直接寫 count，不需要 .value。'],
    quiz: ['在 <script setup> 中，如何把 ref 建立的 count 加一？', ['count += 1', 'count.value += 1', 'this.count += 1', 'setCount(1)'], 1, '程式中以 .value 讀寫 ref；模板則自動取出值。'],
    test: { cases: ['點擊後次數應增加。', '初始為 0 時重設按鈕不可使用。', '含有標籤的名稱只能顯示成文字。'], code: t`<!-- 檔案：Counter.vue -->
<script setup>
import { ref } from 'vue';
defineProps({ name: { type: String, default: 'Vue' } });
const count = ref(0);
</script>

<template>
  <h1>{{ name }}</h1>
  <p>次數：{{ count }}</p>
  <button type="button" @click="count += 1">加一</button>
  <button type="button" :disabled="count === 0" @click="count = 0">重設</button>
</template>
// 檔案：Counter.test.js
import Counter from './Counter.vue';

test('點擊後增加', async () => {
  render(Counter);
  await userEvent.click(screen.getByRole('button', { name: '加一' }));
  expect(screen.queryByText('次數：1')).not.toBeNull();
});

test('重設按鈕的狀態', async () => {
  render(Counter);
  const reset = screen.getByRole('button', { name: '重設' });
  expect(reset.disabled).toBe(true);
  await userEvent.click(screen.getByRole('button', { name: '加一' }));
  expect(reset.disabled).toBe(false);
});

test('標籤只當成文字', () => {
  const { container } = render(Counter, { props: { name: '<img src=x>' } });
  expect(container.querySelector('img')).toBeNull();
  expect(screen.queryByText('<img src=x>')).not.toBeNull();
});`, debug: '畫面沒有更新時，先確認變數由 ref 建立，再確認程式修改的是 .value。\n\n安裝瀏覽器的 Vue DevTools，可直接查看並修改每個元件目前的狀態。', quiz: ['測試為什麼用按鈕名稱尋找元素，而不是用 class？', ['class 不能測試', '執行較快', 'Vue 規定必須如此', '這是使用者看到的內容，改樣式也不會讓測試失效'], 3, '測試應貼近使用者的操作方式。'] }
  },
  'vue-reactivity': {
    why: 'Vue 會記錄計算過程讀取了哪些狀態，狀態改變時只重新執行受影響的部分。ref 可存放任何值；reactive 只能用於物件，而且解構後就失去追蹤，因此建議統一使用 ref。\n\n能由現有狀態算出的值應使用 computed，不要另外存一份再手動同步。computed 會快取結果，依賴沒有改變時不會重新計算；計算內容不應包含修改狀態或發送請求。\n\n需要對外做事時才使用 watch，例如送出請求或寫入 localStorage。watch 明確指定來源，並可取得新舊值；watchEffect 會自動追蹤並立即執行一次。非同步的監看要在 onWatcherCleanup 取消前一次工作，避免舊結果覆蓋新結果。監看物件內部的欄位時，來源要寫成函式，例如 () => user.value.name。',
    code: c`<!-- 檔案：src/App.vue -->
<script setup>
import { computed, onWatcherCleanup, ref, watch } from 'vue';

const courses = ref([{ title: 'Vue', done: true }, { title: 'Nuxt', done: false }]);
const keyword = ref('');
const calculations = { count: 0 };                   // 不需要顯示的資料用普通物件
const log = ref([]);
const result = ref('');

const percent = computed(() => {
  calculations.count += 1;                           // 只為了觀察次數
  return Math.round(courses.value.filter(c => c.done).length / courses.value.length * 100);
});

watch(percent, (now, before) => log.value.push(´§{before}% → §{now}%´));

watch(keyword, word => {
  result.value = '搜尋中';
  const timer = setTimeout(() => { result.value = ´「§{word}」的結果´; }, word.length === 1 ? 600 : 100);
  onWatcherCleanup(() => clearTimeout(timer));       // 文字再次改變時取消上一次
});
</script>

<template>
  <p>完成 {{ percent }}%</p>
  <label v-for="course in courses" :key="course.title">
    <input v-model="course.done" type="checkbox"> {{ course.title }}
  </label>
  <p>紀錄：{{ log.join('、') || '無' }}</p>
  <label>關鍵字 <input v-model="keyword"></label>
  <p>{{ result }}</p>
  <button type="button" @click="log.push(´計算 §{calculations.count} 次´)">查看計算次數</button>
</template>`,
    out: '完成 50%\nVue Nuxt\n紀錄：無\n關鍵字\n查看計算次數\n▶ 勾選「Nuxt」\n完成 100%\nVue Nuxt\n紀錄：50% → 100%\n關鍵字\n查看計算次數\n▶ 在「關鍵字」輸入「v」\n完成 100%\nVue Nuxt\n紀錄：50% → 100%\n關鍵字\n搜尋中\n查看計算次數\n▶ 在「關鍵字」輸入「vue」\n完成 100%\nVue Nuxt\n紀錄：50% → 100%\n關鍵字\n「vue」的結果\n查看計算次數\n▶ 等待 1 秒\n完成 100%\nVue Nuxt\n紀錄：50% → 100%\n關鍵字\n「vue」的結果\n查看計算次數\n▶ 按「查看計算次數」\n完成 100%\nVue Nuxt\n紀錄：50% → 100%、計算 2 次\n關鍵字\n「vue」的結果\n查看計算次數',
    walk: ['勾選課程後，percent 自動重算，不必手動更新。', '輸入關鍵字會重新渲染畫面，但 percent 的依賴沒有改變，因此仍只計算 2 次。', '較慢的「v」已被取消，等待 1 秒後結果仍是 vue。', 'watch 預設不會在一開始執行；需要時加上 { immediate: true }。'],
    traps: [['const { name } = reactive(user)，修改後畫面不變', '解構會切斷追蹤。改用 ref，或以 toRefs 轉換。'], ['在 watch 中計算另一個 ref，兩者偶爾不一致', '可推算的值改用 computed，保留單一資料來源。']],
    task: ['以 computed 建立 percent：由 completed 與 total 兩個 ref 計算四捨五入的百分比，total 為 0 時回傳 0。', c`const completed = ref(3);
const total = ref(8);

const percent = computed(() => {
  if (total.value === 0) return 0;
  return Math.round(completed.value / total.value * 100);
});`, ['const percent = computed(', 'total.value === 0', 'Math.round(', 'completed.value / total.value'], 'computed 內讀取 ref 也需要 .value。'],
    starter: "const completed = ref(3);\nconst total = ref(8);\n\n// TODO：以 computed 建立 percent\n",
    quiz: ['「已選課程的總分鐘數」應該如何保存？', ['另外建立 ref 並手動更新', '寫入 localStorage', '使用 computed 計算', '每秒以計時器更新'], 2, '能由現有狀態算出的值不該重複保存。'],
    test: { cases: ['依完成數計算百分比。', '總數為 0 時不能顯示 NaN。', '停止監看後，狀態改變不能再觸發。'], code: u`import { computed, effectScope, nextTick, ref, watch } from 'vue';

const usePercent = (done, total) => computed(() => (total.value ? Math.round(done.value / total.value * 100) : 0));

test('自動重新計算', () => {
  const [done, total] = [ref(1), ref(3)];
  const percent = usePercent(done, total);
  expect(percent.value).toBe(33);
  done.value = 3;
  expect(percent.value).toBe(100);
});

test('總數為 0', () => {
  expect(usePercent(ref(0), ref(0)).value).toBe(0);
});

test('停止後不再觸發', async () => {
  const count = ref(0);
  const seen = vi.fn();
  const scope = effectScope();
  scope.run(() => watch(count, seen));
  count.value += 1;
  await nextTick();
  expect(seen).toHaveBeenCalledTimes(1);
  scope.stop();
  count.value += 1;
  await nextTick();
  expect(seen).toHaveBeenCalledTimes(1);
});`, debug: 'watch 沒有觸發時，檢查來源。傳入 user.value.name 只是當下的文字，要改成 () => user.value.name。\n\n不確定 computed 為何重算時，加入第二個參數 { onTrigger: e => console.log(e) }，開發模式會列出是哪個狀態造成。', quiz: ['為什麼測試 watch 前要 await nextTick()？', ['等待網路', 'watch 的回呼會合併到這次更新時才執行', '清除畫面', 'Vitest 的限制'], 1, 'Vue 預設會合併同一輪的多次修改，再執行監看函式。'] }
  },
  'vue-template': {
    why: 'v-if 控制元素是否存在，條件不成立時元素與內部狀態都會移除；v-show 只切換顯示樣式，適合經常開關的內容。\n\nv-for 依陣列產生清單，每項都必須有穩定且不重複的 :key，通常使用資料的 id。Vue 靠 key 判斷哪個元素對應哪筆資料；使用索引當 key 時，插入或刪除會讓輸入內容與動畫跑到別的項目上。v-if 與 v-for 不要寫在同一個元素，應先以 computed 篩選，或把 v-for 放在外層的 <template>。\n\n事件修飾符可直接處理常見需求：@submit.prevent 阻止重新載入，@keydown.esc 只處理 Esc。清單畫面還要處理「沒有資料」的情況，讓使用者知道是空的，而不是壞掉。',
    code: c`<!-- 檔案：src/App.vue -->
<script setup>
import { computed, ref } from 'vue';

let nextId = 3;
const courses = ref([{ id: 1, title: 'Vue', done: false }, { id: 2, title: 'Nuxt', done: false }]);
const draft = ref('');
const onlyOpen = ref(false);
const visible = computed(() => courses.value.filter(course => !onlyOpen.value || !course.done));

function add() {
  const title = draft.value.trim();
  if (!title) return;
  courses.value.unshift({ id: nextId++, title, done: false });    // 插入最前面
  draft.value = '';
}
function remove(id) {
  courses.value = courses.value.filter(course => course.id !== id);
}
</script>

<template>
  <form @submit.prevent="add">
    <label>新課程 <input v-model="draft" @keydown.esc="draft = ''"></label>
    <button>新增</button>
  </form>
  <label><input v-model="onlyOpen" type="checkbox"> 只看未完成</label>

  <p v-if="courses.length === 0">還沒有課程</p>
  <p v-else-if="visible.length === 0">全部完成了</p>
  <ul v-else>
    <li v-for="(course, index) in visible" :key="course.id">
      {{ index + 1 }}. {{ course.title }}
      <label><input v-model="course.done" type="checkbox"> 完成{{ course.title }}</label>
      <button type="button" :aria-label="´刪除§{course.title}´" @click="remove(course.id)">刪除</button>
    </li>
  </ul>
</template>`,
    out: '新課程 新增\n只看未完成\n1. Vue 完成Vue 刪除\n2. Nuxt 完成Nuxt 刪除\n▶ 勾選「完成Vue」\n新課程 新增\n只看未完成\n1. Vue 完成Vue 刪除\n2. Nuxt 完成Nuxt 刪除\n▶ 在「新課程」輸入「Pinia」\n新課程 新增\n只看未完成\n1. Vue 完成Vue 刪除\n2. Nuxt 完成Nuxt 刪除\n▶ 按「新增」\n新課程 新增\n只看未完成\n1. Pinia 完成Pinia 刪除\n2. Vue 完成Vue 刪除\n3. Nuxt 完成Nuxt 刪除\n▶ 勾選「只看未完成」\n新課程 新增\n只看未完成\n1. Pinia 完成Pinia 刪除\n2. Nuxt 完成Nuxt 刪除\n▶ 按「刪除Pinia」\n新課程 新增\n只看未完成\n1. Nuxt 完成Nuxt 刪除\n▶ 按「刪除Nuxt」\n新課程 新增\n只看未完成\n全部完成了',
    walk: ['新課程插在最前面，Vue 的勾選仍留在 Vue 上，因為 key 是 id。', 'visible 以 computed 篩選，模板不需要混用 v-if 與 v-for。', '「還沒有課程」與「全部完成了」是不同情況，分別說明。', '每個刪除按鈕都有不同的 aria-label，讀屏使用者知道會刪除哪一項。'],
    traps: [['以 index 當 key，刪除第一項後輸入框內容跑到別的列', '改用資料本身的 id。沒有 id 時，在建立資料時產生。'], ['表單送出後整頁重新載入', '缺少 .prevent。使用 @submit.prevent。']],
    task: ['顯示 courses 清單：以 id 當 key，顯示 title，按鈕點擊時呼叫 remove(course.id)；沒有資料時顯示「沒有課程」。', c`<template>
  <p v-if="courses.length === 0">沒有課程</p>
  <ul v-else>
    <li v-for="course in courses" :key="course.id">
      {{ course.title }}
      <button type="button" @click="remove(course.id)">刪除</button>
    </li>
  </ul>
</template>`, ['v-if="courses.length === 0"', 'v-for="course in courses"', ':key="course.id"', '@click="remove(course.id)"'], 'v-else 必須緊接在 v-if 的元素後面。'],
    quiz: ['經常開關、且要保留內部輸入內容的面板，適合使用哪一個？', ['v-show', 'v-if', 'v-for', 'v-html'], 0, 'v-show 只切換 display，元素與輸入內容都會保留。'],
    test: { cases: ['新增與刪除後，清單內容正確。', '空白名稱不新增，全部刪除後顯示提示。', '在前面插入項目時，未保存的輸入不能跑到其他列。'], code: t`<!-- 檔案：List.vue -->
<script setup>
import { ref } from 'vue';
let nextId = 3;
const items = ref([{ id: 1, title: 'Vue' }, { id: 2, title: 'Nuxt' }]);
const draft = ref('');
function add() {
  if (!draft.value.trim()) return;
  items.value.unshift({ id: nextId++, title: draft.value.trim() });
  draft.value = '';
}
</script>

<template>
  <form @submit.prevent="add"><label>名稱 <input v-model="draft"></label><button>新增</button></form>
  <p v-if="!items.length">沒有課程</p>
  <ul v-else>
    <li v-for="item in items" :key="item.id">
      <label>{{ item.title }}筆記 <input></label>
      <button type="button" @click="items = items.filter(x => x.id !== item.id)">刪除{{ item.title }}</button>
    </li>
  </ul>
</template>
// 檔案：List.test.js
import List from './List.vue';

const press = name => userEvent.click(screen.getByRole('button', { name }));

test('新增課程', async () => {
  render(List);
  await userEvent.type(screen.getByLabelText('名稱'), 'Pinia{Enter}');
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
});

test('空白名稱與空清單', async () => {
  render(List);
  await userEvent.type(screen.getByLabelText('名稱'), '  {Enter}');
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  await press('刪除Vue');
  await press('刪除Nuxt');
  expect(screen.queryByText('沒有課程')).not.toBeNull();
});

test('輸入內容跟著原本的項目', async () => {
  render(List);
  await userEvent.type(screen.getByLabelText('Vue筆記'), '重點');
  await userEvent.type(screen.getByLabelText('名稱'), 'Pinia{Enter}');
  expect(screen.getByLabelText('Vue筆記').value).toBe('重點');
  expect(screen.getByLabelText('Pinia筆記').value).toBe('');
});`, debug: '清單內容錯位時，先檢查 key 是否使用索引，或資料中有重複 id；開發模式會在 Console 警告重複的 key。\n\n元素沒有出現時，在模板暫時加上 <pre>{{ courses }}</pre>，直接查看目前的資料。', quiz: ['哪個測試最能發現「使用索引當 key」的問題？', ['檢查標題顏色', '檢查清單長度', '重新整理頁面', '在某列輸入後，於前方插入新項目'], 3, '索引會因插入而改變，未受控的輸入內容就會留在錯誤的位置。'] }
  },
  'vue-components': {
    why: '元件把畫面拆成可重複使用的部分。父元件以 props 傳入資料，子元件以 emit 發出事件，資料由上往下、通知由下往上。子元件不能直接修改 props，否則無法判斷是誰改變了資料。\n\ndefineProps 宣告接受哪些資料、型別與是否必填；Vue 3.5 起可以直接解構並給預設值，而且仍會追蹤變化。defineEmits 列出會發出的事件。需要雙向綁定時使用 defineModel，父元件就能寫 v-model。\n\nslot 讓父元件決定一部分內容，像是對話框的主體與按鈕區。具名 slot 可放多個區塊，作用域 slot 還能把子元件的資料交給父元件決定如何顯示。元件的名稱、props、事件與 slot 就是它的公開介面，越少越容易維護。',
    code: c`<!-- 檔案：src/CourseCard.vue -->
<script setup>
const { title, minutes = 30 } = defineProps({
  title: { type: String, required: true },
  minutes: Number
});
const emit = defineEmits(['remove']);
const done = defineModel('done', { type: Boolean, default: false });
</script>

<template>
  <article>
    <h2><slot name="icon">📘</slot> {{ title }}</h2>
    <p>{{ minutes }} 分鐘</p>
    <label><input v-model="done" type="checkbox"> 完成{{ title }}</label>
    <slot :remaining="done ? 0 : minutes" />
    <button type="button" @click="emit('remove')">刪除{{ title }}</button>
  </article>
</template>
<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';
import CourseCard from './CourseCard.vue';

const courses = ref([{ id: 1, title: 'Vue', minutes: 45, done: false }, { id: 2, title: 'Nuxt', done: false }]);
</script>

<template>
  <p>完成 {{ courses.filter(c => c.done).length }} / {{ courses.length }}</p>
  <CourseCard
    v-for="course in courses" :key="course.id"
    v-model:done="course.done" :title="course.title" :minutes="course.minutes"
    @remove="courses = courses.filter(c => c.id !== course.id)"
  >
    <template v-if="course.id === 2" #icon>🚀</template>
    <template #default="{ remaining }"><p>剩餘 {{ remaining }} 分鐘</p></template>
  </CourseCard>
</template>`,
    out: '完成 0 / 2\n📘 Vue\n45 分鐘\n完成Vue\n剩餘 45 分鐘\n刪除Vue\n🚀 Nuxt\n30 分鐘\n完成Nuxt\n剩餘 30 分鐘\n刪除Nuxt\n▶ 勾選「完成Vue」\n完成 1 / 2\n📘 Vue\n45 分鐘\n完成Vue\n剩餘 0 分鐘\n刪除Vue\n🚀 Nuxt\n30 分鐘\n完成Nuxt\n剩餘 30 分鐘\n刪除Nuxt\n▶ 按「刪除Vue」\n完成 0 / 1\n🚀 Nuxt\n30 分鐘\n完成Nuxt\n剩餘 30 分鐘\n刪除Nuxt',
    walk: ['Nuxt 沒有提供 minutes，使用預設值 30。', 'v-model:done 讓子元件的勾選更新父元件的 course.done，上方統計也隨之改變。', '子元件只發出 remove，真正刪除資料的是父元件。', 'remaining 由子元件提供，顯示方式由父元件決定。'],
    traps: [['子元件直接修改 props.title，開發模式出現警告且畫面不同步', '發出事件由父元件修改，或改用 defineModel。'], ['watch(title, …) 監看解構的 props 時出現錯誤', '解構後要寫成函式：watch(() => title, …)。']],
    task: ['完成刪除按鈕元件：接收必填文字 prop label，點擊時發出 remove 事件。', c`<script setup>
defineProps({ label: { type: String, required: true } });
const emit = defineEmits(['remove']);
</script>

<template>
  <button type="button" @click="emit('remove')">{{ label }}</button>
</template>`, ['defineProps(', 'label: { type: String, required: true }', "defineEmits(['remove'])", `@click="emit('remove')"`, '{{ label }}'], 'defineProps 與 defineEmits 不需要匯入。'],
    quiz: ['子元件需要刪除父元件的一筆資料時，應該怎麼做？', ['直接修改收到的陣列', '發出事件，由父元件刪除', '重新整理頁面', '使用全域變數'], 1, '資料由擁有它的元件修改，來源才清楚。'],
    test: { cases: ['傳入的標題應顯示，勾選時發出更新事件。', '沒有提供分鐘數時使用預設值。', '點擊刪除只通知父元件，不會自行消失。'], code: t`<!-- 檔案：CourseCard.vue -->
<script setup>
const { title, minutes = 30 } = defineProps({ title: { type: String, required: true }, minutes: Number });
const emit = defineEmits(['remove']);
const done = defineModel('done', { type: Boolean });
</script>

<template>
  <h2>{{ title }}</h2>
  <p>{{ minutes }} 分鐘</p>
  <label><input v-model="done" type="checkbox"> 完成</label>
  <button type="button" @click="emit('remove')">刪除</button>
</template>
// 檔案：CourseCard.test.js
import CourseCard from './CourseCard.vue';

test('勾選時發出更新', async () => {
  const { emitted } = render(CourseCard, { props: { title: 'Vue', done: false } });
  await userEvent.click(screen.getByLabelText('完成'));
  expect(emitted()['update:done']).toEqual([[true]]);
});

test('預設分鐘數', async () => {
  const { rerender } = render(CourseCard, { props: { title: 'Vue' } });
  expect(screen.queryByText('30 分鐘')).not.toBeNull();
  await rerender({ title: 'Nuxt', minutes: 0 });
  expect(screen.queryByText('0 分鐘')).not.toBeNull();
});

test('刪除只發出事件', async () => {
  const { emitted } = render(CourseCard, { props: { title: 'Vue' } });
  await userEvent.click(screen.getByRole('button', { name: '刪除' }));
  expect(emitted().remove).toHaveLength(1);
  expect(screen.queryByText('Vue')).not.toBeNull();
});`, debug: '事件沒有觸發時，確認父元件的 @ 名稱與 emit 的名稱相同，並已列在 defineEmits。\n\nslot 內容沒有出現時，確認子元件有對應名稱的 <slot>，且 #name 寫在 <template> 上。', quiz: ['為什麼要額外測試 minutes 為 0？', ['0 是常見的合法值，容易被當成沒有提供', '0 會產生例外', '測試必須有兩次渲染', '數字不能當 prop'], 0, '若用 || 給預設值，0 會被錯誤換成 30。'] }
  },
  'vue-composables': {
    why: '元件有自己的生命週期：建立、掛載到畫面、更新、卸載。onMounted 在元素出現後執行，適合使用瀏覽器功能；onUnmounted 用來清理事件監聽、計時器與連線，否則元件離開後它們仍會繼續工作。伺服器渲染時不會執行這兩者。\n\n當兩個元件需要相同邏輯時，可抽成名稱以 use 開頭的函式，稱為 Composable。它可以使用 ref、computed、watch 與生命週期，最後回傳需要的狀態與操作。每次呼叫都會建立獨立的狀態。\n\nComposable 必須在 <script setup> 中同步呼叫，不能放進點擊事件或 await 之後，否則無法知道屬於哪個元件，清理工作也不會執行。Nuxt 會自動匯入 app/composables 最外層檔案匯出的函式。',
    code: c`// 檔案：src/useInterval.js
import { onMounted, onUnmounted, readonly, ref } from 'vue';

export function useSeconds() {
  const seconds = ref(0);
  let timer;
  onMounted(() => { timer = setInterval(() => { seconds.value += 1; }, 1000); });
  onUnmounted(() => clearInterval(timer));
  return { seconds: readonly(seconds) };
}
// 檔案：src/useWindowEvent.js
import { onMounted, onUnmounted } from 'vue';

export function useWindowEvent(name, handler) {
  onMounted(() => window.addEventListener(name, handler));
  onUnmounted(() => window.removeEventListener(name, handler));
}
<!-- 檔案：src/Timer.vue -->
<script setup>
import { useSeconds } from './useInterval.js';
import { useWindowEvent } from './useWindowEvent.js';

const emit = defineEmits(['key']);
const { seconds } = useSeconds();
useWindowEvent('keydown', event => emit('key', event.key));
</script>

<template><p>已進行 {{ seconds }} 秒</p></template>
<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';
import Timer from './Timer.vue';

const open = ref(true);
const keys = ref([]);
</script>

<template>
  <button type="button" @click="open = !open">{{ open ? '關閉' : '開啟' }}</button>
  <Timer v-if="open" @key="keys.push($event)" />
  <p>按鍵：{{ keys.join('') || '無' }}</p>
</template>`,
    out: '關閉\n已進行 0 秒\n按鍵：無\n▶ 按鍵 a\n關閉\n已進行 0 秒\n按鍵：a\n▶ 等待 1 秒\n關閉\n已進行 1 秒\n按鍵：a\n▶ 按「關閉」\n開啟\n按鍵：a\n▶ 按鍵 b\n開啟\n按鍵：a\n▶ 按「開啟」\n關閉\n已進行 0 秒\n按鍵：a\n▶ 按鍵 c\n關閉\n已進行 0 秒\n按鍵：ac',
    walk: ['Timer 掛載後才啟動計時與鍵盤監聽。', '關閉後按 b 沒有紀錄，表示監聽已移除。', '重新開啟時秒數從 0 開始，因為狀態屬於新的元件。', '重新開啟後按 c 只記錄一次；若沒有清理，就會重複記錄。'],
    traps: [['在 await 之後呼叫 onMounted，出現「no active component instance」警告', '生命週期與 Composable 要在 setup 開頭同步呼叫。'], ['離開頁面後 Console 仍持續輸出', '計時器或監聽沒有清理。在 onUnmounted 中對應移除。']],
    task: ['完成 useOnline()：以 ref(true) 保存狀態，掛載時讀取 navigator.onLine 並監聽 online 與 offline，卸載時移除監聽，最後回傳 { online }。', c`export function useOnline() {
  const online = ref(true);
  const update = () => { online.value = navigator¤.onLine; };
  onMounted(() => {
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
  });
  onUnmounted(() => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  });
  return { online };
}`, ['const online = ref(true)', 'onMounted(', "addEventListener('offline', update)", 'onUnmounted(', "removeEventListener('offline', update)", 'return { online }'], '移除監聽時必須傳入同一個函式。'],
    quiz: ['為什麼 useOnline 的初始值用 true，而不是直接讀取 navigator？', ['true 比較快', '伺服器渲染時沒有瀏覽器的 navigator 狀態', 'ref 不能存 false', 'Vue 會自動修正'], 1, '先給伺服器與瀏覽器相同的初始值，掛載後再更新。'],
    test: { cases: ['掛載後收到事件並更新狀態。', '兩個元件各有獨立狀態。', '卸載後不能再收到事件。'], code: t`// 檔案：useKeyCount.js
import { onMounted, onUnmounted, ref } from 'vue';

export function useKeyCount(key) {
  const count = ref(0);
  const handler = event => { if (event.key === key) count.value += 1; };
  onMounted(() => window.addEventListener('keydown', handler));
  onUnmounted(() => window.removeEventListener('keydown', handler));
  return { count };
}
// 檔案：useKeyCount.test.js
import { useKeyCount } from './useKeyCount.js';

function setup(key) {
  let result;
  const view = render({ setup() { result = useKeyCount(key); return () => null; } });
  return { count: result.count, unmount: view.unmount };
}
const press = key => window.dispatchEvent(new KeyboardEvent('keydown', { key }));

test('計算指定按鍵', () => {
  const { count } = setup('a');
  press('a');
  press('b');
  expect(count.value).toBe(1);
});

test('各自獨立', () => {
  const [a, b] = [setup('a'), setup('b')];
  press('a');
  expect([a.count.value, b.count.value]).toEqual([1, 0]);
});

test('卸載後停止', () => {
  const { count, unmount } = setup('a');
  unmount();
  press('a');
  expect(count.value).toBe(0);
});`, debug: '事件重複觸發時，多半是沒有移除監聽，或 add 與 remove 傳入不同的函式。每次寫 () => fn() 都會建立新函式。\n\nNuxt 找不到自己的 Composable 時，確認檔案直接位於 app/composables，並使用具名匯出。', quiz: ['為什麼要在一個小元件裡測試 Composable？', ['測試較短', '避免使用 ref', '其中的生命週期需要元件才會執行', '才能使用網路'], 2, '沒有元件時，onMounted 與 onUnmounted 不會執行。'] }
  },
  'provide-inject': {
    why: '資料要經過很多層元件才到達使用處時，中間每一層都得宣告 props，稱為 prop drilling。provide 可由上層提供資料，任何後代都能以 inject 取得，中間的元件不必知道。\n\n適合使用的情況包括主題、表單群組、分頁元件等「同一個範圍共用」的資料。不要用它取代所有 props，因為從元件本身看不出資料從哪裡來，會較難重用與測試。\n\n建議以 Symbol 當鍵，避免名稱衝突；提供唯讀狀態與修改函式，讓所有修改都集中在提供者。把 inject 包成 useTheme() 這種函式，並在沒有提供者時拋出清楚的錯誤，使用者就不必到處檢查 undefined。',
    code: c`<!-- 檔案：src/theme.js -->
import { inject, provide, readonly, ref } from 'vue';

const ThemeKey = Symbol('theme');

export function provideTheme(initial = '淺色') {
  const theme = ref(initial);
  const toggle = () => { theme.value = theme.value === '淺色' ? '深色' : '淺色'; };
  const api = { theme: readonly(theme), toggle };
  provide(ThemeKey, api);
  return api;
}

export function useTheme() {
  const api = inject(ThemeKey, null);
  if (!api) throw new Error('useTheme 必須在 ThemeProvider 內使用');
  return api;
}
<!-- 檔案：src/ThemeProvider.vue -->
<script setup>
import { provideTheme } from './theme.js';
const { initial = '淺色' } = defineProps({ initial: String });
provideTheme(initial);
</script>

<template><section><slot /></section></template>
<!-- 檔案：src/ThemeButton.vue -->
<script setup>
import { useTheme } from './theme.js';
defineProps({ label: String });
const { theme, toggle } = useTheme();
</script>

<template><button type="button" @click="toggle">{{ label }}：{{ theme }}</button></template>
<!-- 檔案：src/Toolbar.vue -->
<script setup>
import ThemeButton from './ThemeButton.vue';
defineProps({ label: String });
</script>

<template><nav><ThemeButton :label="label" /></nav></template>
<!-- 檔案：src/App.vue -->
<script setup>
import { onErrorCaptured, ref } from 'vue';
import ThemeButton from './ThemeButton.vue';
import ThemeProvider from './ThemeProvider.vue';
import Toolbar from './Toolbar.vue';

const outside = ref(false);
const message = ref('');
onErrorCaptured(error => { message.value = error.message; return false; });
</script>

<template>
  <ThemeProvider>
    <Toolbar label="外層" />
    <ThemeProvider initial="深色"><Toolbar label="內層" /></ThemeProvider>
  </ThemeProvider>
  <button type="button" @click="outside = true">放在外面</button>
  <ThemeButton v-if="outside && !message" label="錯誤" />
  <p>{{ message }}</p>
</template>`,
    out: '外層：淺色\n內層：深色\n放在外面\n▶ 按「外層：淺色」\n外層：深色\n內層：深色\n放在外面\n▶ 按「內層：深色」\n外層：深色\n內層：淺色\n放在外面\n▶ 按「放在外面」\n外層：深色\n內層：淺色\n放在外面\nuseTheme 必須在 ThemeProvider 內使用',
    walk: ['Toolbar 沒有轉交主題，ThemeButton 仍能取得。', '巢狀時使用最近的提供者，因此內外兩層互不影響。', 'readonly 防止後代直接修改，只能呼叫 toggle。', '沒有提供者時立即顯示明確原因。'],
    traps: [['provide("theme", theme.value) 後切換主題，後代沒有更新', '只傳出當下的文字。要提供 ref 本身。'], ['在 Nuxt 的模組最外層建立 ref 再 provide，不同使用者互相影響', '在元件 setup 中建立狀態，讓每個請求各自擁有。']],
    task: ['在提供者的 setup 中，以 LocaleKey 提供唯讀的 locale 與修改函式 setLocale。locale 初始為 "zh-TW"。', c`const LocaleKey = Symbol('locale');
const locale = ref('zh-TW');

function setLocale(value) {
  locale.value = value;
}
provide(LocaleKey, { locale: readonly(locale), setLocale });`, ["Symbol('locale')", "ref('zh-TW')", 'provide(LocaleKey,', 'readonly(locale)', 'setLocale'], '傳出 readonly(locale)，後代才會跟著更新，又不能直接修改。'],
    starter: "const LocaleKey = Symbol('locale');\n// TODO：建立狀態與 setLocale，再以 provide 提供\n",
    quiz: ['哪種資料最不適合使用 provide？', ['整個表單共用的錯誤狀態', '分頁元件目前選取的頁籤', '區塊的主題', '按鈕自己的標籤文字'], 3, '直接給一個元件使用的資料，用 props 最清楚。'],
    test: { cases: ['後代能讀取並切換主題。', '巢狀提供者只影響自己的範圍。', '沒有提供者或直接修改狀態時都不能默默成功。'], code: t`// 檔案：theme.js
import { inject, provide, readonly, ref } from 'vue';
const key = Symbol('theme');
export function provideTheme(initial) {
  const theme = ref(initial);
  provide(key, { theme: readonly(theme), toggle: () => { theme.value = theme.value === 'light' ? 'dark' : 'light'; } });
}
export function useTheme() {
  const api = inject(key, null);
  if (!api) throw new Error('缺少 ThemeProvider');
  return api;
}
// 檔案：theme.test.js
import { defineComponent, h } from 'vue';
import { provideTheme, useTheme } from './theme.js';

const Provider = defineComponent({
  props: { initial: { type: String, default: 'light' } },
  setup(props, { slots }) { provideTheme(props.initial); return () => slots.default(); }
});
const child = found => defineComponent({ setup() { found.push(useTheme()); return () => null; } });

test('讀取與切換', () => {
  const found = [];
  render(() => h(Provider, () => h(child(found))));
  found[0].toggle();
  expect(found[0].theme.value).toBe('dark');
});

test('使用最近的提供者', () => {
  const found = [];
  render(() => h(Provider, () => [h(child(found)), h(Provider, { initial: 'dark' }, () => h(child(found)))]));
  expect(found.map(api => api.theme.value)).toEqual(['light', 'dark']);
});

test('錯誤用法', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(() => render(child([]))).toThrow('缺少 ThemeProvider');
  const found = [];
  render(() => h(Provider, () => h(child(found))));
  found[0].theme.value = 'dark';
  expect(found[0].theme.value).toBe('light');
});`, debug: 'inject 得到 undefined 時，確認提供者是使用者的祖先，而不是兄弟元件，並確認兩邊匯入同一個 Symbol。\n\nVue DevTools 選取元件後，可在 provided 區塊查看它提供了哪些內容。', quiz: ['為什麼測試要確認「直接修改不會生效」？', ['確認修改只能經過提供者的函式', '為了讓 Console 顯示警告', '讓測試變慢', '因為 Symbol 不能比較'], 0, 'readonly 是這個介面的重要承諾，應該由測試保護。'] }
  },
  'built-in-components': {
    why: 'Vue 內建幾個處理特殊需求的元件。Teleport 把內容放到頁面其他位置，常見於對話框，避免被父元素的 overflow 或 z-index 遮住；邏輯上仍屬於原元件，props 與事件照常運作。\n\nTransition 在單一元素進入或離開時加上 class，由 CSS 完成動畫；TransitionGroup 用於清單。離開動畫期間元素仍存在，而使用者若設定減少動態效果，應以 prefers-reduced-motion 關閉動畫。\n\nKeepAlive 切換元件時保留狀態，不必重新建立；被保留的元件以 onActivated 與 onDeactivated 得知目前是否顯示，計時器等工作也應在此時暫停。對話框則優先使用瀏覽器原生的 <dialog> 與 showModal()，焦點限制、Esc 關閉與背景遮罩都由瀏覽器處理。',
    code: c`<!-- 檔案：src/NoteTab.vue -->
<script setup>
import { onActivated, onDeactivated, ref } from 'vue';
defineOptions({ name: 'NoteTab' });
const emit = defineEmits(['log']);
const text = ref('');
onActivated(() => emit('log', '顯示'));
onDeactivated(() => emit('log', '隱藏'));
</script>

<template><label>筆記 <input v-model="text"></label><p>內容：{{ text || '空白' }}</p></template>
<!-- 檔案：src/InfoTab.vue -->
<template><p>課程說明</p></template>
<!-- 檔案：src/App.vue -->
<script setup>
import { ref, shallowRef } from 'vue';
import InfoTab from './InfoTab.vue';
import NoteTab from './NoteTab.vue';

const tab = shallowRef(NoteTab);
const log = ref([]);
const open = ref(false);
</script>

<template>
  <button type="button" @click="tab = NoteTab">筆記頁</button>
  <button type="button" @click="tab = InfoTab">說明頁</button>
  <KeepAlive include="NoteTab">
    <component :is="tab" @log="log.push($event)" />
  </KeepAlive>
  <p>{{ log.join('→') }}</p>

  <div style="overflow: hidden; height: 30px">
    <button type="button" @click="open = true">開啟通知</button>
    <Teleport to="body">
      <Transition name="fade">
        <p v-if="open" role="status">已保存 <button type="button" @click="open = false">關閉通知</button></p>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
.fade-enter-active, .fade-leave-active { transition: opacity .2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .fade-enter-active, .fade-leave-active { transition: none; }
}
</style>`,
    out: '筆記頁 說明頁\n筆記\n內容：空白\n顯示\n開啟通知\n▶ 在「筆記」輸入「重點」\n筆記頁 說明頁\n筆記\n內容：重點\n顯示\n開啟通知\n▶ 按「說明頁」\n筆記頁 說明頁\n課程說明\n顯示→隱藏\n開啟通知\n▶ 按「筆記頁」\n筆記頁 說明頁\n筆記\n內容：重點\n顯示→隱藏→顯示\n開啟通知\n▶ 按「開啟通知」\n筆記頁 說明頁\n筆記\n內容：重點\n顯示→隱藏→顯示\n開啟通知\n已保存 關閉通知\n▶ 按「關閉通知」\n筆記頁 說明頁\n筆記\n內容：重點\n顯示→隱藏→顯示\n開啟通知',
    walk: ['切換分頁再回來，輸入的「重點」仍在。', 'include 以元件名稱限制只保留 NoteTab。', '通知雖寫在高度 30px 且隱藏溢出的區塊內，仍能完整顯示在 body 最後。', 'shallowRef 只追蹤替換，避免把元件物件變成深層響應式。'],
    traps: [['Transition 沒有動畫', '內部必須是單一元素，且由 v-if、v-show 或 key 改變；class 名稱也要與 name 相同。'], ['KeepAlive 保留所有頁面，記憶體持續增加', '以 include 與 max 限制，並在 onDeactivated 停止計時器。']],
    task: ['當 open 為 true 時，以 Teleport 將 role="dialog"、aria-label="確認刪除" 的區塊放到 body，內容含一個點擊後把 open 設為 false 的取消按鈕。', c`<template>
  <Teleport to="body">
    <div v-if="open" role="dialog" aria-label="確認刪除">
      <button type="button" @click="open = false">取消</button>
    </div>
  </Teleport>
</template>`, ['<Teleport to="body">', 'v-if="open"', 'role="dialog"', 'aria-label="確認刪除"', '@click="open = false"'], 'Teleport 放在外層，v-if 寫在內部元素。'],
    quiz: ['使用者填到一半切換分頁，回來仍要保留內容，應使用什麼？', ['Teleport', 'v-html', 'Transition', 'KeepAlive'], 3, 'KeepAlive 保留元件實例與其中的狀態。'],
    test: { cases: ['切換後回來，輸入內容應保留。', '對話框應出現在 body 底下，而非原本的容器。', '元件卸載時，傳送出去的內容也要移除。'], code: t`// 檔案：panels.js
import { defineComponent, h, KeepAlive, ref, Teleport } from 'vue';

export const Note = defineComponent({ name: 'Note', setup: () => () => h('input', { 'aria-label': '筆記' }) });
export const Info = defineComponent({ name: 'Info', setup: () => () => h('p', '說明') });
export const Tabs = defineComponent(() => {
  const tab = ref('note');
  return () => [
    h('button', { onClick: () => { tab.value = tab.value === 'note' ? 'info' : 'note'; } }, '切換'),
    h(KeepAlive, () => h(tab.value === 'note' ? Note : Info))
  ];
});
export const Dialog = defineComponent({ setup: () => () => h(Teleport, { to: 'body' }, h('div', { role: 'dialog' }, '確認')) });
// 檔案：panels.test.js
import { Dialog, Tabs } from './panels.js';

test('保留輸入內容', async () => {
  render(Tabs);
  await userEvent.type(screen.getByLabelText('筆記'), '重點');
  const button = screen.getByRole('button', { name: '切換' });
  await userEvent.click(button);
  expect(screen.queryByLabelText('筆記')).toBeNull();
  await userEvent.click(button);
  expect(screen.getByLabelText('筆記').value).toBe('重點');
});

test('對話框位於 body', () => {
  const { container } = render(Dialog);
  expect(container.querySelector('[role=dialog]')).toBeNull();
  expect(screen.getByRole('dialog').parentElement).toBe(document.body);
});

test('卸載時移除', () => {
  const { unmount } = render(Dialog);
  unmount();
  expect(screen.queryByRole('dialog')).toBeNull();
});`, debug: 'Teleport 目標不存在時會出現警告。目標若在同一個元件樹中較晚出現，可加上 defer。\n\nKeepAlive 沒有保留狀態時，檢查 include 的名稱是否與元件名稱完全相同，或外層是否有會改變的 key。', quiz: ['container.querySelector 找不到對話框，為什麼不是錯誤？', ['對話框尚未建立', '內容由 Teleport 移到 body，不在容器中', '測試環境沒有 CSS', 'dialog 不能搜尋'], 1, '這正是要驗證的行為：DOM 位置改變，邏輯仍屬於原元件。'] }
  },
  'directives-plugins': {
    why: '自訂 directive 封裝直接操作 DOM 的小功能，例如自動聚焦或點擊外部關閉。在 <script setup> 中，以 v 開頭的變數就能當指令使用，像是 vFocus 對應 v-focus。mounted 在元素出現後執行，updated 在更新後執行，unmounted 負責清理。只要能用元件或 Composable 完成，就優先使用它們，因為 directive 較難組合。\n\nPlugin 在應用程式啟動時安裝全域功能，格式是含有 install(app, options) 的物件或函式。它可以用 app.provide 提供服務、註冊全域元件或指令。像 Pinia、Vue Router 都是以這種方式安裝。\n\n全域功能越多，越難看出元件依賴什麼，因此 Plugin 應只提供真正全站共用的服務。在 Nuxt 中不必自己呼叫 app.use，而是在 app/plugins 建立檔案，後面會說明。',
    code: c`// 檔案：src/toast.js
import { inject, readonly, ref } from 'vue';

const ToastKey = Symbol('toast');

export const toastPlugin = {
  install(app, { duration = 3000 } = {}) {
    const messages = ref([]);
    let nextId = 1;
    function show(text) {
      const id = nextId++;
      messages.value.push({ id, text });
      setTimeout(() => { messages.value = messages.value.filter(m => m.id !== id); }, duration);
    }
    app.provide(ToastKey, { messages: readonly(messages), show });
  }
};

export function useToast() {
  const toast = inject(ToastKey, null);
  if (!toast) throw new Error('尚未安裝 toastPlugin');
  return toast;
}
// 檔案：src/clickOutside.js
export const vClickOutside = {
  mounted(el, { value }) {
    el._outside = event => { if (!el.contains(event.target)) value(event); };
    document.addEventListener('click', el._outside);
  },
  unmounted(el) { document.removeEventListener('click', el._outside); }
};
<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';
import { vClickOutside } from './clickOutside.js';
import { useToast } from './toast.js';

const { messages, show } = useToast();
const open = ref(false);
const editing = ref(false);
const vFocus = { mounted: el => el.focus() };
</script>

<template>
  <div v-click-outside="() => { open = false; }">
    <button type="button" @click="open = !open">選單</button>
    <button v-if="open" type="button" @click="show('已保存')">保存</button>
  </div>
  <button type="button" @click="editing = true">編輯</button>
  <input v-if="editing" v-focus aria-label="名稱" @focus="show('輸入框已聚焦')">
  <p v-for="message in messages" :key="message.id" role="status">{{ message.text }}</p>
</template>
// 檔案：src/main.js
import { createApp } from 'vue';
import App from './App.vue';
import { toastPlugin } from './toast.js';

createApp(App).use(toastPlugin, { duration: 800 }).mount('#app');`,
    out: '選單\n編輯\n▶ 按「選單」\n選單 保存\n編輯\n▶ 按「保存」\n選單 保存\n編輯\n已保存\n▶ 等待 1 秒\n選單 保存\n編輯\n▶ 按「編輯」\n選單\n編輯\n輸入框已聚焦',
    walk: ['app.use 的第二個參數會傳入 install，此處改為 0.8 秒後消失。', '點擊選單內的「保存」不會關閉選單，點擊外部的「編輯」才會。', 'v-focus 讓新出現的輸入框直接取得焦點。', '指令在 unmounted 移除 document 的監聽，避免累積。'],
    traps: [['自訂指令在伺服器渲染時出現警告或沒有屬性', '伺服器沒有 DOM，不會執行 mounted。需要輸出屬性時，實作 getSSRProps。'], ['app.use 寫在 mount 之後，元件取得不到服務', '先安裝所有 Plugin，最後才呼叫 mount。']],
    task: ['建立 vFocus 指令：元素掛載後取得焦點；並在模板的 input 使用它，加上 aria-label="姓名"。', c`<script setup>
const vFocus = {
  mounted: el => el.focus()
};
</script>

<template>
  <input v-focus aria-label="姓名">
</template>`, ['const vFocus =', 'mounted:', 'el.focus()', '<input v-focus', 'aria-label="姓名"'], '變數 vFocus 在模板中寫成 v-focus。'],
    quiz: ['哪一項工作最適合寫成自訂 directive？', ['取得課程資料', '計算總分', '讓元素出現時自動聚焦', '管理登入狀態'], 2, '指令適合小範圍、直接操作 DOM 的行為。'],
    test: { cases: ['安裝後可顯示訊息，時間到就移除。', '同時顯示多則訊息時，各自計時。', '沒有安裝時要有明確錯誤。'], code: t`// 檔案：toast.js
import { inject, ref } from 'vue';
const key = Symbol('toast');
export const toastPlugin = {
  install(app, { duration = 3000 } = {}) {
    const messages = ref([]);
    let id = 0;
    app.provide(key, {
      messages,
      show(text) {
        const mine = ++id;
        messages.value.push({ id: mine, text });
        setTimeout(() => { messages.value = messages.value.filter(m => m.id !== mine); }, duration);
      }
    });
  }
};
export function useToast() {
  const toast = inject(key, null);
  if (!toast) throw new Error('尚未安裝');
  return toast;
}
// 檔案：toast.test.js
import { toastPlugin, useToast } from './toast.js';

function setup(plugins) {
  let toast;
  render({ setup() { toast = useToast(); return () => null; } }, { global: { plugins } });
  return toast;
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('時間到後移除', () => {
  const toast = setup([[toastPlugin, { duration: 500 }]]);
  toast.show('已保存');
  expect(toast.messages.value).toHaveLength(1);
  vi.advanceTimersByTime(500);
  expect(toast.messages.value).toHaveLength(0);
});

test('各自計時', () => {
  const toast = setup([[toastPlugin, { duration: 500 }]]);
  toast.show('一');
  vi.advanceTimersByTime(300);
  toast.show('二');
  vi.advanceTimersByTime(200);
  expect(toast.messages.value.map(m => m.text)).toEqual(['二']);
});

test('尚未安裝', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(() => setup([])).toThrow('尚未安裝');
});`, debug: '出現「Failed to resolve directive」時，確認變數名稱以小寫 v 開頭並採駝峰式，例如 vClickOutside。\n\nPlugin 的設定沒有生效時，在 install 開頭印出 options；Nuxt 專案則檢查 app/plugins 檔案是否有預設匯出。', quiz: ['為什麼每個測試都重新安裝 Plugin？', ['Vitest 不能重複使用變數', '讓每個測試有獨立狀態，順序改變也不受影響', '這樣較快', '為了測試網路'], 1, '共用同一份狀態會讓測試互相影響。'] }
  },
  'advanced-composables': {
    why: '設計良好的 Composable 有清楚的輸入與輸出。輸入若可能是普通值、ref 或函式，以 toValue 統一取出，使用者就不必自行轉換；要在輸入改變時重新執行，則以 watch(() => toValue(source)) 追蹤。\n\n回傳普通物件並包含多個 ref，讓使用者能安心解構。對外狀態以 readonly 保護，只允許經由函式修改。計時器、監聽與請求則以 onScopeDispose 清理；它不只在元件卸載時執行，也適用於 effectScope，因此較容易測試。\n\n狀態寫在函式內，每次呼叫各自獨立；寫在函式外就由所有使用者共用。後者在 Nuxt 伺服器上會讓不同訪客看到彼此的資料，跨元件共用時請改用 useState 或 Pinia。VueUse 套件已提供許多經過測試的 Composable，動手寫之前可先查詢。',
    code: c`// 檔案：src/useAsyncSearch.js
import { onScopeDispose, readonly, ref, toValue, watch } from 'vue';

export function useAsyncSearch(source, search, { delay = 200 } = {}) {
  const results = ref([]);
  const status = ref('idle');
  const error = ref(null);
  let timer;
  let controller;

  function cancel() {
    clearTimeout(timer);
    controller?.abort();
  }

  async function run(word) {
    const current = controller = new AbortController();
    status.value = 'loading';
    error.value = null;
    try {
      const found = await search(word, current.signal);
      if (current.signal.aborted) return;               // 已有新的搜尋
      results.value = found;
      status.value = 'success';
    } catch (reason) {
      if (current.signal.aborted) return;
      error.value = reason;
      status.value = 'error';
    }
  }

  watch(() => toValue(source).trim(), word => {
    cancel();
    if (!word) { results.value = []; status.value = 'idle'; return; }
    timer = setTimeout(run, delay, word);
  }, { immediate: true });

  onScopeDispose(cancel);
  return { results: readonly(results), status: readonly(status), error: readonly(error), retry: () => run(toValue(source).trim()) };
}
<!-- 檔案：src/App.vue -->
<script setup>
import { ref } from 'vue';
import { useAsyncSearch } from './useAsyncSearch.js';

const data = ['Vue', 'Vue Router', 'Nuxt', 'Pinia'];
let broken = true;
async function search(word) {
  await new Promise(resolve => setTimeout(resolve, word.length === 1 ? 500 : 50));
  if (word === '故障' && broken) { broken = false; throw new Error('連線失敗'); }
  return data.filter(title => title.toLowerCase().includes(word.toLowerCase()));
}

const keyword = ref('');
const { results, status, error, retry } = useAsyncSearch(keyword, search, { delay: 100 });
</script>

<template>
  <label>搜尋 <input v-model="keyword"></label>
  <p>狀態：{{ status }}</p>
  <p v-if="error">{{ error.message }} <button type="button" @click="retry">重試</button></p>
  <ul v-else><li v-for="title in results" :key="title">{{ title }}</li></ul>
</template>`,
    out: '搜尋\n狀態：idle\n▶ 在「搜尋」輸入「n」\n搜尋\n狀態：loading\n▶ 在「搜尋」輸入「vue」\n搜尋\n狀態：success\nVue\nVue Router\n▶ 等待 1 秒\n搜尋\n狀態：success\nVue\nVue Router\n▶ 在「搜尋」輸入「故障」\n搜尋\n狀態：error\n連線失敗 重試\n▶ 按「重試」\n搜尋\n狀態：success\n▶ 在「搜尋」輸入「」\n搜尋\n狀態：idle',
    walk: ['快速輸入時先等待 100 毫秒，減少請求次數。', '較慢的「n」回來時已被取消，不會覆蓋 vue 的結果。', '同一套函式處理載入、成功、失敗與重試，元件只負責顯示。', 'source 可傳入 ref、普通文字或 () => route.query.q。'],
    traps: [['傳入 props.id，之後改變時沒有重新載入', '傳入的只是當下的值。改傳 () => props.id。'], ['Composable 回傳 reactive 物件，解構後畫面不更新', '回傳包含 ref 的普通物件。']],
    task: ['完成 useToggle(initial = false)：保存狀態並回傳 { value: 唯讀狀態, toggle }，呼叫 toggle 會反轉。', c`export function useToggle(initial = false) {
  const value = ref(initial);
  const toggle = () => { value.value = !value.value; };
  return { value: readonly(value), toggle };
}`, ['function useToggle(initial = false)', 'ref(initial)', 'value.value = !value.value', 'readonly(value)', 'toggle'], '內部保留可修改的 ref，只對外提供 readonly 版本。'],
    quiz: ['toValue(source) 能處理哪些輸入？', ['只有 ref', '普通值、ref 與函式', '只有字串', '只有 Promise'], 1, '它會取出 ref 的值或呼叫函式，普通值則直接回傳。'],
    test: { cases: ['延遲後只送出最後一次搜尋。', '輸入可以是普通值，空白則不搜尋。', '範圍結束後不能再送出請求。'], code: t`// 檔案：useDebounced.js
import { onScopeDispose, readonly, ref, toValue, watch } from 'vue';

export function useDebounced(source, delay = 200) {
  const value = ref(toValue(source));
  let timer;
  watch(() => toValue(source), next => {
    clearTimeout(timer);
    timer = setTimeout(() => { value.value = next; }, delay);
  });
  onScopeDispose(() => clearTimeout(timer));
  return readonly(value);
}
// 檔案：useDebounced.test.js
import { effectScope, nextTick, ref } from 'vue';
import { useDebounced } from './useDebounced.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('只採用最後一次', async () => {
  const source = ref('');
  const scope = effectScope();
  const value = scope.run(() => useDebounced(source));
  for (const word of ['v', 'vu', 'vue']) { source.value = word; await nextTick(); vi.advanceTimersByTime(100); }
  expect(value.value).toBe('');
  vi.advanceTimersByTime(200);
  expect(value.value).toBe('vue');
  scope.stop();
});

test('接受普通值與函式', () => {
  const scope = effectScope();
  expect(scope.run(() => useDebounced('固定')).value).toBe('固定');
  expect(scope.run(() => useDebounced(() => '函式')).value).toBe('函式');
  scope.stop();
});

test('範圍結束後停止', async () => {
  const source = ref('舊');
  const scope = effectScope();
  const value = scope.run(() => useDebounced(source));
  source.value = '新';
  await nextTick();
  scope.stop();
  vi.runAllTimers();
  expect(value.value).toBe('舊');
});`, debug: 'Composable 沒有反應時，先確認傳入的是 ref 或函式，再確認 watch 的來源中有呼叫 toValue。\n\n同一份狀態意外被共用時，檢查 ref 是否宣告在函式外層。', quiz: ['使用 onScopeDispose 而不是 onUnmounted 的好處是什麼？', ['在元件外的 effectScope 也能清理，較容易測試', '會更早執行', '不需要撰寫清理程式', '只在伺服器執行'], 0, '元件本身也是一個範圍，因此兩種情況都適用。'] }
  },
  'vue-performance': {
    why: 'Vue 預設已相當有效率，最佳化前要先量測。開啟 Vue DevTools 或瀏覽器的 Performance，找出哪個元件更新太頻繁，或哪段計算太久，再針對它處理。\n\n常見原因有三種。第一，傳入經常改變的 props：若每一列都收到 activeId，切換時整份清單都會更新；改傳 :active="item.id === activeId"，就只有兩列改變。第二，大型資料使用深層響應式：不會逐一修改的資料可用 shallowRef，更新時整份替換。第三，一次建立太多元素：上千列的清單應分頁或使用虛擬捲動。\n\n大型元件可用 defineAsyncComponent 延後下載，Nuxt 則在元件名稱前加上 Lazy。v-memo 與 v-once 可略過更新，但條件寫錯會顯示舊資料，只在量測後確認有需要時使用。',
    code: c`<!-- 檔案：src/CourseRow.vue -->
<script setup>
import { onUpdated } from 'vue';
defineProps({ title: String, active: Boolean });
const emit = defineEmits(['updated', 'pick']);
onUpdated(() => emit('updated'));
</script>

<template><li><button type="button" @click="emit('pick')">{{ title }}{{ active ? ' ✓' : '' }}</button></li></template>
<!-- 檔案：src/HeavyChart.vue -->
<template><p>圖表已載入</p></template>
<!-- 檔案：src/App.vue -->
<script setup>
import { computed, defineAsyncComponent, ref, shallowRef } from 'vue';
import CourseRow from './CourseRow.vue';

const HeavyChart = defineAsyncComponent(() => import('./HeavyChart.vue'));   // 需要時才下載
const courses = shallowRef(Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, title: ´課程 §{i + 1}´ })));
const page = ref(0);
const activeId = ref(1);
const showChart = ref(false);
const updates = { rows: 0 };                       // 不放進 ref，計數本身不會造成更新
const report = ref('');

const visible = computed(() => courses.value.slice(page.value * 3, page.value * 3 + 3));

function renameFirst() {
  courses.value = courses.value.with(0, { ...courses.value[0], title: '新名稱' });   // 整份替換
}
</script>

<template>
  <ul>
    <CourseRow
      v-for="course in visible" :key="course.id" :title="course.title" :active="course.id === activeId"
      @pick="activeId = course.id" @updated="updates.rows += 1"
    />
  </ul>
  <button type="button" @click="page += 1">下一頁</button>
  <button type="button" @click="renameFirst">修改第一筆</button>
  <button type="button" @click="showChart = true">顯示圖表</button>
  <button type="button" @click="report = ´更新 §{updates.rows} 列´; updates.rows = 0">查看更新</button>
  <HeavyChart v-if="showChart" />
  <p>{{ report }}</p>
</template>`,
    out: '課程 1 ✓\n課程 2\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n▶ 按「課程 2」\n課程 1\n課程 2 ✓\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n▶ 按「查看更新」\n課程 1\n課程 2 ✓\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n更新 2 列\n▶ 按「修改第一筆」\n新名稱\n課程 2 ✓\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n更新 2 列\n▶ 按「查看更新」\n新名稱\n課程 2 ✓\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n更新 1 列\n▶ 按「顯示圖表」\n新名稱\n課程 2 ✓\n課程 3\n下一頁 修改第一筆 顯示圖表 查看更新\n圖表已載入\n更新 1 列',
    walk: ['切換選取時，只有前一列與新一列更新，共 2 列。', '資料有 5000 筆，但每頁只建立 3 列。', 'shallowRef 以新陣列替換後，仍只更新改變的那一列。', '圖表元件的程式在按下按鈕後才下載。'],
    traps: [['修改 shallowRef 內部欄位後畫面不變', '只追蹤 .value 的替換。建立新陣列或物件後再指定。'], ['還沒量測就到處加上 v-memo，結果顯示舊資料', '移除 v-memo，先找出真正緩慢的元件。']],
    task: ['以 computed 建立 completed：計算 courses 中 done 為 true 的數量，避免在模板中重複篩選。', c`const completed = computed(() => courses.value.filter(course => course.done).length);`, ['const completed = computed(', 'courses.value.filter(', 'course.done', '.length'], '依賴沒有改變時，computed 會直接使用上次結果。'],
    quiz: ['一份清單切換選取時，每一列都重新渲染，應先檢查什麼？', ['字型大小', '網址長度', '圖示顏色', '是否把整個 activeId 傳給每一列'], 3, '改傳布林值後，只有結果改變的列會更新。'],
    test: { cases: ['選取改變時，只更新受影響的列。', '指定相同的值不應造成更新。', 'shallowRef 的內部修改不會觸發，必須整份替換。'], code: t`// 檔案：rows.js
import { defineComponent, h, onUpdated } from 'vue';

export const createRow = seen => defineComponent({
  props: { id: Number, active: Boolean },
  setup(props) {
    onUpdated(() => seen.push(props.id));
    return () => h('li', ´§{props.id}§{props.active ? '✓' : ''}´);
  }
});
// 檔案：rows.test.js
import { computed, h, nextTick, ref, shallowRef } from 'vue';
import { createRow } from './rows.js';

test('只更新兩列', async () => {
  const seen = [];
  const Row = createRow(seen);
  const active = ref(1);
  render(() => [1, 2, 3].map(id => h(Row, { key: id, id, active: id === active.value })));
  active.value = 2;
  await nextTick();
  expect(seen.toSorted()).toEqual([1, 2]);
});

test('相同的值不更新', async () => {
  const seen = [];
  const Row = createRow(seen);
  const active = ref(1);
  render(() => h(Row, { id: 1, active: active.value === 1 }));
  active.value = 1;
  await nextTick();
  expect(seen).toEqual([]);
});

test('shallowRef 需要整份替換', () => {
  const items = shallowRef([{ done: false }]);
  const count = computed(() => items.value.filter(x => x.done).length);
  expect(count.value).toBe(0);
  items.value[0].done = true;
  expect(count.value).toBe(0);
  items.value = [...items.value];
  expect(count.value).toBe(1);
});`, debug: '在元件加入 onRenderTriggered(event => console.log(event.key))，開發模式會指出是哪個狀態造成重新渲染，查完後記得移除。\n\n量測時使用正式建置的版本；開發模式包含額外檢查，數字不能代表實際速度。', quiz: ['最佳化的第一步是什麼？', ['改用 shallowRef', '量測並找出真正的瓶頸', '全部加上 v-memo', '更換框架'], 1, '沒有量測就無法知道改動是否有效。'] }
  }
};
