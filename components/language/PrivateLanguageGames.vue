<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { compareAnswer, makeCloze, RESULT_TEXT } from '~/lib/language/answers';
import { orderGameOptions } from '~/lib/game-choice-order';
import { isDue, isMistake, recordWord } from '~/lib/language/review';
import { activatePrivateLanguageSpeech } from '~/utils/privateLanguageSpeech';

const props = defineProps({ course: { type: Object, required: true }, progressApi: { type: Object, required: true } });
const route = useRoute();
const arrangeOptions = useGameOptionOrder();
const shuffle = values => orderGameOptions(values);
const name = props.course.name;
const langCode = props.course.speech.lang;
const { error: speechError, slow, speak } = useLanguageSpeech(props.course);
const { syncError } = props.progressApi;
const progress = ref(props.course.createDefault());
const loaded = ref(false);

const LEVELS = ['全部', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const GENDERS = props.course.genders || [];
const hasExample = word => Boolean(makeCloze(word));
const words = computed(() => progress.value.words || {});
const MODES = [
  { id: 'due', engine: 'review', rounds: 20, icon: '🔁', title: '今日複習', text: '依間隔複習安排到期的單字', filter: word => isDue(words.value, word.term), empty: '目前沒有到期的單字。' },
  { id: 'mistakes', engine: 'review', rounds: 20, icon: '📕', title: '錯題本', text: '連續答對兩次就會移出', filter: word => isMistake(words.value, word.term), empty: '錯題本是空的。' },
  { id: 'new', engine: 'choice', rounds: 10, icon: '🌱', title: '認識新單字', text: '只出還沒練過的單字', filter: word => !words.value[word.term], empty: '這個範圍的單字都練過了。' },
  { id: 'choice', engine: 'choice', rounds: 10, icon: '🎯', title: `看${name}選中文`, text: '快速建立詞義連結' },
  { id: 'reverse', engine: 'reverse', rounds: 10, icon: '🔄', title: `看中文選${name}`, text: '反向提取詞形' },
  { id: 'listen', engine: 'listen', rounds: 10, icon: '🎧', title: '聽音選詞義', text: '只靠聲音辨認單字' },
  { id: 'spell', engine: 'spell', rounds: 10, icon: '⌨️', title: '看中文拼字', text: '強化拼字與特殊字母' },
  { id: 'dictation', engine: 'dictation', rounds: 10, icon: '🎙️', title: '單字聽寫', text: '只聽發音完成拼字' },
  { id: 'cloze', engine: 'cloze', rounds: 10, icon: '🧷', title: '例句填空', text: '在真實句子中選出單字', filter: hasExample },
  { id: 'cloze-spell', engine: 'clozeSpell', rounds: 10, icon: '✍️', title: '例句拼字', text: '自己寫出句子缺少的字', filter: hasExample },
  { id: 'sentence', engine: 'sentence', rounds: 8, icon: '🗣️', title: '句子聽力', text: '聽整句，選出中文意思', filter: word => Boolean(word.ex) },
  { id: 'order', engine: 'order', rounds: 8, icon: '🧱', title: '句子重組', text: '把打散的字排回正確語序', filter: word => word.ex && word.ex.split(' ').length > 2 && word.ex.split(' ').length < 11 },
  { id: 'gender', engine: 'gender', rounds: 15, icon: '⚖️', title: '名詞性別', text: props.course.genderHint || '選出正確的冠詞', filter: word => GENDERS.some(item => item.id === word.gender), hidden: !GENDERS.length },
  { id: 'match-four', engine: 'match', pairs: 4, icon: '🃏', title: '翻牌 4 組', text: '熟悉規則' },
  { id: 'match-six', engine: 'match', pairs: 6, icon: '🧩', title: '翻牌 6 組', text: '標準難度' },
  { id: 'match-eight', engine: 'match', pairs: 8, icon: '🧠', title: '翻牌 8 組', text: '挑戰記憶容量' },
  { id: 'flash', engine: 'flash', rounds: 10, icon: '📇', title: '閃卡 10', text: '自行判斷熟悉程度' },
  { id: 'flash-long', engine: 'flash', rounds: 20, icon: '📚', title: '閃卡 20', text: '較長回合集中複習' },
  { id: 'listening-marathon', engine: 'listen', rounds: 30, icon: '🏃', title: '聽力馬拉松 30', text: '長回合建立辨音耐力' },
  { id: 'spelling-boss', engine: 'dictation', rounds: 20, icon: '👑', title: '終極聽寫 20', text: '不顯示中文提示' }
].filter(item => !item.hidden);

const queryLesson = props.course.vocabulary.some(word => word.lesson === Number(route.query.lesson)) ? Number(route.query.lesson) : 0;
const mode = ref(MODES.some(item => item.id === route.query.mode) ? String(route.query.mode) : queryLesson ? 'choice' : 'due');
const level = ref(LEVELS.includes(String(route.query.level)) ? String(route.query.level) : '全部');
const lessonOrder = ref(queryLesson);
const lessonOptions = computed(() => props.course.lessons.filter(item => props.course.vocabulary.some(word => word.lesson === item.order)));
const scope = computed(() => props.course.vocabulary.filter(word => (level.value === '全部' || word.level === level.value) && (!lessonOrder.value || word.lesson === lessonOrder.value)));
const poolFor = item => item.filter ? scope.value.filter(item.filter) : scope.value;
const counts = computed(() => Object.fromEntries(MODES.map(item => [item.id, poolFor(item).length])));
const minimum = item => item.engine === 'match' ? item.pairs : 1;
const activeMode = computed(() => MODES.find(item => item.id === mode.value));
const pool = computed(() => poolFor(activeMode.value));
const canStart = computed(() => loaded.value && pool.value.length >= minimum(activeMode.value));

const started = ref(false); const finished = ref(false); const questionIndex = ref(0); const score = ref(0); const questions = ref([]);
const engine = ref('choice'); const options = ref([]); const answered = ref(''); const selected = ref(''); const typed = ref(''); const picked = ref([]); const revealed = ref(false);
const missed = ref([]); const input = ref(null);
const cards = ref([]); const open = ref([]); const matched = ref([]); const flips = ref(0); const turned = ref([]);
const current = computed(() => questions.value[questionIndex.value]);
const cloze = computed(() => makeCloze(current.value));
const tokens = ref([]);
const total = computed(() => activeMode.value.engine === 'match' ? activeMode.value.pairs : questions.value.length);
const games = computed(() => progress.value.games || props.course.createDefault().games);
const accuracy = computed(() => games.value.played ? Math.round(games.value.correct / games.value.played * 100) : 0);
const modeTitle = id => MODES.find(item => item.id === id)?.title || '舊版遊戲';
const isOptions = computed(() => ['choice', 'reverse', 'listen', 'cloze', 'sentence', 'gender'].includes(engine.value));
const isTyping = computed(() => ['spell', 'dictation', 'clozeSpell'].includes(engine.value));
const REVIEW_ENGINES = ['choice', 'reverse', 'listen', 'spell', 'cloze'];
let autoNext;

/** 誘答的顯示文字不可與正解或彼此相同，並優先選同詞性，避免一眼看出答案。 */
function buildOptions(field) {
  const answer = current.value;
  const seen = new Set([answer[field], ...(field === 'zh' ? [] : [answer.term])]);
  const meanings = new Set(answer.zh.split(/[／、；]/));
  const result = [answer];
  const source = [...shuffle(scope.value), ...shuffle(props.course.vocabulary)];
  const ranked = [...source.filter(word => word.pos === answer.pos && word.gender === answer.gender), ...source];
  for (const word of ranked) {
    if (result.length === 4) break;
    if (!word[field] || seen.has(word[field]) || word.zh.split(/[／、；]/).some(item => meanings.has(item))) continue;
    seen.add(word[field]); result.push(word);
  }
  return arrangeOptions(result.map(word => ({ id: word.id, text: word[field] })));
}
function prepareQuestion() {
  selected.value = ''; typed.value = ''; picked.value = []; revealed.value = false; answered.value = '';
  const item = current.value;
  const base = activeMode.value.engine;
  const reviewEngines = REVIEW_ENGINES.filter(id => id !== 'cloze' || makeCloze(item));
  engine.value = base === 'review' ? reviewEngines[Math.floor(Math.random() * reviewEngines.length)] : base;
  if (['choice', 'listen'].includes(engine.value)) options.value = buildOptions('zh');
  else if (['reverse', 'cloze'].includes(engine.value)) options.value = buildOptions('term');
  else if (engine.value === 'sentence') options.value = buildOptions('exZh');
  else if (engine.value === 'gender') options.value = GENDERS.map(entry => ({ id: entry.id === item.gender ? item.id : entry.id, text: entry.label }));
  else if (engine.value === 'order') tokens.value = shuffle(item.ex.replace(/[.,;:!?¡¿"«»“”]/g, '').trim().split(/\s+/));
  if (['listen', 'dictation', 'sentence'].includes(engine.value)) window.setTimeout(() => speak(engine.value === 'sentence' ? item.ex : item.term), 150);
  if (isTyping.value) nextTick(() => input.value?.focus());
}
function start() {
  activatePrivateLanguageSpeech();
  score.value = 0; questionIndex.value = 0; missed.value = []; finished.value = false; started.value = true;
  if (activeMode.value.engine === 'match') return prepareMatch();
  questions.value = shuffle(pool.value).slice(0, activeMode.value.rounds);
  prepareQuestion();
}
function settle(result) {
  if (answered.value) return;
  const correct = result !== 'wrong';
  answered.value = result;
  if (correct) score.value++; else missed.value.push(current.value);
  progress.value.words ||= {};
  recordWord(progress.value.words, current.value.term, correct);
  if (result === 'exact') autoNext = window.setTimeout(next, 900);
}
function next() {
  window.clearTimeout(autoNext);
  if (!answered.value) return;
  if (questionIndex.value >= questions.value.length - 1) return finish();
  questionIndex.value++;
  prepareQuestion();
}
function choose(option) { if (answered.value) return; selected.value = option.id; settle(option.id === current.value.id ? 'exact' : 'wrong'); }
function submitTyped() {
  if (answered.value) return next();
  if (typed.value.trim()) settle(compareAnswer(typed.value, engine.value === 'clozeSpell' ? cloze.value.answer : current.value.term));
}
function submitOrder() { settle(compareAnswer(picked.value.map(index => tokens.value[index]).join(' '), current.value.ex)); }

function prepareMatch() {
  const list = [];
  for (const word of shuffle(pool.value)) {
    if (list.length === activeMode.value.pairs) break;
    if (!list.some(item => item.zh === word.zh || item.term === word.term)) list.push(word);
  }
  cards.value = shuffle(list.flatMap(word => [{ key: `${word.id}-t`, word, text: word.term, target: true }, { key: `${word.id}-z`, word, text: word.zh, target: false }]));
  open.value = []; matched.value = []; flips.value = 0; turned.value = [];
}
function flip(card) {
  if (open.value.length === 2 || open.value.includes(card.key) || matched.value.includes(card.word.id)) return;
  open.value.push(card.key);
  if (card.target) speak(card.word.term);
  if (open.value.length < 2) return;
  flips.value++;
  const [first, second] = open.value.map(key => cards.value.find(item => item.key === key));
  if (first.word.id === second.word.id) {
    matched.value.push(first.word.id); score.value++; open.value = [];
    if (matched.value.length === activeMode.value.pairs) window.setTimeout(finish, 500);
  } else window.setTimeout(() => { open.value = []; }, 900);
}
const visible = card => open.value.includes(card.key) || matched.value.includes(card.word.id);

async function persist() { try { await props.progressApi.saveProgress(progress.value); } catch { /* composable 顯示錯誤 */ } }
async function finish() {
  finished.value = true; started.value = false;
  // 翻牌一定會全部配對完成，不列入正確率，以免灌高成績。
  if (activeMode.value.engine !== 'match') {
    const record = games.value;
    record.played += total.value; record.correct += score.value; record.best = Math.max(record.best, score.value);
    record.history = [{ mode: mode.value, level: level.value, score: score.value, total: total.value, at: new Date().toISOString() }, ...(record.history || [])].slice(0, 20);
    progress.value.games = record;
  }
  await persist();
}
function quit() { window.clearTimeout(autoNext); started.value = false; if (questionIndex.value || answered.value) persist(); }

onMounted(async () => {
  progress.value = await props.progressApi.loadProgress();
  progress.value.words ||= {};
  loaded.value = true;
  if (!route.query.mode && mode.value === 'due' && !counts.value.due) mode.value = counts.value.new ? 'new' : 'choice';
});
onBeforeUnmount(() => { if (started.value) quit(); });
</script>

<template>
  <main class="game-page" :style="{ '--course-font': course.font, '--accent': course.button || course.accent, '--secondary': course.secondary }">
    <header><NuxtLink :to="course.base">← 回{{ name }}課程</NuxtLink><h1>{{ course.flag }} {{ name }}單字遊戲</h1><p>{{ course.vocabulary.length.toLocaleString() }} 個單字、{{ MODES.length }} 種練法。答錯的字會進錯題本，並自動安排複習。</p></header>
    <section class="stats"><article><small>累計作答</small><b>{{ games.played }}</b></article><article><small>總正確率</small><b>{{ accuracy }}%</b></article><article><small>今日到期</small><b>{{ counts.due }}</b></article><article><small>錯題本</small><b>{{ counts.mistakes }}</b></article></section>
    <p v-if="speechError" class="notice" role="alert">⚠️ {{ speechError }}</p>
    <p v-if="syncError" class="notice" role="alert">⚠️ {{ syncError }}</p>

    <section v-if="!started" class="board">
      <div v-if="finished" class="result" role="status"><strong v-if="activeMode.engine === 'match'">{{ matched.length }} 組全部配對，用了 {{ flips }} 次翻牌</strong><strong v-else>{{ score }} / {{ total }} 題答對</strong>
        <div v-if="missed.length"><p>這次答錯的單字（已加入錯題本）：</p><ul><li v-for="word in missed" :key="word.id"><button type="button" @click="speak(word.term)">🔊 <b :lang="langCode">{{ word.term }}</b></button> {{ word.zh }}<small v-if="word.ex" :lang="langCode">{{ word.ex }}</small></li></ul></div></div>
      <div class="filters"><label>程度<select v-model="level"><option v-for="item in LEVELS" :key="item">{{ item }}</option></select></label><label v-if="lessonOptions.length">課程<select v-model.number="lessonOrder"><option :value="0">全部課程</option><option v-for="item in lessonOptions" :key="item.id" :value="item.order">{{ item.order }}. {{ item.title }}</option></select></label><label class="check"><input v-model="slow" type="checkbox"> 慢速朗讀</label></div>
      <div class="mode-grid"><button v-for="item in MODES" :key="item.id" type="button" :class="{ active: mode === item.id }" :aria-pressed="mode === item.id" @click="mode = item.id"><i aria-hidden="true">{{ item.icon }}</i><strong>{{ item.title }}</strong><span>{{ item.text }}</span><em>{{ counts[item.id] }} 字</em></button></div>
      <div class="start-row"><button type="button" class="primary" :disabled="!canStart" @click="start">{{ finished ? '再練一回' : '開始練習' }}：{{ activeMode.title }}</button><p v-if="loaded && !canStart">{{ pool.length ? '這個範圍的單字不夠，請放寬程度或課程。' : activeMode.empty || '這個範圍沒有適合這種練法的單字。' }}</p></div>
      <div v-if="games.history?.length" class="history"><h2>最近紀錄</h2><p v-for="item in games.history.slice(0, 6)" :key="item.at">{{ modeTitle(item.mode) }}<template v-if="item.level !== '全部'"> · {{ item.level }}</template>：{{ item.score }}/{{ item.total }}</p></div>
    </section>

    <section v-else-if="activeMode.engine === 'match'" class="board play">
      <div class="play-head"><b>已配對 {{ matched.length }}/{{ activeMode.pairs }}</b><span>翻牌 {{ flips }} 次</span><button type="button" @click="quit">結束</button></div>
      <div class="match-grid"><button v-for="(card, cardIndex) in cards" :key="card.key" type="button" :class="{ open: visible(card), matched: matched.includes(card.word.id), target: card.target }" @click="flip(card)"><small>{{ card.target ? course.logo : '中' }}</small><b :lang="card.target && visible(card) ? langCode : undefined">{{ visible(card) ? card.text : cardIndex + 1 }}</b></button></div>
    </section>

    <section v-else class="board play">
      <div class="play-head"><b>第 {{ questionIndex + 1 }}/{{ questions.length }} 題</b><span>答對 {{ score }}</span><button type="button" @click="quit">結束</button></div>

      <template v-if="isOptions">
        <div v-if="engine === 'listen' || engine === 'sentence'" class="speakers"><button type="button" @click="speak(engine === 'sentence' ? current.ex : current.term)">🔊 再聽一次</button><button type="button" @click="speak(engine === 'sentence' ? current.ex : current.term, 0.6)">🐢 慢速</button></div>
        <h2 :lang="['choice', 'cloze', 'gender'].includes(engine) ? langCode : undefined">{{ engine === 'choice' ? current.term : engine === 'reverse' ? current.zh : engine === 'cloze' ? cloze.sentence : engine === 'gender' ? `____ ${current.bare}` : engine === 'sentence' ? '這句話是什麼意思？' : '聽到的是哪個意思？' }}</h2>
        <p v-if="engine === 'cloze'" class="hint">{{ current.exZh }}</p><p v-if="engine === 'gender'" class="hint">{{ current.zh }}</p>
        <div class="options"><button v-for="option in options" :key="option.id" type="button" :lang="['reverse', 'cloze', 'gender'].includes(engine) ? langCode : undefined" :class="{ correct: answered && option.id === current.id, wrong: answered && selected === option.id && option.id !== current.id }" :disabled="Boolean(answered)" @click="choose(option)">{{ option.text }}</button></div>
      </template>

      <template v-else-if="isTyping">
        <div v-if="engine === 'dictation'" class="speakers"><button type="button" @click="speak(current.term)">🔊 播放題目</button><button type="button" @click="speak(current.term, 0.6)">🐢 慢速</button></div>
        <h2 :lang="engine === 'clozeSpell' ? langCode : undefined">{{ engine === 'dictation' ? `寫下聽到的${name}` : engine === 'clozeSpell' ? cloze.sentence : current.zh }}</h2>
        <p v-if="engine === 'clozeSpell'" class="hint">{{ current.exZh }}（{{ current.zh }}<template v-if="cloze.answer !== current.term">，原形 {{ current.term }}</template>）</p><p v-else-if="engine === 'spell' && current.pos" class="hint">{{ current.pos }}</p>
        <form @submit.prevent="submitTyped"><input ref="input" v-model="typed" :lang="langCode" autocomplete="off" autocapitalize="off" spellcheck="false" :readonly="Boolean(answered)" :aria-label="`輸入${name}`" :placeholder="`輸入${name}……`"><button v-if="!answered" class="primary" :disabled="!typed.trim()">確認</button></form>
        <div v-if="course.letters && !answered" class="letters"><button v-for="letter in course.letters" :key="letter" type="button" @click="typed += letter; input?.focus()">{{ letter }}</button></div>
      </template>

      <template v-else-if="engine === 'order'">
        <h2>{{ current.exZh }}</h2><p class="built" :lang="langCode">{{ picked.map(index => tokens[index]).join(' ') || '依序點選下方的字' }}</p>
        <div class="tokens"><button v-for="(token, tokenIndex) in tokens" :key="tokenIndex" type="button" :lang="langCode" :disabled="Boolean(answered) || picked.includes(tokenIndex)" @click="picked.push(tokenIndex)">{{ token }}</button></div>
        <div v-if="!answered" class="speakers"><button type="button" :disabled="!picked.length" @click="picked.pop()">↩ 退回</button><button type="button" class="primary" :disabled="picked.length !== tokens.length" @click="submitOrder">確認</button></div>
      </template>

      <template v-else>
        <button type="button" class="flash" @click="revealed = true"><small>{{ current.level }}<template v-if="current.pos"> · {{ current.pos }}</template></small><b :lang="langCode">{{ current.display || current.term }}</b><span>{{ revealed ? current.zh : '點卡片看中文' }}</span><em v-if="revealed && current.ex"><i :lang="langCode">{{ current.ex }}</i>{{ current.exZh }}</em></button>
        <div class="speakers"><button type="button" @click="speak(current.term)">🔊 發音</button><template v-if="revealed && !answered"><button type="button" @click="settle('wrong'); next()">還不熟</button><button type="button" class="primary" @click="settle('accent'); next()">已經熟了</button></template></div>
      </template>

      <div v-if="answered && engine !== 'flash'" class="feedback" :class="answered" role="status">
        <p><b>{{ answered === 'wrong' ? '✗ 答錯了，已加入錯題本' : RESULT_TEXT[answered] }}</b></p>
        <p><strong :lang="langCode">{{ engine === 'order' ? current.ex : current.display || current.term }}</strong>　{{ engine === 'order' ? '' : current.zh }}<template v-if="current.forms">（{{ current.forms }}）</template> <button type="button" aria-label="朗讀" @click="speak(engine === 'order' || engine === 'sentence' ? current.ex : current.term)">🔊</button></p>
        <p v-if="current.ex && engine !== 'order'"><span :lang="langCode">{{ current.ex }}</span><br>{{ current.exZh }}</p>
        <button type="button" class="primary" @click="next">{{ questionIndex >= questions.length - 1 ? '看結果' : '下一題' }}</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.game-page{min-height:100vh;box-sizing:border-box;padding:24px;background:#201a17;color:#fff;font-family:var(--course-font,Inter),'Noto Sans TC',system-ui,sans-serif}
.game-page>*{max-width:1000px;margin-left:auto;margin-right:auto}header{padding:12px 0 18px}header a{color:#fde68a;font-weight:800}h1{margin:16px 0 6px;font-size:clamp(30px,5vw,48px)}header p{margin:0;color:#e7e5e4;line-height:1.7}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.stats article{padding:14px 16px;border-radius:14px;background:#332b27}.stats small{display:block;color:#fde68a}.stats b{font-size:28px}
.notice{margin-top:14px;padding:12px;border-radius:10px;background:#fffbeb;color:#7c3d0a;font-weight:700}
.board{margin-top:18px;padding:24px;box-sizing:border-box;border-radius:20px;background:#fff;color:#27231d}
button{padding:11px 16px;border:1px solid #d6d3d1;border-radius:10px;background:#fff;color:#27231d;cursor:pointer;font:inherit;font-weight:700}button:disabled{cursor:default}.primary{border-color:var(--accent);background:var(--accent);color:#fff}.primary:disabled{opacity:.45}
.filters{display:flex;flex-wrap:wrap;gap:12px 20px;font-weight:800}select{max-width:300px;margin-left:8px;padding:9px;border:1px solid #a8a29e;border-radius:8px;font:inherit}.check{align-self:center}
.mode-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.mode-grid button{display:flex;flex-direction:column;gap:4px;padding:15px;border:2px solid #e7ded2;text-align:left}.mode-grid button.active{border-color:var(--accent);background:#fff7ed}.mode-grid i{font-size:26px;font-style:normal}.mode-grid span{color:#57534e;font-size:14px;font-weight:400;line-height:1.5}.mode-grid em{margin-top:auto;color:#6b645d;font-size:13px;font-style:normal}
.start-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px}.start-row p{margin:0;color:#57534e}
.result{margin-bottom:20px;padding:18px;border-radius:14px;background:#fff7ed}.result>strong{font-size:26px}.result ul{display:grid;gap:8px;margin:0;padding:0;list-style:none}.result li small{display:block;color:#57534e}.result li button{padding:5px 10px}
.history{margin-top:22px;padding-top:12px;border-top:1px solid #e7ded2}.history h2{font-size:18px}.history p{display:inline-block;margin:4px;padding:7px 11px;border-radius:8px;background:#f5f2ee}
.play{text-align:center}.play-head{display:flex;align-items:center;gap:16px}.play-head button{margin-left:auto;padding:7px 13px}.play h2{margin:26px 0 12px;font-size:clamp(23px,4vw,36px);line-height:1.45}.hint{color:#57534e}
.options{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px}.options button{min-height:62px;padding:15px;border-width:2px;font-size:18px}.options .correct{border-color:#16a34a;background:#dcfce7;color:#14532d}.options .wrong{border-color:#dc2626;background:#fee2e2;color:#7f1d1d}
.speakers,.letters,.tokens{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px}.letters{gap:6px}.letters button{padding:8px 12px}.tokens button{font-size:18px}.tokens button:disabled{opacity:.35}.built{min-height:30px;padding:14px;border-radius:10px;background:#faf7f2;font-size:20px}
form{display:flex;justify-content:center;gap:10px;margin-top:18px}form input{flex:1;max-width:420px;min-width:0;padding:13px;border:2px solid #a8a29e;border-radius:10px;font-size:20px}
.flash{display:grid;gap:10px;width:min(100%,520px);margin:24px auto 0;padding:36px 24px;border:2px solid var(--accent);border-radius:20px;background:#fffaf2}.flash b{font-size:36px}.flash small{color:#57534e}.flash em{color:#57534e;font-style:normal;font-weight:400}.flash em i{display:block;color:#27231d;font-weight:700}
.feedback{margin-top:20px;padding:16px;border-radius:12px;background:#f0fdf4;color:#14532d}.feedback.wrong{background:#fef2f2;color:#7f1d1d}.feedback p{margin:4px 0;line-height:1.7}.feedback button{margin-top:6px}.feedback strong{font-size:20px}
.match-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:20px}.match-grid button{position:relative;min-height:100px;padding:28px 8px 10px;border:2px solid #93c5fd;background:#eff6ff;overflow-wrap:anywhere}.match-grid button.target{border-color:#fdba74;background:#fff7ed}.match-grid small{position:absolute;top:6px;left:9px;font-weight:900}.match-grid .open{background:#fff;box-shadow:0 0 0 3px #fbbf24}.match-grid .matched{border-color:#16a34a;background:#dcfce7;box-shadow:none}
@media(max-width:760px){.game-page{padding:14px}.board{padding:16px}.mode-grid{grid-template-columns:1fr 1fr}.stats{grid-template-columns:1fr 1fr}.options{grid-template-columns:1fr}}
@media(max-width:460px){.match-grid{grid-template-columns:repeat(3,1fr)}form{flex-wrap:wrap}form input{flex-basis:100%}}
</style>
