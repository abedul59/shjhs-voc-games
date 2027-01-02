<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import LanguageExercises from '~/components/language/LanguageExercises.vue';
import { isLessonDue, scheduleLesson } from '~/lib/language/review';

const props = defineProps({ course: { type: Object, required: true }, progressApi: { type: Object, required: true } });
const route = useRoute();
const lesson = computed(() => props.course.lessons.find(item => item.id === route.params.id));
const index = computed(() => props.course.lessons.findIndex(item => item.id === lesson.value?.id));
const previous = computed(() => props.course.lessons[index.value - 1]);
const next = computed(() => props.course.lessons[index.value + 1]);
const stage = computed(() => props.course.stages.find(item => item.id === lesson.value?.stage));
const langCode = computed(() => props.course.speech.lang);

const progress = ref(props.course.createDefault());
const entry = computed(() => progress.value.lessons[lesson.value?.id]);
const notes = ref(''); const answer = ref(''); const status = ref('learning'); const minutes = ref(0);
const loaded = ref(false); const dirty = ref(false); const savedAt = ref('');
const showModel = ref(false); const hideDialogue = ref(false); const showReading = ref(false); const menuOpen = ref(false); const search = ref('');
const { isSaving, syncError, loadProgress: loadCloudProgress, saveProgress: saveCloudProgress } = props.progressApi;
const { error: speechError, slow, playing, voiceName, synthetic, canSwitch, speak, playAll, toggleVoice } = useLanguageSpeech(props.course);

const groups = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  return props.course.stages.map(item => ({
    ...item, lessons: props.course.lessons.filter(entry => entry.stage === item.id && (!keyword || `${entry.order} ${entry.title} ${entry.subtitle}`.toLowerCase().includes(keyword)))
  })).filter(item => item.lessons.length);
});

let loadedId = '';
let timer;
async function load() {
  loaded.value = false;
  progress.value = await loadCloudProgress();
  const current = progress.value.lessons[lesson.value?.id] || {};
  notes.value = current.notes || ''; answer.value = current.answer || ''; status.value = current.status || 'learning'; minutes.value = Number(current.minutes || 0);
  loadedId = lesson.value?.id || '';
  await nextTick();
  dirty.value = false; loaded.value = true;
}
/** 寫入已載入的那一課；換課時 route 已經改變，所以不能用目前網址的課程。 */
async function save() {
  window.clearTimeout(timer);
  if (!loadedId) return;
  dirty.value = false;
  progress.value.lessons[loadedId] = { ...progress.value.lessons[loadedId], notes: notes.value, answer: answer.value, status: status.value, minutes: Math.max(0, Number(minutes.value) || 0), updatedAt: new Date().toISOString() };
  progress.value.lastLesson = loadedId;
  try {
    await saveCloudProgress(progress.value);
    savedAt.value = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
  } catch { dirty.value = true; /* composable 顯示錯誤 */ }
}
function flush() { if (dirty.value) save(); }
function setStatus(value) {
  progress.value.lessons[loadedId] = scheduleLesson(progress.value.lessons[loadedId], value);
  status.value = value;
  save();
}
function saveExercises(result) {
  progress.value.lessons[loadedId] = { ...progress.value.lessons[loadedId], exercise: { ...result, at: new Date().toISOString() } };
  save();
}
watch([notes, answer, minutes], () => {
  if (!loaded.value) return;
  dirty.value = true;
  window.clearTimeout(timer);
  timer = window.setTimeout(save, 1500);
});
const reviewDate = computed(() => entry.value?.reviewAt && status.value === 'completed' ? new Date(entry.value.reviewAt).toLocaleDateString('zh-TW') : '');
const due = computed(() => loaded.value && isLessonDue(entry.value));
const saveLabel = computed(() => isSaving.value ? '同步中…' : dirty.value ? '尚未保存' : savedAt.value ? `✓ ${savedAt.value} 已自動保存` : '輸入後會自動保存');

