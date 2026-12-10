<script setup>
import { computed, ref, watch } from 'vue';
import { buildStudentVocabularyMastery, masteryRankings, masteryTree } from '~/lib/student-vocabulary-mastery';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';

const supabase = useSupabaseClient();
const props = defineProps({ studentId: { type: [String, Number], required: true }, backPath: { type: String, default: '/' } });
const loading = ref(true);
const errorMessage = ref('');
const rows = ref([]);
const selectedVersion = ref('ALL');
const selectedVolume = ref('ALL');
const selectedUnit = ref('ALL');
const selectedGame = ref('ALL');
const selectedKey = ref('');

const versions = computed(() => [...new Set(rows.value.map(row => row.version))].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true })));
const volumes = computed(() => [...new Set(rows.value.filter(row => selectedVersion.value === 'ALL' || row.version === selectedVersion.value).map(row => row.volume))].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true })));
const units = computed(() => [...new Set(rows.value.filter(row => (selectedVersion.value === 'ALL' || row.version === selectedVersion.value) && (selectedVolume.value === 'ALL' || row.volume === selectedVolume.value)).map(row => row.unit))].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true })));
const games = computed(() => [...new Set(rows.value.flatMap(row => Object.keys(row.games)))].sort((a, b) => a.localeCompare(b, 'zh-Hant')));
const visibleRows = computed(() => rows.value.filter(row =>
  (selectedVersion.value === 'ALL' || row.version === selectedVersion.value)
  && (selectedVolume.value === 'ALL' || row.volume === selectedVolume.value)
  && (selectedUnit.value === 'ALL' || row.unit === selectedUnit.value)
).flatMap(row => {
  if (selectedGame.value === 'ALL') return [row];
  const counts = row.games[selectedGame.value];
  if (!counts) return [];
  const attempts = counts.correct + counts.wrong;
  return [{ ...row, correct: counts.correct, wrong: counts.wrong, attempts, accuracy: Math.round(counts.correct / attempts * 100) }];
}));
const tree = computed(() => masteryTree(visibleRows.value));
const rankings = computed(() => masteryRankings(visibleRows.value));
const selectedWord = computed(() => visibleRows.value.find(row => row.key === selectedKey.value));
const gameBreakdown = computed(() => selectedWord.value ? Object.entries(selectedWord.value.games).sort((a, b) => (b[1].correct + b[1].wrong) - (a[1].correct + a[1].wrong)) : []);
const totals = computed(() => visibleRows.value.reduce((result, row) => {
  result.correct += row.correct; result.wrong += row.wrong; return result;
}, { correct: 0, wrong: 0 }));
const accuracy = computed(() => totals.value.correct + totals.value.wrong ? Math.round(totals.value.correct / (totals.value.correct + totals.value.wrong) * 100) : 0);
const statusClass = row => row.attempts < 2 ? 'new' : row.accuracy >= 80 ? 'strong' : row.accuracy >= 50 ? 'developing' : 'review';
const wordSize = row => `${Math.min(1.45, 0.92 + Math.log2(row.attempts + 1) * 0.13).toFixed(2)}rem`;
const resetVersion = () => { selectedVolume.value = 'ALL'; selectedUnit.value = 'ALL'; selectedKey.value = ''; };
const resetVolume = () => { selectedUnit.value = 'ALL'; selectedKey.value = ''; };

async function loadAll(table, fields, configure = query => query) {
  const result = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await configure(supabase.from(table).select(fields).order('id').range(offset, offset + 999));
    if (error) throw error;
    result.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return result;
}

let loadSequence = 0;
watch(() => props.studentId, async studentId => {
  const sequence = ++loadSequence;
  loading.value = true;
  errorMessage.value = '';
  rows.value = [];
  selectedVersion.value = 'ALL';
  selectedVolume.value = 'ALL';
  selectedUnit.value = 'ALL';
  selectedGame.value = 'ALL';
  selectedKey.value = '';
  if (!studentId) { loading.value = false; return; }
  try {
    const records = await loadAll('game_records', 'id,game_type,version,volume,unit_played,correct_words,wrong_words', query => query.eq('student_id', studentId));
    const recordVersions = [...new Set(records.map(row => row.version).filter(Boolean))];
    const vocabulary = recordVersions.length
      ? await loadAll('vocabularies', 'id,version,volume,unit,en_us,zh_tw', query => query.in('version', recordVersions)) : [];
    if (sequence === loadSequence) rows.value = buildStudentVocabularyMastery(records, vocabulary);
  } catch (error) { if (sequence === loadSequence) errorMessage.value = `讀取學習紀錄失敗：${error.message}`; }
  finally { if (sequence === loadSequence) loading.value = false; }
}, { immediate: true });
</script>

