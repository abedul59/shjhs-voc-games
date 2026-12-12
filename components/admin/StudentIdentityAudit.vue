<script setup>
import { ref } from 'vue';
import Papa from 'papaparse';
import { auditStudentRoster, compareOfficialRoster, createReferenceAudit } from '~/lib/student-identity-audit';
import { comparePublishedRoster, parsePublishedRosterLines } from '~/lib/published-roster';

const emit = defineEmits(['verified']);
const supabase = useSupabaseClient();
const busy = ref(false);
const progress = ref('');
const errorMessage = ref('');
const roster = ref(null);
const sources = ref([]);
const checkedAt = ref('');
const loginProof = ref([]);
const officialRows = ref([]);
const officialComparison = ref(null);
const publishedRows = ref([]);
const publishedComparison = ref(null);
let studentsSnapshot = [];

const AUDIT_SOURCES = [
  { table: 'game_records', label: '所有遊戲成績', columns: 'id,student_id,game_type', order: 'id' },
  { table: 'grammar_student_answers', label: '文法答題', columns: 'id,student_id', order: 'id' },
  { table: 'verb_mastery', label: '動詞熟練度', columns: 'id,student_id', order: 'id' },
  { table: 'happy_farm_states', label: '開心農場進度', columns: 'student_id', order: 'student_id' },
  { table: 'isekai_farm_states', label: '異世界農莊進度', columns: 'student_id', order: 'student_id' },
  { table: 'alchemy_atelier_states', label: '鍊金工房進度', columns: 'student_id', order: 'student_id' },
  { table: 'railway_tour_progress', label: '鐵路旅遊進度', columns: 'student_id', order: 'student_id' },
  { table: 'exam2_history', label: '會考題組歷史', columns: 'id,student_id', order: 'id' },
  { table: 'login_logs', label: '登入紀錄', columns: 'id,student_id,login_method', order: 'id' }
];

async function readPages(table, columns, order, onPage) {
  let total = null;
  let fetched = 0;
  for (let offset = 0; ; offset += 1000) {
    const { data, count, error } = await supabase.from(table)
      .select(columns, { count: offset === 0 ? 'exact' : undefined })
      .order(order).range(offset, offset + 999);
    if (error) throw new Error(`${table}：${error.message}`);
    if (offset === 0) total = count;
    onPage(data || []);
    fetched += data?.length || 0;
    progress.value = `${table}：已核對 ${fetched}${total == null ? '' : ` / ${total}`} 筆`;
    if (!data || data.length < 1000) break;
  }
  if (total != null && total !== fetched) throw new Error(`${table}：預期 ${total} 筆，實際讀到 ${fetched} 筆，結果不可作為完整核對。`);
}

function updateVerification() {
  if (studentsSnapshot.length && officialRows.value.length) officialComparison.value = compareOfficialRoster(studentsSnapshot, officialRows.value);
  if (studentsSnapshot.length && publishedRows.value.length) publishedComparison.value = comparePublishedRoster(studentsSnapshot, publishedRows.value);
  const referencesReady = sources.value.length === AUDIT_SOURCES.length && sources.value.every(source => source.status === '已核對' && source.summary.usedSchoolIdAsGameId === 0);
  emit('verified', Boolean(roster.value?.ready && officialComparison.value?.ready && referencesReady && loginProof.value.every(item => item.pairedWithRecord > 0)));
}

async function extractPublishedPdf(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true }).promise;
  const lines = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const groups = new Map();
    for (const item of (await page.getTextContent()).items) {
      const value = item.str?.trim();
      if (!value) continue;
      const y = Math.round(item.transform[5]);
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y).push({ x: item.transform[4], value });
    }
    for (const items of groups.values()) lines.push(items.sort((a, b) => a.x - b.x).map(item => item.value).join(' '));
  }
  return parsePublishedRosterLines(lines);
}

