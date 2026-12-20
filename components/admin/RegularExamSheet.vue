<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { guirenExamTitle } from '~/lib/guiren-exam';
import { groupTitle, writtenTitle } from '~/lib/regular-exam-sections';
import { choiceColumnCount } from '~/lib/regular-exam-choice-layout';
import { FLOW_PAGE_CAPACITY, paginateExamGroups } from '~/lib/regular-exam-flow';

const props = defineProps({ data: { type: Object, required: true }, answerMode: Boolean, blankMode: Boolean });
const root = ref(null);
const readingOnly = computed(() => props.data.part === 'reading');
const ordinalOffset = computed(() => readingOnly.value ? 1 : 4);

const labels = ['A', 'B', 'C', 'D'];
const flowCapacity = ref(FLOW_PAGE_CAPACITY);
let visibilityObserver;
let calibrationTimer;
let calibrationVersion = 0;

const choiceQuestions = computed(() => [
  ...props.data.listening.image,
  ...props.data.listening.basic,
  ...props.data.listening.comprehension,
  ...props.data.grammarQuestions,
  ...props.data.groups.flatMap(group => group.questions)
].sort((a, b) => a.number - b.number));
const answerEntries = section => {
  if (section.type === 'translation' || section.title === '翻譯填充') {
    return section.items.flatMap((item, index) => {
      const entries = String(item.answer || '').split('　').map(part => {
      const match = part.match(/^(\d+)\.\s*(.*)$/);
      return match ? { number: match[1], answer: match[2] } : null;
      }).filter(Boolean);
      return entries.length ? entries : [{ number: index + 1, answer: item.answer }];
    });
  }
  return section.items.map((item, index) => ({ number: index + 1, answer: item.answer }));
};
const answerColumns = computed(() => props.data.metadata.grade === '7' ? 6 : 5);
const answerCellHeight = 11;
const answerPages = computed(() => {
  const sections = [
    { id: 'vocabulary', title: writtenTitle('單字與文意字彙', props.data.groups, 0, ordinalOffset.value), entries: props.data.nonChoice.vocabulary.map((item, index) => ({ number: index + 1, answer: item.answer })) },
    ...props.data.nonChoice.sections.map((section, index) => ({ id: section.id, title: writtenTitle(section.title, props.data.groups, index + 1, ordinalOffset.value), entries: answerEntries(section) }))
  ];
  const pages = [];
  let current = { sections: [], usedHeight: 0, showFooter: false };
  const flush = () => { if (current.sections.length) pages.push(current); current = { sections: [], usedHeight: 0, showFooter: false }; };
  const maxHeight = props.blankMode ? 195 : 180;
  sections.forEach(section => {
    let offset = 0;
    while (offset < section.entries.length) {
      const availableRows = Math.floor((maxHeight - current.usedHeight - 7) / answerCellHeight);
      if (availableRows < 1) { flush(); continue; }
      const available = availableRows * answerColumns.value;
      const entries = section.entries.slice(offset, offset + available);
      current.sections.push({ ...section, entries, continued: offset > 0 });
      current.usedHeight += 7 + Math.ceil(entries.length / answerColumns.value) * answerCellHeight;
      offset += entries.length;
    }
  });
  flush();
  if (!pages.length) pages.push(current);
  if (props.blankMode && !readingOnly.value) {
    pages.at(-1).showScoreBoxes = true;
  } else {
    let offset = 0;
    let page = pages.at(-1);
    while (offset < choiceQuestions.value.length) {
      const capacity = Math.floor((245 - page.usedHeight - 12) / 5) * 5;
      if (capacity <= 0) {
        page = { sections: [], usedHeight: 0 };
        pages.push(page);
        continue;
      }
      page.showFooter = true;
      page.choiceEntries = choiceQuestions.value.slice(offset, offset + capacity);
      offset += page.choiceEntries.length;
      if (offset < choiceQuestions.value.length) {
        page = { sections: [], usedHeight: 0 };
        pages.push(page);
      }
    }
  }
  return pages;
});