const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
watch(() => route.params.id, async () => {
  flush(); menuOpen.value = false; showModel.value = false; showReading.value = false; hideDialogue.value = false; savedAt.value = '';
  await load(); window.scrollTo({ top: 0 });
});
onMounted(async () => {
  if (!lesson.value) return navigateTo(props.course.base);
  document.addEventListener('visibilitychange', onHidden);
  await load();
});
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onHidden); window.clearTimeout(timer); flush(); });
</script>

<template>
  <main v-if="lesson" class="language-page" :style="{ '--course-font': course.font, '--accent': stage?.color || course.accent, '--button': course.button || course.accent, '--label': course.button || course.accent }">
    <aside :class="{ open: menuOpen }">
      <div class="side-top"><NuxtLink :to="course.base" class="brand"><b>{{ course.logo }}</b><span>{{ course.name }}<small>私人學習專區</small></span></NuxtLink><button type="button" class="menu" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">{{ menuOpen ? '收起' : '課程目錄' }}</button></div>
      <div class="side-body">
        <NuxtLink :to="`${course.base}/games`" class="games-link">🎮 單字遊戲與錯題本</NuxtLink>
        <input v-model="search" type="search" placeholder="搜尋課名或課號" aria-label="搜尋課程">
        <nav aria-label="課程目錄">
          <details v-for="group in groups" :key="group.id" :open="Boolean(search.trim()) || group.id === lesson.stage"><summary>{{ group.icon }} {{ group.title }}</summary>
            <NuxtLink v-for="item in group.lessons" :key="item.id" :to="`${course.base}/lesson/${item.id}`" :class="{ active: item.id === lesson.id, done: progress.lessons[item.id]?.status === 'completed' }"><span>{{ progress.lessons[item.id]?.status === 'completed' ? '✓' : item.order }}</span>{{ item.title }}</NuxtLink>
          </details>
          <p v-if="!groups.length">找不到符合的課程。</p>
        </nav>
        <NuxtLink to="/admin/law-exam" class="back">← 回司律專區</NuxtLink>
      </div>
    </aside>

    <div class="content">
      <header><p>{{ stage?.icon }} {{ lesson.level }} · 第 {{ lesson.order }} 課 · 約 {{ lesson.duration }} 分鐘</p><h1>{{ lesson.title }}</h1><span>{{ lesson.subtitle }}</span></header>
      <div class="voice-bar"><label><input v-model="slow" type="checkbox"> 🐢 慢速朗讀</label><span>目前聲音：{{ voiceName }}</span><button v-if="canSwitch" type="button" @click="toggleVoice">{{ synthetic ? '改用裝置語音' : '改用合成語音' }}</button></div>
      <p v-if="speechError" class="notice" role="alert">⚠️ {{ speechError }}</p>
      <p v-if="due" class="notice">🔁 這一課到了複習時間。看完後按最下方的「完成這次複習」，系統會安排下一次。</p>

      <section class="panel"><h2>本課目標</h2><ul><li v-for="item in lesson.objectives" :key="item">{{ item }}</li></ul></section>

      <article v-for="section in lesson.sections" :key="section.title" class="panel prose"><h2>{{ section.title }}</h2><p class="target" :class="{ foreign: section.speech }">{{ section.body }}</p><p>{{ section.note }}</p><button v-if="section.speech" type="button" @click="speak(section.speech)">🔊 朗讀示範</button></article>

      <article v-for="block in lesson.grammar" :key="block.title" class="panel prose"><h2>{{ block.title }}</h2>
        <div v-if="block.type === 'table'" class="table"><table><thead><tr><th v-for="cell in block.head" :key="cell" scope="col">{{ cell }}</th></tr></thead><tbody><tr v-for="(row, rowIndex) in block.rows" :key="rowIndex"><td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td></tr></tbody></table></div>
        <template v-else><template v-for="(line, lineIndex) in block.lines" :key="lineIndex"><p v-if="line.body">{{ line.body }}</p><button v-else type="button" class="example" @click="speak(line.text)"><b :lang="langCode">{{ line.text }}</b><span>{{ line.zh }}</span><i aria-hidden="true">🔊</i></button></template></template>
      </article>

      <section v-if="lesson.traps?.length" class="panel"><h2>臺灣學習者常見錯誤</h2><div v-for="trap in lesson.traps" :key="trap.wrong" class="trap"><p><del>{{ trap.wrong }}</del> → <strong>{{ trap.right }}</strong></p><p>{{ trap.why }}</p></div></section>

      <section class="panel"><div class="row"><h2>本課詞彙（{{ lesson.vocabulary.length }}）</h2><NuxtLink :to="`${course.base}/games?lesson=${lesson.order}`">用遊戲練這一課 →</NuxtLink></div>
        <div class="words"><div v-for="word in lesson.vocabulary" :key="word.id" class="word"><button type="button" :aria-label="`朗讀 ${word.term}`" @click="speak(word.term)"><strong :lang="langCode">{{ word.display || word.term }}</strong> 🔊</button><p><b>{{ word.zh }}</b><small v-if="word.pos">{{ word.pos }}<template v-if="word.forms"> · {{ word.forms }}</template></small></p><button v-if="word.ex" type="button" class="sample" @click="speak(word.ex)"><span :lang="langCode">{{ word.ex }}</span><small>{{ word.exZh }}</small></button></div></div>
      </section>

      <section v-if="lesson.dialogue" class="panel"><div class="row"><h2>情境對話：{{ lesson.dialogue.title }}</h2><div class="actions"><button type="button" @click="playAll(lesson.dialogue.lines.map(line => line.text))">{{ playing >= 0 ? '⏹ 停止' : '▶ 播放整段' }}</button><button type="button" @click="hideDialogue = !hideDialogue">{{ hideDialogue ? '顯示中文' : '遮住中文' }}</button></div></div>
        <button v-for="(line, lineIndex) in lesson.dialogue.lines" :key="lineIndex" type="button" class="line" :class="{ playing: playing === lineIndex }" @click="speak(line.text)"><em>{{ line.who }}</em><span><b :lang="langCode">{{ line.text }}</b><small v-if="!hideDialogue">{{ line.zh }}</small></span></button>
      </section>

      <section v-if="lesson.reading" class="panel"><div class="row"><h2>閱讀短文：{{ lesson.reading.title }}</h2><div class="actions"><button type="button" @click="speak(lesson.reading.lines.map(line => line.text).join(' '))">🔊 朗讀全文</button><button type="button" @click="showReading = !showReading">{{ showReading ? '隱藏逐句中文' : '顯示逐句中文' }}</button></div></div>
        <p v-if="!showReading" class="passage" :lang="langCode">{{ lesson.reading.lines.map(line => line.text).join(' ') }}</p>
        <template v-else><button v-for="(line, lineIndex) in lesson.reading.lines" :key="lineIndex" type="button" class="example" @click="speak(line.text)"><b :lang="langCode">{{ line.text }}</b><span>{{ line.zh }}</span><i aria-hidden="true">🔊</i></button></template>
      </section>

      <LanguageExercises :exercises="lesson.exercises" :language-name="course.name" :lang-code="langCode" :saved="entry?.exercise" @speak="speak" @result="saveExercises" />

      <section v-if="lesson.practice" class="panel"><h2>寫作與口說</h2><p>{{ lesson.practice.prompt }}</p><p v-if="lesson.practice.required.length">請用到：{{ lesson.practice.required.join('、') }}</p>
        <textarea v-model="answer" :lang="langCode" :disabled="!loaded" :aria-label="`${course.name}作答`" :placeholder="`在這裡用${course.name}作答……`"></textarea>
        <div class="actions"><button type="button" :disabled="!answer.trim()" @click="speak(answer)">🔊 朗讀我的答案</button><button type="button" @click="showModel = !showModel">{{ showModel ? '隱藏參考寫法' : '寫完後看參考寫法' }}</button></div>
        <div v-if="showModel" class="model"><p :lang="langCode">{{ lesson.practice.model }}</p><p>對照檢查：動詞變化是否配合主詞、名詞與形容詞是否一致、重音符號是否齊全、句子是否回應了題目。</p></div></section>

      <section class="panel"><div class="row"><h2>私人筆記</h2><span class="save-state" role="status">{{ saveLabel }}</span></div><textarea v-model="notes" :disabled="!loaded" aria-label="私人筆記" placeholder="記下文法、發音、句型或文化觀察……"></textarea>
        <div class="actions"><label>狀態<select :value="status" :disabled="!loaded" @change="setStatus($event.target.value)"><option value="learning">學習中</option><option value="review">待複習</option><option value="completed">已掌握</option></select></label><label>累計分鐘<input v-model.number="minutes" type="number" min="0" step="5" :disabled="!loaded"></label><button type="button" :disabled="!loaded || isSaving" @click="save">立即保存</button></div>
        <p v-if="reviewDate">下次複習：{{ reviewDate }}</p><p v-if="syncError" class="notice" role="alert">⚠️ {{ syncError }}</p></section>

      <footer><NuxtLink v-if="previous" :to="`${course.base}/lesson/${previous.id}`">← {{ previous.title }}</NuxtLink><span v-else></span><button v-if="status !== 'completed' || due" type="button" class="primary" :disabled="!loaded" @click="setStatus('completed')">{{ due ? '完成這次複習' : '標記為已掌握' }}</button><NuxtLink v-if="next" :to="`${course.base}/lesson/${next.id}`">{{ next.title }} →</NuxtLink><NuxtLink v-else :to="course.base">完成課程 →</NuxtLink></footer>
    </div>
  </main>