async function importOfficialRoster(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  errorMessage.value = '';
  officialComparison.value = null;
  publishedComparison.value = null;
  emit('verified', false);
  try {
    if (file.name.toLowerCase().endsWith('.pdf')) {
      const parsed = await extractPublishedPdf(file);
      if (!parsed.rows.length || parsed.rows.length !== parsed.candidates) throw new Error(`公告版 PDF 找到 ${parsed.candidates} 筆七年級資料，但只辨識 ${parsed.rows.length} 筆；請核對原始檔。`);
      publishedRows.value = parsed.rows;
      officialRows.value = [];
      updateVerification();
      return;
    }
    const parsed = Papa.parse(await file.text(), { header: true, skipEmptyLines: true });
    if (parsed.errors.length) throw new Error(`校方名冊 CSV 格式錯誤：${parsed.errors[0].message}`);
    const pick = (row, ...keys) => keys.map(key => row[key]).find(value => value != null && String(value).trim()) || '';
    officialRows.value = parsed.data.map(row => ({
      class_name: String(pick(row, 'class_name', '班級')).trim(),
      seat_number: String(pick(row, 'seat_number', '座號')).trim(),
      real_name: String(pick(row, 'real_name', '姓名')).trim(),
      school_student_id: String(pick(row, 'school_student_id', 'official_student_id', '學號')).trim()
    }));
    if (!officialRows.value.length) throw new Error('校方名冊 CSV 沒有資料。');
    publishedRows.value = [];
    updateVerification();
  } catch (error) {
    officialRows.value = [];
    publishedRows.value = [];
    errorMessage.value = error.message;
  }
}

async function runAudit() {
  busy.value = true;
  emit('verified', false);
  errorMessage.value = '';
  roster.value = null;
  sources.value = [];
  loginProof.value = [];
  officialComparison.value = null;
  publishedComparison.value = null;
  studentsSnapshot = [];
  checkedAt.value = '';
  try {
    const students = [];
    await readPages('students', 'id,student_id,school_student_id,class_name,seat_number,real_name', 'id', page => students.push(...page));
    studentsSnapshot = students;
    roster.value = auditStudentRoster(students);
    const referenceAudit = createReferenceAudit(students);
    const studentsByGameId = new Map(students.map(student => [String(student.student_id), student]));
    const loginMethodsByClass = new Map();
    const gameRecordsByClass = new Map();
    for (const source of AUDIT_SOURCES) {
      let summary = null;
      const gameTypes = new Map();
      try {
        await readPages(source.table, source.columns, source.order, page => {
          summary = referenceAudit.summarize(page, summary);
          if (source.table === 'game_records') {
            for (const row of page) {
              const name = row.game_type || '未標明遊戲';
              gameTypes.set(name, (gameTypes.get(name) || 0) + 1);
              const student = studentsByGameId.get(String(row.student_id));
              const cls = String(student?.class_name || '');
              if (roster.value.classes.some(item => item.className === cls && item.total > 0)) {
                if (!gameRecordsByClass.has(cls)) gameRecordsByClass.set(cls, new Set());
                gameRecordsByClass.get(cls).add(String(row.student_id));
              }
            }
          }
          if (source.table === 'login_logs') {
            for (const row of page) {
              const student = studentsByGameId.get(String(row.student_id));
              const cls = String(student?.class_name || '');
              if (!roster.value.classes.some(item => item.className === cls && item.total > 0)) continue;
              if (!loginMethodsByClass.has(cls)) loginMethodsByClass.set(cls, { school: new Set(), seat: new Set() });
              const methods = loginMethodsByClass.get(cls);
              if (row.login_method === 'school_student_id') methods.school.add(String(row.student_id));
              if (row.login_method === 'class_seat') methods.seat.add(String(row.student_id));
            }
          }
        });
        sources.value.push({ ...source, status: '已核對', summary: summary || referenceAudit.summarize([]), gameTypes: [...gameTypes].sort((a, b) => b[1] - a[1]) });
      } catch (error) {
        sources.value.push({ ...source, status: '未完成', error: error.message });
      }
    }
    loginProof.value = roster.value.classes.filter(item => item.total > 0).map(item => {
      const methods = loginMethodsByClass.get(item.className) || { school: new Set(), seat: new Set() };
      return { className: item.className, school: methods.school.size, seat: methods.seat.size,
        paired: [...methods.school].filter(id => methods.seat.has(id)).length,
        pairedWithRecord: [...methods.school].filter(id => methods.seat.has(id) && gameRecordsByClass.get(item.className)?.has(id)).length };
    });
    checkedAt.value = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
    updateVerification();
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    busy.value = false;
    progress.value = '';
  }
}
</script>

