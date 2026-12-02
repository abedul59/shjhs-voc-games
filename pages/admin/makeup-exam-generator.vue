<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';
import { MAKEUP_QUESTION_COUNT, averageMakeupCounts, bankQuestions, eligibleMakeupWords, generateMakeupExam, lessonKey, makeQuestionBankOrder } from '~/lib/makeup-exam';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const accessVerified = ref(false);
const accessCode = ref('');
const unlockExam = code => { accessCode.value = code; accessVerified.value = true; };
const vocabulary = ref([]);
const loading = ref(true);
const selectedKeys = ref([]);
const filterVersion = ref('');
const filterVolume = ref('');
const questions = ref([]);
const bankOrder = ref([]);
const previewMode = ref('question');
const choiceColumns = ref(2);
const preview = ref(null);
const exporting = ref('');
const message = ref('');
const showEditor = ref(false);
const labels = ['A', 'B', 'C', 'D'];
const metadata = ref({ schoolName: '台南市立新化國民中學', schoolYear: '115', semester: '1', grade: '7', examTitle: '英語單字補考', fileName: '115學年度第1學期7年級英語單字補考' });

const versions = computed(() => [...new Set(vocabulary.value.map(item => item.version).filter(Boolean))].sort());
const volumes = computed(() => [...new Set(vocabulary.value.filter(item => !filterVersion.value || item.version === filterVersion.value).map(item => item.volume).filter(Boolean))].sort());
const lessons = computed(() => {
  const map = new Map();
  for (const item of vocabulary.value) {
    if (!item.version || !item.unit) continue;
    const key = lessonKey(item);
    if (!map.has(key)) map.set(key, { key, version: item.version, volume: item.volume || '', unit: item.unit, count: 0 });
  }
  for (const lesson of map.values()) lesson.count = eligibleMakeupWords(vocabulary.value.filter(item => lessonKey(item) === lesson.key)).length;
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, 'zh-Hant', { numeric: true }));
});
const visibleLessons = computed(() => lessons.value.filter(item =>
  (!filterVersion.value || item.version === filterVersion.value) && (!filterVolume.value || item.volume === filterVolume.value)
));
const chosenLessons = computed(() => lessons.value.filter(item => selectedKeys.value.includes(item.key)));
const quotas = computed(() => averageMakeupCounts(chosenLessons.value.map(item => item.key)));
const hasExam = computed(() => questions.value.length === MAKEUP_QUESTION_COUNT);
const bank = computed(() => bankQuestions(questions.value, bankOrder.value));
const currentQuestions = computed(() => previewMode.value === 'bank' ? bank.value : questions.value);
const draftPayload = () => ({ metadata: metadata.value, selectedKeys: selectedKeys.value,
  filterVersion: filterVersion.value, filterVolume: filterVolume.value, questions: questions.value,
  bankOrder: bankOrder.value, previewMode: previewMode.value, choiceColumns: choiceColumns.value,
  showEditor: showEditor.value });
const loadDraft = draft => {
  metadata.value = { ...metadata.value, ...(draft.metadata || {}) };
  selectedKeys.value = [...(draft.selectedKeys || [])];
  filterVersion.value = draft.filterVersion || '';
  filterVolume.value = draft.filterVolume || '';
  questions.value = structuredClone(draft.questions || []);
  bankOrder.value = [...(draft.bankOrder || [])];
  previewMode.value = draft.previewMode || 'question';
  choiceColumns.value = Number(draft.choiceColumns) === 4 ? 4 : 2;
  showEditor.value = draft.showEditor === true;
};

function setFilteredLessons(checked) {
  const keys = new Set(visibleLessons.value.map(item => item.key));
  selectedKeys.value = checked ? [...new Set([...selectedKeys.value, ...keys])] : selectedKeys.value.filter(key => !keys.has(key));
}
function createExam() {
  try {
    const keys = chosenLessons.value.map(item => item.key);
    questions.value = generateMakeupExam(vocabulary.value, keys);
    bankOrder.value = makeQuestionBankOrder(questions.value);
    previewMode.value = 'question';
    message.value = '已產生 20 題。題目卷與答案卷的順序相同；題庫卷使用同一批題目，另將題序和選項打亂並填上答案。';
  } catch (error) { message.value = error.message; }
}
async function exportFile(mode, type) {
  if (!hasExam.value) return;
  exporting.value = `${mode}-${type}`;
  const previous = previewMode.value;
  try {
    const items = mode === 'bank' ? bank.value : questions.value;
    previewMode.value = mode;
    await nextTick();
    if (!preview.value.fitsTwoPages()) throw new Error('題目或選項無法完整排入兩面 A4。請縮短文字，或切換選項排法。');
    const exporter = await import('~/lib/makeup-exam-export.client');
    if (type === 'word') await exporter.downloadMakeupWord(metadata.value, items, mode, choiceColumns.value);
    else {
      await exporter.downloadMakeupPdf(preview.value.getPages(), metadata.value, mode);
    }
  } catch (error) { message.value = `下載失敗：${error.message}`; }
  finally { previewMode.value = previous; exporting.value = ''; }
}

