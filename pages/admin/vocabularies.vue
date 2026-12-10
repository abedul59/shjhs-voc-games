<script setup>
import { computed, ref, onMounted, watch, nextTick } from 'vue';
import Papa from 'papaparse';
import { isNamedVocabularyVersion, namedVocabularyVersion, vocabularyVersionLabel } from '~/lib/vocabulary-version-names';
import { readVocabularyCatalog, writeVocabularyCatalog } from '~/lib/vocabulary-catalog';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();

const vocabularies = ref([]);
const isLoading = ref(true);
const isUploading = ref(false);
const vocabularyImportResult = ref('');
const exampleImport = ref(null);
const exampleImportError = ref('');
const exampleImportBusy = ref(false);
const exportVersionExamples = async () => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version,volume,unit,en_us,zh_tw,example_en,example_zh')
      .eq('version', selectedVersion.value).order('id').range(from, from + 999);
    if (error) { exampleImportError.value = error.message; return; }
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const csv = '\uFEFF' + Papa.unparse(rows, { columns: ['version', 'volume', 'unit', 'en_us', 'zh_tw', 'example_en', 'example_zh'] });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${vocabularyVersionLabel(selectedVersion.value)}-全冊單字例句.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const normalizeExampleWord = value => String(value || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9]+/g, ' ').trim();
const exampleAliases = { 'years old': 'year s old', 'sons': 'son', 'walls': 'wall', 'parents': 'parent', 'cookies': 'cookie', 'notebooks': 'notebook', 'sundays': 'sunday', 'months': 'month', 'tigers': 'tiger', 'zebras': 'zebra', 'monkeys': 'monkey', 'foxes': 'fox', 'bears': 'bear', 'studying': 'study', 'thinking': 'think', 'reporting': 'report', 'cleaning up': 'clean up', 'taking a picture': 'take a picture', 'shaking hands': 'shake hands', 'guy': 'guys', 'can': 'can t' };
const exampleWordKey = value => exampleAliases[normalizeExampleWord(value)] || normalizeExampleWord(value);

const prepareExampleImport = file => {
  exampleImport.value = null;
  exampleImportError.value = '';
  if (!file) return;
  Papa.parse(file, {
    header: true, skipEmptyLines: true,
    complete: async results => {
      const rows = results.data.filter(row => row.en_us && row.unit);
      if (!rows.length || !Object.hasOwn(results.data[0], 'example_en') || !Object.hasOwn(results.data[0], 'example_zh')) { exampleImportError.value = 'CSV 需有 unit、en_us、example_en、example_zh 欄位。'; return; }
      const books = [...new Set(rows.map(row => String(row.volume || selectedVolume.value).trim()))];
      const dbRows = [];
      for (const volume of books) {
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase.from('vocabularies').select('id,volume,unit,en_us,example_en,example_zh')
            .eq('version', selectedVersion.value).eq('volume', volume).order('id').range(from, from + 999);
          if (error) { exampleImportError.value = error.message; return; }
          dbRows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
      }
      const byKey = new Map();
      for (const row of dbRows) {
        const key = `${row.volume}|${row.unit}|${exampleWordKey(row.en_us)}`;
        byKey.set(key, [...(byKey.get(key) || []), row]);
      }
      const updates = [], unmatched = [];
      for (const row of rows) {
        const key = `${String(row.volume || selectedVolume.value).trim()}|${String(row.unit).trim()}|${exampleWordKey(row.en_us)}`;
        const matches = byKey.get(key) || [];
        if (matches.length !== 1) unmatched.push(`${row.unit} ${row.en_us}${matches.length > 1 ? '（重複單字）' : ''}`);
        else if (row.example_en && row.example_zh) updates.push({ id: matches[0].id, word: row.en_us, unit: row.unit, example_en: String(row.example_en).trim(), example_zh: String(row.example_zh).trim() });
      }
      exampleImport.value = { fileName: file.name, version: selectedVersion.value, total: rows.length, updates, unmatched };
    },
    error: error => { exampleImportError.value = error.message; }
  });
};