<template>
  <section class="identity-audit">
    <h3>🔎 701～709 班學號與遊戲紀錄核對</h3>
    <p>正式學號用於登入；遊戲紀錄沿用該學生固定的遊戲識別碼。按下後讀取正式資料庫的全部學生、成績及進度，逐頁核對兩者是否對應同一人。核對只讀取資料，不修改紀錄。</p>
    <button type="button" class="retro-btn" :disabled="busy" @click="runAudit">{{ busy ? '核對中…' : '重新核對正式資料' }}</button>
    <p>本次只核對 701～709 班，710 班不列入。可上傳校方公告版 PDF，比對班級、正式學號與遮蔽姓名；公告版沒有座號和完整姓名，因此只能部分核對。切換登入方式前，仍需校方完整 CSV（班級、座號、姓名、學號）逐人核對。檔案只在此頁瀏覽器中處理，不寫入資料庫。</p>
    <input type="file" accept=".csv,.pdf,text/csv,application/pdf" :disabled="busy" @change="importOfficialRoster" />
    <p v-if="publishedRows.length">已辨識公告版 701～709 班 {{ publishedRows.length }} 筆；請按「重新核對正式資料」比對資料庫。</p>
    <p v-if="progress" aria-live="polite">{{ progress }}</p>
    <p v-if="errorMessage" class="audit-error">核對未完成：{{ errorMessage }}</p>
    <template v-if="roster">
      <p><b>核對時間：</b>{{ checkedAt || '進行中' }}（台灣時間）</p>
      <div class="audit-counts">
        <span>701～709 班 {{ roster.seventh }} 人</span>
        <span>已有正式學號 {{ roster.withSchoolId }} 人</span>
        <span>缺學號 {{ roster.missingSchoolIds.length }} 人</span>
        <span>學號重複 {{ roster.duplicateSchoolIds.length }} 組</span>
        <span>班級座號重複 {{ roster.duplicateSeats.length }} 組</span>
      </div>
      <table class="audit-table"><thead><tr><th>班級</th><th>學生</th><th>已有正式學號</th></tr></thead><tbody>
        <tr v-for="row in roster.classes" :key="row.className"><td>{{ row.className }}</td><td>{{ row.total }}</td><td>{{ row.withSchoolId }}</td></tr>
      </tbody></table>
      <details v-if="roster.missingSchoolIds.length || roster.invalidSchoolIds.length || roster.missingGameIds.length || roster.missingSeats.length || roster.duplicateSchoolIds.length || roster.duplicateSeats.length || roster.duplicateGameIds.length">
        <summary>查看名冊待處理項目</summary>
        <p v-for="student in roster.missingSchoolIds" :key="`missing-${student.id}`">缺正式學號：{{ student.class_name }} 班 {{ student.seat_number }} 號 {{ student.real_name }}</p>
        <p v-for="student in roster.invalidSchoolIds" :key="`invalid-${student.id}`">學號格式不符：{{ student.class_name }} 班 {{ student.seat_number }} 號 {{ student.real_name }}</p>
        <p v-for="student in roster.missingGameIds" :key="`game-${student.id}`">缺遊戲識別碼：{{ student.class_name }} 班 {{ student.seat_number }} 號 {{ student.real_name }}</p>
        <p v-for="student in roster.missingSeats" :key="`seat-${student.id}`">缺座號：{{ student.class_name }} 班 {{ student.real_name }}</p>
        <p v-for="item in roster.duplicateSchoolIds" :key="`school-${item.value}`">正式學號重複：{{ item.value }}（{{ item.count }} 人）</p>
        <p v-for="item in roster.duplicateSeats" :key="`seat-${item.value}`">班級座號重複：{{ item.value.replace('|', ' 班 ') }} 號（{{ item.count }} 人）</p>
        <p v-for="item in roster.duplicateGameIds" :key="`id-${item.value}`">遊戲識別碼重複：{{ item.value }}（{{ item.count }} 人）</p>
      </details>
      <template v-if="publishedComparison">
        <h4>公告版 PDF 部分核對</h4>
        <p>公告 {{ publishedComparison.publishedCount }} 人；資料庫七年級 {{ publishedComparison.databaseCount }} 人；資料庫缺人 {{ publishedComparison.missingFromDb.length }}；班級／遮蔽姓名不符 {{ publishedComparison.mismatches.length }}；資料庫多出 {{ publishedComparison.extraInDb.length }}；公告學號重複 {{ publishedComparison.duplicateIds.length }} 筆。</p>
        <p class="audit-note">{{ publishedComparison.partialMatch ? '公告版可核對欄位均吻合。' : '公告版有待處理差異。' }}此 PDF 沒有座號與完整姓名，不能作為完整名冊核對通過的證據。</p>
        <details v-if="!publishedComparison.partialMatch"><summary>查看公告版待處理項目（各類最多 50 筆）</summary>
          <p v-for="(row, index) in publishedComparison.missingFromDb.slice(0, 50)" :key="`pdf-missing-${index}`">資料庫沒有：{{ row.class_name }} 班 {{ row.school_student_id }} {{ row.masked_name }}</p>
          <p v-for="(item, index) in publishedComparison.mismatches.slice(0, 50)" :key="`pdf-mismatch-${index}`">資料不同：{{ item.published.school_student_id }}；公告 {{ item.published.class_name }} 班 {{ item.published.masked_name }}；資料庫 {{ item.database.class_name }} 班 {{ item.database.real_name }}</p>
          <p v-for="(row, index) in publishedComparison.extraInDb.slice(0, 50)" :key="`pdf-extra-${index}`">資料庫多出：{{ row.class_name }} 班 {{ row.school_student_id }} {{ row.real_name }}</p>
        </details>
      </template>
      <template v-if="officialComparison">
        <h4>校方名冊逐人比對</h4>
        <p>校方七年級 {{ officialComparison.officialCount }} 人；資料庫七年級 {{ officialComparison.databaseCount }} 人；資料庫缺人 {{ officialComparison.missingFromDb.length }}；班級／座號／姓名不符 {{ officialComparison.mismatches.length }}；資料庫多出 {{ officialComparison.extraInDb.length }}；校方名冊格式錯誤 {{ officialComparison.invalidRows.length }}；校方名冊學號重複 {{ officialComparison.duplicateIds.length }} 組。</p>
        <details v-if="!officialComparison.ready"><summary>查看校方名冊比對待處理項目（各類最多顯示 50 筆）</summary>
          <p v-for="(student, index) in officialComparison.missingFromDb.slice(0, 50)" :key="`missing-official-${index}`">資料庫沒有：{{ student.class_name }} 班 {{ student.seat_number }} 號 {{ student.real_name }}（{{ student.school_student_id }}）</p>
          <p v-for="(item, index) in officialComparison.mismatches.slice(0, 50)" :key="`mismatch-${index}`">資料不同：{{ item.official.school_student_id }}；校方 {{ item.official.class_name }} 班 {{ item.official.seat_number }} 號 {{ item.official.real_name }}；資料庫 {{ item.database.class_name }} 班 {{ item.database.seat_number }} 號 {{ item.database.real_name }}</p>
          <p v-for="(student, index) in officialComparison.extraInDb.slice(0, 50)" :key="`extra-${index}`">資料庫多出：{{ student.class_name }} 班 {{ student.seat_number }} 號 {{ student.real_name }}</p>
        </details>
      </template>
      <h4>紀錄關聯</h4>
      <table class="audit-table"><thead><tr><th>資料來源</th><th>核對結果</th><th>總筆數</th><th>七年級已對應</th><th>無法對應</th><th>錯用正式學號</th></tr></thead><tbody>
        <tr v-for="source in sources" :key="source.table"><td>{{ source.label }}</td><td>{{ source.status }}</td><td>{{ source.summary?.total ?? '—' }}</td><td>{{ source.summary?.linkedSeventh ?? '—' }}</td><td>{{ source.summary?.orphan ?? '—' }}</td><td>{{ source.summary?.usedSchoolIdAsGameId ?? '—' }}</td></tr>
      </tbody></table>
      <details v-for="source in sources.filter(item => item.error || item.summary?.orphan)" :key="`details-${source.table}`">
        <summary>{{ source.label }}：{{ source.error ? '讀取失敗' : '無法對應的紀錄' }}</summary>
        <p v-if="source.error">{{ source.error }}</p>
        <p v-else>範例識別碼（最多 10 筆）：{{ source.summary.orphanExamples.join('、') }}</p>
      </details>
      <details v-if="sources[0]?.gameTypes?.length"><summary>查看遊戲成績分類（{{ sources[0].gameTypes.length }} 種）</summary><p v-for="[name, count] in sources[0].gameTypes" :key="name">{{ name }}：{{ count }} 筆</p></details>
      <h4>每班雙入口抽樣紀錄</h4>
      <p>同一位學生曾分別以正式學號、班級座號登入，才算有一組雙入口紀錄；這仍需人工查看該生的遊戲進度畫面。</p>
      <table class="audit-table"><thead><tr><th>班級</th><th>學號登入人數</th><th>班級座號登入人數</th><th>兩種方式都登入過</th><th>同一人另有遊戲紀錄</th></tr></thead><tbody>
        <tr v-for="item in loginProof" :key="item.className"><td>{{ item.className }}</td><td>{{ item.school }}</td><td>{{ item.seat }}</td><td>{{ item.paired }}{{ item.paired ? '' : '（待抽查）' }}</td><td>{{ item.pairedWithRecord }}{{ item.pairedWithRecord ? '' : '（待抽查）' }}</td></tr>
      </tbody></table>
      <p class="audit-note">舊「會考閱讀考古學（單題）」的 exam_history 與 exam_question_logs 只記姓名或題目，沒有可核對的學生識別碼；舊紀錄不能自動認定已綁定。本次修正後的新成績另寫入可對應的遊戲紀錄。</p>
      <p :class="roster.ready && officialComparison?.ready && sources.length === AUDIT_SOURCES.length && sources.every(source => source.status === '已核對' && source.summary.usedSchoolIdAsGameId === 0) && loginProof.every(item => item.pairedWithRecord > 0) ? 'audit-ok' : 'audit-error'">{{ roster.ready && officialComparison?.ready && sources.length === AUDIT_SOURCES.length && sources.every(source => source.status === '已核對' && source.summary.usedSchoolIdAsGameId === 0) && loginProof.every(item => item.pairedWithRecord > 0) ? '校方名冊、資料來源與每班雙入口紀錄已核對；請再人工抽查學生的遊戲進度畫面。' : '核對尚未全部通過，請處理上列問題後重新核對。' }}</p>
    </template>
  </section>
</template>

<style scoped>
.identity-audit { border: 2px solid #277a8e; border-radius: 12px; background: #eefbfa; padding: 18px; margin-top: 16px; line-height: 1.6; overflow-x: auto; }
.audit-counts { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; }
.audit-counts span { background: white; border: 1px solid #277a8e; border-radius: 8px; padding: 4px 10px; }
.audit-table { width: 100%; border-collapse: collapse; background: white; margin: 10px 0; }
.audit-table th, .audit-table td { padding: 7px; border: 1px solid #b3ccd1; text-align: left; }
.audit-error { color: #b23b20; font-weight: 700; }
.audit-ok { color: #256b37; font-weight: 700; }
.audit-note { background: #fff4dc; padding: 8px; border-radius: 6px; }
details { margin-top: 8px; }
</style>