const writtenFlowSections = computed(() => [
  ...(props.data.nonChoice.vocabulary.length ? [{
    id: 'vocabulary', title: writtenTitle('單字與文意字彙', props.data.groups, 0, ordinalOffset.value),
    items: props.data.nonChoice.vocabulary.map((item, index) => ({ ...item, number: index + 1 }))
  }] : []),
  ...props.data.nonChoice.sections.map((section, index) => ({
    ...section, title: writtenTitle(section.title, props.data.groups, index + 1, ordinalOffset.value),
    items: section.items.map((item, itemIndex) => ({ ...item, number: itemIndex + 1 }))
  }))
]);
const flowPages = computed(() => {
  const groups = readingOnly.value
    ? [{ id: 'grammar', type: 'single', questions: props.data.grammarQuestions }, ...props.data.groups]
    : props.data.groups;
  return paginateExamGroups(groups, props.data.questionCounts?.translationBlankWidth, flowCapacity.value, writtenFlowSections.value);
});
const answerRows = entries => Array.from({ length: Math.ceil(entries.length / 10) }, (_, index) => entries.slice(index * 10, (index + 1) * 10));

const preparePages = async () => {
  if (props.answerMode || props.blankMode || !root.value || !root.value.clientWidth) return;
  const version = ++calibrationVersion;
  let lower = 80;
  let upper = 320;
  let best = lower;
  while (lower <= upper) {
    const candidate = Math.floor((lower + upper) / 2);
    flowCapacity.value = candidate;
    await nextTick();
    if (version !== calibrationVersion) return;
    const columns = [...root.value.querySelectorAll('.flow-columns')];
    const fits = columns.every(column => column.scrollWidth <= column.clientWidth + 2 && column.scrollHeight <= column.clientHeight + 2);
    if (fits) { best = candidate; lower = candidate + 1; }
    else upper = candidate - 1;
  }
  flowCapacity.value = best;
  await nextTick();
};
const scheduleCalibration = () => {
  if (typeof window === 'undefined') return;
  window.clearTimeout(calibrationTimer);
  calibrationTimer = window.setTimeout(preparePages, 100);
};
watch(() => props.data, scheduleCalibration, { deep: true, flush: 'post' });
onMounted(() => {
  scheduleCalibration();
  visibilityObserver = new MutationObserver(scheduleCalibration);
  visibilityObserver.observe(root.value, { attributes: true, attributeFilter: ['style'] });
});
onUnmounted(() => { calibrationVersion += 1; window.clearTimeout(calibrationTimer); visibilityObserver?.disconnect(); });

const questionPageCount = computed(() => flowPages.value.length + Number(!readingOnly.value));
defineExpose({ getPages: () => [...root.value.querySelectorAll('.regular-exam-page')], preparePages });
</script>

