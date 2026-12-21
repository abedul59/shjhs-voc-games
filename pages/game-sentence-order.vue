<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { resolveVocabularyUnits, resolveVocabularyVolumes } from '~/lib/vocabulary-catalog';
import { prepareEnglishUtterance } from '~/utils/englishSpeech';
import { readSentenceOrderSettings, SENTENCE_ORDER_NAME, sentenceOrderQuestions, sentenceOrderScore } from '~/lib/sentence-order';

const route = useRoute();
const db = useSupabaseClient();
const student = useCookie('currentStudent');
const lesson = {
  version: String(route.query.version || ''),
  volume: String(route.query.volume || ''),
  unit: String(route.query.unit || '')
};

const settings = ref(readSentenceOrderSettings([]));
const questions = ref([]);
const index = ref(0);
const tiles = ref([]);
const elapsed = ref(0);
const hint = ref(false);
const results = ref([]);
const phase = ref('loading');
const message = ref('');
const drag = ref(null);
const over = ref(null);
const board = ref(null);
let startedAt = 0;
let timer;
let gesture;
let suppressClickUntil = 0;

const question = computed(() => questions.value[index.value]);
const totalScore = computed(() => results.value.length ? Math.round(results.value.reduce((sum, item) => sum + item.score, 0) / results.value.length) : 0);
const potentialScore = computed(() => sentenceOrderScore(elapsed.value, hint.value, settings.value));

function shuffle(items) {
  const work = [...items];
  for (let i = work.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [work[i], work[j]] = [work[j], work[i]];
  }
  return work;
}

function beginQuestion() {
  const ordered = question.value.words.map((word, id) => ({ word, id }));
  tiles.value = shuffle(ordered);
  if (tiles.value.every((tile, position) => tile.word === ordered[position].word)) {
    const different = tiles.value.findIndex(tile => tile.word !== tiles.value[0].word);
    [tiles.value[0], tiles.value[different]] = [tiles.value[different], tiles.value[0]];
  }
  hint.value = false;
  elapsed.value = 0;
  startedAt = performance.now();
  phase.value = 'playing';
  clearInterval(timer);
  timer = setInterval(() => { elapsed.value = performance.now() - startedAt; }, 100);
}

onMounted(async () => {
  if (!lesson.version || !lesson.volume || !lesson.unit) {
    phase.value = 'unavailable';
    message.value = '請先從首頁選擇教材版本、冊次和單元。';
    return;
  }
  try {
    const [config, bank] = await Promise.all([
      db.from('system_settings').select('locked_units').eq('id', 1).maybeSingle(),
      db.from('vocabularies').select('en_us,example_en,example_zh').eq('version', lesson.version)
        .in('volume', resolveVocabularyVolumes(lesson.volume))
        .in('unit', resolveVocabularyUnits(lesson.unit)).limit(1000)
    ]);
    if (bank.error) throw bank.error;
    settings.value = readSentenceOrderSettings(config.data?.locked_units);
    questions.value = shuffle(sentenceOrderQuestions(bank.data || [])).slice(0, 10);
    if (!questions.value.length) throw new Error('這個範圍沒有可排列的英文例句。');
    phase.value = 'ready';
  } catch (error) {
    phase.value = 'unavailable';
    message.value = error.message || '題庫暫時無法載入。';
  }
});

function speak(text) {
  if (!text || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  window.speechSynthesis.speak(prepareEnglishUtterance(utterance));
}

function moveTile(id, destination) {
  if (phase.value !== 'playing' || destination < 0 || destination >= tiles.value.length) return;
  const origin = tiles.value.findIndex(tile => tile.id === id);
  if (origin < 0 || origin === destination) return;
  const [tile] = tiles.value.splice(origin, 1);
  tiles.value.splice(destination, 0, tile);
  if (tiles.value.every((entry, position) => entry.word === question.value.words[position])) {
    elapsed.value = performance.now() - startedAt;
    const score = sentenceOrderScore(elapsed.value, hint.value, settings.value);
    results.value.push({ word: question.value.en_us, elapsed: elapsed.value, hint: hint.value, score });
    clearInterval(timer);
    phase.value = 'solved';
    speak(question.value.sentence);
  }
}

function pointDown(event, tile) {
  if (phase.value !== 'playing' || event.button !== 0 || !event.isPrimary) return;
  gesture = { pointerId: event.pointerId, tile, x: event.clientX, y: event.clientY };
  event.currentTarget.setPointerCapture(event.pointerId);
}

function pointMove(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  if (!drag.value && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 8) return;
  drag.value = { id: gesture.tile.id, word: gesture.tile.word, x: event.clientX, y: event.clientY };
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-tile-id]');
  over.value = target && board.value?.contains(target) ? Number(target.dataset.tileId) : null;
}

