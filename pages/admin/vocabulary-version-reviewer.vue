<script setup>
import { computed, ref, onMounted } from 'vue';
import Papa from 'papaparse';
import { normalizeVocabularyRows, normalizeFixedVocabularyRows, parseVocabularyText, compareVocabularyByUnit } from '~/lib/vocabulary-version-diff';
import { namedVocabularyVersion, vocabularyVersionLabel } from '~/lib/vocabulary-version-names';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const version = ref('翰林');
const versionOptions = ref(['翰林', '南一', '康軒', '翰林國小', '康軒國小']);
const oldCopyName = ref('');
const newCopyName = ref('');
const edition = ref('');
const fallbackVolume = ref('');
const files = ref([]);
const fixedText = ref('');
const fixedFileName = ref('');
const fixedErrors = ref([]);
const sourceLabel = ref([]);
const scopeMode = ref('lessons');
const fileWords = ref([]);
const skipped = ref([]);
const dbWords = ref([]);
const history = ref([]);
const status = ref('');
const busy = ref(false);
const showSame = ref(false);
const showAllUnits = ref(false);
const scopedDbWords = computed(() => {
  if (scopeMode.value === 'all') return dbWords.value;
  const lessons = new Set(fileWords.value.map(row => `${row.volume}|${row.unit}`));
  return dbWords.value.filter(row => lessons.has(`${row.volume}|${row.unit}`));
});
const comparison = computed(() => compareVocabularyByUnit(fileWords.value, scopedDbWords.value));
const visibleUnits = computed(() => comparison.value.units.filter(unit => showAllUnits.value || unit.added + unit.removed + unit.movedIn + unit.movedOut));
const statusLabels = { same: '相同', added: '新增', removed: '舊版獨有', 'moved-in': '移入', 'moved-out': '移出' };
const lessonCount = computed(() => new Set(fileWords.value.map(row => `${row.volume} ${row.unit}`)).size);
const hasCompleteScope = computed(() => fileWords.value.length && !skipped.value.length);
const aiPrompt = '請把附件的出版社單字總表整理成 UTF-8 CSV。第一列固定為 volume,unit,en_us,zh_tw；每筆單字或片語一列。volume 使用 B1～B6（國小用 E1～E10），unit 使用 U1、U2 等，跨文化單元用 CF。保留原文英文拼字與中文釋義，去除詞性、字彙分類、頁碼；不要猜測或補上原文沒有的資料。相同單字出現在不同課次時保留各列；同冊同課同英文若有多個釋義，請合併到同一列。若欄位內有逗號或換行，請依 CSV 規則用雙引號包住。只輸出 CSV，不要 Markdown 標記。';
const snapshotKey = 'vocabulary-version-reviewer-v1';
const store = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(snapshotKey, 1);
  request.onupgradeneeded = () => request.result.createObjectStore('snapshots', { keyPath: 'id' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const readHistory = async () => {
  try {
    const db = await store();
    const entries = await new Promise((resolve, reject) => {
      const request = db.transaction('snapshots').objectStore('snapshots').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    history.value = entries.filter(entry => entry.version === version.value).sort((a, b) => b.date.localeCompare(a.date));
  } catch { status.value = '瀏覽器無法讀取本機比對紀錄，請使用匯出功能備份。'; }
};
onMounted(readHistory);
const loadVersionOptions = async () => {
  const versions = new Set(versionOptions.value);
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version').order('id').range(from, from + 999);
    if (error) return;
    data?.forEach(row => { if (row.version) versions.add(row.version); });
    if (!data || data.length < 1000) break;
  }
  versionOptions.value = [...versions];
};
onMounted(loadVersionOptions);

const readFile = async file => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (['xls', 'xlsx'].includes(ext)) {
    const XLSX = await import('xlsx');
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    return book.SheetNames.map(sheet => {
      const rows = XLSX.utils.sheet_to_json(book.Sheets[sheet], { header: 1, defval: '' });
      return normalizeVocabularyRows(rows, fallbackVolume.value || sheet);
    });
  }
  if (ext === 'csv') {
    const parsed = Papa.parse(await file.text(), { skipEmptyLines: true });
    return [normalizeVocabularyRows(parsed.data, fallbackVolume.value)];
  }
  if (ext === 'docx') {
    const mammoth = await import('mammoth/mammoth.browser.js');
    const result = await (mammoth.default || mammoth).extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return [parseVocabularyText(result.value, fallbackVolume.value)];
  }
  if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true });
    const pdf = await task.promise;
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const lines = new Map();
      content.items.forEach(item => {
        if (!item.str?.trim()) return;
        const y = Math.round(item.transform?.[5] || 0);
        const line = lines.get(y) || [];
        line.push({ x: item.transform?.[4] || 0, text: item.str });
        lines.set(y, line);
      });
      let text = [...lines.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => items.sort((a, b) => a.x - b.x).map(item => item.text).join('  ')).join('\n');
      if (text.trim().length < 20) {
        const { createWorker } = await import('tesseract.js');
        const ocr = await createWorker(['eng', 'chi_tra'], 1, { langPath: '/ocr', corePath: '/ocr/core', workerPath: '/ocr/worker.min.js', gzip: false });
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas'); canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        text = (await ocr.recognize(canvas)).data.text;
        await ocr.terminate();
      }
      pages.push(parseVocabularyText(text, fallbackVolume.value));
    }
    await task.destroy();
    return pages;
  }
  throw new Error(`${file.name} 不支援；請提供 XLS、XLSX、CSV、DOCX 或 PDF。`);
};
const chooseFiles = event => { files.value = [...event.target.files]; };
const changeVersion = () => { fileWords.value = []; dbWords.value = []; skipped.value = []; fixedErrors.value = []; status.value = ''; readHistory(); };
const chooseFixedFile = async event => {
  const file = event.target.files?.[0];
  if (file) { fixedText.value = await file.text(); fixedFileName.value = file.name; }
  event.target.value = '';
};
const copyAiPrompt = async () => {
  try { await navigator.clipboard.writeText(aiPrompt); status.value = '已複製 AI 整理指令。'; }
  catch { status.value = '無法自動複製，請在下方選取指令複製。'; }
};
const downloadTemplate = () => {
  const blob = new Blob(['\ufeffvolume,unit,en_us,zh_tw\r\nB1,U1,handsome,英俊的\r\nB1,U1,ice cream,冰淇淋\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = '單字比對固定格式範本.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const loadDatabase = async () => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('id,version,volume,unit,en_us,zh_tw,example_en,example_zh').eq('version', version.value).order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  dbWords.value = rows;
};
const compare = async () => {
  if (!files.value.length) { status.value = '請先選擇至少一份總表。'; return; }
  fileWords.value = []; dbWords.value = [];
  busy.value = true; status.value = '正在解析檔案與讀取單字庫…';
  try {
    const parsed = (await Promise.all(files.value.map(readFile))).flat();
    fileWords.value = parsed.flatMap(result => result.words);
    skipped.value = parsed.flatMap(result => result.skipped);
    fixedErrors.value = [];
    sourceLabel.value = files.value.map(file => file.name);
    if (!fileWords.value.length) throw new Error('沒有辨識出單字。可改用下方固定格式暫存匯入。');
    await loadDatabase();
    await readHistory();
    status.value = `已辨識 ${fileWords.value.length} 筆；資料庫 ${dbWords.value.length} 筆。${skipped.value.length ? `另有 ${skipped.value.length} 行無法確認，請核對原檔。` : ''}`;
  } catch (error) { status.value = `比對失敗：${error.message}`; }
  finally { busy.value = false; }
};
const compareFixed = async () => {
  fileWords.value = []; dbWords.value = [];
  busy.value = true; status.value = '正在檢查固定格式…';
  try {
    let rows;
    const text = fixedText.value.trim();
    if (!text) throw new Error('請貼上 CSV／TSV／JSON，或選擇整理好的檔案。');
    if (text.startsWith('[')) {
      const data = JSON.parse(text);
      if (!Array.isArray(data) || !data.every(row => row && typeof row === 'object')) throw new Error('JSON 須為單字物件陣列。');
      rows = [['volume', 'unit', 'en_us', 'zh_tw'], ...data.map(row => [row.volume, row.unit, row.en_us, row.zh_tw])];
    } else {
      const parsed = Papa.parse(text, { skipEmptyLines: 'greedy', delimiter: text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',' });
      if (parsed.errors.length) throw new Error(`CSV 格式錯誤：${parsed.errors[0].message}`);
      rows = parsed.data;
    }
    const result = normalizeFixedVocabularyRows(rows);
    fixedErrors.value = result.errors;
    if (result.errors.length) { status.value = `有 ${result.errors.length} 行格式問題，請修正後再比對；尚未使用這份資料。`; return; }
    if (!result.words.length) throw new Error('固定格式中沒有有效單字。');
    fileWords.value = result.words;
    skipped.value = [];
    sourceLabel.value = [fixedFileName.value || '貼上固定格式'];
    await loadDatabase();
    await readHistory();
    status.value = `暫存 ${fileWords.value.length} 筆；資料庫 ${dbWords.value.length} 筆。只供比對，不會寫入單字庫。`;
  } catch (error) { fixedErrors.value = []; status.value = `暫存匯入失敗：${error.message}`; }
  finally { busy.value = false; }
};
const saveSnapshot = async () => {
  if (!fileWords.value.length) return;
  try {
    const db = await store();
    const item = { id: crypto.randomUUID(), version: version.value, edition: edition.value.trim() || '未標示版次', date: new Date().toISOString(), files: sourceLabel.value, words: fileWords.value,
      counts: { added: comparison.value.addedWords, removed: comparison.value.removedWords, moved: comparison.value.movedWords } };
    await new Promise((resolve, reject) => {
      const request = db.transaction('snapshots', 'readwrite').objectStore('snapshots').put(item);
      request.onsuccess = resolve; request.onerror = () => reject(request.error);
    });
    db.close(); await readHistory(); status.value = '已儲存本機快照。';
  } catch (error) { status.value = `儲存失敗：${error.message}`; }
};
const previousDifferences = entry => compareVocabularyByUnit(fileWords.value, entry.words);
const exportHistory = () => {
  const blob = new Blob([JSON.stringify(history.value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `${version.value}-單字比對紀錄.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const importHistory = async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const entries = JSON.parse(await file.text());
    if (!Array.isArray(entries) || !entries.every(entry => entry.id && entry.version && Array.isArray(entry.words))) throw new Error('紀錄格式不正確');
    const db = await store();
    for (const entry of entries) await new Promise((resolve, reject) => {
      const request = db.transaction('snapshots', 'readwrite').objectStore('snapshots').put(entry);
      request.onsuccess = resolve; request.onerror = () => reject(request.error);
    });
    db.close(); await readHistory(); status.value = `已匯入 ${entries.length} 筆快照。`;
  } catch (error) { status.value = `匯入紀錄失敗：${error.message}`; }
  event.target.value = '';
};
const exportDifferences = () => {
  const csv = Papa.unparse(comparison.value.units.flatMap(unit => unit.rows.filter(row => row.status !== 'same').map(row => ({ 冊次: unit.volume, 課次: unit.unit, 舊版英文: row.old?.en_us || '', 新版英文: row.new?.en_us || '', 差異: row.status }))));
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `${version.value}-單字差異.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const saveNamedLibraries = async () => {
  const oldName = oldCopyName.value.trim(), newName = newCopyName.value.trim();
  if (!fileWords.value.length || !dbWords.value.length) { status.value = '請先完成總表與資料庫比對。'; return; }
  if (!oldName || !newName || oldName.length > 60 || newName.length > 60 || new Set([namedVocabularyVersion(oldName), namedVocabularyVersion(newName), version.value]).size !== 3) {
    status.value = '請填兩個不同且未超過 60 字的名稱，也不要與目前使用的版本同名。'; return;
  }
  busy.value = true;
  const insertedIds = [];
  try {
    for (const name of [oldName, newName].map(namedVocabularyVersion)) {
      const { data, error } = await supabase.from('vocabularies').select('id').eq('version', name).limit(1);
      if (error) throw error;
      if (data?.length) throw new Error(`「${name}」已存在，請換一個名稱。`);
    }
    if (!confirm(`將目前「${version.value}」的 ${dbWords.value.length} 筆複製為「${oldName}」，並把新總表 ${fileWords.value.length} 筆存為「${newName}」？\n原本「${version.value}」會保留，學生端仍使用原版本。`)) return;
    const sources = [
      { name: namedVocabularyVersion(oldName), rows: dbWords.value.map(({ volume, unit, en_us, zh_tw, example_en, example_zh }) => ({ volume, unit, en_us, zh_tw, example_en, example_zh })) },
      { name: namedVocabularyVersion(newName), rows: fileWords.value.map(({ volume, unit, en_us, zh_tw }) => ({ volume, unit, en_us, zh_tw })) }
    ];
    for (const source of sources) {
      for (let start = 0; start < source.rows.length; start += 200) {
        const batch = source.rows.slice(start, start + 200).map(row => ({ ...row, version: source.name }));
        const { data, error } = await supabase.from('vocabularies').insert(batch).select('id');
        if (error) throw error;
        insertedIds.push(...(data || []).map(row => row.id));
        status.value = `正在儲存「${source.name}」：${Math.min(start + 200, source.rows.length)}／${source.rows.length}`;
      }
    }
    await loadVersionOptions();
    status.value = `已建立「${oldName}」與「${newName}」兩個命名單字庫；「${version.value}」保留供目前學生使用。`;
  } catch (error) {
    let rollbackError = '';
    for (let start = 0; start < insertedIds.length; start += 200) {
      const { error: rollback } = await supabase.from('vocabularies').delete().in('id', insertedIds.slice(start, start + 200));
      if (rollback) rollbackError = rollback.message;
    }
    status.value = `另存失敗：${error.message}${rollbackError ? `；清理已新增資料也失敗：${rollbackError}` : '；已清理本次新增資料。'}`;
  } finally { busy.value = false; }
};
const exportNormalized = () => {
  if (!fileWords.value.length) return;
  const csv = Papa.unparse(fileWords.value, { columns: ['volume', 'unit', 'en_us', 'zh_tw'] });
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `${version.value}-暫存單字.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
</script>

<template>
  <main class="reviewer">
    <header><div><h1>🔤 單字版本差異比對</h1><p>上傳出版社總表，找出與目前單字庫的差異；此工具不會改動單字庫。</p></div><NuxtLink to="/admin">← 返回後台</NuxtLink></header>
    <section class="card controls">
      <label>出版社版本<select v-model="version" @change="changeVersion"><option v-for="name in versionOptions" :key="name" :value="name">{{ vocabularyVersionLabel(name) }}</option></select></label>
      <label>檔案版次或學年度<input v-model="edition" placeholder="例如 115 學年度修訂版"></label>
      <label>冊次（總表未標示時）<select v-model="fallbackVolume"><option value="">由檔案辨識</option><option v-for="n in 6" :key="`B${n}`" :value="`B${n}`">B{{ n }}</option><option v-for="n in 10" :key="`E${n}`" :value="`E${n}`">E{{ n }}</option></select></label>
      <label>出版社總表<input type="file" multiple accept=".xls,.xlsx,.csv,.docx,.pdf" @change="chooseFiles"></label>
      <button :disabled="busy" @click="compare">{{ busy ? '解析中…' : '解析並比對' }}</button>
    </section>
    <section class="card fixed-import">
      <h2>📥 固定格式暫存匯入</h2>
      <p>先用 AI 將原始總表整理成四欄，再貼上 CSV／TSV／JSON，或選擇整理好的檔案。暫存資料只用於本次比對，不會覆蓋資料庫。</p>
      <div class="toolbar"><button type="button" @click="copyAiPrompt">複製 AI 整理指令</button><button type="button" @click="downloadTemplate">下載 CSV 範本</button></div>
      <details><summary>查看 AI 整理指令與格式範例</summary><textarea class="prompt" readonly :value="aiPrompt" aria-label="AI 整理指令"></textarea><pre>volume,unit,en_us,zh_tw
B1,U1,handsome,英俊的
B1,U1,ice cream,冰淇淋</pre></details>
      <label>選擇整理好的 CSV／TSV／JSON<input type="file" accept=".csv,.tsv,.txt,.json" @change="chooseFixedFile"></label>
      <label>或直接貼上完整內容<textarea v-model="fixedText" class="paste" spellcheck="false" placeholder="volume,unit,en_us,zh_tw&#10;B1,U1,handsome,英俊的"></textarea></label>
      <button type="button" :disabled="busy || !fixedText.trim()" @click="compareFixed">檢查格式並暫存比對</button>
      <details v-if="fixedErrors.length" open class="notice"><summary>{{ fixedErrors.length }} 行需要修正</summary><ol><li v-for="(error, index) in fixedErrors.slice(0, 100)" :key="index">第 {{ error.line }} 行：{{ error.text }}</li></ol></details>
    </section>
    <p role="status">{{ status }}</p>
    <section v-if="fileWords.length" class="card comparison">
      <div class="toolbar"><h2>逐冊逐課比較</h2><button @click="exportDifferences">匯出差異 CSV</button><button @click="saveSnapshot">儲存此次總表快照</button></div>
      <p>比較來源：{{ sourceLabel.join('、') }}。已匯入 {{ fileWords.length }} 筆，涵蓋 {{ lessonCount }} 個冊課。</p>
      <details><summary>預覽前 30 筆新單字</summary><button type="button" @click="exportNormalized">下載全部暫存單字 CSV</button><div class="scroll"><table><thead><tr><th>冊次</th><th>課次</th><th>英文</th><th>中文</th></tr></thead><tbody><tr v-for="(row, index) in fileWords.slice(0, 30)" :key="index"><td>{{ row.volume }}</td><td>{{ row.unit }}</td><td>{{ row.en_us }}</td><td>{{ row.zh_tw }}</td></tr></tbody></table></div></details>
      <label>比對範圍<select v-model="scopeMode"><option value="lessons">只比對匯入的冊課（適合部分總表）</option><option value="all">比對整個版本（確認上傳完整總表後使用）</option></select></label>
      <div class="metrics"><div>舊版 <strong>{{ comparison.oldCount }}</strong> 個不同單字</div><div>新版 <strong>{{ comparison.newCount }}</strong> 個不同單字</div><div>新版多出 <strong>{{ comparison.addedWords }}</strong></div><div>舊版獨有 <strong>{{ comparison.removedWords }}</strong></div><div>換課 <strong>{{ comparison.movedWords }}</strong></div><div>合計變動 <strong>{{ comparison.totalChanged }}</strong></div></div>
      <p class="hint">英文大小寫、空格與標點會略過；中文釋義差異不計入。換課表示同一單字出現在不同單元。</p>
      <p v-if="!hasCompleteScope" class="notice">有 {{ skipped.length }} 行未辨識；請先核對原檔。</p>
      <div class="comparison-tools"><label><input v-model="showSame" type="checkbox">顯示相同單字</label><label><input v-model="showAllUnits" type="checkbox">顯示沒有差異的單元</label></div>
      <p v-if="!visibleUnits.length">所選範圍沒有單字增減或換課。</p>
      <details v-for="unit in visibleUnits" :key="`${unit.volume}-${unit.unit}`" class="unit-diff" :open="unit.added + unit.removed + unit.movedIn + unit.movedOut > 0">
        <summary>{{ unit.volume }} {{ unit.unit }}　舊 {{ unit.oldCount }}／新 {{ unit.newCount }}　新增 {{ unit.added }}、移除 {{ unit.removed }}、移入 {{ unit.movedIn }}、移出 {{ unit.movedOut }}</summary>
        <div class="scroll"><table><thead><tr><th>原本單字庫</th><th>新總表</th><th>差異</th></tr></thead><tbody><tr v-for="row in unit.rows.filter(item => showSame || item.status !== 'same')" :key="row.key" :class="`status-${row.status}`"><td>{{ row.old?.en_us || '—' }}<small v-if="row.old">{{ row.old.zh_tw }}</small></td><td>{{ row.new?.en_us || '—' }}<small v-if="row.new">{{ row.new.zh_tw }}</small></td><td>{{ statusLabels[row.status] }}</td></tr></tbody></table></div>
      </details>
      <details v-if="skipped.length"><summary>查看未辨識的 {{ skipped.length }} 行</summary><ol><li v-for="(row, i) in skipped.slice(0, 200)" :key="i">第 {{ row.line }} 行：{{ row.text }}</li></ol></details>
    </section>
    <section v-if="fileWords.length && dbWords.length" class="card named-libraries"><h2>另存新舊命名單字庫</h2><p>將目前資料庫複製成舊版名稱，把新總表另存成新版名稱。原本的「{{ version }}」保留，學生端目前使用的版本不會自動切換。</p><div class="name-fields"><label>原本單字庫的副本名稱<input v-model="oldCopyName" :placeholder="`${version} 114 舊版`"></label><label>新匯入單字庫名稱<input v-model="newCopyName" :placeholder="`${version} 115 新版`"></label></div><button :disabled="busy" @click="saveNamedLibraries">{{ busy ? '儲存中…' : '建立兩個命名單字庫' }}</button><p class="hint">請先確認新總表涵蓋預期冊課。命名版本可在「編輯單字庫」中查看與編輯。</p></section>
    <section class="card"><div class="toolbar"><h2>歷次總表快照</h2><button v-if="history.length" @click="exportHistory">備份紀錄 JSON</button><label>還原紀錄 JSON<input type="file" accept=".json" @change="importHistory"></label></div><p>快照保存在目前瀏覽器，可匯出備份及在其他電腦匯入。日期為上傳比對日期；實際改版時間請參考你輸入的版次或學年度。</p><p v-if="!history.length">尚無快照。</p><details v-for="entry in history" :key="entry.id"><summary>{{ new Date(entry.date).toLocaleString('zh-TW') }}　{{ entry.edition }}　{{ entry.words.length }} 筆</summary><p>檔案：{{ entry.files.join('、') }}</p><template v-if="fileWords.length"><p>相較此快照：新增 {{ previousDifferences(entry).addedWords }}、舊版獨有 {{ previousDifferences(entry).removedWords }}、換課 {{ previousDifferences(entry).movedWords }} 個單字。</p></template></details></section>
  </main>
</template>

<style scoped>
.reviewer{max-width:1100px;margin:25px auto;padding:20px;color:var(--text-main);font-family:system-ui,'Noto Sans TC',sans-serif}
.reviewer header,.toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
.reviewer h1{margin:0}.reviewer h2{margin:0;font-size:1.2rem}.reviewer a{color:var(--text-main)}
.card{background:var(--box-bg);border:var(--box-border-width) solid var(--border-color);border-radius:var(--radius-box);padding:20px;margin:18px 0;box-shadow:var(--shadow-box)}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;align-items:end}
.controls label,.card label{display:grid;gap:6px;font-weight:700}
.fixed-import{background:var(--info-bg)}.named-libraries{background:var(--success-bg)}
.fixed-import .toolbar{justify-content:flex-start;margin:14px 0}.fixed-import .toolbar button{margin-left:0}
.fixed-import textarea{box-sizing:border-box;width:100%;font:14px/1.5 ui-monospace,monospace}
.fixed-import .paste{min-height:180px;margin:8px 0}.fixed-import .prompt{min-height:135px;margin-top:10px}
.fixed-import pre{overflow:auto;background:var(--box-bg);padding:10px}.fixed-import>button{margin-top:12px}
select,input,textarea,button{font:inherit;padding:9px;border-radius:var(--radius-element);border:var(--border-width) solid var(--border-color)}
select,input,textarea{background:var(--input-bg);color:var(--text-main)}
button{background:var(--btn-primary-bg);color:var(--btn-primary-text);box-shadow:var(--shadow-btn);cursor:pointer;font-weight:700}button:disabled{opacity:.6;cursor:wait}
.toolbar button{margin-left:auto}.notice{color:var(--danger-color)}.hint{color:var(--text-muted);font-size:.93rem}
.scroll{overflow:auto;max-height:480px}table{border-collapse:collapse;width:100%;min-width:600px;margin-top:12px}
th,td{border-bottom:1px solid var(--border-color);padding:9px;text-align:left;vertical-align:top}
td small{display:block;color:var(--text-muted);font-size:.85em;margin-top:4px}
details{padding:10px 0;border-bottom:1px solid var(--border-color)}summary{cursor:pointer;font-weight:700}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:16px 0}.metrics>div{padding:12px;background:var(--tab-bg);border:1px solid var(--border-color);border-radius:var(--radius-element)}.metrics strong{display:block;font-size:1.5rem}
.comparison-tools{display:flex;gap:20px;flex-wrap:wrap}.comparison-tools label{display:flex;align-items:center;gap:7px}
.unit-diff{margin:10px 0;padding:10px;background:var(--box-bg);border:1px solid var(--border-color);border-radius:var(--radius-element)}
.status-added,.status-moved-in{background:var(--success-bg)}.status-removed,.status-moved-out{background:var(--danger-bg)}
.name-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:14px 0}
@media(max-width:650px){.reviewer{padding:12px}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
