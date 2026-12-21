<script setup>
import LawNotesEditor from '~/components/admin/LawNotesEditor.vue';
import LawReaderSizeControls from '~/components/admin/LawReaderSizeControls.vue';
import { useLawReadingSize } from '~/composables/useLawReadingSize';
import LawNotePreview from '~/components/admin/LawNotePreview.vue';
import { ref, computed, onMounted } from 'vue';
import Papa from 'papaparse';
import { LAW_TABLE_MAP } from '~/utils/lawMap';
definePageMeta({ middleware: ['auth', 'law-auth'] });

const CONFIG = {
  tableName: 'children_and_youth_welfare_act_clauses',
  pageTitle: '兒童及少年福利與權益保障法',
  parentLawName: '兒童及少年福利與權益保障法',
  primaryColor: '#d97706', hoverColor: '#b45309', lightBg: '#fffbeb', activeBg: '#fde68a'
};

const supabase = useSupabaseClient();
const clauses = ref([]); const parentClausesMap = ref({}); const customLawMap = ref({}); 
const isLoading = ref(true); const isUploading = ref(false); const viewMode = ref('single'); 
const selectedChapter = ref(null); const selectedSection = ref(null); 
const searchQuery = ref(''); const selectedClause = ref(null); const selectedIds = ref([]);
const floatingReference = ref(null); const isSaving = ref(false); const showSidebar = ref(false);
const newMapWrong = ref(''); const newMapCorrect = ref(CONFIG.pageTitle);

const lawReadingSize = useLawReadingSize();
const cssVars = computed(() => ({ '--primary': CONFIG.primaryColor, '--hover': CONFIG.hoverColor, '--bg-light': CONFIG.lightBg, '--bg-active': CONFIG.activeBg }));
const uniqueLawNames = computed(() => Array.from(new Set(Object.keys(LAW_TABLE_MAP))).sort());

const fetchData = async () => {
  isLoading.value = true;
  const { data: mapData } = await supabase.from('law_local_alias_mapping').select('*').eq('context_law', CONFIG.tableName);
  if (mapData) { const tempMap = {}; mapData.forEach(item => { tempMap[item.wrong_name] = item.correct_name; }); customLawMap.value = tempMap; }
  const { data, error } = await supabase.from(CONFIG.tableName).select('*');
  if (error) alert('讀取失敗：' + error.message);
  if (data) {
    clauses.value = data.map(c => ({ ...c, urls: typeof c.urls === 'string' ? JSON.parse(c.urls||'[]') : (c.urls||[]) }))
      .sort((a, b) => parseFloat(String(a.article_num||'0').replace('-','.')) - parseFloat(String(b.article_num||'0').replace('-','.')));
    const uniqueTables = [...new Set(Object.values(LAW_TABLE_MAP))];
    const results = await Promise.all(uniqueTables.map(tName => supabase.from(tName).select('*')));
    const tableDataMap = {}; results.forEach((res, idx) => { tableDataMap[uniqueTables[idx]] = res.data; });
    Object.keys(LAW_TABLE_MAP).forEach(lawName => { if (tableDataMap[LAW_TABLE_MAP[lawName]]) parentClausesMap.value[lawName] = tableDataMap[LAW_TABLE_MAP[lawName]]; });
  }
  isLoading.value = false;
};
onMounted(fetchData);

const addCustomMap = async () => { if (!newMapWrong.value) return; const wrong = newMapWrong.value.trim().replace(/\s/g, ''); customLawMap.value[wrong] = newMapCorrect.value; await supabase.from('law_local_alias_mapping').upsert({ context_law: CONFIG.tableName, wrong_name: wrong, correct_name: newMapCorrect.value }, { onConflict: 'context_law, wrong_name' }); newMapWrong.value = ''; };
const removeCustomMap = async (wrongName) => { delete customLawMap.value[wrongName]; await supabase.from('law_local_alias_mapping').delete().eq('context_law', CONFIG.tableName).eq('wrong_name', wrongName); };

const groupedClauses = computed(() => {
  const groups = {}; const data = searchQuery.value ? clauses.value.filter(c => (c.title||'').includes(searchQuery.value) || (c.content||'').includes(searchQuery.value)) : clauses.value;
  data.forEach(c => { const chap = c.chapter_name || '未分類編'; const sec = c.section_name || '未分類章'; if (!groups[chap]) groups[chap] = {}; if (!groups[chap][sec]) groups[chap][sec] = []; groups[chap][sec].push(c); });
  return groups;
});
const filteredFlatClauses = computed(() => clauses.value.filter(c => (c.title||'').includes(searchQuery.value) || (c.content||'').includes(searchQuery.value)));
const chapterClauses = computed(() => filteredFlatClauses.value.filter(c => { const m = (c.chapter_name||'未分類編') === selectedChapter.value; return selectedSection.value ? m && (c.section_name||'未分類章') === selectedSection.value : m; }));