<template>
  <main class="mastery-page">
    <header class="page-header"><div><span class="eyebrow">MY VOCABULARY GROWTH</span><h1>🌳 我的單字練功熟練書</h1><p>從遊戲中的英文單字作答紀錄，看見熟悉的字與需要多練習的字。</p></div><NuxtLink :to="backPath" class="back">← {{ backPath === "/" ? "返回首頁" : "返回後台" }}</NuxtLink></header>
    <p v-if="loading" class="notice">正在整理你的單字練功紀錄……</p>
    <p v-else-if="errorMessage" class="notice error" role="alert">{{ errorMessage }}</p>
    <div v-else-if="!rows.length" class="notice"><h2>還沒有可分析的單字紀錄</h2><p>先玩方塊消消樂或其他單字遊戲，完成一局後再回來看看。</p></div>
    <template v-else>
      <section class="filters" aria-label="分析範圍">
        <label>版本<select v-model="selectedVersion" @change="resetVersion"><option value="ALL">全部版本</option><option v-for="version in versions" :key="version" :value="version">{{ vocabularyVersionLabel(version) }}</option></select></label>
        <label>冊別<select v-model="selectedVolume" @change="resetVolume"><option value="ALL">全部冊別</option><option v-for="volume in volumes" :key="volume" :value="volume">{{ volume }}</option></select></label>
        <label>單元<select v-model="selectedUnit" @change="selectedKey = ''"><option value="ALL">全部單元</option><option v-for="unit in units" :key="unit" :value="unit">{{ unit }}</option></select></label>
        <label>遊戲<select v-model="selectedGame" @change="selectedKey = ''"><option value="ALL">全部遊戲</option><option v-for="game in games" :key="game" :value="game">{{ game }}</option></select></label>
      </section>
      <section class="summary" aria-label="熟練度摘要"><div><span>練過的單字</span><strong>{{ visibleRows.length }}</strong></div><div><span>答對</span><strong>{{ totals.correct }}</strong></div><div><span>答錯</span><strong>{{ totals.wrong }}</strong></div><div><span>整體正確率</span><strong>{{ accuracy }}%</strong></div></section>
      <p class="data-note">只統計能對應教材英文單字的作答。較早期方塊消消樂若只留下中文答錯紀錄，無法確認是哪個英文單字，因此不列入。答題次數少的單字，需要再多練幾次才能看出穩定表現。</p>
      <div class="rankings"><section><h2>🌟 最熟悉的單字</h2><ol><li v-for="word in rankings.strongest" :key="word.key"><button @click="selectedKey = word.key"><strong>{{ word.word }}</strong><span>{{ word.accuracy }}% · 對 {{ word.correct }}／錯 {{ word.wrong }}</span></button></li></ol></section><section><h2>🌱 最需要練習的單字</h2><ol><li v-for="word in rankings.weakest" :key="word.key"><button @click="selectedKey = word.key"><strong>{{ word.word }}</strong><span>{{ word.accuracy }}% · 對 {{ word.correct }}／錯 {{ word.wrong }}</span></button></li></ol></section></div>
      <section class="tree-panel"><div class="tree-heading"><div><span class="eyebrow">VOCABULARY TREE</span><h2>單字練功樹狀雲圖</h2></div><p><span class="legend strong">熟悉</span><span class="legend developing">練習中</span><span class="legend review">需加強</span><span class="legend new">紀錄較少</span></p></div>
        <div v-for="branch in tree" :key="branch.version" class="version-branch"><h3>📚 {{ vocabularyVersionLabel(branch.version) }}</h3><details v-for="book in branch.books" :key="book.volume" open class="book-branch"><summary>{{ book.volume }} <small>{{ book.units.reduce((sum, unit) => sum + unit.words.length, 0) }} 個練過的單字</small></summary><div class="unit-list"><details v-for="unit in book.units" :key="unit.unit" open class="unit-branch"><summary>{{ unit.unit }} <small>{{ unit.words.length }} 字</small></summary><div class="word-cloud"><button v-for="word in unit.words" :key="word.key" type="button" :class="['word-chip', statusClass(word), { selected: selectedKey === word.key }]" :style="{ fontSize: wordSize(word) }" :title="`${word.word}：答對 ${word.correct} 次、答錯 ${word.wrong} 次`" @click="selectedKey = word.key">{{ word.word }}</button></div></details></div></details></div>
      </section>
      <section v-if="selectedWord" class="word-detail"><div><h2>{{ selectedWord.word }} <small>{{ selectedWord.chinese }}</small></h2><p>{{ vocabularyVersionLabel(selectedWord.version) }} · {{ selectedWord.volume }} · {{ selectedWord.unit }}</p><p>答對 {{ selectedWord.correct }} 次 · 答錯 {{ selectedWord.wrong }} 次 · 正確率 {{ selectedWord.accuracy }}%</p></div><button @click="selectedKey = ''">關閉</button><h3>各遊戲作答</h3><ul><li v-for="[game, count] in gameBreakdown" :key="game"><span>{{ game }}</span><span>答對 {{ count.correct }} · 答錯 {{ count.wrong }}</span></li></ul></section>
    </template>
  </main>
