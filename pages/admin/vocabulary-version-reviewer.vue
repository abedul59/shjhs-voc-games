<script setup>
import { computed, ref, onMounted } from 'vue';
import Papa from 'papaparse';
import { normalizeVocabularyRows, parseVocabularyText, compareVocabularyLists } from '~/lib/vocabulary-version-diff';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const version = ref('翰林');
const edition = ref('');
const fallbackVolume = ref('');
const files = ref([]);
const fileWords = ref([]);
const skipped = ref([]);
const dbWords = ref([]);
const history = ref([]);
const status = ref('');
const busy = ref(false);
const filter = ref('全部');
const differences = computed(() => compareVocabularyLists(fileWords.value, dbWords.value));
const shown = computed(() => filter.value === '全部' ? differences.value : differences.value.filter(row => row.type === filter.value));
const counts = computed(() => Object.fromEntries(['總表新增', '資料庫獨有', '釋義變更', '課次異動'].map(type => [type, differences.value.filter(row => row.type === type).length])));
const hasCompleteScope = computed(() => fileWords.value.length && !skipped.value.length);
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
const changeVersion = () => { fileWords.value = []; dbWords.value = []; skipped.value = []; status.value = ''; readHistory(); };
const loadDatabase = async () => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version,volume,unit,en_us,zh_tw').eq('version', version.value).order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  dbWords.value = rows;
};
const compare = async () => {
  if (!files.value.length) { status.value = '請先選擇至少一份總表。'; return; }
  busy.value = true; status.value = '正在解析檔案與讀取單字庫…';
  try {
    const parsed = (await Promise.all(files.value.map(readFile))).flat();
    fileWords.value = parsed.flatMap(result => result.words);
    skipped.value = parsed.flatMap(result => result.skipped);
    await loadDatabase();
    await readHistory();
    status.value = `已辨識 ${fileWords.value.length} 筆；資料庫 ${dbWords.value.length} 筆。${skipped.value.length ? `另有 ${skipped.value.length} 行無法確認，請核對原檔。` : ''}`;
  } catch (error) { status.value = `比對失敗：${error.message}`; }
  finally { busy.value = false; }
};
const saveSnapshot = async () => {
  if (!fileWords.value.length) return;
  try {
    const db = await store();
    const item = { id: crypto.randomUUID(), version: version.value, edition: edition.value.trim() || '未標示版次', date: new Date().toISOString(), files: files.value.map(file => file.name), words: fileWords.value, counts: counts.value };
    await new Promise((resolve, reject) => {
      const request = db.transaction('snapshots', 'readwrite').objectStore('snapshots').put(item);
      request.onsuccess = resolve; request.onerror = () => reject(request.error);
    });
    db.close(); await readHistory(); status.value = '已儲存本機快照。';
  } catch (error) { status.value = `儲存失敗：${error.message}`; }
};
const previousDifferences = entry => compareVocabularyLists(fileWords.value, entry.words);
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
  const csv = Papa.unparse(differences.value.map(({ type, volume, unit, en_us, zh_tw, previous }) => ({ 差異: type, 冊次: volume, 課次: unit, 英文: en_us, 總表中文: zh_tw, 資料庫原值: previous })));
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `${version.value}-單字差異.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
</script>

<template>
  <main class="reviewer">
    <header><div><h1>🔤 單字版本差異比對</h1><p>上傳出版社總表，找出與目前單字庫的差異；此工具不會改動單字庫。</p></div><NuxtLink to="/admin">← 返回後台</NuxtLink></header>
    <section class="card controls">
      <label>出版社版本<select v-model="version" @change="changeVersion"><option>翰林</option><option>南一</option><option>康軒</option><option>翰林國小</option><option>康軒國小</option></select></label>
      <label>檔案版次或學年度<input v-model="edition" placeholder="例如 115 學年度修訂版"></label>
      <label>冊次（總表未標示時）<select v-model="fallbackVolume"><option value="">由檔案辨識</option><option v-for="n in 6" :key="`B${n}`" :value="`B${n}`">B{{ n }}</option><option v-for="n in 10" :key="`E${n}`" :value="`E${n}`">E{{ n }}</option></select></label>
      <label>出版社總表<input type="file" multiple accept=".xls,.xlsx,.csv,.docx,.pdf" @change="chooseFiles"></label>
      <button :disabled="busy" @click="compare">{{ busy ? '解析中…' : '解析並比對' }}</button>
    </section>
    <p role="status">{{ status }}</p>
    <section v-if="fileWords.length" class="card">
      <div class="toolbar"><h2>與資料庫比對</h2><button @click="exportDifferences">匯出差異 CSV</button><button @click="saveSnapshot">儲存此次總表快照</button></div>
      <p>總表新增 {{ counts['總表新增'] }}、資料庫獨有 {{ counts['資料庫獨有'] }}、釋義變更 {{ counts['釋義變更'] }}、課次異動 {{ counts['課次異動'] }}。</p>
      <p v-if="!hasCompleteScope" class="notice">有 {{ skipped.length }} 行未辨識；資料庫獨有可能是漏讀，請先核對。</p>
      <label>篩選<select v-model="filter"><option>全部</option><option>總表新增</option><option>資料庫獨有</option><option>釋義變更</option><option>課次異動</option></select></label>
      <div class="scroll"><table><thead><tr><th>差異</th><th>冊／課</th><th>英文</th><th>總表中文</th><th>原值或原位置</th></tr></thead><tbody><tr v-for="(row, i) in shown" :key="i"><td>{{ row.type }}</td><td>{{ row.volume }} {{ row.unit }}</td><td>{{ row.en_us }}</td><td>{{ row.zh_tw }}</td><td>{{ row.previous }}</td></tr></tbody></table></div>
      <details v-if="skipped.length"><summary>查看未辨識的 {{ skipped.length }} 行</summary><ol><li v-for="(row, i) in skipped.slice(0, 200)" :key="i">第 {{ row.line }} 行：{{ row.text }}</li></ol></details>
    </section>
    <section class="card"><div class="toolbar"><h2>歷次總表快照</h2><button v-if="history.length" @click="exportHistory">備份紀錄 JSON</button><label>還原紀錄 JSON<input type="file" accept=".json" @change="importHistory"></label></div><p>快照保存在目前瀏覽器，可匯出備份及在其他電腦匯入。日期為上傳比對日期；實際改版時間請參考你輸入的版次或學年度。</p><p v-if="!history.length">尚無快照。</p><details v-for="entry in history" :key="entry.id"><summary>{{ new Date(entry.date).toLocaleString('zh-TW') }}　{{ entry.edition }}　{{ entry.words.length }} 筆</summary><p>檔案：{{ entry.files.join('、') }}</p><template v-if="fileWords.length"><p>目前上傳總表與此快照有 {{ previousDifferences(entry).length }} 筆差異。</p><div class="scroll"><table><thead><tr><th>差異</th><th>冊／課</th><th>英文</th><th>目前中文</th><th>舊版</th></tr></thead><tbody><tr v-for="(row, i) in previousDifferences(entry)" :key="i"><td>{{ row.type }}</td><td>{{ row.volume }} {{ row.unit }}</td><td>{{ row.en_us }}</td><td>{{ row.zh_tw }}</td><td>{{ row.previous }}</td></tr></tbody></table></div></template></details></section>
  </main>
</template>

<style scoped>
.reviewer{max-width:1100px;margin:25px auto;padding:20px;color:#1e293b;font-family:system-ui,'Noto Sans TC',sans-serif}.reviewer header,.toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}.reviewer h1{margin:0}.reviewer h2{margin:0;font-size:1.2rem}.reviewer a{color:#1d4ed8}.card{background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:20px;margin:18px 0;box-shadow:0 3px 10px #0001}.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;align-items:end}.controls label,.card label{display:grid;gap:6px;font-weight:700}select,input,button{font:inherit;padding:9px;border-radius:6px;border:1px solid #94a3b8}button{background:#1d4ed8;color:#fff;border:0;cursor:pointer;font-weight:700}button:disabled{opacity:.6}.toolbar button{margin-left:auto}.notice{color:#b45309}.scroll{overflow:auto;max-height:480px}table{border-collapse:collapse;width:100%;min-width:600px;margin-top:12px}th,td{border-bottom:1px solid #e2e8f0;padding:7px;text-align:left}details{padding:10px 0;border-bottom:1px solid #e2e8f0}summary{cursor:pointer;font-weight:700}
</style>
