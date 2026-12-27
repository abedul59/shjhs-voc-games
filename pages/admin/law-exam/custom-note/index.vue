<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';

definePageMeta({ middleware: ['auth', 'law-auth'] });

const router = useRouter();
const supabase = useSupabaseClient();
const home = '/admin/law-exam/custom-note';

const subjects = ref([]);
const isLoading = ref(true);
const loadError = ref('');
const showForm = ref(false);
const showImport = ref(false);
const isSaving = ref(false);
const editingId = ref(null);
const emptyForm = () => ({ subject: '', icon: '📚', theme_color: '#3b82f6', folder_id: null });
const form = ref(emptyForm());

const folders = ref([]);
const foldersReady = ref(false);
const showFolderForm = ref(false);
const editingFolderId = ref(null);
const emptyFolder = () => ({ name: '', icon: '📁', theme_color: '#f59e0b' });
const folderForm = ref(emptyFolder());
const collapsed = ref({});
const COLLAPSED_KEY = 'custom-note-collapsed-folders';
const draggedId = ref(null);
const dropTarget = ref(null);

// 「未分類」固定排在最後；沒有任何資料夾時就只顯示科目卡片。
const groups = computed(() => {
  const known = new Set(folders.value.map(folder => folder.id));
  const list = folders.value.map(folder => ({
    key: folder.id, folder, items: subjects.value.filter(item => item.folder_id === folder.id)
  }));
  return [...list, { key: 'none', folder: null, items: subjects.value.filter(item => !known.has(item.folder_id)) }];
});

const subjectPath = subject => `${home}/${encodeURIComponent(subject)}`;
const noteCount = item => item.custom_notes?.[0]?.count ?? 0;

async function loadSubjects() {
  const [list, folderList] = await Promise.all([
    supabase.from('custom_note_subjects').select('*, custom_notes(count)').order('sort_order').order('created_at'),
    supabase.from('custom_note_folders').select('*').order('sort_order').order('created_at')
  ]);
  loadError.value = list.error ? '載入失敗：' + list.error.message : '';
  if (list.data) subjects.value = list.data;
  // 資料夾讀取失敗（例如尚未執行 SQL）時，仍可照常使用科目。
  foldersReady.value = !folderList.error;
  folders.value = folderList.data || [];
  isLoading.value = false;
}
onMounted(() => {
  try { collapsed.value = JSON.parse(localStorage.getItem(COLLAPSED_KEY)) || {}; } catch { collapsed.value = {}; }
  loadSubjects();
});

async function revealForm(id) {
  await nextTick();
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById(id)?.querySelector('input')?.focus({ preventScroll: true });
}

function toggleFolder(id) {
  collapsed.value[id] = !collapsed.value[id];
  localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed.value));
}

function openFolderForm(folder = null) {
  editingFolderId.value = folder?.id || null;
  folderForm.value = folder ? { name: folder.name, icon: folder.icon, theme_color: folder.theme_color } : emptyFolder();
  showForm.value = false;
  showFolderForm.value = true;
  revealForm('folder-form');
}

async function saveFolder() {
  const name = folderForm.value.name.trim();
  if (!name) return alert('請輸入資料夾名稱！');
  const values = { name, icon: folderForm.value.icon.trim() || '📁', theme_color: folderForm.value.theme_color };
  isSaving.value = true;
  const table = supabase.from('custom_note_folders');
  const { error } = editingFolderId.value
    ? await table.update(values).eq('id', editingFolderId.value)
    : await table.insert({ ...values, sort_order: Math.max(-1, ...folders.value.map(folder => folder.sort_order)) + 1 });
  isSaving.value = false;
  if (error) return alert(error.code === '23505' ? `已經有「${name}」這個資料夾了。` : '儲存失敗：' + error.message);
  showFolderForm.value = false;
  await loadSubjects();
}

async function deleteFolder(folder) {
  if (!confirm(`確定要刪除資料夾「${folder.name}」嗎？\n\n裡面的科目和筆記都會保留，並移到「未分類」。`)) return;
  const { error } = await supabase.from('custom_note_folders').delete().eq('id', folder.id);
  if (error) return alert('刪除失敗：' + error.message);
  if (editingFolderId.value === folder.id) showFolderForm.value = false;
  await loadSubjects();
}

async function moveSubject(item, folderId) {
  const previous = item.folder_id ?? null;
  if (previous === folderId) return;
  item.folder_id = folderId;
  const { data, error } = await supabase.from('custom_note_subjects').update({ folder_id: folderId }).eq('id', item.id).select('id').maybeSingle();
  if (!error && data) return;
  item.folder_id = previous;
  alert('移動失敗：' + (error?.message || '這個科目已被刪除。'));
  await loadSubjects();
}

