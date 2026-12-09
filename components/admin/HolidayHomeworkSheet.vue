<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { holidayItems } from '~/lib/holiday-homework';

const props = defineProps({ metadata: { type: Object, required: true }, sections: { type: Object, required: true }, mode: { type: String, default: 'question' }, choiceColumns: { type: Number, default: 2 }, answerStyle: { type: String, default: 'marked' }, answerPageCount: { type: Number, default: 1 } });
const root = ref(null);
const pages = ref([]);
const ready = ref(false);
const title = computed(() => `${props.metadata.schoolName} ${props.metadata.schoolYear}學年度 ${props.metadata.grade}年級英語${props.metadata.season}作業`);
const labels = ['A', 'B', 'C', 'D'];
const isAnswerKey = computed(() => props.mode === 'answer' && props.answerStyle === 'key');
let sequence = 0;
let paginationJob = Promise.resolve();
const getPages = () => [...(root.value?.querySelectorAll('.holiday-sheet') || [])];
const pageFits = page => page.querySelector('.page-content').getBoundingClientRect().bottom <= page.querySelector('footer').getBoundingClientRect().top - 6;
const fitsPages = () => ready.value && getPages().every(pageFits);
const ensurePagination = async () => { await paginationJob; await nextTick(); };
const paginate = async () => {
  const current = ++sequence;
  ready.value = false;
  const items = holidayItems(props.sections);
  if (isAnswerKey.value) {
    const count = props.answerPageCount === 2 ? 2 : 1;
    const perPage = Math.ceil(items.length / count);
    pages.value = Array.from({ length: count }, (_, index) => items.slice(index * perPage, (index + 1) * perPage));
    await nextTick();
    if (current === sequence) ready.value = true;
    return;
  }
  pages.value = items.length ? [items] : [];
  await nextTick();
  for (let index = 0; index < pages.value.length && current === sequence; index++) {
    const page = getPages()[index];
    if (!page) break;
    const limit = page.querySelector('footer').getBoundingClientRect().top - 6;
    const elements = [...page.querySelectorAll('.item')];
    const firstOverflow = elements.findIndex(element => element.getBoundingClientRect().bottom > limit);
    if (firstOverflow < 0 || firstOverflow === 0) continue;
    const next = pages.value[index].slice(firstOverflow);
    pages.value[index] = pages.value[index].slice(0, firstOverflow);
    pages.value.splice(index + 1, 0, next);
    await nextTick();
  }
  if (current === sequence) ready.value = true;
};
watch(() => [props.sections, props.mode, props.choiceColumns, props.answerStyle, props.answerPageCount, props.metadata],
  () => { paginationJob = paginate(); }, { immediate: true, deep: true, flush: 'post' });
defineExpose({ getPages, fitsPages, ensurePagination });
</script>

<template>
  <div ref="root" class="holiday-document">
    <article v-for="(page, pageIndex) in pages" :key="pageIndex" class="holiday-sheet" :style="{ '--choice-columns': choiceColumns }">
      <header v-if="pageIndex === 0">
        <h1>{{ title }}{{ isAnswerKey ? '－答案表' : '' }}</h1>
        <template v-if="!isAnswerKey"><div class="student-line"><span>班級：________　姓名：________________　座號：______</span><span>得分：________</span></div><p>{{ metadata.subtitle }}</p></template>
      </header>
      <div v-if="isAnswerKey" class="page-content answer-grid" :class="{ 'two-page-key': answerPageCount === 2 }">
        <div v-for="item in page" :key="item.id" class="answer-entry"><b>{{ item.number }}.</b><span>{{ item.type === 'writing' ? item.answer : labels[item.answerIndex] }}</span></div>
      </div>
      <div v-else class="page-content questions">
        <section v-for="item in page" :key="item.id" class="item">
          <h2 v-if="item.sectionLabel">{{ item.sectionLabel }}</h2>
          <div v-if="item.type === 'writing'" class="writing-line"><b>{{ item.number }}.</b><span>{{ item.prompt }}</span><span class="writing-answer">{{ mode === 'answer' ? item.answer : '________________________________' }}</span></div>
          <template v-else>
            <div class="stem"><span class="choice-brace">（{{ mode === 'answer' ? labels[item.answerIndex] : '　' }}）</span><b>{{ item.number }}.</b><span>{{ item.prompt }}</span></div>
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
.answer-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-content:start;gap:2mm 4mm;margin-top:6mm;font-size:10.5pt}.answer-grid.two-page-key{grid-template-columns:repeat(3,minmax(0,1fr))}.answer-entry{display:flex;gap:2mm;overflow-wrap:anywhere}.answer-entry b{min-width:8mm}
</style>