<template>
  <div ref="root" class="regular-exam-document">
    <AdminGuirenListeningSheet v-if="data.part === 'listening'" :data="data" :answer-mode="answerMode" :blank-mode="blankMode" />
    <template v-else-if="!answerMode && !blankMode">
      <article v-if="!readingOnly" class="regular-exam-page b4-page">
        <header class="exam-header">
          <h1>{{ data.metadata.schoolName }}{{ data.metadata.schoolYear }}學年度第{{ data.metadata.semester }}學期{{ data.metadata.grade }}年級第{{ data.metadata.examNumber }}次定期評量　英語科　題目卷</h1>
          <p>{{ data.metadata.grade }}年　　班　座號　　　姓名　　　　　　　　　</p>
        </header>
        <div class="two-columns front-columns">
          <section>
            <h2>第一部分：選擇題【請在電腦答案卡上作答】{{ data.preset.choicePercent }}%</h2>
            <h2>聽力素養測驗 20%</h2>
            <h3>一、辨識句意：根據聽到的內容，選出符合描述的圖片。（{{ data.sectionPoints?.image ?? 5 }} 分）</h3>
            <div v-for="item in data.listening.image" :key="item.number" class="image-question">
              <b>{{ item.number }}</b>
              <div v-for="(choice,index) in item.choices" :key="index" class="image-choice">
                <span>({{ labels[index] }}) {{ choice.text }}</span>
                <img v-if="choice.image" :src="choice.image" alt="聽力選項圖片">
                <em v-else>貼上圖片</em>
              </div>
            </div>
            <h3>二、基本問答：選出最適合的回應或問句。（{{ data.sectionPoints?.basic ?? 5 }} 分）</h3>
            <div v-for="question in data.listening.basic" :key="question.number" class="mcq"><b class="question-number">{{ question.number }}.</b><span v-if="question.stem?.trim()" class="question-stem">{{ question.stem }}</span><div class="mcq-options" :style="{ '--choice-columns': choiceColumnCount(question) }"><span v-for="(choice,index) in question.choices" :key="index">({{ labels[index] }}) {{ choice }}</span></div></div>
          </section>
          <section>
            <h3>三、言談理解：選出最適合的答案。（{{ data.sectionPoints?.comprehension ?? 10 }} 分）</h3>
            <div v-for="question in data.listening.comprehension" :key="question.number" class="mcq"><b class="question-number">{{ question.number }}.</b><span v-if="question.stem?.trim()" class="question-stem">{{ question.stem }}</span><div class="mcq-options" :style="{ '--choice-columns': choiceColumnCount(question) }"><span v-for="(choice,index) in question.choices" :key="index">({{ labels[index] }}) {{ choice }}</span></div></div>
            <h3>四、文法、字彙和對話選擇（{{ data.sectionPoints?.grammar ?? 0 }} 分）</h3>
            <div v-for="question in data.grammarQuestions" :key="question.number" class="mcq compact"><b class="question-number">{{ question.number }}.</b><span v-if="question.stem?.trim()" class="question-stem">{{ question.stem }}</span><div class="mcq-options" :style="{ '--choice-columns': choiceColumnCount(question, 'four') }"><span v-for="(choice,index) in question.choices" :key="index">({{ labels[index] }}) {{ choice }}</span></div></div>
          </section>
        </div>
        <footer>第 1 頁／共 {{ questionPageCount }} 頁</footer>
      </article>

      <article v-for="(page,pageIndex) in flowPages" :key="pageIndex" class="regular-exam-page b4-page flow-page" :class="{ 'landscape-reading': readingOnly }">
        <header v-if="readingOnly && pageIndex === 0" class="exam-header guiren-reading-header">
          <h1>{{ guirenExamTitle(data, '題目卷') }}</h1>
          <p>{{ data.metadata.grade }} 年＿＿班　＿＿號　姓名＿＿＿＿＿＿＿＿</p>
          <div><span v-if="data.metadata.examScope">考試範圍：{{ data.metadata.examScope }}</span><span>本試卷共 {{ questionPageCount }} 頁（答案畫在答案卡上）</span></div>
          <p v-if="data.metadata.pointsNote">{{ data.metadata.pointsNote }}</p>
        </header>
        <header v-else class="exam-header small"><h1>{{ data.metadata.schoolName }}　{{ data.metadata.grade }}年級英語科定期評量</h1></header>
        <div class="flow-columns">
          <section v-for="group in page" :key="group.id" class="flow-group">
            <template v-if="group.kind === 'written'"><h2 v-if="group.showPartTitle">第二部分：非選擇題【請在答案卷作答】{{ data.preset.nonChoicePercent }}%</h2><h3>{{ group.title }}{{ group.continued ? '（續）' : `（${data.sectionPoints?.[group.sectionId] ?? 0} 分）` }}</h3><p v-if="group.instructions" class="written-instructions">{{ group.instructions }}</p><div v-for="item in group.items" :key="item.id || item.number" class="written-item">{{ item.number }}. {{ item.prompt }}</div></template>
            <div v-else-if="group.kind === 'end'" class="flow-end">考題結束。答案請寫在答案卷上。</div>
            <template v-else>
            <h2 v-if="group.type === 'single'">一、選擇題（單題）{{ group.continued ? '（續）' : '　請選出最適當的答案' }}</h2>
            <h2 v-else>{{ group.continued ? `題組 ${data.groups.slice(0, group.groupIndex).filter(item => item.type === group.type).length + 1}（續）` : groupTitle(group, group.groupIndex, data.groups, ordinalOffset) }}{{ group.continued ? '' : `（${data.sectionPoints?.[group.originalId] ?? 0} 分）` }}</h2>
            <div v-if="group.layout.blocks.length || group.layout.title" class="passage" :class="`passage-${group.layout.mode}`"><h3 v-if="group.layout.title" class="passage-title">{{ group.layout.title }}</h3><template v-if="group.layout.mode === 'dialogue'"><p v-for="(turn,index) in group.layout.blocks" :key="index" class="dialogue-turn"><strong v-if="turn.speaker">{{ turn.speaker }}:</strong> {{ turn.text }}</p></template><template v-else><p v-for="(paragraph,index) in group.layout.blocks" :key="index">{{ paragraph }}</p></template></div>
            <div v-if="group.images?.some(Boolean)" class="reading-images"><img v-for="(source,index) in group.images.filter(Boolean)" :key="index" :src="source" alt="閱讀測驗圖片"></div>
            <div v-if="group.glossary" class="glossary">{{ group.glossary }}</div>
            <div v-for="question in group.questions" :key="question.number" class="mcq"><b class="question-number">{{ readingOnly ? '（　）' : '' }}{{ question.number }}.</b><span v-if="question.stem?.trim()" class="question-stem">{{ question.stem }}</span><div class="mcq-options" :style="{ '--choice-columns': choiceColumnCount(question) }"><span v-for="(choice,index) in question.choices" :key="index" class="mcq-choice">({{ labels[index] }}) {{ choice }}<img v-if="question.choiceImages?.[index]" :src="question.choiceImages[index]" :alt="`選項 ${labels[index]} 圖片`" class="mcq-choice-image"></span></div></div>
            </template>
          </section>
        </div>
        <footer>第 {{ pageIndex + (readingOnly ? 1 : 2) }} 頁／共 {{ questionPageCount }} 頁</footer>
      </article>

    </template>

    <template v-else>
      <article v-for="(page,pageIndex) in answerPages" :key="pageIndex" class="regular-exam-page a4-page answer-page" :style="{ '--answer-font-size': `${Math.max(8, Math.min(16, Number(data.metadata.answerFontSize) || 10))}pt`, '--answer-cell-height': `${answerCellHeight}mm` }">
        <header class="exam-header answer-header">
          <h1 v-if="readingOnly">{{ guirenExamTitle(data, blankMode ? '空白答案卷' : '解答卷') }}{{ pageIndex ? '（續）' : '' }}</h1>
          <h1 v-else>{{ data.metadata.schoolName }}{{ data.metadata.schoolYear }}學年度第{{ data.metadata.semester }}學期{{ data.metadata.grade }}年級第{{ data.metadata.examNumber }}次定期評量　英語科　{{ blankMode ? '答案卷' : '正確答案' }}{{ pageIndex ? '（續）' : '' }}</h1>
          <p v-if="blankMode">{{ data.metadata.grade }}年　　班　座號　　　姓名　　　　　　　　　</p>
        </header>
        <h2 v-if="!readingOnly || page.sections.length" class="answer-part-title">第二部分：非選擇題【請在答案卷上作答】{{ data.preset.nonChoicePercent }}%</h2>
        <div class="written-answer-flow">
          <section v-for="section in page.sections" :key="section.id + section.entries[0]?.number" class="answer-section"><h3>{{ section.title }}{{ section.continued ? '（續）' : '' }}（{{ data.sectionPoints?.[section.id] || 0 }} 分）</h3><div class="answer-cells" :style="{ '--answer-columns': answerColumns }"><div v-for="(item,index) in section.entries" :key="index" class="answer-cell"><small>{{ item.number }}</small><span>{{ blankMode ? '' : item.answer }}</span></div></div></section>
        </div>
        <template v-if="page.showFooter"><h2 class="answer-part-title">第一部分：選擇題 {{ data.preset.choicePercent }}%</h2><table v-if="readingOnly" class="guiren-answer-table"><tbody v-for="(row,index) in answerRows(page.choiceEntries)" :key="index"><tr><th v-for="item in row" :key="item.number">{{ item.number }}</th><td v-for="missing in 10 - row.length" :key="`number-${missing}`"></td></tr><tr><td v-for="item in row" :key="item.number">{{ blankMode ? '' : labels[item.answer] || '—' }}</td><td v-for="missing in 10 - row.length" :key="`answer-${missing}`"></td></tr></tbody></table><div v-else class="choice-answer-lines"><div v-for="question in page.choiceEntries" :key="question.id || question.number"><b>{{ question.number }}.</b><span>{{ blankMode ? '＿＿' : labels[question.answer] || '＿＿' }}</span></div></div></template>
        <div v-if="page.showScoreBoxes" class="score-boxes"><div>非選擇題分數</div><div>選擇題分數</div><div>總分</div></div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.regular-exam-document{display:grid;gap:18px;color:#000;font-family:'Times New Roman','新細明體',serif}.regular-exam-page{box-sizing:border-box;position:relative;margin:auto;background:#fff;overflow:hidden}.b4-page{width:257mm;height:364mm;padding:9mm 10mm}.a4-page{width:210mm;height:297mm;padding:9mm 10mm}.exam-header h1{margin:0;text-align:center;font-size:18pt;line-height:1.25}.exam-header p{margin:4px 0 7px;text-align:right;font-size:12pt}.exam-header.small h1{font-size:13pt;margin-bottom:3mm}.two-columns{display:grid;grid-template-columns:1fr 1fr;gap:7mm;height:calc(100% - 25mm)}.two-columns>section+section{padding-left:6mm;border-left:1px solid #000}h2{margin:3px 0;font-size:12pt}h3{margin:5px 0 3px;font-size:10.5pt;line-height:1.25}.image-question{display:grid;grid-template-columns:8mm repeat(3,1fr);border:1px solid #000;border-bottom:0;min-height:34mm;break-inside:avoid}.image-question:last-of-type{border-bottom:1px solid #000}.image-question>b{display:grid;place-items:center;font-size:18pt;border-right:1px solid #000}.image-choice{display:flex;flex-direction:column;align-items:center;gap:2px;padding:2px;border-right:1px solid #000;text-align:center}.image-choice:last-child{border-right:0}.image-choice img{max-width:100%;height:24mm;object-fit:contain}.image-choice em{display:grid;place-items:center;width:100%;height:24mm;color:#777;border:1px dashed #aaa;font-size:9pt}.mcq{display:grid;gap:1px;margin:0 0 4px;font-size:10pt;line-height:1.24;break-inside:avoid-column}.mcq b{font-weight:400}.mcq.compact{font-size:9.4pt;margin-bottom:2.5px}.flow-columns{height:calc(100% - 16mm);column-count:2;column-gap:8mm;column-rule:1px solid #000;column-fill:auto;overflow:hidden}.flow-group{display:block;margin:0 0 4mm;break-inside:auto}.flow-group h2{margin-top:0;break-after:avoid-column}.passage{white-space:pre-wrap;font-size:11pt;line-height:1.4;text-align:justify;margin-bottom:2.5mm;orphans:3;widows:3}.glossary{margin:0 0 2.5mm;padding:1.5mm;border:1px solid #555;white-space:pre-wrap;font-size:9.5pt;break-inside:avoid-column}.compact-written-flow{height:calc(100% - 28mm);column-count:2;column-gap:8mm;column-rule:1px solid #000;column-fill:balance;overflow:hidden}.written-section{margin:0 0 3mm;break-inside:auto}.written-section h3{break-after:avoid-column}.written-section p{margin:0 0 1.5mm;white-space:pre-wrap;font-size:10pt}.written-item{max-width:100%;margin:0 0 1.5mm;font-size:10.5pt;line-height:1.28;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;break-inside:avoid-column}.exam-end{position:absolute;bottom:11mm;left:28%;right:28%;padding-top:2mm;border-top:1px dashed #000;text-align:center;font-size:12pt;font-weight:700}.regular-exam-page footer{position:absolute;bottom:3mm;left:0;right:0;text-align:center;font-size:9pt}.answer-header h1{font-size:14.5pt;margin-bottom:3mm}.answer-page h2{font-size:11pt}.answer-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:1.5mm 2mm;margin-top:2mm;font-size:10pt}.answer-grid span{padding:1mm 0;border-bottom:1px solid #777}.answer-part-title{margin-top:4mm!important;padding-top:2mm;border-top:1px solid #000}.written-answer-flow{column-count:3;column-gap:5mm;column-rule:1px solid #aaa;column-fill:balance;height:190mm;overflow:hidden}.answer-section{display:flex;flex-direction:column;margin-bottom:2.5mm;break-inside:avoid-column}.answer-section h3{margin:0 0 1mm;font-size:9.5pt;break-after:avoid-column}.answer-section span{padding:.6mm 0;border-bottom:1px dotted #aaa;font-size:9pt;line-height:1.2;overflow-wrap:anywhere;break-inside:avoid-column}@media(max-width:900px){.regular-exam-page{transform-origin:top left}}
.mcq{grid-template-columns:8mm 1fr;gap:1px 0}.mcq .question-number{grid-column:1;grid-row:1/-1;font-weight:700;font-size:1.06em}.mcq .question-stem,.mcq>span:not(.question-stem){grid-column:2}.passage{padding:2mm;border:1px dashed #000}.score-boxes{position:absolute;bottom:12mm;left:9mm;right:9mm;display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;text-align:center}.score-boxes div{border:1px solid #000;padding:2mm;height:23mm}.answer-page:has(.score-boxes) .written-answer-flow{height:210mm}
.answer-page .written-answer-flow{height:auto;overflow:visible;column-count:initial}.answer-page .answer-section{display:block;margin:0 0 5mm;break-inside:avoid}.answer-section h3{margin-bottom:2mm;font-size:11pt}.answer-cells{display:grid;grid-template-columns:repeat(var(--answer-columns),1fr);border-top:1px solid #000;border-left:1px solid #000}.answer-cell{display:grid;grid-template-rows:auto 1fr;min-height:15mm;padding:1mm 2mm;border-right:1px solid #000;border-bottom:1px solid #000}.answer-cell small{font-size:8pt}.answer-cell span{align-self:center;text-align:center;font-size:var(--answer-font-size);overflow-wrap:anywhere}.choice-answer-lines{display:grid;gap:1.5mm;margin:2mm 0;font-size:var(--answer-font-size)}.choice-answer-lines>div{display:flex;gap:8mm}.answer-page:has(.score-boxes) .written-answer-flow{height:auto}
.reading-images{display:flex;gap:2mm;margin:2mm 0;break-inside:avoid-column}.reading-images img{width:calc(50% - 1mm);max-height:42mm;object-fit:contain;border:1px solid #aaa}
.mcq-choice-image{display:block;max-width:90%;max-height:30mm;margin:1mm 0 1mm 5mm;object-fit:contain;break-inside:avoid}
.answer-page .answer-section{margin-bottom:2mm}.answer-page .answer-section h3{margin-bottom:1mm;font-size:9.5pt}.answer-page .answer-cell{min-height:var(--answer-cell-height);padding:.5mm 1mm}.answer-page .answer-part-title{margin-top:2mm!important;padding-top:1mm}.answer-page .choice-answer-lines{gap:.6mm;margin:1mm 0}.answer-page .score-boxes{bottom:8mm}.answer-page .score-boxes div{height:16mm;padding:1mm}
.answer-page .choice-answer-lines{grid-template-columns:repeat(5,minmax(0,1fr));gap:1mm 0}.answer-page .choice-answer-lines>div{display:flex;gap:1mm;white-space:nowrap;font-size:9pt}
.passage p{margin:0 0 2.5mm;text-indent:2em;white-space:pre-wrap}.passage p:last-child{margin-bottom:0}
.passage .passage-title{margin:0 0 3mm;text-align:center;font-size:14pt;font-weight:700;line-height:1.3}.passage-dialogue p.dialogue-turn{margin-bottom:1.5mm;padding-left:5em;text-indent:-5em;text-align:left}.passage-dialogue p.dialogue-turn strong{font-weight:700}
.passage-table p{text-indent:0;font-family:'Times New Roman',monospace;white-space:pre-wrap;text-align:left}
.mcq .mcq-options{grid-column:2;display:grid;grid-template-columns:repeat(var(--choice-columns),minmax(0,1fr));gap:1px 2mm}.mcq-options>span{min-width:0;overflow-wrap:anywhere}.mcq-options .mcq-choice-image{max-width:100%}
.flow-group h3{break-after:avoid-column}.written-instructions{margin:0 0 1.5mm;white-space:pre-wrap;font-size:10pt}.flow-end{margin:4mm 0;text-align:center;font-size:11pt;font-weight:700;break-inside:avoid-column}
.landscape-reading { width:364mm; height:257mm; display:flex; flex-direction:column; padding-bottom:13mm; }
.landscape-reading .flow-columns { flex:1; min-height:0; height:auto; }
.landscape-reading .question-number { white-space:nowrap; }
.landscape-reading .mcq { grid-template-columns:15mm 1fr; }
.guiren-reading-header { margin-bottom:2mm; }
.guiren-reading-header h1 { font-size:15pt; }
.guiren-reading-header div { display:flex; justify-content:space-between; gap:8mm; font-size:10pt; }
.guiren-reading-header p { margin:1mm 0; }
.guiren-answer-table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:10pt; }
.guiren-answer-table th,.guiren-answer-table td { border:1px solid; padding:1mm; text-align:center; height:4mm; }
</style>
