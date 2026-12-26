<script setup>
import { computed, ref } from 'vue';
import { safeNoteUrl } from '~/utils/customNoteImport';
import { QUIZ_LETTERS, questionStem } from '~/utils/customNoteQuiz';

const props = defineProps({ questions: { type: Array, required: true } });

const answers = ref({});
const opened = ref({});

const answeredCount = computed(() => Object.keys(answers.value).length);
const correctCount = computed(() => props.questions.filter((question, index) => question.answer && answers.value[index] === question.answer).length);
const accuracy = computed(() => (answeredCount.value ? `${Math.round((correctCount.value / answeredCount.value) * 100)}%` : '—'));
const expKeys = computed(() => props.questions.flatMap((_, index) => QUIZ_LETTERS.map(letter => `${index}-${letter}`)));
const allOpened = computed(() => expKeys.value.every(key => opened.value[key]));

function choose(index, letter) {
  // 第一次作答即批改，之後鎖定，正確率才有意義。
  if (answers.value[index] || !props.questions[index].answer) return;
  answers.value[index] = letter;
}
function optionState(question, index, letter) {
  const chosen = answers.value[index];
  if (!chosen) return '';
  if (letter === question.answer) return 'correct';
  return letter === chosen ? 'wrong' : '';
}
const toggleExp = key => { opened.value[key] = !opened.value[key]; };
const toggleAll = () => { opened.value = allOpened.value ? {} : Object.fromEntries(expKeys.value.map(key => [key, true])); };
function restart() {
  if (answeredCount.value && !confirm('確定要清除作答紀錄，重新測驗嗎？')) return;
  answers.value = {};
  opened.value = {};
}
</script>

<template>
  <div class="quiz">
    <div class="quiz-stats">
      <div class="stat"><small>已作答</small><strong>{{ answeredCount }} / {{ questions.length }}</strong></div>
      <div class="stat"><small>答對</small><strong>{{ correctCount }}</strong></div>
      <div class="stat"><small>正確率</small><strong>{{ accuracy }}</strong></div>
      <div class="stat-actions">
        <button @click="restart">🔄 重新測驗</button>
        <button @click="toggleAll">{{ allOpened ? '🙈 收合全部解析' : '👁️ 展開全部解析' }}</button>
      </div>
    </div>

    <article v-for="(question, index) in questions" :key="index" class="quiz-card">
      <div class="question-header">
        <span class="question-number">第 {{ index + 1 }} 題</span>
        <span v-if="question.exam_year" class="year-tag">{{ question.exam_year }}</span>
        <span v-if="!question.answer" class="year-tag">尚未設定正確答案，無法作答</span>
      </div>
      <h3 class="question-title">{{ questionStem(question) }}</h3>

      <div v-for="letter in QUIZ_LETTERS" :key="letter" class="option-row" :class="optionState(question, index, letter.toUpperCase())">
        <div class="option-main">
          <button class="option-button" :disabled="Boolean(answers[index]) || !question.answer" @click="choose(index, letter.toUpperCase())">
            <strong>{{ letter.toUpperCase() }}.</strong>
            <span>{{ question[`opt_${letter}`] }}</span>
          </button>
          <span v-if="optionState(question, index, letter.toUpperCase()) === 'correct'" class="result-badge correct-badge">✓ 正確答案</span>
          <span v-else-if="optionState(question, index, letter.toUpperCase()) === 'wrong'" class="result-badge wrong-badge">✗ 你的答案</span>
          <button class="toggle-btn" :aria-expanded="Boolean(opened[`${index}-${letter}`])" :aria-label="`第 ${index + 1} 題選項 ${letter.toUpperCase()} 解析`" @click="toggleExp(`${index}-${letter}`)">
            {{ opened[`${index}-${letter}`] ? '隱藏' : '解析' }}
          </button>
        </div>
        <div v-if="opened[`${index}-${letter}`]" class="explanation-box">
          <div class="exp-header">解析 {{ letter.toUpperCase() }}<span v-if="question.answer === letter.toUpperCase()" class="result-badge correct-badge">正確</span></div>
          <p class="exp-text">{{ question[`exp_${letter}_text`] || '暫無解析' }}</p>
          <a v-if="safeNoteUrl(question[`exp_${letter}_url`])" :href="safeNoteUrl(question[`exp_${letter}_url`])" target="_blank" rel="noopener noreferrer">🔗 相關連結</a>
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.quiz { display: flex; flex-direction: column; gap: 24px; color: #1e293b; }
.quiz-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 28px; padding: 16px 20px; border-radius: 12px; background: var(--theme-light); border: 1px solid var(--theme); }
.stat { display: flex; flex-direction: column; }
.stat small { color: #475569; font-size: 13px; }
.stat strong { font-size: 20px; }
.stat-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.stat-actions button { padding: 9px 14px; border: 1px solid var(--theme); border-radius: 8px; background: white; color: var(--theme); font-weight: bold; cursor: pointer; }
.quiz-card { border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; background: #fafaf9; }
.question-header { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.question-number, .year-tag { padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
.question-number { background: var(--theme); color: white; }
.year-tag { background: #e2e8f0; color: #475569; }
.question-title { margin: 0 0 16px; font-size: 18px; font-weight: 500; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.option-row { margin-top: 10px; background: white; border: 2px solid #e2e8f0; border-radius: 12px; }
.option-row.correct { border-color: #22c55e; background: #f0fdf4; }
.option-row.wrong { border-color: #ef4444; background: #fef2f2; }
.option-main { display: flex; align-items: center; gap: 10px; padding-right: 12px; }
.option-button { display: flex; flex: 1; gap: 8px; min-width: 0; padding: 14px; border: none; border-radius: 10px; background: none; color: inherit; font: inherit; font-size: 15px; line-height: 1.6; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; cursor: pointer; }
.option-button:hover:not(:disabled) { background: var(--theme-light); }
.option-button:disabled { cursor: default; }
.toggle-btn { flex-shrink: 0; padding: 7px 12px; border: none; border-radius: 6px; background: #e2e8f0; color: #334155; font-size: 12px; font-weight: bold; cursor: pointer; }
.result-badge { flex-shrink: 0; padding: 3px 8px; border-radius: 6px; color: white; font-size: 12px; font-weight: bold; }
.correct-badge { background: #15803d; }
.wrong-badge { background: #dc2626; }
.explanation-box { margin: 0 14px 14px; padding: 14px; border-radius: 8px; border-left: 4px solid var(--theme); background: var(--theme-light); }
.exp-header { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 14px; font-weight: bold; }
.exp-text { margin: 0; font-size: 14px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.explanation-box a { display: inline-block; margin-top: 8px; color: #2563eb; font-size: 14px; }
@media (max-width: 600px) {
  .quiz-card { padding: 14px 12px; }
  .quiz-stats { justify-content: space-between; padding: 14px; }
  .stat-actions { width: 100%; margin: 0; }
  .stat-actions button { flex: 1; padding: 10px 6px; }
  .option-main { flex-wrap: wrap; justify-content: flex-end; padding: 0 10px 10px; }
  .option-button { flex-basis: 100%; padding: 12px 4px 4px; }
}
</style>