const applyExampleImport = async () => {
  if (!exampleImport.value?.updates.length || exampleImportBusy.value) return;
  if (exampleImport.value.version !== selectedVersion.value) { exampleImportError.value = '版本已變更，請重新選擇匯入檔。'; return; }
  exampleImportBusy.value = true;
  let done = 0;
  for (const row of exampleImport.value.updates) {
    const { error } = await supabase.from('vocabularies').update({ example_en: row.example_en, example_zh: row.example_zh }).eq('id', row.id);
    if (error) { exampleImportError.value = `已更新 ${done} 筆；${row.unit} ${row.word} 失敗：${error.message}`; break; }
    done++;
  }
  if (done === exampleImport.value.updates.length) {
    exampleImportError.value = `已更新 ${done} 筆來源例句。`;
    exampleImport.value = null;
    await fetchVocabularies();
  }
  exampleImportBusy.value = false;
};

// 畫面上的篩選器狀態
const selectedVersion = ref('翰林');
const versionOptions = ref([]);
const databaseVersions = ref([]);
const versionBusy = ref(false);
const versionMessage = ref('');
const versionVolumes = ref({});
const selectedVolume = ref('B4');
const selectedUnit = ref('U1');
const isElementaryVersion = computed(() => versionVolumes.value[selectedVersion.value]?.some(volume => String(volume).startsWith('E')) || selectedVersion.value.includes('國小'));
const fetchVersionOptions = async () => {
  const versions = new Set();
  const stored = new Set();
  const volumes = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version,volume').order('id').range(from, from + 999);
    if (error) break;
    data?.forEach(row => { if (row.version) { versions.add(row.version); stored.add(row.version); (volumes[row.version] ||= new Set()).add(row.volume); } });
    if (!data || data.length < 1000) break;
  }
  versionOptions.value = versions.size ? [...versions] : [selectedVersion.value];
  databaseVersions.value = [...stored];
  versionVolumes.value = Object.fromEntries(Object.entries(volumes).map(([name, list]) => [name, [...list]]));
  if (versionOptions.value.length && !versionOptions.value.includes(selectedVersion.value)) selectedVersion.value = versionOptions.value[0];
};

const versionExists = computed(() => databaseVersions.value.includes(selectedVersion.value));
const updateCatalogVersion = async (oldName, newName = '') => {
  const { data, error } = await supabase.from('system_settings')
    .select('*').eq('id', 1).maybeSingle();
  if (error || !data) return error?.message || '';
  const locked = Array.isArray(data.locked_units) ? data.locked_units : [];
  const catalog = readVocabularyCatalog(locked);
  let updated = locked.filter(item => typeof item === 'string' && !item.startsWith(`${oldName}|`));
  if (newName) updated = locked.map(item => typeof item === 'string' && item.startsWith(`${oldName}|`) ? `${newName}${item.slice(oldName.length)}` : item);
  if (catalog) {
    catalog.versions = catalog.versions.map(name => name === oldName ? newName : name).filter(Boolean);
    if (catalog.names[oldName]) {
      if (newName) catalog.names[newName] = catalog.names[oldName];
      delete catalog.names[oldName];
    }
    updated = writeVocabularyCatalog(updated, catalog);
  }
  const payload = { locked_units: updated };
  for (const field of ['theme_task_version', 'bgm_task_version']) {
    if (data[field] === oldName) payload[field] = newName || databaseVersions.value.find(version => version !== oldName) || oldName;
  }
  if (data.grade_access_settings) {
    const grades = structuredClone(data.grade_access_settings);
    for (const settings of Object.values(grades)) {
      for (const field of ['theme_task_version', 'bgm_task_version']) {
        if (settings?.[field] === oldName) settings[field] = newName || databaseVersions.value.find(version => version !== oldName) || oldName;
      }
    }
    payload.grade_access_settings = grades;
  }
  const result = await supabase.from('system_settings').update(payload).eq('id', 1);
  return result.error?.message || '';
};

