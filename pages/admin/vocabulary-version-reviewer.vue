<script setup>
import { computed, onMounted, ref } from 'vue';
import { compareVocabularyByUnit } from '~/lib/vocabulary-version-diff';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const versions = ref([]);
const oldVersion = ref('');
const newVersion = ref('');
const oldWords = ref([]);
const newWords = ref([]);
const volume = ref('ALL');
const unit = ref('ALL');
const showSame = ref(false);
const busy = ref(false);
const status = ref('');
const compared = ref(false);

onMounted(async () => {
  const names = new Set();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version').order('id').range(from, from + 999);
    if (error) { status.value = `讀取版本失敗：${error.message}`; return; }
    for (const row of data || []) if (row.version) names.add(row.version);
    if (!data || data.length < 1000) break;
  }
  versions.value = [...names].sort((a, b) => vocabularyVersionLabel(a).localeCompare(vocabularyVersionLabel(b), 'zh-Hant'));
  oldVersion.value = versions.value[0] || '';
  newVersion.value = versions.value[1] || '';
});
const readVersion = async version => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('volume,unit,en_us,zh_tw')
      .eq('version', version).order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
};
const compare = async () => {
  if (!oldVersion.value || !newVersion.value || oldVersion.value === newVersion.value) {
    status.value = '請選擇兩個不同的單字庫版本。'; return;
  }
  busy.value = true; compared.value = false; status.value = '正在讀取資料庫中的兩個版本…';
  try {
    [oldWords.value, newWords.value] = await Promise.all([readVersion(oldVersion.value), readVersion(newVersion.value)]);
    volume.value = 'ALL'; unit.value = 'ALL'; compared.value = true;
    status.value = `讀取完成：原版 ${oldWords.value.length} 筆，新版 ${newWords.value.length} 筆。`;
  } catch (error) { status.value = `比對失敗：${error.message}`; }
  finally { busy.value = false; }
};
const volumes = computed(() => [...new Set([...oldWords.value, ...newWords.value].map(row => row.volume).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
const units = computed(() => [...new Set([...oldWords.value, ...newWords.value]
  .filter(row => volume.value === 'ALL' || row.volume === volume.value).map(row => row.unit).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
const inScope = row => (volume.value === 'ALL' || row.volume === volume.value) && (unit.value === 'ALL' || row.unit === unit.value);
const difference = computed(() => compareVocabularyByUnit(newWords.value.filter(inScope), oldWords.value.filter(inScope)));
const visibleUnits = computed(() => difference.value.units.filter(group => showSame.value || group.rows.some(row => row.status !== 'same')));
const statusLabel = { same: '兩版皆有', added: '新版新增', removed: '原版獨有', 'moved-in': '此課新增（原版其他課已有）', 'moved-out': '此課移除（新版其他課仍有）' };
</script>

<template>
  <main class="reviewer">
    <header><div><h1>🔤 單字庫版本差異比對</h1><p>直接比較資料庫中的兩個單字庫；此頁不會修改單字。</p></div><NuxtLink to="/admin">← 返回後台</NuxtLink></header>
    <section class="card controls">
      <label>左側：原版單字庫<select v-model="oldVersion" @change="compared = false"><option v-for="name in versions" :key="name" :value="name">{{ vocabularyVersionLabel(name) }}</option></select></label>
      <label>右側：新版單字庫<select v-model="newVersion" @change="compared = false"><option v-for="name in versions" :key="name" :value="name">{{ vocabularyVersionLabel(name) }}</option></select></label>
      <button :disabled="busy || !oldVersion || !newVersion || oldVersion === newVersion" @click="compare">{{ busy ? '讀取中…' : '比較資料庫版本' }}</button>
    </section>
    <p role="status">{{ status }}</p>
    <template v-if="compared">
      <section class="card scope">
        <label>冊別<select v-model="volume" @change="unit = 'ALL'"><option value="ALL">全部冊別</option><option v-for="book in volumes" :key="book" :value="book">{{ book }}</option></select></label>
        <label>單元<select v-model="unit"><option value="ALL">全部單元</option><option v-for="lesson in units" :key="lesson" :value="lesson">{{ lesson }}</option></select></label>
        <label class="checkbox"><input v-model="showSame" type="checkbox"> 顯示相同單字</label>
      </section>
      <section class="card">
        <h2>差異摘要</h2>
        <div class="metrics"><div>原版單字數（不重複）<strong>{{ difference.oldCount }}</strong></div><div>新版單字數（不重複）<strong>{{ difference.newCount }}</strong></div><div>新版新增單字<strong>{{ difference.addedWords }}</strong></div><div>原版獨有單字<strong>{{ difference.removedWords }}</strong></div><div>課次分布變動單字<strong>{{ difference.movedWords }}</strong></div></div>
        <p>單字數依英文拼字去重；比較時忽略大小寫、空格及標點。中文釋義變更不計入單字增減；課次分布變動指同一單字在兩版本出現的課次不同。</p>
      </section>
      <section v-for="group in visibleUnits" :key="`${group.volume}|${group.unit}`" class="card">
        <h2>{{ group.volume }} {{ group.unit }}　原版 {{ group.oldCount }} 字／新版 {{ group.newCount }} 字　新版新增 {{ group.added }}、原版獨有 {{ group.removed }}、此課新增但原版其他課已有 {{ group.movedIn }}、此課移除但新版其他課仍有 {{ group.movedOut }}</h2>
        <div class="scroll"><table><thead><tr><th>{{ vocabularyVersionLabel(oldVersion) }}（原版）</th><th>{{ vocabularyVersionLabel(newVersion) }}（新版）</th><th>差異</th></tr></thead><tbody>
          <tr v-for="row in group.rows.filter(item => showSame || item.status !== 'same')" :key="row.key" :class="`status-${row.status}`">
            <td>{{ row.old?.en_us || '—' }}<small v-if="row.old">{{ row.old.zh_tw }}</small></td>
            <td>{{ row.new?.en_us || '—' }}<small v-if="row.new">{{ row.new.zh_tw }}</small></td>
            <td>{{ statusLabel[row.status] }}</td>
          </tr>
        </tbody></table></div>
      </section>
      <p v-if="!visibleUnits.length" class="card">所選冊課沒有單字差異。可勾選「顯示相同單字」查看完整清單。</p>
    </template>
  </main>
</template>

<style scoped>
.reviewer{max-width:1120px;margin:25px auto;padding:20px;color:var(--text-main)}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}h1{margin:0}header a{color:var(--text-main)}
.card{background:var(--box-bg);border:var(--box-border-width) solid var(--border-color);border-radius:var(--radius-box);padding:20px;margin:18px 0;box-shadow:var(--shadow-box)}
.controls,.scope{display:flex;align-items:end;gap:14px;flex-wrap:wrap}.controls label,.scope label{display:grid;gap:6px;min-width:190px;flex:1;font-weight:700}
.scope .checkbox{display:flex;align-items:center;min-width:150px}select,button{font:inherit;padding:9px;border-radius:var(--radius-element);border:var(--border-width) solid var(--border-color)}select{background:var(--input-bg);color:var(--text-main)}button{background:var(--btn-primary-bg);color:var(--btn-primary-text);box-shadow:var(--shadow-btn);cursor:pointer;font-weight:700}button:disabled{opacity:.6;cursor:wait}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:16px 0}.metrics>div{padding:12px;background:var(--tab-bg);border:1px solid var(--border-color)}.metrics strong{display:block;font-size:1.5rem}
.scroll{overflow:auto;max-height:500px}table{border-collapse:collapse;width:100%;min-width:540px;margin-top:12px}th,td{width:40%;border-bottom:1px solid var(--border-color);padding:9px;text-align:left;vertical-align:top}th:last-child,td:last-child{width:20%}td small{display:block;color:var(--text-muted);font-size:.85em}.status-added,.status-moved-in{background:var(--success-bg)}.status-removed,.status-moved-out{background:var(--danger-bg)}
</style>
