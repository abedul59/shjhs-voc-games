<script setup>
import { computed, ref, watch } from 'vue';
import { compareAnswer } from '~/lib/language/answers';

const props = defineProps({ exercises: { type: Array, required: true }, languageName: { type: String, required: true }, langCode: { type: String, required: true }, saved: { type: Object, default: null } });
const emit = defineEmits(['speak', 'result']);
const LABELS = { choice: '選擇', fill: '填空', order: '重組句子', translate: '中翻外', dictation: '聽寫' };
const states = ref([]);

function blank() { return { value: '', picked: [], choice: null, result: '' }; }
watch(() => props.exercises, list => { states.value = list.map(blank); }, { immediate: true });

const done = computed(() => states.value.filter(item => item.result).length);
const score = computed(() => states.value.filter(item => item.result && item.result !== 'wrong').length);
const ready = (exercise, state) => exercise.type === 'choice' ? state.choice !== null : exercise.type === 'order' ? state.picked.length === exercise.tokens.length : Boolean(state.value.trim());
const sentence = (exercise, state) => state.picked.map(index => exercise.tokens[index]).join(' ');

function check(exercise, state) {
  if (!ready(exercise, state)) return;
  if (exercise.type === 'choice') state.result = state.choice === exercise.answer ? 'exact' : 'wrong';
  else state.result = compareAnswer(exercise.type === 'order' ? sentence(exercise, state) : state.value, exercise.accept);
  if (done.value === props.exercises.length) emit('result', { score: score.value, total: props.exercises.length });
}
function retry(index) { states.value[index] = blank(); }
function restart() { states.value = props.exercises.map(blank); }
const feedback = { exact: '✓ 答對了。', accent: '✓ 拼字正確，但重音或變音符號不同，請看正確寫法。', wrong: '✗ 還不對。' };
</script>

<template>
  <section class="exercises">
    <div class="head"><div><span>PRACTICE</span><h2>本課練習</h2></div><p>{{ done }}/{{ exercises.length }} 題<template v-if="saved?.total"> · 上次 {{ saved.score }}/{{ saved.total }}</template></p></div>
    <div v-for="(exercise, index) in exercises" :key="exercise.id" class="item" :class="states[index].result">
      <h3><small>{{ index + 1 }}. {{ LABELS[exercise.type] }}</small>{{ exercise.question }}</h3>
      <p v-if="exercise.type === 'fill' && exercise.zh" class="hint">{{ exercise.zh }}</p>
      <div v-if="exercise.type === 'choice'" class="choices">
        <button v-for="(choice, choiceIndex) in exercise.choices" :key="choice" type="button" :disabled="Boolean(states[index].result)" :aria-pressed="states[index].choice === choiceIndex"
          :class="{ selected: states[index].choice === choiceIndex, correct: states[index].result && choiceIndex === exercise.answer, wrong: states[index].result && states[index].choice === choiceIndex && choiceIndex !== exercise.answer }"
          @click="states[index].choice = choiceIndex">{{ String.fromCharCode(65 + choiceIndex) }}. {{ choice }}</button>
      </div>
      <template v-else-if="exercise.type === 'order'">
        <p class="built" :lang="langCode">{{ sentence(exercise, states[index]) || '依序點選下方的字' }}</p>
        <div class="tokens">
          <button v-for="(token, tokenIndex) in exercise.tokens" :key="tokenIndex" type="button" :lang="langCode" :disabled="Boolean(states[index].result) || states[index].picked.includes(tokenIndex)" @click="states[index].picked.push(tokenIndex)">{{ token }}</button>
          <button v-if="states[index].picked.length && !states[index].result" type="button" class="undo" @click="states[index].picked.pop()">↩ 退回</button>
        </div>
      </template>
      <form v-else @submit.prevent="check(exercise, states[index])">
        <button v-if="exercise.type === 'dictation'" type="button" @click="emit('speak', exercise.accept[0])">🔊 播放</button>
        <button v-if="exercise.type === 'dictation'" type="button" @click="emit('speak', exercise.accept[0], 0.6)">🐢 慢速</button>
        <input v-model="states[index].value" :lang="langCode" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="Boolean(states[index].result)" :aria-label="`第 ${index + 1} 題答案`" :placeholder="`輸入${languageName}……`">
      </form>
      <button v-if="!states[index].result" type="button" class="primary" :disabled="!ready(exercise, states[index])" @click="check(exercise, states[index])">確認答案</button>
      <div v-else class="feedback" role="status">
        <p><b>{{ feedback[states[index].result] }}</b></p>
        <p v-if="exercise.accept">正確答案：<strong :lang="langCode">{{ exercise.accept.join('　或　') }}</strong> <button type="button" aria-label="朗讀正確答案" @click="emit('speak', exercise.type === 'fill' ? exercise.question.replace(/_{2,}/, exercise.accept[0]) : exercise.accept[0])">🔊</button></p>
        <p v-if="exercise.explanation">{{ exercise.explanation }}</p>
        <button v-if="states[index].result === 'wrong'" type="button" @click="retry(index)">再試一次</button>
      </div>
    </div>
    <p v-if="done === exercises.length && exercises.length > 1" class="total">本輪答對 {{ score }}/{{ exercises.length }} 題。<button type="button" @click="restart">全部重做</button></p>
  </section>
</template>

<style scoped>
.exercises{margin-top:24px;padding:25px;border:1px solid #eadfce;border-radius:18px;background:#fff}
.head{display:flex;justify-content:space-between;align-items:end;gap:12px}.head span{color:var(--label);font-weight:900;letter-spacing:.1em}.head h2{margin:4px 0}.head p{margin:0;color:#6b645d;font-weight:800}
.item{margin-top:16px;padding:18px;border:1px solid #e7ded2;border-left:5px solid #d6d3d1;border-radius:12px}.item.exact,.item.accent{border-left-color:#16a34a}.item.wrong{border-left-color:#dc2626}
h3{margin:0 0 10px;font-size:19px;line-height:1.6;white-space:pre-line}h3 small{display:block;color:#6b645d;font-size:13px}
.hint{margin:0 0 10px;color:#57534e}
button{padding:10px 14px;border:1px solid #d6d3d1;border-radius:9px;background:#fff;color:#27231d;cursor:pointer;font:inherit;font-weight:700}button:disabled{cursor:default}
.choices{display:grid;gap:8px;margin-bottom:12px}.choices button{text-align:left}.choices .selected{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}.choices .correct{background:#dcfce7;border-color:#16a34a}.choices .wrong{background:#fee2e2;border-color:#dc2626}
.built{min-height:30px;margin:0 0 10px;padding:12px;border-radius:9px;background:#faf7f2;font-size:18px}.tokens{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.tokens button:disabled{opacity:.35}.undo{color:#57534e}
form{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}input{flex:1;min-width:200px;padding:11px;border:1px solid #a8a29e;border-radius:9px;font-size:17px}
.primary{border-color:var(--button);background:var(--button);color:#fff}.primary:disabled{opacity:.45}
.feedback p{margin:6px 0;line-height:1.7}.total{margin:18px 0 0;font-weight:800}
</style>
