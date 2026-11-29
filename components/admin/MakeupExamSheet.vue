<script setup>
import { computed, ref } from 'vue';

const props = defineProps({
  metadata: { type: Object, required: true },
  questions: { type: Array, required: true },
  mode: { type: String, default: 'question' }
});
const root = ref(null);
const labels = ['A', 'B', 'C', 'D'];
const pages = computed(() => [props.questions.slice(0, 10), props.questions.slice(10, 20)]);
defineExpose({ getPages: () => [...root.value.querySelectorAll('.makeup-sheet')] });
</script>

<template>
  <div ref="root" class="makeup-document">
    <article v-for="(page, pageIndex) in pages" :key="pageIndex" class="makeup-sheet">
      <header>
        <h1>{{ metadata.schoolName }}{{ metadata.schoolYear }}學年度第{{ metadata.semester }}學期 {{ metadata.grade }}年級 {{ metadata.examTitle }}</h1>
        <div class="sheet-kind">{{ mode === 'bank' ? '題庫卷' : mode === 'answer' ? '正確答案卷' : '題目卷' }}</div>
        <div class="student-line">{{ metadata.grade }}年　　班　座號　　　姓名　　　　　　　　　</div>
        <p>選擇題共 20 題，每題 5 分。請將正確選項填入題目前的 {　}。</p>
      </header>
      <div class="questions">
        <section v-for="(question, index) in page" :key="question.id" class="question">
          <div class="stem"><strong class="answer-brace">{{ mode === 'question' ? '{　}' : '{' + (labels[question.answerIndex] || '？') + '}' }}</strong><b>{{ pageIndex * 10 + index + 1 }}.</b><span>{{ question.prompt }}</span></div>
          <div class="choices"><span v-for="(option, optionIndex) in question.options" :key="optionIndex">({{ labels[optionIndex] }}) {{ option }}</span></div>
        </section>
      </div>
      <footer>第 {{ pageIndex + 1 }} 頁／共 2 頁</footer>
    </article>
  </div>
</template>

<style scoped>
.makeup-document{display:grid;gap:18px;color:#000}.makeup-sheet{box-sizing:border-box;position:relative;width:210mm;height:297mm;margin:auto;padding:12mm 14mm;background:#fff;overflow:hidden;font-family:'Times New Roman','新細明體',serif;font-size:12pt;line-height:1.35}.makeup-sheet h1{margin:0;text-align:center;font-size:15pt}.sheet-kind{text-align:center;font-size:14pt;font-weight:700;margin:2mm 0}.student-line{text-align:right;margin:2mm 0}.makeup-sheet header p{margin:3mm 0 7mm}.questions{display:grid;gap:5mm}.question{break-inside:avoid}.stem{display:flex;align-items:baseline;gap:2mm}.stem span{flex:1;white-space:pre-wrap}.answer-brace{min-width:11mm;font-family:'新細明體',serif}.choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1mm 4mm;margin:1.5mm 0 0 20mm}.choices span{overflow-wrap:anywhere}.makeup-sheet footer{position:absolute;bottom:6mm;left:0;right:0;text-align:center;font-size:9pt}
</style>