function startDrag(event, item) {
  draggedId.value = item.id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', item.subject);
}
function dragOver(event, key) {
  if (!draggedId.value) return;
  event.preventDefault();
  dropTarget.value = key;
}
function dragLeave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) dropTarget.value = null;
}
function endDrag() {
  draggedId.value = null;
  dropTarget.value = null;
}
function dropOn(event, group) {
  const item = subjects.value.find(subject => subject.id === draggedId.value);
  endDrag();
  if (!item) return;
  event.preventDefault();
  moveSubject(item, group.folder?.id ?? null);
}

function openForm(item = null) {
  editingId.value = item?.id || null;
  form.value = item ? { subject: item.subject, icon: item.icon, theme_color: item.theme_color, folder_id: item.folder_id ?? null } : emptyForm();
  showFolderForm.value = false;
  showForm.value = true;
  revealForm('subject-form');
}

async function saveSubject() {
  const subject = form.value.subject.trim();
  if (!subject) return alert('請輸入科目名稱！');
  const values = { subject, icon: form.value.icon.trim() || '📚', theme_color: form.value.theme_color };
  if (foldersReady.value) values.folder_id = form.value.folder_id;
  isSaving.value = true;
  const table = supabase.from('custom_note_subjects');
  // 改名時，資料庫的外鍵會連同筆記一起更新。
  const { error } = editingId.value
    ? await table.update(values).eq('id', editingId.value)
    : await table.insert({ ...values, sort_order: Math.max(-1, ...subjects.value.map(item => item.sort_order)) + 1 });
  isSaving.value = false;
  if (error) return alert(error.code === '23505' ? `已經有「${subject}」這個科目了。` : '儲存失敗：' + error.message);
  showForm.value = false;
  await loadSubjects();
}

async function deleteSubject(item) {
  // 重新讀取筆數，避免畫面上的數字已經過時。
  const { count, error: countError } = await supabase.from('custom_notes').select('id', { count: 'exact', head: true }).eq('subject', item.subject);
  if (countError) return alert('無法確認筆記數量：' + countError.message);
  if (!confirm(`⚠️ 確定要刪除「${item.subject}」整個科目嗎？\n\n裡面的 ${count} 篇筆記會一併永久刪除，無法復原！`)) return;
  const { error } = await supabase.from('custom_note_subjects').delete().eq('id', item.id);
  if (error) return alert('刪除失敗：' + error.message);
  if (editingId.value === item.id) showForm.value = false;
  await loadSubjects();
}

const onImported = subject => router.push(subjectPath(subject));
</script>

