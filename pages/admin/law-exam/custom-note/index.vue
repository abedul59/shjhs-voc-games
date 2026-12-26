<script setup>
import { onMounted, ref } from 'vue';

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
const emptyForm = () => ({ subject: '', icon: '📚', theme_color: '#3b82f6' });
const form = ref(emptyForm());

const subjectPath = subject => `${home}/${encodeURIComponent(subject)}`;
const noteCount = item => item.custom_notes?.[0]?.count ?? 0;

async function loadSubjects() {
  const { data, error } = await supabase.from('custom_note_subjects')
    .select('*, custom_notes(count)').order('sort_order').order('created_at');
  loadError.value = error ? '載入失敗：' + error.message : '';
  if (data) subjects.value = data;
  isLoading.value = false;
}
onMounted(loadSubjects);

function openForm(item = null) {
  editingId.value = item?.id || null;
  form.value = item ? { subject: item.subject, icon: item.icon, theme_color: item.theme_color } : emptyForm();
  showForm.value = true;
}

async function saveSubject() {
  const subject = form.value.subject.trim();
  if (!subject) return alert('請輸入科目名稱！');
  const values = { subject, icon: form.value.icon.trim() || '📚', theme_color: form.value.theme_color };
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
        <button class="btn-import" @click="showImport = true">📥 匯入我的筆記</button>
      </div>
    </div>

    <form v-if="showForm" class="settings-panel" @submit.prevent="saveSubject">
      <h3>{{ editingId ? '✏️ 編輯科目' : '✨ 新增科目' }}</h3>
      <div class="add-grid">
        <div><label for="subject-name">科目名稱</label><input id="subject-name" v-model="form.subject" class="add-input" placeholder="例如：憲法" /></div>
        <div><label for="subject-icon">Emoji 圖示</label><input id="subject-icon" v-model="form.icon" class="add-input" /></div>
        <div><label for="subject-color">主題代表色</label><input id="subject-color" v-model="form.theme_color" type="color" class="color-picker" /></div>
      </div>
      <button type="submit" class="btn-primary" :disabled="isSaving">💾 {{ editingId ? '儲存變更' : '建立科目' }}</button>
    </form>

    <div v-if="isLoading" class="empty-state">資料載入中...</div>
    <div v-else-if="loadError" class="empty-state"><div class="icon">⚠️</div><h3>{{ loadError }}</h3></div>
    <div v-else-if="!subjects.length" class="empty-state">
      <div class="icon">📒</div><h3>目前還沒有任何科目</h3><p>先新增科目，或直接匯入筆記檔案。</p>
    </div>
    <div v-else class="subjects-grid">
      <div v-for="item in subjects" :key="item.id" class="subject-card" :style="{ '--theme': item.theme_color, '--theme-light': item.theme_color + '1A' }">
        <NuxtLink :to="subjectPath(item.subject)" class="subject-link">
          <span class="icon">{{ item.icon }}</span>
          <span class="subject-info"><strong>{{ item.subject }}</strong><small>{{ noteCount(item) }} 篇筆記</small></span>
        </NuxtLink>
        <div class="subject-actions">
          <button :aria-label="`編輯 ${item.subject}`" @click="openForm(item)">✏️ 編輯</button>
          <button :aria-label="`刪除 ${item.subject}`" @click="deleteSubject(item)">🗑️ 刪除</button>
        </div>
      </div>
    </div>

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
.subject-card { background: white; border: 1px solid #e2e8f0; border-left: 6px solid var(--theme); border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); transition: 0.2s; }
.subject-card:hover { border-color: var(--theme); box-shadow: 0 10px 15px -3px var(--theme-light); }
.subject-link { display: flex; align-items: center; gap: 15px; padding: 22px 20px 14px; text-decoration: none; color: inherit; }
.subject-link .icon { font-size: 42px; }
.subject-info { display: flex; flex-direction: column; gap: 6px; min-width: 0; overflow-wrap: anywhere; font-size: 18px; }
.subject-info small { align-self: flex-start; padding: 3px 10px; border-radius: 6px; background: var(--theme-light); color: var(--theme); font-size: 12px; font-weight: bold; }
.subject-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 0 16px 14px; }
.subject-actions button { padding: 6px 10px; background: #f1f5f9; border: none; border-radius: 8px; color: #475569; font-size: 13px; font-weight: bold; cursor: pointer; }
.subject-actions button:hover { background: #e2e8f0; }
.empty-state { text-align: center; padding: 60px 20px; color: #94a3b8; }
.empty-state .icon { font-size: 48px; margin-bottom: 15px; }
@media (max-width: 768px) { .add-grid { grid-template-columns: 1fr; } }
@media (max-width: 500px) { .btn-primary, .btn-import { width: 100%; } }
</style>
