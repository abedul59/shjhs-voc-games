<script setup>
import { nextTick, ref } from 'vue';
import { QUIZ_LETTERS, emptyQuizQuestion, questionStem } from '~/utils/customNoteQuiz';

// 每個元素為 { id, question }，id 只用來讓畫面在刪除題目後正確對應。
const items = defineModel({ type: Array, required: true });
const list = ref(null);

async function addQuestion() {
  items.value.push({ id: Math.max(-1, ...items.value.map(item => item.id)) + 1, question: emptyQuizQuestion() });
  await nextTick();
  list.value.querySelector('.question-card:last-child textarea')?.focus();
}
function removeQuestion(item, index) {
  const stem = questionStem(item.question).slice(0, 30);
  if (!confirm(`確定要刪除第 ${index + 1} 題嗎？${stem ? `\n${stem}` : ''}`)) return;
  items.value = items.value.filter(other => other.id !== item.id);
}
</script>

<template>
  <div class="form-section">
    <h3>🎯 隨堂測驗（{{ items.length }} 題）</h3>
    <p v-if="!items.length" class="empty-hint">尚未建立題目，按下方按鈕新增。</p>
    <div ref="list">
      <div v-for="(item, index) in items" :key="item.id" class="question-card">
        <div class="card-top">
          <span class="number">第 {{ index + 1 }} 題</span>
          <button class="btn-remove" :aria-label="`刪除第 ${index + 1} 題`" @click="removeQuestion(item, index)">🗑️ 刪除</button>
        </div>
        <label>題幹<textarea v-model="item.question.question_text" rows="3" class="field"></textarea></label>
        <label>年份／出處（選填）<input v-model="item.question.exam_year" type="text" class="field" /></label>
        <div v-for="letter in QUIZ_LETTERS" :key="letter" class="option-card" :class="{ active: item.question.answer === letter.toUpperCase() }">
          <div class="option-top">
            <strong>{{ letter.toUpperCase() }}</strong>
            <input v-model="item.question[`opt_${letter}`]" type="text" class="field" :aria-label="`第 ${index + 1} 題選項 ${letter.toUpperCase()}`" placeholder="選項內容" />
            <label class="answer"><input v-model="item.question.answer" type="radio" :name="`answer-${item.id}`" :value="letter.toUpperCase()" /> 正確</label>
          </div>
          <textarea v-model="item.question[`exp_${letter}_text`]" rows="2" class="field" :aria-label="`第 ${index + 1} 題詳解 ${letter.toUpperCase()}`" placeholder="詳解..."></textarea>
          <input v-model.trim="item.question[`exp_${letter}_url`]" type="url" class="field" :aria-label="`第 ${index + 1} 題連結 ${letter.toUpperCase()}`" placeholder="相關連結（選填）https://" />
        </div>
      </div>
    </div>
    <button class="btn-add" @click="addQuestion">➕ 新增題目</button>
  </div>
</template>

<style scoped>
.form-section { background: white; padding: 25px; border-radius: 15px; border: 1px solid #e2e8f0; margin-bottom: 20px; }
.form-section h3 { margin: 0 0 20px; font-size: 18px; color: #1e293b; border-left: 5px solid var(--theme); padding-left: 12px; }
.empty-hint { color: #94a3b8; text-align: center; }
.question-card { margin-bottom: 24px; padding: 18px; border: 1px solid #cbd5e1; border-radius: 12px; background: #f8fafc; }
.question-card > label { display: block; margin-bottom: 12px; color: #475569; font-size: 14px; font-weight: bold; }
.card-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.number { padding: 4px 10px; border-radius: 6px; background: var(--theme); color: white; font-size: 13px; font-weight: bold; }
.btn-remove { padding: 5px 10px; border: 1px solid #fca5a5; border-radius: 6px; background: #fee2e2; color: #b91c1c; font-size: 13px; font-weight: bold; cursor: pointer; }
.field { width: 100%; margin-top: 6px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; background: white; font: inherit; font-size: 15px; font-weight: normal; line-height: 1.5; }
.option-card { margin-top: 12px; padding: 12px; border: 2px solid #e2e8f0; border-radius: 10px; background: white; }
.option-card.active { border-color: #22c55e; background: #f0fdf4; }
.option-top { display: flex; align-items: center; gap: 10px; }
.option-top .field { flex: 1; min-width: 0; margin: 0; }
.answer { display: flex; align-items: center; gap: 4px; flex-shrink: 0; font-size: 14px; font-weight: bold; cursor: pointer; }
.btn-add { width: 100%; padding: 12px; border: 2px dashed var(--theme); border-radius: 10px; background: var(--theme-light); color: var(--theme); font-size: 15px; font-weight: bold; cursor: pointer; }
@media (max-width: 768px) { .form-section { padding: 16px; } .question-card { padding: 12px; } }
</style>