<template>
  <div class="list-container">
    <div class="header">
      <div class="nav-top">
        <NuxtLink to="/admin/law-exam" class="back-btn">← 回總專區</NuxtLink>
      </div>
      <h1>📒 個人讀書筆記專區</h1>
      <p>不限科目與講數，自由整理自己的筆記</p>
      <div class="actions-bar">
        <button class="btn-primary" @click="showForm ? (showForm = false) : openForm()">{{ showForm ? '取消設定' : '➕ 新增科目' }}</button>
        <button v-if="foldersReady" class="btn-import" @click="showFolderForm ? (showFolderForm = false) : openFolderForm()">{{ showFolderForm ? '取消設定' : '📁 新增資料夾' }}</button>
        <button class="btn-import" @click="showImport = true">📥 匯入我的筆記</button>
      </div>
    </div>

    <form v-if="showFolderForm" id="folder-form" class="settings-panel" @submit.prevent="saveFolder">
      <h3>{{ editingFolderId ? '✏️ 編輯資料夾' : '📁 新增資料夾' }}</h3>
      <div class="add-grid">
        <div><label for="folder-name">資料夾名稱</label><input id="folder-name" v-model="folderForm.name" class="add-input" placeholder="例如：民法物權" /></div>
        <div><label for="folder-icon">Emoji 圖示</label><input id="folder-icon" v-model="folderForm.icon" class="add-input" /></div>
        <div><label for="folder-color">代表色</label><input id="folder-color" v-model="folderForm.theme_color" type="color" class="color-picker" /></div>
      </div>
      <button type="submit" class="btn-primary" :disabled="isSaving">💾 {{ editingFolderId ? '儲存變更' : '建立資料夾' }}</button>
    </form>

    <form v-if="showForm" id="subject-form" class="settings-panel" @submit.prevent="saveSubject">
      <h3>{{ editingId ? '✏️ 編輯科目' : '✨ 新增科目' }}</h3>
      <div class="add-grid">
        <div><label for="subject-name">科目名稱</label><input id="subject-name" v-model="form.subject" class="add-input" placeholder="例如：憲法" /></div>
        <div><label for="subject-icon">Emoji 圖示</label><input id="subject-icon" v-model="form.icon" class="add-input" /></div>
        <div><label for="subject-color">主題代表色</label><input id="subject-color" v-model="form.theme_color" type="color" class="color-picker" /></div>
        <div v-if="folders.length"><label for="subject-folder">資料夾</label>
          <select id="subject-folder" v-model="form.folder_id" class="add-input">
            <option :value="null">未分類</option>
            <option v-for="folder in folders" :key="folder.id" :value="folder.id">{{ folder.icon }} {{ folder.name }}</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn-primary" :disabled="isSaving">💾 {{ editingId ? '儲存變更' : '建立科目' }}</button>
    </form>

    <div v-if="isLoading" class="empty-state">資料載入中...</div>
    <div v-else-if="loadError" class="empty-state"><div class="icon">⚠️</div><h3>{{ loadError }}</h3></div>
    <div v-else-if="!subjects.length && !folders.length" class="empty-state">
      <div class="icon">📒</div><h3>目前還沒有任何科目</h3><p>先新增科目，或直接匯入筆記檔案。</p>
    </div>
    <template v-else>
      <p v-if="!foldersReady" class="hint">資料夾功能尚未啟用：請先在 Supabase 執行資料夾的 SQL，再重新整理。</p>
      <p v-else-if="folders.length" class="hint">把科目拖曳到資料夾，或用卡片下方的選單移動。</p>
      <section
        v-for="group in groups" :key="group.key" class="folder" :data-folder="group.folder?.name || '未分類'"
        :class="{ plain: !folders.length, 'drop-active': dropTarget === group.key }"
        :style="{ '--folder': group.folder?.theme_color || '#94a3b8' }"
        @dragover="dragOver($event, group.key)" @dragleave="dragLeave" @drop="dropOn($event, group)"
      >
        <div v-if="folders.length" class="folder-header">
          <button class="folder-toggle" :aria-expanded="!collapsed[group.key]" @click="toggleFolder(group.key)">
            <span class="arrow" aria-hidden="true">{{ collapsed[group.key] ? '▶' : '▼' }}</span>
            <span aria-hidden="true">{{ group.folder?.icon || '🗂️' }}</span>
            <strong>{{ group.folder?.name || '未分類' }}</strong>
            <small>{{ group.items.length }} 科</small>
          </button>
          <div v-if="group.folder" class="subject-actions folder-actions">
            <button :aria-label="`編輯資料夾 ${group.folder.name}`" @click="openFolderForm(group.folder)">✏️ 編輯</button>
            <button :aria-label="`刪除資料夾 ${group.folder.name}`" @click="deleteFolder(group.folder)">🗑️ 刪除</button>
          </div>
        </div>
        <div v-show="!folders.length || !collapsed[group.key]">
          <p v-if="!group.items.length" class="folder-empty">{{ group.folder ? '這個資料夾是空的，把科目拖曳到這裡。' : '所有科目都已分類。' }}</p>
          <div v-else class="subjects-grid">
            <div
              v-for="item in group.items" :key="item.id" class="subject-card"
              :class="{ dragging: draggedId === item.id }" :draggable="folders.length > 0"
              :style="{ '--theme': item.theme_color, '--theme-light': item.theme_color + '1A' }"
              @dragstart="startDrag($event, item)" @dragend="endDrag"
            >
              <NuxtLink :to="subjectPath(item.subject)" class="subject-link" draggable="false">
                <span class="icon">{{ item.icon }}</span>
                <span class="subject-info"><strong>{{ item.subject }}</strong><small>{{ noteCount(item) }} 篇筆記</small></span>
              </NuxtLink>
              <div class="subject-actions">
                <select v-if="folders.length" :value="group.folder?.id || ''" :aria-label="`移動 ${item.subject} 到資料夾`" @change="moveSubject(item, $event.target.value || null)">
                  <option value="">🗂️ 未分類</option>
                  <option v-for="folder in folders" :key="folder.id" :value="folder.id">{{ folder.icon }} {{ folder.name }}</option>
                </select>
                <button :aria-label="`編輯 ${item.subject}`" @click="openForm(item)">✏️ 編輯</button>
                <button :aria-label="`刪除 ${item.subject}`" @click="deleteSubject(item)">🗑️ 刪除</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>

    <AdminCustomNoteImportModal v-if="showImport" @close="showImport = false" @imported="onImported" />
  </div>
</template>

