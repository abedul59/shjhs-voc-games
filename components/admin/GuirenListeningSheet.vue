<script setup>
import { computed } from 'vue';
import { guirenExamTitle, guirenListeningAnswer, guirenListeningHeading, guirenListeningPages } from '~/lib/guiren-exam';

const props = defineProps({ data: { type: Object, required: true }, answerMode: Boolean, blankMode: Boolean });
const pages = computed(() => props.blankMode
  ? [[{ id: 'blank', items: Object.values(props.data.listening).flat(), title: '請填入答案代號' }]]
  : guirenListeningPages(props.data.listening, props.answerMode));
const labels = 'ABC';
</script>

<template>
  <article v-for="(page, index) in pages" :key="index" class="regular-exam-page guiren-listening-page">
    <header v-if="index === 0">
      <h1>{{ guirenExamTitle(data, answerMode ? '解答卷' : blankMode ? '空白答案卷' : '題目卷') }}</h1>
      <p v-if="!answerMode">{{ data.metadata.grade }} 年＿＿班　＿＿號　姓名＿＿＿＿＿＿＿＿</p>
      <p v-if="data.metadata.examScope">考試範圍：{{ data.metadata.examScope }}</p>
    </header>
    <section v-for="section in page" :key="section.id" :class="{ 'blank-grid': blankMode }">
      <h2>{{ blankMode ? section.title : section.continued ? `${section.title}（續）` : guirenListeningHeading(section, section.total, data.sectionPoints?.[section.id] ?? 0, answerMode) }}</h2>
      <div v-for="item in section.items" :key="item.id" class="listening-item" :class="{ inline: !answerMode && section.id === 'words' && !item.stem }">
        <template v-if="answerMode">
          <strong>{{ item.number }}. 答案：{{ guirenListeningAnswer(item) }}</strong>
          <p v-if="item.script" class="teacher-text">錄音稿：{{ item.script }}</p>
          <p v-if="item.explanation" class="teacher-text">解析：{{ item.explanation }}</p>
        </template>
        <template v-else-if="blankMode">{{ item.number }}.（　　）</template>
        <template v-else>
          <strong>{{ item.number }}.（　　）{{ item.stem }}</strong>
          <div class="choices" :class="section.id">
            <div v-for="(choice, i) in item.choices" :key="i">
              ({{ labels[i] }}) {{ typeof choice === 'string' ? choice : choice.text }}
              <img v-if="choice.image || item.choiceImages?.[i]" :src="choice.image || item.choiceImages[i]" alt="">
            </div>
          </div>
        </template>
      </div>
    </section>
    <footer>第 {{ index + 1 }} 頁，共 {{ pages.length }} 頁</footer>
  </article>
</template>

<style scoped>
.guiren-listening-page { position:relative; box-sizing:border-box; width:210mm; min-height:297mm; margin:auto; padding:12mm 14mm 19mm; background:white; color:black; }
header { border-bottom:1px solid; margin-bottom:4mm; }
h1 { font-size:15pt; text-align:center; margin:0 0 3mm; }
h2 { font-size:12pt; margin:0 0 3mm; }
header p { margin:0 0 2mm; }
.listening-item { margin-bottom:2mm; font-size:11pt; break-inside:avoid; }
.listening-item.inline { display:grid; grid-template-columns:20mm 1fr; align-items:baseline; }
.choices { display:grid; gap:.5mm 2mm; margin-left:10mm; overflow-wrap:anywhere; }
.choices.words, .choices.image { grid-template-columns:repeat(3,minmax(0,1fr)); }
.inline .choices { margin-left:0; }
.choices img { display:block; width:100%; height:28mm; object-fit:contain; }
.teacher-text { white-space:pre-wrap; margin:1mm 0 0 6mm; overflow-wrap:anywhere; }
.blank-grid { display:grid; grid-template-columns:repeat(5,1fr); }
.blank-grid h2 { grid-column:1 / -1; }
footer { position:absolute; bottom:6mm; left:0; right:0; text-align:center; font-size:9pt; }
</style>
