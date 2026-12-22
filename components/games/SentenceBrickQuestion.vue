<script setup>
import { onUnmounted, ref } from 'vue';

const props = defineProps({ question: { type: Object, required: true }, number: { type: Number, required: true } });
const emit = defineEmits(['mistake', 'solved', 'shatter', 'launch']);
const removed = ref(new Set());
const solved = ref(false);
const flying = ref(false);
const gap = ref(null);
const optionElements = [];
const startedAt = ref(null);
const message = ref('');
let activeAnimation;
let flyingBrick;

function finish() {
  if (solved.value) return;
  flying.value = false;
  solved.value = true;
  message.value = '配對完成';
  emit('solved', Math.max(0, (Date.now() - startedAt.value) / 1000));
}

function flyAnswer() {
  const index = props.question.options.findIndex(option => option.correct);
  const source = optionElements[index];
  const target = gap.value;
  if (!source || !target || !source.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
    return;
  }
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  flying.value = true;
  flyingBrick = document.createElement('span');
  flyingBrick.className = 'flying-answer-brick';
  flyingBrick.textContent = props.question.gap.answer;
  const sourceFont = getComputedStyle(source);
  Object.assign(flyingBrick.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, fontSize: sourceFont.fontSize, fontFamily: sourceFont.fontFamily });
  document.body.append(flyingBrick);
  emit('launch');
  const x = to.left - from.left + (to.width - from.width) / 2;
  const y = to.top - from.top + (to.height - from.height) / 2;
  activeAnimation = flyingBrick.animate([
    { transform: 'translate(0, 0) scale(1)' },
    { transform: `translate(${x * .42}px, ${y * .42 - 24}px) rotate(-9deg) scale(1.12)`, offset: .48 },
    { transform: `translate(${x}px, ${y}px) scale(${Math.min(1, to.width / from.width)})` }
  ], { duration: 620, easing: 'cubic-bezier(.22,.8,.25,1)' });
  activeAnimation.onfinish = () => {
    flyingBrick?.remove();
    finish();
  };
}

function choose(option, index) {
  if (solved.value || flying.value || removed.value.has(index)) return;
  startedAt.value ??= Date.now();
  if (option.correct) {
    message.value = '這是正確答案，請把其他磚塊消掉。';
    emit('mistake');
    return;
  }
  removed.value.add(index);
  emit('shatter');
  message.value = `已消去 ${removed.value.size}／3 個磚塊`;
  if (removed.value.size === 3) flyAnswer();
}

onUnmounted(() => {
  activeAnimation?.cancel();
  flyingBrick?.remove();
});
</script>

<template>
  <li class="brick-question" :class="{ solved }">
    <div class="brick-prompt">
      <p class="brick-sentence"><b>{{ number }}.</b> {{ question.gap.before }}<span ref="gap" class="brick-gap" :class="{ joined: solved }">{{ solved ? question.gap.answer : '_____' }}</span>{{ question.gap.after }}</p>
      <p class="brick-status" role="status">{{ message }}</p>
    </div>
    <div class="brick-options">
      <div v-for="(option, index) in question.options" :key="index" class="brick-slot">
        <button :ref="el => { optionElements[index] = el; }"
          type="button" class="brick-option retro-element"
          :class="{ shattered: removed.has(index), departed: option.correct && (flying || solved) }"
          :disabled="removed.has(index) || flying || solved" @click="choose(option, index)">
          <b>({{ 'ABCD'[index] }})</b><span>{{ option.text }}</span>
        </button>
        <span v-if="removed.has(index)" class="brick-fragments" aria-hidden="true">
          <i v-for="piece in 6" :key="piece" :style="{ '--angle': `${piece * 60}deg` }"></i>
        </span>
      </div>
    </div>
  </li>
</template>

<style scoped>
.brick-question {
  display: grid;
  grid-template-columns: minmax(0, 46fr) minmax(0, 54fr);
  align-items: center;
  gap: clamp(4px, 1vw, 12px);
  padding: 4px clamp(4px, 1vw, 12px);
  background: var(--box-bg, #fff);
  border: 2px solid var(--border-color, #333);
  border-radius: 8px;
}
.brick-prompt { min-width: 0; }
.brick-sentence { margin: 0; font: 650 var(--sentence-size, 1rem) / var(--sentence-line-height, 1.32) var(--sentence-font, system-ui); white-space: pre-wrap; overflow-wrap: anywhere; }
.brick-sentence b { margin-right: .25rem; }
.brick-gap { display: inline-block; min-width: 3.5ch; padding-inline: .2em; color: var(--primary-color); text-align: center; }
.brick-gap.joined { color: var(--success-color); font-weight: 800; animation: merge-in 420ms ease-out; }
.brick-options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.brick-slot { display: grid; position: relative; min-width: 0; }
.brick-option { display: flex; align-items: center; justify-content: center; gap: .25em; min-width: 0; min-height: 44px; padding: 4px 6px; font: 750 var(--sentence-size, 1rem) / var(--sentence-line-height, 1.32) var(--sentence-font, system-ui); border: 2px solid var(--border-color, #333); border-radius: 6px; background: var(--btn-primary-bg, #cfe4ff); color: var(--text-main, #20242a); cursor: pointer; overflow-wrap: anywhere; }
.brick-option b { flex: none; }
.brick-option span { min-width: 0; }
.brick-option.departed { visibility: hidden; }
.brick-option.shattered { opacity: 0; animation: collapse-brick 250ms ease-out; }
.brick-fragments { position: absolute; inset: 0; pointer-events: none; }
.brick-fragments i {
  position: absolute; top: 50%; left: 50%; width: 7px; height: 6px;
  background: #f5a623; border: 1px solid #814207; opacity: 0;
  animation: scatter-brick 420ms ease-out;
}
.brick-status { margin: 2px 0 0; font-size: .875rem; line-height: 1.25; }
.brick-status:empty { margin: 0; }
@keyframes collapse-brick {
  from { opacity: 1; transform: scale(1.06); }
  to { opacity: 0; transform: scale(.45) rotate(-12deg); }
}
@keyframes scatter-brick {
  from { opacity: 1; transform: rotate(var(--angle)) translateX(3px); }
  to { opacity: 0; transform: rotate(var(--angle)) translateX(33px) rotate(130deg) scale(.35); }
}
@keyframes merge-in {
  0% { transform: scale(.85); background: #ffefaa; box-shadow: 0 0 12px 4px #ffce56; }
  40% { transform: scale(1.15); }
  100% { transform: scale(1); box-shadow: 0 0 0 transparent; }
}
@media (max-width: 700px) {
  .brick-question { grid-template-columns: minmax(0, 1fr); gap: .45rem; padding: .5rem; }
  .brick-options { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem; }
}
@media (prefers-reduced-motion: reduce) {
  .brick-option.shattered, .brick-fragments i, .brick-gap.joined { animation: none; }
}
</style>

<style>
.flying-answer-brick { position: fixed; z-index: 1000; display: grid; place-items: center; box-sizing: border-box; border-radius: 6px; border: 2px solid var(--border-color, #444); color: var(--text-main, #20242a); background: var(--btn-primary-bg, #cfe4ff); font-weight: 800; box-shadow: 0 0 16px 4px #ffcf59; pointer-events: none; }
</style>
