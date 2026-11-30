<script setup>
import { computed, ref } from 'vue';
import Papa from 'papaparse';
import { namedVocabularyVersion } from '~/lib/vocabulary-version-names';
import { buildVocabularyExampleReusePreview, hasAnyExample, hasCompleteExample, normalizeVocabularyEnglish, normalizeVocabularyMeaning } from '~/lib/vocabulary-example-reuse';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const sourceVersion = namedVocabularyVersion('翰林113版本單字');
const targetVersion = namedVocabularyVersion('翰林115版本單字');
const preview = ref(null);
const loading = ref(false);
const applying = ref(false);
const message = ref('');
const search = ref('');
const statusFilter = ref('all');
const progress = ref('');

async function loadVersion(version) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies')
      .select('id,version,volume,unit,en_us,zh_tw,example_en,example_zh')
      .eq('version', version).order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function loadPreview() {
  if (loading.value || applying.value) return;
  loading.value = true;
  preview.value = null;
  message.value = '';
  try {
    const [older, newer] = await Promise.all([loadVersion(sourceVersion), loadVersion(targetVersion)]);
    if (!older.length || !newer.length) {
      message.value = `找不到版本庫：113 版 ${older.length} 筆、115 版 ${newer.length} 筆。請先確認兩個命名版本都已匯入。`;
      return;
    }
    preview.value = buildVocabularyExampleReusePreview(older, newer);
    progress.value = `113 版 ${older.length} 筆；115 版 ${newer.length} 筆。尚未寫入任何資料。`;
  } catch (error) { message.value = `比對失敗：${error.message}`; }
  finally { loading.value = false; }
}

const visibleRows = computed(() => (preview.value?.rows || []).filter(row => {
  if (statusFilter.value === 'ready' && row.status !== '可直接沿用') return false;
  if (statusFilter.value === 'review' && row.status === '可直接沿用') return false;
  const query = search.value.trim().toLowerCase();
  return !query || `${row.target.volume} ${row.target.unit} ${row.target.en_us} ${row.target.zh_tw}`.toLowerCase().includes(query);
}));
const selectedCount = computed(() => (preview.value?.rows || []).filter(row => row.selected && row.sourceId != null).length);
const selectedSource = row => row.options.find(item => String(item.id) === String(row.sourceId));

function exportReviewCsv() {
  if (!preview.value) return;
  const rows = [
    ...preview.value.rows.flatMap(row => row.options.map((source, index) => ({
        selected: row.selected && String(source.id) === String(row.sourceId) ? '是' : '否', status: row.status,
        target_volume: row.target.volume, target_unit: row.target.unit,
        en_us: row.target.en_us, target_zh_tw: row.target.zh_tw,
        candidate: `${index + 1}/${row.options.length}`,
        source_volume: source.volume, source_unit: source.unit, source_zh_tw: source.zh_tw,
        example_en: source.example_en, example_zh: source.example_zh
      }))),
    ...preview.value.unmatched.map(row => ({ selected: '否', status: row.status, target_volume: row.target.volume,
      target_unit: row.target.unit, en_us: row.target.en_us, target_zh_tw: row.target.zh_tw }))
  ];
  const csv = '\uFEFF' + Papa.unparse(rows, { columns: ['selected', 'status', 'target_volume', 'target_unit', 'en_us', 'target_zh_tw', 'candidate', 'source_volume', 'source_unit', 'source_zh_tw', 'example_en', 'example_zh'] });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = '翰林113至115例句沿用核對表.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function applySelected() {
  if (!preview.value || !selectedCount.value || applying.value) return;
  if (!confirm(`確定把選取的 ${selectedCount.value} 筆 113 版例句寫入 115 版嗎？\n只會寫入目前仍完全沒有中英文例句的單字。`)) return;
  applying.value = true;
  message.value = '';
  let saved = 0, skipped = 0;
  try {
    const [currentSource, currentTarget] = await Promise.all([loadVersion(sourceVersion), loadVersion(targetVersion)]);
    const sourceById = new Map(currentSource.map(row => [String(row.id), row]));
    const targetById = new Map(currentTarget.map(row => [String(row.id), row]));
    const selected = preview.value.rows.filter(row => row.selected && row.sourceId != null);
    for (const [index, row] of selected.entries()) {
      progress.value = `匯入中 ${index + 1} / ${selected.length}；成功 ${saved} 筆，略過 ${skipped} 筆。`;
      const source = sourceById.get(String(row.sourceId));
      const target = targetById.get(String(row.target.id));
      const reviewedSource = selectedSource(row);
      if (!source || !target || !hasCompleteExample(source) || hasAnyExample(target)
        || normalizeVocabularyEnglish(source.en_us) !== normalizeVocabularyEnglish(target.en_us)
        || normalizeVocabularyMeaning(source.zh_tw) !== normalizeVocabularyMeaning(reviewedSource?.zh_tw)
        || normalizeVocabularyMeaning(target.zh_tw) !== normalizeVocabularyMeaning(row.target.zh_tw)
        || source.example_en !== reviewedSource?.example_en || source.example_zh !== reviewedSource?.example_zh) { skipped++; continue; }
      const { data: updated, error } = await supabase.from('vocabularies').update({
        example_en: source.example_en, example_zh: source.example_zh
      }).eq('id', target.id).eq('version', targetVersion).select('id').single();
      if (error || !updated) throw error || new Error('資料庫沒有確認寫入結果。');
      row.selected = false;
      saved++;
    }
    progress.value = `完成：匯入 ${saved} 筆，略過 ${skipped} 筆。請重新比對以取得最新結果。`;
  } catch (error) { message.value = `匯入中斷：${error.message}。已成功的 ${saved} 筆會保留；重新比對後可接續。`; }
  finally { applying.value = false; }
}
</script>