</template>

<style scoped>
.mastery-page{min-height:100vh;box-sizing:border-box;padding:28px max(18px,calc((100vw - 1100px)/2));background:#f3f5ec;color:#243127;font-family:system-ui,'Noto Sans TC',sans-serif}.page-header{display:flex;justify-content:space-between;align-items:start;gap:16px;margin-bottom:22px}.page-header h1{margin:3px 0;font-size:clamp(25px,4vw,38px)}.page-header p{margin:5px 0;color:#52665a}.eyebrow{color:#34765a;font-size:12px;font-weight:900;letter-spacing:.14em}.back{padding:10px 14px;border:2px solid #365243;border-radius:9px;color:#264a38;text-decoration:none;font-weight:800;white-space:nowrap}.notice,.filters,.summary,.rankings>section,.tree-panel,.word-detail{padding:18px;border:1px solid #c8d8c6;border-radius:16px;background:#fff;box-shadow:0 4px 14px #183f1a0d}.notice.error{border-color:#dc2626;color:#991b1b}.filters{display:flex;gap:12px;flex-wrap:wrap}.filters label{display:grid;gap:5px;flex:1;min-width:180px;font-weight:800}.filters select{padding:10px;border:1px solid #94a3b8;border-radius:8px;font:inherit}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:15px}.summary div{display:grid;gap:5px;padding:10px;border-radius:10px;background:#f0f8ef;text-align:center}.summary span{color:#52665a}.summary strong{font-size:26px}.data-note{color:#52665a;font-size:14px}.rankings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;margin:18px 0}.rankings h2,.tree-heading h2{margin:0 0 12px;font-size:21px}.rankings ol{margin:0;padding-left:28px}.rankings li{padding:3px 0}.rankings button{display:flex;justify-content:space-between;gap:10px;width:100%;padding:8px;border:0;border-radius:6px;background:#f6f8f4;color:inherit;text-align:left;cursor:pointer}.rankings button:hover{background:#e4f3e1}.rankings button span{color:#52665a;white-space:nowrap}.tree-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}.tree-heading p{display:flex;flex-wrap:wrap;gap:5px}.legend{padding:4px 8px;border-radius:20px;font-size:12px;font-weight:800}.version-branch{margin-top:18px;padding:8px 12px;border-left:5px solid #3d8b60}.version-branch h3{margin:4px 0 12px}.book-branch{margin:10px 0 10px 14px;padding:10px 12px;border-left:3px solid #8bbba1;background:#f7fbf6}.book-branch summary,.unit-branch summary{cursor:pointer;font-weight:900}.book-branch small,.unit-branch small{color:#607568;font-weight:500}.unit-list{display:grid;gap:9px;margin-top:10px}.unit-branch{margin-left:14px;padding-left:12px;border-left:2px dashed #a9c8b4}.word-cloud{display:flex;flex-wrap:wrap;gap:7px;padding:10px 0 2px}.word-chip{padding:7px 12px;border:1px solid;border-radius:20px;cursor:pointer;font-weight:800;line-height:1.2}.word-chip:hover,.word-chip.selected{outline:3px solid #334155;outline-offset:1px}.strong{background:#dcfce7;color:#166534;border-color:#86efac}.developing{background:#fef3c7;color:#92400e;border-color:#fcd34d}.review{background:#fee2e2;color:#991b1b;border-color:#fca5a5}.new{background:#e2e8f0;color:#475569;border-color:#cbd5e1}.word-detail{position:sticky;bottom:10px;display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:16px;border:2px solid #34765a}.word-detail h2{margin:0}.word-detail h2 small{font-size:15px;color:#52665a}.word-detail p{margin:4px 0}.word-detail>button{align-self:start;padding:7px 12px;border:1px solid #64748b;border-radius:7px;background:#fff;cursor:pointer}.word-detail h3{grid-column:1/-1;margin:0}.word-detail ul{grid-column:1/-1;display:grid;gap:6px;margin:0;padding:0;list-style:none}.word-detail li{display:flex;justify-content:space-between;gap:12px;padding:7px;background:#f2f7ef}@media(max-width:700px){.page-header{display:block}.back{display:inline-block;margin-top:10px}.summary{grid-template-columns:repeat(2,1fr)}.rankings{grid-template-columns:1fr}.tree-heading{display:block}.rankings button{display:grid}.word-detail{position:static}}
</style>