</template>

<style scoped>
.language-page{min-height:100vh;background:#fffaf2;color:#27231d;font-family:var(--course-font,Inter),'Noto Sans TC',system-ui,sans-serif}
aside{position:fixed;inset:0 auto 0 0;width:290px;display:flex;flex-direction:column;box-sizing:border-box;padding:20px 14px;background:#201a17;color:#fff}
.side-top{display:flex;justify-content:space-between;align-items:center}.side-body{flex:1;min-height:0;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;color:#fff;text-decoration:none;font-weight:900}.brand b{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:var(--button)}.brand small{display:block;color:#d6d3d1;font-weight:400}.menu{display:none}
.games-link{margin:18px 0 10px;padding:12px;border-radius:10px;background:var(--button);color:#fff;text-align:center;text-decoration:none;font-weight:900}
aside input{padding:10px;border:1px solid #57534e;border-radius:8px;background:#2c2521;color:#fff}aside input::placeholder{color:#b8b0aa}
nav{flex:1;min-height:0;margin-top:10px;overflow:auto}summary{padding:9px 6px;color:#fde68a;font-weight:800;cursor:pointer}
nav a{display:flex;gap:10px;padding:8px;border-radius:7px;color:#e7e5e4;text-decoration:none;font-size:14px;line-height:1.45}nav a span{min-width:24px;color:#b8b0aa;font-weight:900}nav a.active{background:#fff;color:#201a17;font-weight:900}nav a.active span{color:#57534e}nav a.done:not(.active){color:#86efac}
.back{margin-top:12px;color:#d6d3d1;text-decoration:none}
.content{max-width:960px;margin-left:290px;padding:34px clamp(20px,5vw,64px) 70px}
header{padding:30px;border-radius:20px;background:#201a17;color:#fff;border-bottom:6px solid var(--accent)}header p{margin:0;color:#fde68a;font-weight:800}h1{margin:8px 0;font-size:clamp(28px,4.4vw,46px);line-height:1.25}
.voice-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;margin-top:14px;color:#57534e;font-size:14px}.voice-bar label{font-weight:800}
.notice{padding:12px 14px;border:1px solid #f59e0b;border-radius:10px;background:#fffbeb;color:#7c3d0a;font-weight:700}
button{padding:10px 14px;border:1px solid #d6d3d1;border-radius:9px;background:#fff;color:#27231d;cursor:pointer;font:inherit;font-weight:700}button:disabled{opacity:.5;cursor:default}
.panel{margin-top:22px;padding:25px;border:1px solid #eadfce;border-radius:18px;background:#fff}.panel h2{margin:0 0 12px;font-size:23px}.panel ul{margin:0;padding-left:22px;line-height:1.9}
.row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}.row h2{margin:0}.row>a{color:#7c2d12;font-weight:900}
.prose p{margin:0 0 12px;line-height:1.9;white-space:pre-line}.target{padding:16px;border-left:5px solid var(--accent);border-radius:8px;background:#fffaf2;font-size:18px}
.table{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{padding:10px 12px;border:1px solid #e7ded2;text-align:left;line-height:1.6}th{background:#faf3e7;white-space:nowrap}
.example{display:grid;grid-template-columns:1fr auto;gap:2px 10px;width:100%;margin:0 0 8px;text-align:left;border-color:#eadfce;background:#fffcf7}.example b{font-size:18px}.example span{color:#57534e;font-weight:400}.example i{grid-row:1/3;grid-column:2;align-self:center;font-style:normal}
.trap{padding:12px 0;border-top:1px solid #f0e7da}.trap p{margin:3px 0;line-height:1.7}.trap del{color:#b91c1c}.trap strong{color:#166534}
.words{display:grid;grid-template-columns:1fr 1fr;gap:12px}.word{padding:14px;border:1px solid #eadfce;border-radius:12px}.word>button:first-child{padding:0;border:0;background:none;font-size:19px;text-align:left}.word p{margin:5px 0 9px}.word p small{display:block;margin-top:2px;color:#6b645d}
.sample{width:100%;padding:9px 11px;border:0;background:#faf7f2;text-align:left;font-weight:400}.sample span{display:block;font-weight:700}.sample small{color:#57534e;font-size:14px}
.line{display:grid;grid-template-columns:84px 1fr;gap:10px;width:100%;margin-bottom:8px;text-align:left;border-color:#eadfce}.line em{color:#7c2d12;font-style:normal;overflow-wrap:anywhere}.line b{display:block;font-size:17px}.line small{color:#57534e;font-size:15px;font-weight:400}.line.playing{border-color:var(--accent);background:#fff7e8}
.passage{margin:0;font-size:19px;line-height:1.95}
textarea{width:100%;min-height:130px;box-sizing:border-box;padding:14px;border:1px solid #a8a29e;border-radius:10px;font:inherit;line-height:1.7}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:10px}.row .actions{margin:0}label select,label input[type=number]{margin-left:7px;padding:9px;border:1px solid #a8a29e;border-radius:8px;font:inherit}label input[type=number]{width:80px}
.model{margin-top:12px;padding:14px;border-radius:9px;background:#fef3c7;line-height:1.8}.model p{margin:0 0 6px}.model p:first-child{font-size:18px;font-weight:700;white-space:pre-line}.save-state{color:#57534e;font-size:14px}
.primary{border-color:var(--button);background:var(--button);color:#fff}
footer{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:14px;margin-top:28px}footer a{color:#7c2d12;font-weight:800}footer a:last-child{text-align:right}
@media(max-width:900px){aside{position:static;width:auto;padding:12px 16px}.menu{display:block}.side-body{display:none}aside.open .side-body{display:flex}nav{max-height:55vh}.content{margin:0;padding:18px 14px 50px}.panel{padding:18px}.words{grid-template-columns:1fr}footer{grid-template-columns:1fr 1fr}footer button{grid-column:1/3;grid-row:1}}
@media(max-width:480px){.line{grid-template-columns:1fr;gap:2px}header{padding:22px}}
</style>