<template>
  <main class="reuse-page">
    <NuxtLink to="/admin/vocabularies" class="back-link">← 返回單字庫</NuxtLink>
    <h1>翰林 113 → 115 例句沿用預覽</h1>
    <p>依英文單字比對全部冊次與課次。115 版已有例句的不覆蓋；中文釋義不同或來源例句不只一種時，請逐筆選擇。</p>
    <div class="toolbar">
      <button type="button" :disabled="loading || applying" @click="loadPreview">{{ loading ? '比對中…' : '重新比對兩個版本' }}</button>
      <button type="button" :disabled="!preview" @click="exportReviewCsv">匯出核對 CSV</button>
      <button type="button" :disabled="!selectedCount || applying" @click="applySelected">{{ applying ? '匯入中…' : `確認匯入所選 ${selectedCount} 筆` }}</button>
    </div>
    <p v-if="message" class="notice">{{ message }}</p>
    <p v-if="progress" class="notice">{{ progress }}</p>

    <template v-if="preview">
      <div class="counts">
        <span>115 版總數 {{ preview.counts.total }}</span><span>已有完整例句 {{ preview.counts.existing }}</span>
        <span>只有一種語言 {{ preview.counts.partial }}</span><span>可直接沿用 {{ preview.counts.ready }}</span>
        <span>待人工核對 {{ preview.counts.review }}</span><span>113 版無相同單字 {{ preview.counts.noMatch }}</span>
        <span>113 版無完整例句 {{ preview.counts.noExample }}</span>
      </div>
      <div class="toolbar">
        <input v-model="search" type="search" placeholder="搜尋冊、課、英文或中文">
        <select v-model="statusFilter"><option value="all">全部可比對</option><option value="ready">可直接沿用</option><option value="review">待人工核對</option></select>
        <button type="button" @click="preview.rows.forEach(row => { row.selected = row.status === '可直接沿用'; })">只勾選安全項目</button>
        <button type="button" @click="preview.rows.forEach(row => { row.selected = false; })">全部取消</button>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>沿用</th><th>115 版單字</th><th>113 版候選例句</th><th>狀態</th></tr></thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.target.id" :class="{ caution: row.status !== '可直接沿用' }">
              <td><input v-model="row.selected" type="checkbox" :disabled="row.sourceId == null"></td>
              <td><strong>{{ row.target.en_us }}</strong><br>{{ row.target.zh_tw }}<br><small>{{ row.target.volume }} {{ row.target.unit }}</small></td>
              <td>
                <select v-model="row.sourceId" @change="row.selected = false">
                  <option :value="null">請選擇 113 版例句</option>
                  <option v-for="source in row.options" :key="source.id" :value="source.id">{{ source.volume }} {{ source.unit }} · {{ source.example_en }}</option>
                </select>
                <template v-if="selectedSource(row)"><p>{{ selectedSource(row).example_en }}</p><p>{{ selectedSource(row).example_zh }}</p><small>113 版釋義：{{ selectedSource(row).zh_tw }}</small></template>
              </td>
              <td>{{ row.status }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details v-if="preview.unmatched.length"><summary>查看 113 版找不到相同單字或完整例句的 {{ preview.unmatched.length }} 筆</summary>
        <div class="unmatched-list"><span v-for="row in preview.unmatched" :key="row.target.id">{{ row.target.volume }} {{ row.target.unit }} · {{ row.target.en_us }}：{{ row.status }}</span></div>
      </details>
    </template>
  </main>
</template>

<style scoped>
.reuse-page { max-width: 1200px; margin: 24px auto; padding: 24px; background: var(--card-bg, #fff); color: var(--text-color, #222); border: 2px solid var(--border-color, #333); border-radius: 12px; }
.back-link { color: inherit; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 16px 0; }
button, input, select { font: inherit; padding: 8px 12px; border: 2px solid var(--border-color, #333); border-radius: 7px; background: var(--card-bg, #fff); color: inherit; }
button { cursor: pointer; font-weight: bold; }
button:disabled { opacity: .5; cursor: not-allowed; }
.notice { padding: 10px; background: var(--secondary-bg, #e9f2ff); border-radius: 7px; }
.counts { display: flex; flex-wrap: wrap; gap: 8px; }
.counts span { padding: 8px; border: 1px solid var(--border-color, #999); border-radius: 6px; }
.table-scroll { overflow: auto; max-height: 65vh; border: 1px solid var(--border-color, #999); }
table { width: 100%; border-collapse: collapse; min-width: 780px; }
th, td { padding: 10px; border-bottom: 1px solid var(--border-color, #ccc); text-align: left; vertical-align: top; }
th { position: sticky; top: 0; background: var(--card-bg, #fff); }
td p { margin: 6px 0; }
td select { max-width: 480px; width: 100%; }
.caution { background: var(--warning-bg, #fff6e7); }
.unmatched-list { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 0; }
.unmatched-list span { padding: 5px 7px; border: 1px solid var(--border-color, #aaa); border-radius: 5px; }
</style>
