<script setup>
import { computed, ref } from 'vue';
import { holidayPages } from '~/lib/holiday-homework';

const props = defineProps({ metadata: { type: Object, required: true }, sections: { type: Object, required: true }, mode: { type: String, default: 'question' }, choiceColumns: { type: Number, default: 2 } });
const root = ref(null);
const pages = computed(() => holidayPages(props.sections));
const title = computed(() => `${props.metadata.schoolName} ${props.metadata.schoolYear}學年度 ${props.metadata.grade}年級英語${props.metadata.season}作業`);
const labels = ['A', 'B', 'C', 'D'];
const getPages = () => [...(root.value?.querySelectorAll('.holiday-sheet') || [])];
const fitsPages = () => getPages().every(page => {
  const content = page.querySelector('.questions');
  const footer = page.querySelector('footer');
  return content.getBoundingClientRect().bottom < footer.getBoundingClientRect().top - 5;
});
defineExpose({ getPages, fitsPages });
</script>

<template>
  <div ref="root" class="holiday-document">
    <article v-for="(page, pageIndex) in pages" :key="pageIndex" class="holiday-sheet" :style="{ '--choice-columns': choiceColumns }">
      <header>
        <h1>{{ title }}</h1>
        <div class="student-line"><span>班級：________　姓名：________________　座號：______</span><span>得分：________</span></div>
        <p>{{ metadata.subtitle }}</p>
      </header>
      <div class="questions">
        <section v-for="(item, index) in page" :key="item.id" class="item">
          <h2 v-if="item.sectionLabel">{{ item.sectionLabel }}</h2>
          <div v-if="item.type === 'writing'" class="writing-line"><b>{{ pages.slice(0, pageIndex).flat().length + index + 1 }}.</b><span>{{ item.prompt }}</span><span class="writing-answer">{{ mode === 'answer' ? item.answer : '________________________________' }}</span></div>
          <template v-else>
            <div class="stem"><b>{{ pages.slice(0, pageIndex).flat().length + index + 1 }}.</b><span class="choice-brace">（{{ mode === 'answer' ? labels[item.answerIndex] : '　' }}）</span><span>{{ item.prompt }}</span></div>
            <div class="choices"><span v-for="(option, optionIndex) in item.options" :key="optionIndex">({{ labels[optionIndex] }}) {{ option }}</span></div>
          </template>
        </section>
      </div>
      <footer>第 {{ pageIndex + 1 }} 頁／共 {{ pages.length }} 頁</footer>
    </article>
  </div>
</template>

<style scoped>
.holiday-document{display:grid;gap:18px;color:#000}.holiday-sheet{box-sizing:border-box;position:relative;width:210mm;height:297mm;margin:auto;padding:11mm 13mm;background:#fff;overflow:hidden;font-family:'Times New Roman','新細明體',serif;font-size:11pt;line-height:1.28}.holiday-sheet h1{margin:0;text-align:center;font-size:15pt;white-space:nowrap}.student-line{display:flex;justify-content:space-between;gap:5mm;margin:3mm 0 2mm;white-space:nowrap;font-size:10pt}.holiday-sheet header p{margin:2mm 0 5mm;text-align:center}.questions{display:grid;gap:3mm}.item{break-inside:avoid}.item h2{margin:1mm 0 2mm;font-size:12pt}.stem,.writing-line{display:flex;align-items:baseline;gap:2mm}.stem>b,.writing-line>b{min-width:7mm}.stem>span:last-child{flex:1;white-space:pre-wrap;overflow-wrap:anywhere}.choice-brace{min-width:12mm}.choices{display:grid;grid-template-columns:repeat(var(--choice-columns),minmax(0,1fr));gap:1mm 3mm;margin:1mm 0 0 20mm;font-size:10pt}.choices span{overflow-wrap:anywhere}.writing-line>span:nth-child(2){flex:1}.writing-answer{min-width:65mm}.holiday-sheet footer{position:absolute;bottom:6mm;left:0;right:0;text-align:center;font-size:9pt}
</style>
