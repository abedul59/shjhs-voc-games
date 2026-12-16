<script setup>
import { onUnmounted, ref } from 'vue';

const props = defineProps({ question: { type: Object, required: true }, number: { type: Number, required: true } });
const emit = defineEmits(['mistake', 'solved']);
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
  Object.assign(flyingBrick.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(flyingBrick);
  activeAnimation = flyingBrick.animate([
    { transform: 'translate(0, 0) scale(1)' },
    { transform: `translate(${to.left - from.left + (to.width - from.width) / 2}px, ${to.top - from.top + (to.height - from.height) / 2}px) scale(${Math.min(1, to.width / from.width)})` }
  ], { duration: 520, easing: 'cubic-bezier(.22,.8,.25,1)' });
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
    <p class="brick-sentence"><b>{{ number }}.</b> {{ question.gap.before }}<span ref="gap" class="brick-gap" :class="{ joined: solved }">{{ solved ? question.gap.answer : '＿＿＿' }}</span>{{ question.gap.after }}</p>
    <div class="brick-options">
      <button v-for="(option, index) in question.options" :key="index" :ref="el => { optionElements[index] = el; }"
        type="button" class="brick-option retro-element"
        :class="{ removed: removed.has(index) || (option.correct && (flying || solved)) }"
        :disabled="removed.has(index) || flying || solved" @click="choose(option, index)">
        <b>({{ 'ABCD'[index] }})</b> {{ option.text }}
      </button>
    </div>
    <p class="brick-status" role="status">{{ message }}</p>
  </li>
</template>

<style scoped>
.brick-question { padding: clamp(.65rem, 2vw, 1.15rem); background: var(--box-bg, #fff); border: 2px solid var(--border-color, #333); border-radius: 10px; min-width: 0; }
.brick-sentence { margin: 0 0 .75rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.brick-sentence b { margin-right: .35rem; }
.brick-gap { display: inline-block; min-width: 3.5ch; padding-inline: .25em; color: var(--primary-color); text-align: center; }
.brick-gap.joined { color: var(--success-color); font-weight: 800; animation: merge-in 220ms ease-out; }
.brick-options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.brick-option { box-sizing: border-box; min-width: 0; min-height: 44px; padding: .45rem; border: 2px solid var(--border-color, #333); border-radius: 6px; background: var(--btn-primary-bg, #cfe4ff); color: var(--text-main, #20242a); cursor: pointer; overflow-wrap: anywhere; transition: opacity .2s, transform .2s; }
.brick-option.removed { opacity: 0; transform: scale(.65); pointer-events: none; }
.brick-status { min-height: 1.25em; margin: .45rem 0 0; font-size: .85rem; }
@keyframes merge-in { from { transform: scale(1.18); } to { transform: scale(1); } }
@media (max-width: 700px) { .brick-options { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media (prefers-reduced-motion: reduce) { .brick-option { transition: none; } .brick-gap.joined { animation: none; } }
</style>

<style>
.flying-answer-brick { position: fixed; z-index: 1000; display: grid; place-items: center; box-sizing: border-box; border-radius: 6px; border: 2px solid var(--border-color, #444); color: var(--text-main, #20242a); background: var(--btn-primary-bg, #cfe4ff); font-weight: 800; pointer-events: none; }
</style>