function clearGesture() {
  gesture = null;
  drag.value = null;
  over.value = null;
}

function pointUp(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  if (drag.value) {
    suppressClickUntil = performance.now() + 250;
    const destination = tiles.value.findIndex(tile => tile.id === over.value);
    moveTile(gesture.tile.id, destination);
  }
  clearGesture();
}

function speakTile(event, tile) {
  if (phase.value === 'playing' && (event.detail === 0 || performance.now() > suppressClickUntil)) speak(tile.word);
}

async function advance() {
  if (phase.value !== 'solved') return;
  if (index.value + 1 < questions.value.length) {
    index.value++;
    beginQuestion();
    return;
  }
  phase.value = 'finished';
  const pupil = student.value;
  if (!pupil?.id || pupil.isAnon) return;
  try {
    const { count, error: countError } = await db.from('game_records').select('id', { count: 'exact', head: true })
      .eq('student_id', pupil.id).eq('version', lesson.version).eq('volume', lesson.volume)
      .eq('unit_played', lesson.unit).eq('game_type', SENTENCE_ORDER_NAME);
    if (countError) throw countError;
    const { error } = await db.from('game_records').insert({
      student_id: pupil.id, game_type: SENTENCE_ORDER_NAME, version: lesson.version, volume: lesson.volume,
      unit_played: lesson.unit, score: totalScore.value, mistakes: 0,
      correct_words: [...new Set(results.value.map(item => item.word).filter(Boolean))].join(', '),
      word_intervals: JSON.stringify(Object.fromEntries(results.value.filter(item => item.word)
        .map(item => [item.word, Math.round(item.elapsed / 10) / 100]))),
      time_taken_seconds: Math.round(results.value.reduce((sum, item) => sum + item.elapsed, 0) / 1000),
      attempt_number: (count || 0) + 1
    });
    if (error) throw error;
  } catch {
    message.value = '這次的成績暫時無法儲存。';
  }
}

onUnmounted(() => {
  clearInterval(timer);
  window.speechSynthesis?.cancel();
});
</script>