const updateVersionReferences = async (oldName, newName = '') => {
  const failures = [];
  const replaceKeys = values => values.map(value => typeof value === 'string' && value.startsWith(`${oldName}|`)
    ? (newName ? `${newName}${value.slice(oldName.length)}` : null) : value).filter(Boolean);
  for (const [table, key, field] of [
    ['students', 'id', 'allowed_vocab_scope'],
    ['happy_farm_lesson_access', 'class_name', 'units'],
    ['isekai_farm_lesson_access', 'class_name', 'units'],
    ['class_game_unlock_rules', 'id', 'requirement_scope']
  ]) {
    for (let from = 0; ; from += 500) {
      const { data, error } = await supabase.from(table).select(`${key},${field}`).order(key).range(from, from + 499);
      if (error) { failures.push(`${table}：${error.message}`); break; }
      for (const row of data || []) {
        const original = row[field];
        const list = Array.isArray(original) ? original : original?.scopes;
        if (!Array.isArray(list) || !list.some(value => typeof value === 'string' && value.startsWith(`${oldName}|`))) continue;
        const updated = Array.isArray(original) ? replaceKeys(original) : { ...original, scopes: replaceKeys(list) };
        const result = await supabase.from(table).update({ [field]: updated }).eq(key, row[key]);
        if (result.error) failures.push(`${table}：${result.error.message}`);
      }
      if (!data || data.length < 500) break;
    }
  }
  return failures;
};

const migrateVersionRecords = async (oldName, newName) => {
  const results = [];
  for (const table of ['game_records', 'grammar_student_answers']) {
    const { count, error: countError } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('version', oldName);
    if (countError) { results.push(`${table} 查詢失敗：${countError.message}`); continue; }
    if (!count) continue;
    const { error } = await supabase.from(table).update({ version: newName }).eq('version', oldName);
    if (error) { results.push(`${table} 更新失敗：${error.message}`); continue; }
    const { count: remaining, error: verifyError } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('version', oldName);
    results.push(verifyError ? `${table} 無法核對：${verifyError.message}` : remaining ? `${table} 仍有 ${remaining} 筆舊版紀錄` : `${table} 已接續 ${count} 筆`);
  }
  const legacy = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from('game_records').select('id,unit_played')
      .eq('game_type', '文法遊樂園').is('version', null).like('unit_played', `${oldName} %`)
      .order('id').range(from, from + 499);
    if (error) { results.push(`舊文法遊樂園紀錄查詢失敗：${error.message}`); break; }
    legacy.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  let legacyDone = 0;
  for (const row of legacy) {
    const match = row.unit_played?.slice(oldName.length).trim().match(/^(B[1-6])-(.+)$/);
    if (!match) continue;
    const { error } = await supabase.from('game_records').update({ version: newName, volume: match[1], unit_played: match[2] }).eq('id', row.id);
    if (!error) legacyDone++;
    else results.push(`舊文法遊樂園紀錄更新失敗：${error.message}`);
  }
  if (legacyDone) results.push(`舊文法遊樂園紀錄已接續 ${legacyDone} 筆`);
  return results;
};

const reconnectOldRecords = async () => {
  const target = selectedVersion.value;
  if (!versionExists.value || versionBusy.value) return;
  const oldName = prompt(`將哪個舊版本的紀錄接續到「${vocabularyVersionLabel(target)}」？請輸入舊版完整名稱：`)?.trim();
  if (!oldName || oldName === target) return;
  if (databaseVersions.value.includes(oldName)) { versionMessage.value = '舊名稱仍是現有單字版本，請先確認要接續的版本。'; return; }
  if (!confirm(`確認將紀錄中的「${oldName}」改為「${target}」？此操作會更新遊戲及文法作答紀錄的版本欄位。`)) return;
  versionBusy.value = true;
  versionMessage.value = (await migrateVersionRecords(oldName, target)).join('；') || '找不到使用舊版本名稱的紀錄。';
  versionBusy.value = false;
};