onMounted(async () => {
  try {
    const rows = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('vocabularies')
        .select('id,version,volume,unit,en_us,zh_tw,example_en').order('id').range(offset, offset + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    vocabulary.value = rows;
    filterVersion.value = versions.value[0] || '';
  } catch (error) { message.value = `單字資料讀取失敗：${error.message}`; }
  finally { loading.value = false; }
});
</script>

<template>
  <AdminExamAccessGate v-if="!accessVerified" @verified="unlockExam" />
  <main v-else class="generator-page">
    <header class="page-header"><div><h1>📝 補考出題器</h1><p>從選定課次平均抽取 20 個有英文例句的單字，產生四選一題目卷、正確答案卷及重排題庫卷。</p></div><NuxtLink to="/admin/automation-engineering">← 返回自動化工程</NuxtLink></header>
    <p v-if="message" class="message" role="status">{{ message }}</p>
    <AdminNamedExamDrafts tool="makeup-exam" :access-code="accessCode" :get-payload="draftPayload" @loaded="loadDraft" />
    <section class="panel"><h2>一、標題與檔名</h2><div class="form-grid"><label>學校名稱<input v-model="metadata.schoolName"></label><label>學年度<input v-model="metadata.schoolYear"></label><label>學期<input v-model="metadata.semester"></label><label>年級<input v-model="metadata.grade"></label><label>考卷名稱<input v-model="metadata.examTitle"></label><label>下載檔名<input v-model="metadata.fileName"></label></div></section>
    <section class="panel"><div class="section-heading"><div><h2>二、選擇單字課次</h2><p>只統計英文例句中包含該單字的資料；20 題盡量平均分配，餘數依課次順序分配。</p></div><div><button type="button" @click="setFilteredLessons(true)">全選目前篩選</button><button type="button" @click="setFilteredLessons(false)">取消目前篩選</button></div></div>
      <div class="filters"><label>版本<select v-model="filterVersion" @change="filterVolume = ''"><option value="">全部版本</option><option v-for="version in versions" :key="version" :value="version">{{ vocabularyVersionLabel(version) }}</option></select></label><label>冊別<select v-model="filterVolume"><option value="">全部冊別</option><option v-for="volume in volumes" :key="volume">{{ volume }}</option></select></label></div>
      <p v-if="loading">正在讀取單字與例句……</p><div v-else class="lesson-grid"><label v-for="lesson in visibleLessons" :key="lesson.key" :class="{ selected: selectedKeys.includes(lesson.key) }"><input v-model="selectedKeys" type="checkbox" :value="lesson.key"><span><b>{{ lesson.version }} {{ lesson.volume }} {{ lesson.unit }}</b><small>可出 {{ lesson.count }} 題</small></span></label></div>
      <div v-if="chosenLessons.length" class="allocation"><b>已選 {{ chosenLessons.length }} 課，預計分配：</b><span v-for="lesson in chosenLessons" :key="lesson.key">{{ lesson.version }} {{ lesson.volume }} {{ lesson.unit }}：{{ quotas[lesson.key] }} 題</span></div>
      <button class="primary" type="button" :disabled="loading || !selectedKeys.length" @click="createExam">{{ hasExam ? '🎲 重新隨機產題' : '🎲 產生 20 題' }}</button>
    </section>
    <template v-if="hasExam">
      <section class="panel"><h2>三、預覽與下載</h2><div class="toolbar"><label class="choice-layout">選項排法<select v-model.number="choiceColumns"><option :value="4">四個選項一行</option><option :value="2">兩個選項一行</option></select></label><div class="tabs"><button v-for="mode in ['question','answer','bank']" :key="mode" type="button" :class="{ active: previewMode === mode }" @click="previewMode = mode">{{ mode === 'question' ? '題目卷' : mode === 'answer' ? '正確答案卷' : '題庫卷' }}</button></div><div class="downloads"><template v-for="mode in ['question','answer','bank']" :key="mode"><button type="button" :disabled="Boolean(exporting)" @click="exportFile(mode,'word')">{{ mode === 'question' ? '題目卷' : mode === 'answer' ? '答案卷' : '題庫卷' }} Word</button><button type="button" :disabled="Boolean(exporting)" @click="exportFile(mode,'pdf')">{{ mode === 'question' ? '題目卷' : mode === 'answer' ? '答案卷' : '題庫卷' }} PDF</button></template></div></div></section>
      <div class="preview-scroll"><AdminMakeupExamSheet ref="preview" :metadata="metadata" :questions="currentQuestions" :mode="previewMode" :choice-columns="choiceColumns" /></div>
      <section class="panel editor"><div class="section-heading"><div><h2>四、編輯題目與選項</h2><p>修改後三種卷別同步更新，題庫卷仍依相同題目重新排列。</p></div><button type="button" @click="showEditor = !showEditor">{{ showEditor ? '收合' : '展開' }}</button></div><div v-if="showEditor"><article v-for="(question,index) in questions" :key="question.id" class="edit-question"><label><b>{{ index + 1 }}. 例句挖空</b><textarea v-model="question.prompt" rows="2"></textarea></label><div class="option-editor"><label v-for="(option,optionIndex) in question.options" :key="optionIndex">{{ labels[optionIndex] }}<input v-model="question.options[optionIndex]"></label></div><label>正確選項<select v-model.number="question.answerIndex"><option v-for="(option,optionIndex) in question.options" :key="optionIndex" :value="optionIndex">{{ labels[optionIndex] }}｜{{ option }}</option></select></label></article></div></section>
    </template>
  </main>
</template>

<style scoped>
.generator-page{min-height:100vh;padding:24px;background:#f1f5f9;color:#1e293b;font-family:system-ui,'Noto Sans TC',sans-serif}.page-header,.panel,.preview-scroll{max-width:1450px;margin:0 auto 18px}.page-header{display:flex;justify-content:space-between;gap:20px}.page-header h1{margin:0;color:#1d4ed8}.page-header p,.section-heading p{margin:5px 0;color:#64748b}.page-header a{padding:10px 14px;border-radius:8px;background:#1e3a8a;color:#fff;text-decoration:none}.message{max-width:1420px;margin:0 auto 15px;padding:12px 15px;background:#dbeafe;border-left:5px solid #2563eb}.panel{box-sizing:border-box;padding:18px;border:1px solid #cbd5e1;border-radius:12px;background:#fff}.panel h2{margin:0 0 12px}.form-grid,.filters,.option-editor{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.panel label{display:grid;gap:5px}.panel input,.panel select,.panel textarea{box-sizing:border-box;width:100%;padding:9px;border:1px solid #94a3b8;border-radius:6px;font:inherit}.section-heading,.toolbar{display:flex;justify-content:space-between;align-items:start;gap:12px;flex-wrap:wrap}.section-heading>div:last-child,.tabs,.downloads{display:flex;gap:7px;flex-wrap:wrap}.filters{max-width:400px;margin:12px 0}.lesson-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;max-height:330px;overflow:auto}.lesson-grid label{display:flex;align-items:center;gap:8px;padding:8px;border:1px solid #cbd5e1;border-radius:7px}.lesson-grid label.selected{background:#dbeafe;border-color:#3b82f6}.lesson-grid input{width:auto}.lesson-grid small{display:block;color:#64748b}.allocation{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}.allocation span{padding:5px 9px;border-radius:6px;background:#eff6ff}.panel button{padding:9px 12px;border:1px solid #94a3b8;border-radius:6px;background:#fff;cursor:pointer}.panel button.primary,.tabs button.active{background:#1d4ed8;color:#fff;border-color:#1d4ed8}.panel button:disabled{opacity:.5;cursor:wait}.preview-scroll{overflow:auto;padding:20px;background:#475569;border-radius:12px}.edit-question{display:grid;gap:10px;padding:12px 0;border-top:1px solid #cbd5e1}.edit-question textarea{width:100%}
</style>