const selectClause = (c) => { selectedClause.value = c; viewMode.value = 'single'; showSidebar.value = false; window.scrollTo({ top: 0, behavior: 'smooth' }); };
const viewChapter = (chap) => { selectedChapter.value = chap; selectedSection.value = null; viewMode.value = 'chapter'; showSidebar.value = false; };
const viewSection = (chap, sec) => { selectedChapter.value = chap; selectedSection.value = sec; viewMode.value = 'chapter'; showSidebar.value = false; };

const parseNum = (str) => { if (!str) return ''; if (/^[0-9-]+$/.test(str)) return str; const dict = { '〇':0, '零':0, '一':1, '二':2, '三':3, '四':4, '五':5, '六':6, '七':7, '八':8, '九':9, '十':10, '百':100 }; let total = 0, current = 0; for (let i = 0; i < str.length; i++) { let val = dict[str[i]]; if (val === undefined) continue; if (val >= 10) { if (current === 0) current = 1; total += current * val; current = 0; } else current = val; } return (total + current).toString(); };
const getNormalizedArticleNum = (raw) => { const m = raw.replace(/\s/g, '').match(/第(.+)(?:條|點)(?:之(.+))?/); return m ? parseNum(m[1]) + (m[2] ? '-' + parseNum(m[2]) : '') : null; };

const parseContentWithLinks = (text) => {
  if (!text) return ''; let ctx = 'self'; const parts = text.split(/(第\s*[0-9一二三四五六七八九十百-]+\s*(?:條|點)(?:之\s*[0-9一二三四五六七八九十百-]+)?)/g);
  return parts.map(p => {
    if (/^第/.test(p)) return `<button class="ref-btn" data-law="${ctx}" data-raw="${p}">${p}</button>`;
    if (p.includes('。') || p.includes('\n')) ctx = 'self'; 
    const m = [...p.matchAll(/([一-龥]{2,12}(?:法|條例|辦法|細則|規則|準則|要點)|本法|本條例|本規則|本辦法|本細則|本準則|本要點|同法|該法|前法)/g)];
    if (m.length > 0) ctx = m[m.length - 1][1];
    return p; 
  }).join(''); 
};

const handleContentClick = (e) => { 
  if (e.target.classList.contains('ref-btn')) { 
    const raw = e.target.getAttribute('data-raw'); let inherited = e.target.getAttribute('data-law'); let final = '';
    if (['self', '本法', '本條例'].includes(inherited)) final = CONFIG.pageTitle;
    else if (['該法', '同法', '前法'].includes(inherited)) final = CONFIG.parentLawName;
    else final = inherited;

    if (customLawMap.value[raw.replace(/\s/g, '')]) final = customLawMap.value[raw.replace(/\s/g, '')];
    else if (customLawMap.value[inherited]) final = customLawMap.value[inherited];
    
    const num = getNormalizedArticleNum(raw); let target = null;
    if (final === CONFIG.pageTitle) target = clauses.value.find(c => String(c.article_num) === String(num));
    else { const db = parentClausesMap.value[final]; if (db) target = db.find(c => String(c.article_num) === String(num)); }
    if (target) floatingReference.value = { ...target, displayTitle: final === CONFIG.pageTitle ? target.title : `【${final}】${target.title}`, canJump: final === CONFIG.pageTitle, legacyRichNotes: final === '刑法' };
    else alert(`無法定位：${final} 第 ${num} 條`);
  } 
};

