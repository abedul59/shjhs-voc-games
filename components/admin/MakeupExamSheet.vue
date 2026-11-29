<script setup>
import { computed, ref } from 'vue';

const props = defineProps({
  metadata: { type: Object, required: true },
  questions: { type: Array, required: true },
  mode: { type: String, default: 'question' },
  choiceColumns: { type: Number, default: 2 }
});
const root = ref(null);
const labels = ['A', 'B', 'C', 'D'];
const pages = computed(() => [props.questions.slice(0, 10), props.questions.slice(10, 20)]);
const title = computed(() => `${props.metadata.schoolName}${props.metadata.schoolYear}學年度第${props.metadata.semester}學期 ${props.metadata.grade}年級 ${props.metadata.examTitle}`);
const titleUnits = computed(() => [...title.value].reduce((total, character) => total + (/\p{Script=Han}/u.test(character) ? 1 : 0.55), 0));
const titleFontPt = computed(() => Math.max(8, Math.min(14, 14 * 39 / Math.max(39, titleUnits.value))));
const getPages = () => [...root.value.querySelectorAll('.makeup-sheet')];
const fitsTwoPages = () => getPages().length === 2 && getPages().every(page => {
  const titleElement = page.querySelector('h1');
  const studentLine = page.querySelector('.student-line');
  const questionsElement = page.querySelector('.questions');
  const footerElement = page.querySelector('footer');
  return titleElement.scrollWidth <= titleElement.clientWidth + 1
    && studentLine.scrollWidth <= studentLine.clientWidth + 1
    && [...page.querySelectorAll('.choices span')].every(option => option.scrollWidth <= option.clientWidth + 1)
    && questionsElement.getBoundingClientRect().bottom <= footerElement.getBoundingClientRect().top - 8;
});
defineExpose({ getPages, fitsTwoPages });
</script>

<template>
  <div ref="root" class="makeup-document">
    <article v-for="(page, pageIndex) in pages" :key="pageIndex" class="makeup-sheet" :class="{ 'four-options': choiceColumns === 4 }" :style="{ '--option-columns': choiceColumns, '--title-font-size': `${titleFontPt}pt` }">
      <header>
        <h1>{{ title }}</h1>
        <div class="student-line"><span>班級：________　姓名：________________　座號：______</span><span>得分：________／100</span></div>
        <p>選擇題共 20 題，每題 5 分。請將正確選項填入題目前的（　）。</p>
      </header>
      <div class="questions">
        <section v-for="(question, index) in page" :key="question.id" class="question">
          <div class="stem"><strong class="answer-brace">{{ mode === 'question' ? '（　）' : '（' + (labels[question.answerIndex] || '？') + '）' }}</strong><b>{{ pageIndex * 10 + index + 1 }}.</b><span>{{ question.prompt }}</span></div>
          <div class="choices"><span v-for="(option, optionIndex) in question.options" :key="optionIndex">({{ labels[optionIndex] }}) {{ option }}</span></div>
        </section>
      </div>
      <footer>第 {{ pageIndex + 1 }} 頁／共 2 頁</footer>
    </article>
  </div>
</template>

<style scoped>
.makeup-document{display:grid;gap:18px;color:#000}.makeup-sheet{box-sizing:border-box;position:relative;width:210mm;height:297mm;margin:auto;padding:12mm 14mm;background:#fff;overflow:hidden;font-family:'Times New Roman','新細明體',serif;font-size:11.5pt;line-height:1.3}.makeup-sheet h1{margin:0;text-align:center;font-size:var(--title-font-size);white-space:nowrap}.student-line{display:flex;justify-content:space-between;align-items:baseline;gap:3mm;margin:3mm 0 2mm;font-size:10.5pt;white-space:nowrap}.makeup-sheet header p{margin:2mm 0 6mm}.questions{display:grid;gap:4mm}.question{break-inside:avoid}.stem{display:flex;align-items:baseline;gap:2mm}.stem span{flex:1;white-space:pre-wrap;overflow-wrap:anywhere}.answer-brace{min-width:11mm;font-family:'新細明體',serif}.choices{display:grid;grid-template-columns:repeat(var(--option-columns),minmax(0,1fr));gap:1mm 3mm;margin:1mm 0 0 20mm;font-size:11pt}.four-options .choices{font-size:10pt}.choices span{white-space:nowrap}.makeup-sheet footer{position:absolute;bottom:6mm;left:0;right:0;text-align:center;font-size:9pt}
</style>
