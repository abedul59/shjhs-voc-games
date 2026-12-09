<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';
import { sharesGrammarBank } from '~/lib/vocabulary-version-family';
import { averageHolidayAllocation, generateHolidayHomework, holidayGradeBooks, holidayLessonKey, holidayQuestionPools } from '~/lib/holiday-homework';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const accessVerified = ref(false);
const accessCode = ref('');
const unlock = code => { accessCode.value = code; accessVerified.value = true; };
const vocabulary = ref([]);
const grammar = ref([]);
const loading = ref(true);
const message = ref('');
const metadata = ref({ schoolName: '台南市立新化國民中學', schoolYear: '115', grade: '7', season: '寒假', subtitle: '請依題意作答。' });
const version = ref('');
const selectedKeys = ref([]);
const counts = ref({ writing: 20, vocabulary: 20, grammar: 20 });
const distributionMode = ref('equal');
const lessonCounts = ref({});
const sections = ref({ writing: [], vocabulary: [], grammar: [] });
const previewMode = ref('question');
const answerStyle = ref('marked');
const answerPageCount = ref(1);
const answerGroupSize = ref(5);
const choiceColumns = ref({ vocabulary: 4, grammar: 2 });
const preview = ref(null);
const exporting = ref(false);
const hasExam = computed(() => ['writing', 'vocabulary', 'grammar'].some(key => sections.value[key]?.length));
const versions = computed(() => [...new Set(vocabulary.value.filter(row => /^B[1-6]$/.test(row.volume)).map(row => row.version).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant')));
const books = computed(() => holidayGradeBooks[metadata.value.grade] || []);
const lessons = computed(() => {
  const set = new Set([
    ...vocabulary.value.filter(row => row.version === version.value && books.value.includes(row.volume)),
    ...grammar.value.filter(row => sharesGrammarBank(version.value, row.version) && books.value.includes(row.volume))
  ].map(holidayLessonKey));
  return [...set].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
});
const pools = computed(() => holidayQuestionPools(vocabulary.value, grammar.value, version.value, metadata.value.grade, selectedKeys.value));
const allocation = computed(() => distributionMode.value === 'equal'
  ? averageHolidayAllocation(selectedKeys.value, counts.value, pools.value)
  : Object.fromEntries(selectedKeys.value.map(key => [key, lessonCounts.value[key] || { writing: 0, vocabulary: 0, grammar: 0 }])));
const effectiveCounts = computed(() => distributionMode.value === 'equal' ? counts.value : Object.fromEntries(
  ['writing', 'vocabulary', 'grammar'].map(type => [type, selectedKeys.value.reduce((sum, key) => sum + Number(lessonCounts.value[key]?.[type] || 0), 0)])
));
watch(selectedKeys, keys => {
  for (const key of keys) if (!lessonCounts.value[key]) lessonCounts.value[key] = { writing: 0, vocabulary: 0, grammar: 0 };
});
const setDistributionMode = () => {
  if (distributionMode.value !== 'custom') return;
  const even = averageHolidayAllocation(selectedKeys.value, counts.value, pools.value);
  for (const key of selectedKeys.value) lessonCounts.value[key] = { ...even[key] };
};
const availableInLesson = (key, type) => type === 'grammar'
  ? pools.value.grammar.filter(row => holidayLessonKey(row) === key).length
  : pools.value.words.filter(row => holidayLessonKey(row) === key).length;
const draftPayload = () => ({ metadata: metadata.value, version: version.value, selectedKeys: selectedKeys.value, counts: counts.value,
  distributionMode: distributionMode.value, lessonCounts: lessonCounts.value, sections: sections.value,
  previewMode: previewMode.value, answerStyle: answerStyle.value, answerPageCount: answerPageCount.value,
  answerGroupSize: answerGroupSize.value, choiceColumns: choiceColumns.value });
const loadDraft = draft => {
  metadata.value = { ...metadata.value, ...(draft.metadata || {}) };
  version.value = draft.version || version.value;
  selectedKeys.value = [...(draft.selectedKeys || [])];
  counts.value = { ...counts.value, ...(draft.counts || {}) };
  distributionMode.value = draft.distributionMode === 'custom' ? 'custom' : 'equal';
  lessonCounts.value = structuredClone(draft.lessonCounts || {});
  sections.value = structuredClone(draft.sections || { writing: [], vocabulary: [], grammar: [] });
  previewMode.value = draft.previewMode || 'question';
  answerStyle.value = draft.answerStyle === 'key' ? 'key' : 'marked';
  answerPageCount.value = Number(draft.answerPageCount) === 2 ? 2 : 1;
  answerGroupSize.value = Number(draft.answerGroupSize) === 10 ? 10 : 5;
  choiceColumns.value = typeof draft.choiceColumns === 'object' && draft.choiceColumns
    ? { vocabulary: Number(draft.choiceColumns.vocabulary) === 4 ? 4 : 2, grammar: Number(draft.choiceColumns.grammar) === 4 ? 4 : 2 }
    : { vocabulary: Number(draft.choiceColumns) === 4 ? 4 : 2, grammar: Number(draft.choiceColumns) === 4 ? 4 : 2 };
};
const resetScope = () => { selectedKeys.value = []; lessonCounts.value = {}; sections.value = { writing: [], vocabulary: [], grammar: [] }; };
const toggleBook = (book, checked) => {
  const keys = lessons.value.filter(key => key.startsWith(`${book}|`));
  const next = new Set(selectedKeys.value);
  keys.forEach(key => checked ? next.add(key) : next.delete(key));
  selectedKeys.value = [...next];
};
const generate = () => {
  try {
    if (!version.value || !selectedKeys.value.length) throw new Error('請先選擇版本和至少一個單元。');
    sections.value = generateHolidayHomework(pools.value, effectiveCounts.value, Math.random, allocation.value);
    previewMode.value = 'question';
    message.value = `已產生 ${Object.values(sections.value).reduce((sum, items) => sum + items.length, 0)} 題，可預覽題目卷與答案卷。`;
  } catch (error) { message.value = error.message; }
};
const exportFile = async (mode, format) => {
  exporting.value = true;
  try {
    previewMode.value = mode;
    await nextTick();
    await preview.value?.ensurePagination();
    if (!preview.value?.fitsPages()) throw new Error('有題目超出 A4 頁面；請縮短題目文字或調整選項排法。');
    const fileName = `${metadata.value.schoolYear}學年度${metadata.value.grade}年級英語${metadata.value.season}作業${mode === 'answer' && answerStyle.value === 'key' ? '答案表' : ''}`;
    if (format === 'word') {
      const { downloadHolidayWord } = await import('~/lib/holiday-homework-export.client');
      await downloadHolidayWord({ metadata: metadata.value, pages: preview.value.getPageData(), mode,
        answerStyle: answerStyle.value, answerGroupSize: answerGroupSize.value, choiceColumns: choiceColumns.value, fileName });
    } else {
      const { downloadMakeupPdf } = await import('~/lib/makeup-exam-export.client');
      await downloadMakeupPdf(preview.value.getPages(), { fileName }, mode);
    }
  } catch (error) { message.value = `下載失敗：${error.message}`; }
  finally { exporting.value = false; }
};
async function loadTable(table, fields) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from(table).select(fields).order('id').range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}
onMounted(async () => {
  try {
    [vocabulary.value, grammar.value] = await Promise.all([
      loadTable('vocabularies', 'id,version,volume,unit,en_us,zh_tw,example_en'),
      loadTable('grammar_questions', 'id,version,volume,unit,question_text,option_1,option_2,option_3,option_4,answer')
    ]);
    version.value = versions.value.find(value => value.includes('翰林')) || versions.value[0] || '';
  } catch (error) { message.value = `題庫讀取失敗：${error.message}`; }
  finally { loading.value = false; }
});
</script>

<template>
  <AdminExamAccessGate v-if="!accessVerified" @verified="unlock" />
  <main v-else class="generator-page">
    <header class="page-header"><div><h1>📚 寒暑假作業出題器</h1><p>依年級、版本、冊別與單元抽題，產生 A4 題目卷和答案卷。</p></div><NuxtLink to="/admin/automation-engineering">← 返回自動化工程</NuxtLink></header>
    <p v-if="message" class="message" role="status">{{ message }}</p>
    <AdminNamedExamDrafts tool="holiday-homework" :access-code="accessCode" :get-payload="draftPayload" @loaded="loadDraft" />
    <section class="panel"><h2>一、作業標題</h2><div class="form-grid"><label>學校名稱<input v-model="metadata.schoolName"></label><label>學年度<input v-model="metadata.schoolYear"></label><label>年級<select v-model="metadata.grade" @change="resetScope"><option value="7">七年級</option><option value="8">八年級</option><option value="9">九年級</option></select></label><label>假期<select v-model="metadata.season"><option value="寒假">寒假</option><option value="暑假">暑假</option></select></label><label class="wide">作答說明<input v-model="metadata.subtitle"></label></div></section>
    <section class="panel"><h2>二、選擇出題範圍</h2><label class="version">版本<select v-model="version" :disabled="loading" @change="resetScope"><option v-for="item in versions" :key="item" :value="item">{{ vocabularyVersionLabel(item) }}</option></select></label><p v-if="loading">正在讀取單字和文法題庫……</p><template v-else><div v-for="book in books" :key="book" class="book"><div class="book-heading"><b>{{ book }}</b><button type="button" @click="toggleBook(book,true)">全選本冊</button><button type="button" @click="toggleBook(book,false)">清除本冊</button></div><div class="lesson-grid"><label v-for="key in lessons.filter(item => item.startsWith(`${book}|`))" :key="key"><input v-model="selectedKeys" type="checkbox" :value="key">{{ key.replace('|','　') }}</label><span v-if="!lessons.some(item => item.startsWith(`${book}|`))">此冊目前沒有題庫單元。</span></div></div><p>已選 {{ selectedKeys.length }} 個單元；可用單字 {{ pools.words.length }} 個，文法選擇 {{ pools.grammar.length }} 題。</p></template></section>
    <section class="panel">
      <h2>三、設定題數</h2>
      <label class="version">各課配題方式<select v-model="distributionMode" @change="setDistributionMode"><option value="equal">全部平均分配</option><option value="custom">每課自訂題數</option></select></label>
      <div v-if="distributionMode === 'equal'" class="count-grid"><label>單字填寫總題數<input v-model.number="counts.writing" type="number" min="0" max="200"></label><label>字彙選擇總題數<input v-model.number="counts.vocabulary" type="number" min="0" max="200"></label><label>文法選擇總題數<input v-model.number="counts.grammar" type="number" min="0" max="200"></label></div>
      <div v-else class="lesson-counts"><div class="lesson-count-row heading"><b>冊別／單元</b><b>單字填寫</b><b>字彙選擇</b><b>文法選擇</b></div><div v-for="key in selectedKeys" :key="key" class="lesson-count-row"><b>{{ key.replace('|', '　') }}</b><label><span class="sr-only">{{ key }} 單字填寫題數</span><input v-model.number="lessonCounts[key].writing" type="number" min="0" max="200"><small>可用單字 {{ availableInLesson(key, 'writing') }} 個</small></label><label><span class="sr-only">{{ key }} 字彙選擇題數</span><input v-model.number="lessonCounts[key].vocabulary" type="number" min="0" max="200"></label><label><span class="sr-only">{{ key }} 文法選擇題數</span><input v-model.number="lessonCounts[key].grammar" type="number" min="0" max="200"><small>可用文法 {{ availableInLesson(key, 'grammar') }} 題</small></label></div></div>
      <p>目前設定：單字填寫 {{ effectiveCounts.writing }} 題、字彙選擇 {{ effectiveCounts.vocabulary }} 題、文法選擇 {{ effectiveCounts.grammar }} 題。三種題型可設為 0 題；單字填寫與字彙選擇不重複用字。</p>
      <button class="primary" type="button" :disabled="loading" @click="generate">🎲 產生作業並預覽</button>
    </section>
    <template v-if="hasExam"><section class="panel"><h2>四、預覽與下載</h2><div class="toolbar">
      <label>字彙選擇排法<select v-model.number="choiceColumns.vocabulary"><option :value="2">兩個選項一行</option><option :value="4">四個選項一行</option></select></label>
      <label>文法選擇排法<select v-model.number="choiceColumns.grammar"><option :value="2">兩個選項一行</option><option :value="4">四個選項一行</option></select></label>
      <label>答案卷格式<select v-model="answerStyle"><option value="marked">每題標示答案</option><option value="key">答案集中列表</option></select></label>
      <label v-if="answerStyle === 'key'">答案表頁數<select v-model.number="answerPageCount"><option :value="1">A4 一面</option><option :value="2">A4 兩面</option></select></label>
      <label v-if="answerStyle === 'key'">答案排列<select v-model.number="answerGroupSize"><option :value="5">每組 5 題</option><option :value="10">每組 10 題</option></select></label>
      <button type="button" :class="{ active: previewMode === 'question' }" @click="previewMode = 'question'">題目卷</button><button type="button" :class="{ active: previewMode === 'answer' }" @click="previewMode = 'answer'">答案卷</button>
      <button type="button" :disabled="exporting" @click="exportFile('question','pdf')">題目卷 PDF</button><button type="button" :disabled="exporting" @click="exportFile('question','word')">題目卷 Word</button>
      <button type="button" :disabled="exporting" @click="exportFile('answer','pdf')">答案卷 PDF</button><button type="button" :disabled="exporting" @click="exportFile('answer','word')">答案卷 Word</button>
    </div></section><div class="preview-scroll"><AdminHolidayHomeworkSheet ref="preview" :metadata="metadata" :sections="sections" :mode="previewMode" :choice-columns="choiceColumns" :answer-style="answerStyle" :answer-page-count="answerPageCount" :answer-group-size="answerGroupSize" /></div></template>
  </main>
</template>

<style scoped>
.generator-page{min-height:100vh;padding:24px;background:#f1f5f9;color:#1e293b;font-family:system-ui,'Noto Sans TC',sans-serif}.page-header,.panel,.preview-scroll{max-width:1450px;margin:0 auto 18px}.page-header{display:flex;justify-content:space-between;gap:20px}.page-header h1{margin:0;color:#1d4ed8}.page-header p{margin:5px 0;color:#64748b}.page-header a{padding:10px 14px;border-radius:8px;background:#1e3a8a;color:#fff;text-decoration:none}.message{max-width:1420px;margin:0 auto 15px;padding:12px 15px;background:#dbeafe;border-left:5px solid #2563eb}.panel{box-sizing:border-box;padding:18px;border:1px solid #cbd5e1;border-radius:12px;background:#fff}.panel h2{margin:0 0 12px}.form-grid,.count-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.form-grid .wide{grid-column:span 2}.panel label{display:grid;gap:5px}.panel input,.panel select{box-sizing:border-box;width:100%;padding:9px;border:1px solid #94a3b8;border-radius:6px;font:inherit}.version{max-width:330px}.book{margin-top:15px;padding:12px;border:1px solid #cbd5e1;border-radius:8px}.book-heading{display:flex;align-items:center;gap:8px;margin-bottom:8px}.book-heading b{margin-right:12px}.lesson-grid{display:flex;gap:8px;flex-wrap:wrap}.lesson-grid label{display:flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px}.lesson-grid input{width:auto}.panel button{padding:9px 12px;border:1px solid #94a3b8;border-radius:6px;background:#fff;cursor:pointer}.panel button.primary,.panel button.active{background:#1d4ed8;color:#fff;border-color:#1d4ed8}.panel button:disabled{opacity:.5}.toolbar{display:flex;align-items:end;gap:8px;flex-wrap:wrap}.toolbar label{min-width:180px}.preview-scroll{overflow:auto;padding:20px;background:#475569;border-radius:12px}
.lesson-counts{margin-top:15px;overflow:auto}.lesson-count-row{display:grid;grid-template-columns:minmax(100px,1.2fr) repeat(3,minmax(110px,1fr));align-items:start;gap:10px;min-width:550px;padding:8px;border-bottom:1px solid #e2e8f0}.lesson-count-row.heading{background:#eff6ff}.lesson-count-row input{max-width:120px}.lesson-count-row small{color:#64748b}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
</style>