<template>
  <main class="order-page">
    <header class="order-header">
      <h1>{{ SENTENCE_ORDER_NAME }}</h1>
      <NuxtLink to="/">返回首頁</NuxtLink>
    </header>
    <p v-if="phase === 'loading'" role="status">正在讀取例句…</p>
    <p v-if="message" role="status">{{ message }}</p>

    <section v-if="phase === 'ready'" class="order-panel">
      <h2>{{ questions.length }} 題例句</h2>
      <p>拖曳字卡排列。點擊字卡可聽發音，也可用鍵盤左右方向鍵移動字卡。</p>
      <p>{{ settings.fullScoreSeconds }} 秒內可得 {{ settings.fullScore }} 分，超時每 {{ settings.stepSeconds }} 秒扣 {{ settings.stepPenalty }} 分。</p>
      <button type="button" @click="beginQuestion">開始挑戰</button>
    </section>

    <section v-if="phase === 'playing' || phase === 'solved'" class="order-panel">
      <div class="order-stats">
        <strong>第 {{ index + 1 }}／{{ questions.length }} 題</strong>
        <span>{{ (Math.ceil(elapsed / 100) / 10).toFixed(1) }} 秒</span>
        <span>{{ phase === 'solved' ? '本題得分' : '目前可得' }} {{ potentialScore }} 分</span>
        <button type="button" :disabled="hint || !question.example_zh?.trim() || phase !== 'playing'" @click="hint = true">
          {{ hint ? '已使用中文提示' : !question.example_zh?.trim() ? '本題無中文提示' : `中文提示（扣 ${settings.hintPenalty} 分）` }}
        </button>
      </div>
      <p v-if="hint" class="order-hint" role="status">{{ question.example_zh }}</p>
      <div ref="board" class="order-tiles" aria-label="可拖曳的單字字卡">
        <button v-for="(tile, position) in tiles" :key="tile.id" type="button" class="order-tile"
          :data-tile-id="tile.id" :disabled="phase === 'solved'"
          :class="{ 'is-dragging': drag?.id === tile.id, 'is-target': over === tile.id }"
          @pointerdown="pointDown($event, tile)" @pointermove="pointMove" @pointerup="pointUp"
          @pointercancel="clearGesture" @lostpointercapture="clearGesture"
          @click="speakTile($event, tile)" @keydown.left.prevent="moveTile(tile.id, position - 1)" @keydown.right.prevent="moveTile(tile.id, position + 1)">
          {{ tile.word }}
        </button>
      </div>
      <span v-if="drag" aria-hidden="true" class="order-ghost" :style="{ left: drag.x + 'px', top: drag.y + 'px' }">{{ drag.word }}</span>
      <div v-if="phase === 'solved'" class="order-success" role="status">
        <strong>排列正確！</strong>
        <p>{{ question.sentence }}</p>
        <button type="button" @click="advance">{{ index + 1 < questions.length ? '下一題' : '查看成績' }}</button>
      </div>
    </section>

    <section v-if="phase === 'finished'" class="order-panel">
      <h2>挑戰完成！平均 {{ totalScore }} 分</h2>
      <ul>
        <li v-for="(result, position) in results" :key="position">
          第 {{ position + 1 }} 題 · {{ (Math.ceil(result.elapsed / 100) / 10).toFixed(1) }} 秒 · {{ result.score }} 分
          <span v-if="result.hint"> · 使用中文提示</span>
        </li>
      </ul>
      <div class="order-stats">
        <button type="button" @click="results = []; index = 0; phase = 'ready'; message = ''">同單元再玩一次</button>
        <NuxtLink v-if="student && !student.isAnon" :to="{ path: '/history', query: { game: SENTENCE_ORDER_NAME } }">我的紀錄</NuxtLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.order-page { width:min(100%,1020px); box-sizing:border-box; margin:auto; padding:clamp(12px,3vw,32px); }
.order-header,.order-stats { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
.order-header h1 { font-size:clamp(1.45rem,4vw,2.3rem); }
.order-panel { padding:clamp(12px,3vw,24px); background:var(--box-bg,#fff); border:2px solid var(--border-color,#283349); border-radius:14px; }
.order-panel button { min-height:44px; padding:7px 12px; border:2px solid var(--border-color,#283349); border-radius:8px; color:var(--text-main,#152746); background:var(--btn-primary-bg,#dceefe); font:inherit; cursor:pointer; }
.order-panel button:disabled { cursor:default; }
.order-tiles { display:flex; flex-wrap:wrap; gap:10px; align-items:center; min-height:110px; padding:16px; margin:14px 0; border:2px dashed var(--border-color,#283349); border-radius:10px; }
.order-panel .order-tile,.order-ghost { touch-action:none; user-select:none; font:700 clamp(1rem,2.7vw,1.35rem) system-ui,sans-serif; overflow-wrap:anywhere; }
.order-panel .order-tile { cursor:grab; }
.order-tile.is-dragging { opacity:.45; }
.order-tile.is-target { outline:3px solid #ca7226; outline-offset:2px; }
.order-ghost { position:fixed; z-index:99; padding:8px 12px; transform:translate(-50%,-105%); background:#fff0b9; color:#242428; border:2px solid; border-radius:8px; pointer-events:none; }
.order-hint,.order-success { padding:12px; border-radius:8px; background:var(--success-bg,#def5e5); }
</style>