const renameVersion = async () => {
  const oldName = selectedVersion.value;
  if (!versionExists.value || versionBusy.value) return;
  const visibleName = vocabularyVersionLabel(oldName);
  const requestedName = prompt(`將「${visibleName}」改名為：`, visibleName)?.trim();
  if (!requestedName) return;
  if (requestedName.length > 60 || requestedName.includes('|') || requestedName.startsWith('版本庫｜')) {
    versionMessage.value = '版本名稱不可超過 60 字，也不可包含 | 或「版本庫｜」內部前綴。'; return;
  }
  const newName = isNamedVocabularyVersion(oldName) ? namedVocabularyVersion(requestedName) : requestedName;
  if (newName === oldName) return;
  if (databaseVersions.value.some(version => version !== oldName && vocabularyVersionLabel(version) === requestedName)) {
    versionMessage.value = '畫面上已有相同名稱的版本，請使用不同名稱。'; return;
  }
  versionBusy.value = true;
  versionMessage.value = '';
  const { error } = await supabase.from('vocabularies').update({ version: newName }).eq('version', oldName);
  if (error) versionMessage.value = `改名失敗：${error.message}`;
  else {
    const { count: remaining, error: verifyError } = await supabase.from('vocabularies').select('id', { count: 'exact', head: true }).eq('version', oldName);
    if (verifyError || remaining) {
      versionMessage.value = `部分單字未改名，請先檢查舊版本剩餘筆數：${verifyError?.message || remaining}`;
      await fetchVersionOptions();
      versionBusy.value = false;
      return;
    }
    const settingsError = await updateCatalogVersion(oldName, newName);
    const referenceErrors = await updateVersionReferences(oldName, newName);
    const recordResults = await migrateVersionRecords(oldName, newName);
    selectedVersion.value = newName;
    await fetchVersionOptions();
    versionMessage.value = settingsError || referenceErrors.length
      ? `「${vocabularyVersionLabel(newName)}」已改名；部分權限設定未更新：${[settingsError, ...referenceErrors].filter(Boolean).join('；')}。${recordResults.join('；')}`
      : `版本已改名為「${vocabularyVersionLabel(newName)}」。${recordResults.join('；') || '沒有舊版紀錄需要接續。'}`;
  }
  versionBusy.value = false;
};

const deleteVersion = async () => {
  const name = selectedVersion.value;
  if (!versionExists.value || versionBusy.value) return;
  const { count, error: countError } = await supabase.from('vocabularies').select('id', { count: 'exact', head: true }).eq('version', name);
  if (countError) { versionMessage.value = `無法確認筆數：${countError.message}`; return; }
  if (prompt(`將刪除「${vocabularyVersionLabel(name)}」全部 ${count} 筆單字，且無法復原。請輸入畫面上的版本名稱確認：`) !== vocabularyVersionLabel(name)) return;
  versionBusy.value = true;
  versionMessage.value = '';
  const { error } = await supabase.from('vocabularies').delete().eq('version', name);
  if (error) versionMessage.value = `刪除失敗：${error.message}`;
  else {
    const { count: remaining, error: verifyError } = await supabase.from('vocabularies').select('id', { count: 'exact', head: true }).eq('version', name);
    if (verifyError || remaining) {
      versionMessage.value = `部分單字未刪除，請先檢查剩餘筆數：${verifyError?.message || remaining}`;
      await fetchVersionOptions();
      versionBusy.value = false;
      return;
    }
    const settingsError = await updateCatalogVersion(name);
    const referenceErrors = await updateVersionReferences(name);
    selectedVersion.value = databaseVersions.value.find(version => version !== name) || '翰林';
    await fetchVersionOptions();
    versionMessage.value = settingsError || referenceErrors.length
      ? `已刪除「${vocabularyVersionLabel(name)}」的 ${count} 筆；部分權限設定未更新：${[settingsError, ...referenceErrors].filter(Boolean).join('；')}`
      : `已刪除「${vocabularyVersionLabel(name)}」的 ${count} 筆單字。既有遊玩紀錄仍保留。`;
  }
  versionBusy.value = false;
};

// 編輯或新增單字的表單資料 (🌟 已修正為 example_en 與 example_zh)
const showModal = ref(false);
const isEditing = ref(false);
const formData = ref({
  id: null,
  version: '',
  volume: '',
  unit: '',
  en_us: '',
  zh_tw: '',
  example_en: '',
  example_zh: ''
});