const handleImport = (e) => { Papa.parse(e.target.files[0], { header: true, skipEmptyLines: true, complete: async (r) => { isUploading.value = true; const payload = r.data.map(row => { const clean = {...row}; if(!clean.id||clean.id==='') delete clean.id; delete clean.created_at; delete clean.updated_at; return clean; }); const { error } = await supabase.from(CONFIG.tableName).insert(payload); if (error) alert('匯入失敗：' + error.message); else alert('成功匯入！'); fetchData(); isUploading.value = false; } }); };
const exportCSV = () => { const csv = Papa.unparse(clauses.value); const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${CONFIG.pageTitle}_backup.csv`; link.click(); };
const batchDelete = async () => { if (!confirm(`確定刪除選中的 ${selectedIds.value.length} 項？`)) return; await supabase.from(CONFIG.tableName).delete().in('id', selectedIds.value); selectedIds.value = []; fetchData(); };
const clearAll = async () => { if (!confirm('確定清空？')) return; await supabase.from(CONFIG.tableName).delete().neq('article_num', 'CLEAN_ALL'); selectedClause.value = null; fetchData(); };
const saveManual = async (clause) => {
  if (!clause) return;
  isSaving.value = true;
  const { error } = await supabase.from(CONFIG.tableName).update({ notes: clause.notes }).eq('id', clause.id);
  isSaving.value = false;
  if (error) return alert('儲存失敗：' + error.message);
  alert('儲存成功');
};
</script>

<template>
  <div class="law-layout law-article-reader" :style="[cssVars, { '--law-reader-scale': lawReadingSize / 100 }]">
    <div class="mobile-nav"><button class="btn-menu" @click="showSidebar = true">☰ 目錄</button><div class="mode-toggle"><button @click="viewMode='single'" :class="{active: viewMode==='single'}">逐條</button><button @click="viewMode='chapter'" :class="{active: viewMode==='chapter'}">章節</button><button @click="viewMode='all'" :class="{active: viewMode==='all'}">全覽</button></div></div>
    <div class="sidebar" :class="{ 'mobile-open': showSidebar }">
      <div class="sidebar-header">
        <button class="btn-close-sidebar" @click="showSidebar = false" v-show="showSidebar">✖ 關閉目錄</button>
        <div class="header-top"><NuxtLink to="/admin/law-exam" class="back-link">← 回專區</NuxtLink></div>
        <div class="mode-toggle desktop-reading-modes" role="group" aria-label="條文閱讀模式"><button @click="viewMode='single'" :class="{active: viewMode==='single'}">逐條</button><button @click="viewMode='chapter'" :class="{active: viewMode==='chapter'}">章節</button><button @click="viewMode='all'" :class="{active: viewMode==='all'}">全覽</button></div>
        <details class="admin-tools"><summary>⚙️ 管理與校正</summary><div class="tools-panel">
          <div class="top-actions"><label class="btn-tool primary">📥 匯入<input type="file" @change="handleImport" hidden /></label><button @click="exportCSV" class="btn-tool">📤 匯出</button></div>
          <div class="danger-zone"><button @click="batchDelete" class="btn-tool danger">🗑️ 刪除勾選</button><button @click="clearAll" class="btn-tool danger-filled">🔥 清空全部</button></div>
          <div class="mapping-tool"><h4>🔗 條文指涉校正</h4>
            <div class="map-list"><div v-for="(corr, wrg) in customLawMap" :key="wrg" class="map-item"><span>{{wrg}}➔{{corr}}</span><button @click="removeCustomMap(wrg)">✕</button></div></div>
            <div class="map-add-form"><input v-model="newMapWrong" placeholder="如:第十六條"/><select v-model="newMapCorrect"><option :value="CONFIG.pageTitle">【自身】</option><option v-for="law in uniqueLawNames" :key="law" :value="law">{{law}}</option></select><button @click="addCustomMap" class="btn-add-map">新增</button></div>
          </div>
        </div></details>
        <input v-model="searchQuery" class="search-input" placeholder="🔍 搜尋關鍵字..." />
      </div>
      <div class="tree-list">
        <div v-if="isLoading" class="list-msg">載入中...</div>
        <div v-else v-for="(secs, chap) in groupedClauses" :key="chap" class="chapter-group">
          <details open><summary class="chapter-title"><span>{{ chap }}</span><button @click.prevent="viewChapter(chap)" class="btn-view-group">讀此編</button></summary>
            <div v-for="(items, sec) in secs" :key="sec" class="section-group">
              <details open><summary class="section-title"><span>{{ sec }}</span><button @click.prevent="viewSection(chap, sec)" class="btn-view-group">讀此節</button></summary>
                <div v-for="c in items" :key="c.id" class="clause-item" :class="{active: selectedClause?.id === c.id}"><input type="checkbox" v-model="selectedIds" :value="c.id"/><span @click="selectClause(c)" class="clause-label">{{ c.title }}</span></div>
              </details>
            </div>
          </details>
        </div>
      </div>
    </div>
    <div class="main-content">
      <LawReaderSizeControls />
      <div v-if="viewMode === 'single'">
        <div v-if="!selectedClause" class="empty-state"><div class="empty-box"><h2>{{ CONFIG.pageTitle }}</h2><button class="btn-open-menu-large" @click="showSidebar = true">開啟目錄</button></div></div>
        <div v-else class="clause-detail">
          <div class="clause-header"><button @click="goBackToChapter" class="btn-back-inner">← 返回所在章節</button><h1>{{ selectedClause.title }}</h1></div>
          <div class="content-box"><div class="content-text" v-html="parseContentWithLinks(selectedClause.content)" @click="handleContentClick"></div></div>
          <div class="notes-section"><div class="notes-header">
              <h3>📝 筆記與實務見解</h3>
              <div class="save-actions">
                <button @click="saveManual(selectedClause)" class="btn-save-manual" :disabled="isSaving">
                  {{ isSaving ? '儲存中…' : '💾 儲存全部筆記' }}
                </button>
              </div>
            </div><LawNotesEditor :key="selectedClause.id" v-model="selectedClause.notes" /></div>
        </div>
      </div>
      <div v-else class="full-text-view">
        <div class="view-header"><h1>{{ viewMode === 'chapter' ? selectedChapter : '全部條文' }}</h1></div>
        <div class="clauses-container"><div v-for="c in (viewMode === 'chapter' ? chapterClauses : filteredFlatClauses)" :key="c.id" class="full-clause-card"><div class="card-side"><span>{{ c.title }}</span><button @click="selectClause(c)" class="btn-jump-edit">編輯</button></div><div class="card-main"><div class="card-content" v-html="parseContentWithLinks(c.content)" @click="handleContentClick"></div><LawNotePreview v-if="c.notes" :notes="c.notes" class="card-note-preview" /></div></div></div>
      </div>
    </div>
    <div v-if="floatingReference" class="floating-modal-overlay" @click.self="floatingReference = null"><div class="floating-modal"><div class="float-header"><h4>{{ floatingReference.displayTitle }}</h4><button @click="floatingReference = null">✕</button></div><div class="float-body"><LawReaderSizeControls /><p class="float-content-text">{{ floatingReference.content }}</p><LawNotePreview v-if="floatingReference.notes" :notes="floatingReference.notes" :legacy-rich="floatingReference.legacyRichNotes" class="float-note-preview" /><button v-if="floatingReference.canJump" @click="selectClause(floatingReference); floatingReference = null" class="btn-jump-main">進入本條 ➔</button></div></div></div>
  </div>
</template>

<style scoped>
.law-layout { display: flex; height: 100vh; background: #f8fafc; font-family: sans-serif; overflow: hidden; position: relative;}
.mobile-nav { display: none; justify-content: space-between; align-items: center; background: white; padding: 10px 15px; border-bottom: 1px solid #e2e8f0; z-index: 50;}
.btn-menu { background: var(--primary); color: white; border: none; padding: 8px 15px; border-radius: 8px; font-weight: bold; cursor: pointer; }
.btn-close-sidebar { display: none; }
.sidebar { width: 360px; background: white; border-right: 1px solid #e2e8f0; display: flex; flex-direction: column; flex-shrink: 0; z-index: 200; transition: 0.3s;}
.sidebar-header { padding: 15px; border-bottom: 1px solid #e2e8f0; background: #f8fafc; }
.header-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
.back-link { font-size: 13px; font-weight: bold; color: var(--primary); text-decoration: none; }
.mode-toggle { display: flex; background: #e2e8f0; padding: 4px; border-radius: 8px; }
.mode-toggle button { flex: 1; border: none; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: bold; cursor: pointer; background: transparent; color: #64748b;}
.mode-toggle button.active { background: white; color: var(--primary); box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
.admin-tools { margin-bottom: 15px; background: white; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;}
.admin-tools summary { padding: 8px; font-size: 13px; font-weight: bold; color: #475569; cursor: pointer; background: #f1f5f9; text-align: center;}
.tools-panel { padding: 10px; border-top: 1px solid #e2e8f0;}
.btn-tool { flex: 1; padding: 6px; background: white; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 11px; font-weight: bold; cursor: pointer; text-align: center;}
.top-actions, .danger-zone { display: flex; gap: 5px; margin-bottom: 5px; }
.btn-tool.primary { background: var(--primary); color: white; border: none; }
.btn-tool.danger { color: #dc2626; border-color: #fecaca; }
.btn-tool.danger-filled { background: #dc2626; color: white; border: none; }
.mapping-tool { background: #f8fafc; border: 1px dashed #cbd5e1; padding: 8px; border-radius: 8px; margin-top: 8px; }
.map-list { max-height: 100px; overflow-y: auto; margin-bottom: 8px; }
.map-item { font-size: 11px; background: white; padding: 4px 8px; border-radius: 4px; border: 1px solid #e2e8f0; display: flex; justify-content: space-between; margin-bottom: 4px;}
.map-add-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 4px; }
.map-add-form input, .map-add-form select { font-size: 11px; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; }
.btn-add-map { font-size: 11px; background: #334155; color: white; border: none; border-radius: 4px; padding: 0 8px; cursor: pointer; }
.search-input { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; box-sizing: border-box; }
.tree-list { flex: 1; overflow-y: auto; padding: 10px; }
.chapter-title, .section-title { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: bold; padding: 8px; cursor: pointer; background: #f1f5f9; border-radius: 8px; margin-top: 10px;}
.btn-view-group { font-size: 10px; background: white; color: var(--primary); border: 1px solid var(--primary); padding: 2px 6px; border-radius: 4px; cursor: pointer; }
.clause-item { display: flex; align-items: center; gap: 8px; padding: 6px 15px; border-radius: 6px; transition: 0.2s;}
.clause-item.active { background: var(--bg-light); color: var(--primary); font-weight: bold; }
.clause-label { flex: 1; cursor: pointer; font-size: 13px; }
.main-content { flex: 1; overflow-y: auto; padding: 30px; position: relative; scroll-behavior: smooth;}
.btn-back-inner { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: bold; color: #475569; cursor: pointer; margin-bottom: 15px;}
.empty-state { display: flex; justify-content: center; align-items: center; min-height: 60vh; }
.empty-box { background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
.btn-open-menu-large { background: var(--primary); color: white; border: none; padding: 12px 24px; border-radius: 10px; font-size: 16px; font-weight: bold; cursor: pointer; margin-top: 20px;}
.content-box { background: white; padding: 30px; border-radius: 16px; border: 1px solid #e2e8f0; line-height: 1.8; font-size: 18px; margin-bottom: 30px; }
.content-text { white-space: pre-wrap; color: #334155;}
:deep(.ref-btn) { background: var(--bg-active); color: var(--primary); border: none; padding: 2px 8px; border-radius: 4px; font-size: 16px; font-weight: 800; cursor: pointer; margin: 0 4px;}
.notes-section { background: white; padding: 25px; border-radius: 16px; border: 1px solid #e2e8f0; }
.notes-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
.btn-save-manual { background: #10b981; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: bold; cursor: pointer; }
.full-clause-card { background: white; border-radius: 16px; border: 1px solid #e2e8f0; display: flex; margin-bottom: 20px; overflow: hidden;}
.card-side { width: 100px; background: #f8fafc; padding: 20px; display: flex; flex-direction: column; align-items: center; border-right: 1px solid #e2e8f0; font-weight: bold; color: var(--primary); text-align: center;}
.btn-jump-edit { font-size: 11px; padding: 4px 8px; border-radius: 4px; border: 1px solid var(--primary); background: white; color: var(--primary); cursor: pointer; margin-top: 10px;}
.card-main { flex: 1; padding: 20px; font-size: 17px; line-height: 1.8; }
.floating-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 300; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(2px);}
.floating-modal { width: 450px; background: white; border-radius: 20px; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); }
.float-header { padding: 15px 20px; background: var(--primary); color: white; display: flex; justify-content: space-between; align-items: center; }
.float-body { padding: 20px; max-height: 450px; overflow-y: auto; }
.float-content-text { line-height: 1.7; font-size: 16px; white-space: pre-wrap; margin-bottom: 15px;}
.btn-jump-main { width: 100%; padding: 12px; background: var(--primary); border: none; border-radius: 10px; font-weight: bold; color: white; cursor: pointer; }

@media (max-width: 768px) {
  .law-layout { height: 100dvh; flex-direction: column; } 
  .mobile-nav { display: flex; } .desktop-only { display: none; }
  .sidebar { position: fixed; top: 0; left: 0; width: 100%; height: 100dvh; transform: translateX(-100%); z-index: 999; }
  .sidebar.mobile-open { transform: translateX(0); }
  .btn-close-sidebar { display: block; background: var(--primary); color: white; border: none; padding: 12px; border-radius: 8px; font-weight: bold; margin: 15px; width: calc(100% - 30px); font-size: 16px;}
  .main-content { padding: 15px; height: calc(100dvh - 60px); }
  .content-box { padding: 20px; font-size: 16px; }
  .full-clause-card { flex-direction: column; }
  .card-side { width: 100%; flex-direction: row; justify-content: space-between; border-right: none; border-bottom: 1px solid #e2e8f0; padding: 10px 15px;}
  .floating-modal { width: 90vw; }
}
</style>