<style scoped>
.list-container { max-width: 1200px; margin: 0 auto; padding: 40px 20px; font-family: sans-serif; color: #1e293b; }
.header { text-align: center; margin-bottom: 30px; }
.header h1 { font-size: 32px; margin: 0 0 10px; }
.header p { color: #64748b; }
.nav-top { display: flex; margin-bottom: 15px; }
.back-btn { padding: 6px 16px; background: white; border-radius: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); text-decoration: none; color: #64748b; font-weight: bold; }
.back-btn:hover { background: #f1f5f9; color: #1e293b; }
.actions-bar { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 20px; }
.btn-primary, .btn-import { padding: 12px 24px; border-radius: 12px; font-size: 16px; font-weight: bold; cursor: pointer; border: 2px solid #2563eb; }
.btn-primary { background: #2563eb; color: white; }
.btn-import { background: white; color: #2563eb; }
.btn-import:hover { background: #eff6ff; }
.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
.settings-panel { background: white; padding: 25px; border-radius: 16px; border: 2px dashed #2563eb; margin-bottom: 30px; }
.settings-panel h3 { margin: 0 0 20px; }
.add-grid { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 15px; margin-bottom: 20px; }
.add-grid label { display: block; font-size: 13px; font-weight: bold; color: #475569; margin-bottom: 5px; }
.add-input { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; font-size: 15px; }
.color-picker { width: 100%; height: 42px; border: none; border-radius: 8px; cursor: pointer; padding: 0; }
.subjects-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 20px; }
.hint { margin: 0 0 16px; color: #64748b; font-size: 14px; text-align: center; }
.folder { margin-bottom: 22px; padding: 16px; border: 2px solid #e2e8f0; border-top: 5px solid var(--folder); border-radius: 16px; background: rgba(255,255,255,0.55); }
.folder.plain { padding: 0; border: none; background: none; }
.folder.drop-active { border-color: var(--folder); border-style: dashed; background: white; box-shadow: 0 0 0 4px rgba(37,99,235,0.15); }
.folder-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
.folder-toggle { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; padding: 4px; border: none; background: none; color: inherit; font: inherit; font-size: 20px; text-align: left; cursor: pointer; }
.folder-toggle strong { overflow-wrap: anywhere; }
.folder-toggle small { flex-shrink: 0; padding: 3px 10px; border-radius: 20px; background: #e2e8f0; color: #475569; font-size: 12px; font-weight: bold; }
.arrow { color: #64748b; font-size: 13px; }
.folder-empty { margin: 0; padding: 24px 12px; border: 2px dashed #cbd5e1; border-radius: 12px; color: #64748b; text-align: center; }
.subject-card[draggable="true"] { cursor: grab; }
.subject-card.dragging { opacity: 0.45; }
.subject-card { display: flex; flex-direction: column; justify-content: space-between; background: white; border: 1px solid #e2e8f0; border-left: 6px solid var(--theme); border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); transition: 0.2s; }
.subject-card:hover { border-color: var(--theme); box-shadow: 0 10px 15px -3px var(--theme-light); }
.subject-link { display: flex; align-items: center; gap: 15px; padding: 22px 20px 14px; text-decoration: none; color: inherit; }
.subject-link .icon { font-size: 42px; }
.subject-info { display: flex; flex-direction: column; gap: 6px; min-width: 0; overflow-wrap: anywhere; font-size: 18px; }
.subject-info small { align-self: flex-start; padding: 3px 10px; border-radius: 6px; background: var(--theme-light); color: var(--theme); font-size: 12px; font-weight: bold; }
.subject-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 0 16px 14px; }
.folder-actions { padding: 0; }
.subject-card .subject-actions { flex-wrap: wrap; }
.subject-actions select { flex: 1 0 100%; min-width: 0; padding: 6px; border: 1px solid #cbd5e1; border-radius: 8px; background: white; color: #475569; font-size: 13px; }
.subject-actions button { flex-shrink: 0; }
.subject-actions button { padding: 6px 10px; background: #f1f5f9; border: none; border-radius: 8px; color: #475569; font-size: 13px; font-weight: bold; cursor: pointer; }
.subject-actions button:hover { background: #e2e8f0; }
.empty-state { text-align: center; padding: 60px 20px; color: #94a3b8; }
.empty-state .icon { font-size: 48px; margin-bottom: 15px; }
@media (max-width: 768px) { .add-grid { grid-template-columns: 1fr; } }
@media (max-width: 500px) { .btn-primary, .btn-import { width: 100%; } .folder { padding: 12px; } .folder-toggle { flex-basis: 100%; } .folder-actions { width: 100%; } }
</style>