// 從資料庫載入單字列表
const fetchVocabularies = async () => {
  isLoading.value = true;
  const requestedVersion = selectedVersion.value;
  const requestedVolume = selectedVolume.value;
  const requestedUnit = selectedUnit.value;
  let query = supabase.from('vocabularies').select('*')
    .eq('version', requestedVersion)
    .eq('volume', requestedVolume)
    .eq('unit', requestedUnit)
    .order('id', { ascending: true });

  const { data, error } = await query;
  if (requestedVersion !== selectedVersion.value || requestedVolume !== selectedVolume.value || requestedUnit !== selectedUnit.value) return null;
  if (!error && data) {
    vocabularies.value = data;
  }
  isLoading.value = false;
  return error ? null : data;
};

// 監聽篩選條件變化，自動重新載入
watch(selectedVersion, () => {
  selectedVolume.value = isElementaryVersion.value ? 'E1' : 'B1';
  selectedUnit.value = 'U1';
});
watch([selectedVersion, selectedVolume, selectedUnit], () => {
  fetchVocabularies();
});

onMounted(() => {
  fetchVocabularies();
  fetchVersionOptions();
});

// 打開新增視窗
const openAddModal = () => {
  isEditing.value = false;
  formData.value = { 
    id: null, 
    version: selectedVersion.value, 
    volume: selectedVolume.value, 
    unit: selectedUnit.value, 
    en_us: '', 
    zh_tw: '',
    example_en: '',
    example_zh: ''
  };
  showModal.value = true;
};

// 打開編輯視窗
const openEditModal = (item) => {
  isEditing.value = true;
  formData.value = { ...item };
  showModal.value = true;
};

// 關閉視窗
const closeModal = () => {
  showModal.value = false;
};

// 儲存單字 (🌟 已修正對齊資料庫真實欄位)
const saveVocabulary = async () => {
  if (!formData.value.en_us || !formData.value.zh_tw) {
    alert('英文與中文為必填欄位！');
    return;
  }
  
  if (isEditing.value) {
    const { error } = await supabase.from('vocabularies').update({
      en_us: formData.value.en_us,
      zh_tw: formData.value.zh_tw,
      example_en: formData.value.example_en,
      example_zh: formData.value.example_zh
    }).eq('id', formData.value.id);
    if (error) alert('更新失敗：' + error.message);
  } else {
    const { error } = await supabase.from('vocabularies').insert([{
      version: formData.value.version,
      volume: formData.value.volume,
      unit: formData.value.unit,
      en_us: formData.value.en_us,
      zh_tw: formData.value.zh_tw,
      example_en: formData.value.example_en,
      example_zh: formData.value.example_zh
    }]);
    if (error) alert('新增失敗：' + error.message);
  }
  
  closeModal();
  fetchVocabularies();
};

// 刪除單字
const deleteVocabulary = async (id) => {
  if (!confirm('確定要刪除這個單字嗎？刪除後無法復原！')) return;
  const { error } = await supabase.from('vocabularies').delete().eq('id', id);
  if (error) alert('刪除失敗：' + error.message);
  else fetchVocabularies();
};

// 匯出 CSV 
const exportToCSV = () => {
  if (vocabularies.value.length === 0) {
    alert('目前沒有資料可以匯出。');
    return;
  }
  const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
    + "version,volume,unit,en_us,zh_tw,example_en,example_zh\n"
    + vocabularies.value.map(v => `${v.version},${v.volume},${v.unit},${v.en_us},${v.zh_tw},${v.example_en || ''},${v.example_zh || ''}`).join("\n");
    
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `vocabularies_${vocabularyVersionLabel(selectedVersion.value)}_${selectedVolume.value}_${selectedUnit.value}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// 匯入 CSV
const handleFileUpload = (event) => {
  const file = event.target.files[0];
  if (!file) return;

  isUploading.value = true;
  vocabularyImportResult.value = '';
  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    complete: async (results) => {
      const cleanData = [];
      for (const row of results.data) {
        if (row.en_us && row.zh_tw) {
          cleanData.push({
            version: row.version ? row.version.trim() : selectedVersion.value,
            volume: row.volume ? row.volume.trim() : selectedVolume.value,
            unit: row.unit ? row.unit.trim() : selectedUnit.value,
            en_us: row.en_us.trim(),
            zh_tw: row.zh_tw.trim(),
            example_en: row.example_en ? row.example_en.trim() : null,
            example_zh: row.example_zh ? row.example_zh.trim() : null
          });
        }
      }

      if (cleanData.length > 0) {
        const { error } = await supabase.from('vocabularies').insert(cleanData);
        if (error) {
          alert('匯入失敗：' + error.message);
        } else {
          const destination = cleanData[0];
          const destinations = new Set(cleanData.map(row => `${row.version}\u0000${row.volume}\u0000${row.unit}`));
          versionOptions.value = [...new Set([...versionOptions.value, ...cleanData.map(row => row.version)])];
          selectedVersion.value = destination.version;
          await nextTick();
          selectedVolume.value = destination.volume;
          selectedUnit.value = destination.unit;
          await nextTick();
          const visibleRows = await fetchVocabularies();
          vocabularyImportResult.value = `已匯入 ${cleanData.length} 筆至 ${destination.version}／${destination.volume}／${destination.unit}${destinations.size > 1 ? ` 等 ${destinations.size} 個位置` : ''}；目前顯示 ${visibleRows?.length ?? '讀取失敗'} 筆。`;
          await fetchVersionOptions();
        }
      } else {
        alert('CSV 格式錯誤或沒有有效資料 (請確認表頭有 en_us 和 zh_tw)');
      }
      isUploading.value = false;
      event.target.value = ''; 
    },
    error: (err) => {
      alert('解析 CSV 失敗：' + err.message);
      isUploading.value = false;
    }
  });
};
</script>

<template>
  <div class="admin-container">
    <div class="header">
      <h1>📝 編輯單字庫</h1>
    </div>

    <div class="top-actions">
      <NuxtLink to="/admin" class="retro-btn back-btn">← 返回後台</NuxtLink>
      
      <div class="action-group">
        <button class="retro-btn add-btn" @click="openAddModal">➕ 新增單字</button>
        <button class="retro-btn export-btn" @click="exportToCSV" :disabled="isLoading">📊 匯出單字</button>
        
        <label class="retro-btn import-btn" :class="{ disabled: isUploading }">
          <input type="file" @change="handleFileUpload" accept=".csv" style="display: none;" :disabled="isUploading" />
          {{ isUploading ? '匯入中...' : '📥 匯入CSV' }}
        </label>
        <label class="retro-btn import-btn">
          <input type="file" accept=".csv,text/csv" style="display:none" @change="prepareExampleImport($event.target.files[0]); $event.target.value = ''">
          📖 匯入既有單字例句
        </label>
      </div>
    </div>

    <p v-if="vocabularyImportResult" role="status" class="filters-panel retro-element">{{ vocabularyImportResult }}</p>

    <div class="filters-panel retro-element">
      <div class="filter-group">
        <label>版本：</label>
        <select v-model="selectedVersion" class="retro-input">
          <option v-for="name in versionOptions" :key="name" :value="name">{{ vocabularyVersionLabel(name) }}</option>
        </select>
        <button class="retro-btn export-btn" type="button" :disabled="!versionExists || versionBusy" @click="renameVersion">修改版本名稱</button>
        <button class="retro-btn export-btn" type="button" :disabled="!versionExists || versionBusy" @click="reconnectOldRecords">接續舊版紀錄</button>
        <button class="retro-btn" type="button" :disabled="!versionExists || versionBusy" @click="deleteVersion">刪除整個版本</button>
      </div>
      <p v-if="versionMessage" role="status">{{ versionMessage }}</p>
      <div class="filter-group">
        <label>冊數：</label>
        <select v-model="selectedVolume" class="retro-input">
          <template v-if="isElementaryVersion"><option v-for="i in 10" :key="i" :value="`E${i}`">第 {{ i }} 冊 (E{{ i }})</option></template>
          <template v-else><option v-for="i in 6" :key="i" :value="`B${i}`">第 {{ i }} 冊 (B{{ i }})</option></template>
        </select>
      </div>
      <div class="filter-group">
        <label>單元：</label>
        <select v-model="selectedUnit" class="retro-input">
          <option value="Get Ready">課前準備 (Get Ready)</option>
          <option value="CF">跨文化 (CF)</option>
          <option v-for="i in 10" :key="i" :value="`U${i}`">單元 {{ i }} (U{{ i }})</option>
        </select>
      </div>
    </div>

    <div v-if="exampleImport || exampleImportError" class="filters-panel retro-element" style="display:block">
      <p v-if="exampleImportError">{{ exampleImportError }}</p>
      <template v-if="exampleImport">
        <h3>例句匯入預覽：{{ exampleImport.fileName }}</h3>
        <p>目標版本：{{ vocabularyVersionLabel(exampleImport.version) }}；CSV 共 {{ exampleImport.total }} 筆；來源例句可更新 {{ exampleImport.updates.length }} 筆；未匹配 {{ exampleImport.unmatched.length }} 筆。缺少的例句可另行編輯或匯入。</p>
        <details v-if="exampleImport.unmatched.length"><summary>查看未匹配單字</summary><p>{{ exampleImport.unmatched.join('、') }}</p></details>
        <p>匯入只更新既有單字的中英文例句，不會新增單字。請先確認目標版本。</p>
        <button class="retro-btn import-btn" type="button" :disabled="exampleImportBusy || !exampleImport.updates.length" @click="applyExampleImport">{{ exampleImportBusy ? '更新中…' : '確認更新例句' }}</button>
      </template>
    </div>

    <div class="filters-panel retro-element" style="display:block"><button class="retro-btn export-btn" type="button" @click="exportVersionExamples">匯出目前版本全部例句 CSV</button></div>

    <p v-if="isElementaryVersion">國小詞表使用獨立版本與 E1～E10 冊次。CSV 欄位請填 version、volume、unit、en_us、zh_tw；匯入前請核對出版社、冊次與中文釋義。</p>
    <div class="table-container retro-element">
      <p v-if="isLoading" class="loading-msg">⏳ 讀取中...</p>
      <table v-else class="retro-table">
        <thead>
          <tr>
            <th>英文 (English)</th>
            <th>中文 (Chinese)</th>
            <th>例句 (包含中英)</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="vocabularies.length === 0">
            <td colspan="4" class="empty-msg">此單元目前沒有單字，請點擊右上方新增或匯入。</td>
          </tr>
          <tr v-for="word in vocabularies" :key="word.id">
            <td class="en-text"><strong>{{ word.en_us }}</strong></td>
            <td class="zh-text">{{ word.zh_tw }}</td>
            <td class="example-text">
              <div v-if="word.example_en">
                <span class="en-ex">{{ word.example_en }}</span><br>
                <span class="zh-ex">{{ word.example_zh }}</span>
              </div>
              <div v-else class="no-ex">-</div>
            </td>
            <td class="actions-col">
              <button class="action-btn edit-btn" @click="openEditModal(word)">✏️</button>
              <button class="action-btn delete-btn" @click="deleteVocabulary(word.id)">🗑️</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showModal" class="modal-overlay">
      <div class="modal-box retro-element">
        <h2>{{ isEditing ? '✏️ 編輯單字' : '➕ 新增單字' }}</h2>
        <div class="form-group">
          <label>所屬分類 (防呆檢查)</label>
          <p class="read-only-info">{{ formData.version }} / {{ formData.volume }} / {{ formData.unit }}</p>
        </div>
        <div class="form-group">
          <label>英文單字 (必填)</label>
          <input type="text" v-model="formData.en_us" class="retro-input" placeholder="例如: apple" />
        </div>
        <div class="form-group">
          <label>中文意義 (必填)</label>
          <input type="text" v-model="formData.zh_tw" class="retro-input" placeholder="例如: 蘋果" />
        </div>
        <div class="form-group">
          <label>英文例句 (選填)</label>
          <input type="text" v-model="formData.example_en" class="retro-input" placeholder="例如: This is an apple." />
        </div>
        <div class="form-group">
          <label>例句中文翻譯 (選填)</label>
          <input type="text" v-model="formData.example_zh" class="retro-input" placeholder="例如: 這是一顆蘋果。" />
        </div>
        
        <div class="modal-actions">
          <button class="retro-btn cancel-btn" @click="closeModal">取消</button>
          <button class="retro-btn save-btn" @click="saveVocabulary">💾 儲存</button>
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.admin-container { padding: 20px; max-width: 1000px; margin: 0 auto; min-height: 100vh;}
.header h1 { font-size: 2rem; color: var(--text-main); font-weight: 900; margin-bottom: 20px; text-align: center; }

.top-actions { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 10px;}
.action-group { display: flex; gap: 10px; flex-wrap: wrap;}

.filters-panel { background: var(--box-bg); padding: 15px 20px; display: flex; gap: 20px; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-box); margin-bottom: 20px; flex-wrap: wrap; align-items: center;}
.filter-group { display: flex; align-items: center; gap: 10px; font-weight: bold; color: var(--text-main); }
.retro-input { padding: 8px 12px; border: 2px solid var(--border-color); border-radius: 8px; font-size: 1rem; font-family: inherit; font-weight: bold; }

.table-container { background: var(--box-bg); padding: 20px; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-box); overflow-x: auto;}
.retro-table { width: 100%; border-collapse: collapse; text-align: left; }
.retro-table th, .retro-table td { padding: 12px; border-bottom: 2px dashed #ccc; color: var(--text-main); font-weight: bold;}
.retro-table th { background: var(--tab-bg); font-size: 1.1rem; border-bottom: 2px solid var(--border-color);}
.en-text { font-size: 1.2rem; color: #000; }
.example-text { font-size: 0.95rem; line-height: 1.4; }
.en-ex { color: #0277bd; }
.zh-ex { color: #666; font-size: 0.85rem;}
.no-ex { color: #aaa; font-style: italic; }
.empty-msg { text-align: center; padding: 30px; color: var(--text-muted); }
.actions-col { white-space: nowrap; width: 100px; text-align: center;}

.retro-btn { padding: 10px 15px; font-weight: bold; font-size: 1rem; cursor: pointer; border: 2px solid var(--border-color); border-radius: 8px; box-shadow: 0 4px 0 var(--border-color); transition: 0.1s; text-decoration: none; display: inline-block;}
.retro-btn:active:not(.disabled) { transform: translateY(4px); box-shadow: none; }
.retro-btn.disabled { opacity: 0.6; cursor: not-allowed; }

.back-btn { background: var(--tab-bg); color: var(--text-main); }
.add-btn { background: var(--btn-primary-bg); color: var(--btn-primary-text); }
.export-btn { background: var(--info-bg); color: var(--text-main); }
.import-btn { background: var(--success-bg); color: var(--success-color); cursor: pointer; border-color: var(--success-color); box-shadow: 0 4px 0 var(--success-color);}

.action-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; margin: 0 5px; transition: 0.2s;}
.action-btn:hover { transform: scale(1.2); }

.modal-overlay { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(0,0,0,0.6); display: flex; justify-content: center; align-items: center; z-index: 100; padding: 20px; box-sizing: border-box;}
.modal-box { background: var(--bg-color); padding: 30px; width: 100%; max-width: 500px; border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
.modal-box h2 { margin-top: 0; border-bottom: 2px solid var(--text-main); padding-bottom: 10px; }
.form-group { margin-bottom: 15px; }
.form-group label { display: block; font-weight: bold; margin-bottom: 5px; color: var(--text-main); }
.form-group input { width: 100%; box-sizing: border-box; }
.read-only-info { background: #eee; padding: 10px; border-radius: 8px; font-weight: bold; color: #555; margin: 0;}
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 25px; }
.cancel-btn { background: #e0e0e0; color: #333; }
.save-btn { background: var(--success-bg); color: #fff; border-color: #2e7d32; box-shadow: 0 4px 0 #2e7d32; }

@media (max-width: 600px) {
  .top-actions { flex-direction: column; align-items: stretch; }
  .action-group { justify-content: space-between; }
  .filters-panel { flex-direction: column; align-items: stretch; }
  .retro-table th, .retro-table td { padding: 8px; font-size: 0.9rem;}
}
</style>
