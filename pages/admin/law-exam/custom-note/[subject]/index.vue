<script setup>
import { computed, onMounted, ref } from 'vue';
import { sortNotesByLecture } from '~/utils/customNoteImport';

definePageMeta({ middleware: ['auth', 'law-auth'] });

const route = useRoute();
const router = useRouter();
const supabase = useSupabaseClient();
const subjectName = route.params.subject;
const home = '/admin/law-exam/custom-note';
const subjectPath = `${home}/${encodeURIComponent(subjectName)}`;

const notes = ref([]);
const subjectMeta = ref(null);
const isLoading = ref(true);
const loadError = ref('');
const showSettings = ref(false);
const showImport = ref(false);
const isSaving = ref(false);
const sortBy = ref('created');
const editForm = ref({ subject: '', icon: '', theme_color: '#3b82f6' });

const theme = computed(() => subjectMeta.value?.theme_color || '#3b82f6');
const sortedNotes = computed(() => (sortBy.value === 'lecture' ? sortNotesByLecture(notes.value) : notes.value));

async function loadPage() {
  const [meta, list] = await Promise.all([
    supabase.from('custom_note_subjects').select('*').eq('subject', subjectName).maybeSingle(),
    supabase.from('custom_notes').select('id, topic, introduction, created_at').eq('subject', subjectName).order('created_at')
  ]);
  const error = meta.error || list.error;
  loadError.value = error ? '載入失敗：' + error.message : meta.data ? '' : `找不到科目「${subjectName}」。`;
  subjectMeta.value = meta.data;
  notes.value = list.data || [];
  isLoading.value = false;
}
onMounted(loadPage);

function toggleSettings() {
  showSettings.value = !showSettings.value;
  const { subject, icon, theme_color } = subjectMeta.value;
  editForm.value = { subject, icon, theme_color };
}

async function deleteNote(note) {
  if (!confirm(`確定要刪除「${note.topic}」嗎？刪除後無法復原。`)) return;
  const { error } = await supabase.from('custom_notes').delete().eq('id', note.id);
  if (error) return alert('刪除失敗：' + error.message);
  notes.value = notes.value.filter(item => item.id !== note.id);
}

async function saveSettings() {
  const subject = editForm.value.subject.trim();
  if (!subject) return alert('請輸入科目名稱！');
  isSaving.value = true;
  // 改名時，資料庫的外鍵會連同筆記一起更新。
  const { data, error } = await supabase.from('custom_note_subjects')
    .update({ subject, icon: editForm.value.icon.trim() || '📚', theme_color: editForm.value.theme_color })
    .eq('id', subjectMeta.value.id).select().maybeSingle();
  isSaving.value = false;
  if (error) return alert(error.code === '23505' ? `已經有「${subject}」這個科目了。` : '更新失敗：' + error.message);
  if (!data) return alert('更新失敗：這個科目已被刪除。');
  subjectMeta.value = data;
  showSettings.value = false;
  if (subject !== subjectName) await router.replace(`${home}/${encodeURIComponent(subject)}`);
}

async function deleteSubject() {
  if (!confirm(`⚠️ 確定要刪除「${subjectName}」整個科目嗎？\n\n裡面的 ${notes.value.length} 篇筆記會一併永久刪除，無法復原！`)) return;
  const { error } = await supabase.from('custom_note_subjects').delete().eq('id', subjectMeta.value.id);
  if (error) return alert('刪除失敗：' + error.message);
  await router.replace(home);
}

async function onImported(subject) {
  showImport.value = false;
  if (subject === subjectName) await loadPage();
  else await router.push(`${home}/${encodeURIComponent(subject)}`);
}
</script>

<template>
  <div class="list-container" :style="{ '--theme': theme, '--theme-light': theme + '1A' }">
    <div class="header">
      <div class="nav-top">
        <NuxtLink :to="home" class="back-btn">← 回筆記專區</NuxtLink>
        <button v-if="subjectMeta" class="btn-settings" @click="toggleSettings">{{ showSettings ? '關閉設定' : '⚙️ 科目設定' }}</button>
      </div>
      <h1 :style="{ color: 'var(--theme)' }">{{ subjectMeta?.icon || '📚' }} {{ subjectName }}</h1>
      <p>不限講數，自由新增筆記</p>
    </div>

    <div v-if="isLoading" class="loading-state">資料載入中...</div>
    <div v-else-if="loadError" class="empty-state"><div class="icon">⚠️</div><h3>{{ loadError }}</h3></div>
    <template v-else>
      <div v-if="showSettings" class="settings-panel">
        <h3>⚙️ 修改科目外觀與屬性</h3>
        <div class="add-grid">
          <div><label for="subject-name">科目名稱</label><input id="subject-name" v-model="editForm.subject" class="add-input" /></div>
          <div><label for="subject-icon">Emoji 圖示</label><input id="subject-icon" v-model="editForm.icon" class="add-input" /></div>
          <div><label for="subject-color">主題代表色</label><input id="subject-color" v-model="editForm.theme_color" type="color" class="color-picker" /></div>
        </div>
        <div class="settings-actions">
          <button class="btn-delete-course" @click="deleteSubject">🗑️ 刪除整個科目</button>
          <button class="btn-save-course" :disabled="isSaving" @click="saveSettings">💾 儲存設定</button>
        </div>
      </div>

      <div v-else class="actions-bar">
        <NuxtLink :to="`${subjectPath}/edit`" class="btn-add-new" :style="{ background: 'var(--theme)' }">➕ 新增筆記</NuxtLink>
        <button class="btn-import" @click="showImport = true">📥 匯入筆記到此科目</button>
      </div>

      <div v-if="!notes.length" class="empty-state">
        <div class="icon">📝</div><h3>目前還沒有任何筆記</h3><p>點擊上方按鈕新增，或匯入現有的筆記檔案。</p>
      </div>
      <template v-else>
        <div class="list-tools">
          <span>共 {{ notes.length }} 篇</span>
          <label>排序：<select v-model="sortBy"><option value="created">建立時間</option><option value="lecture">講次</option></select></label>
        </div>
        <div class="notes-grid">
          <div v-for="(note, index) in sortedNotes" :key="note.id" class="note-card">
            <div class="card-header">
              <span class="lecture-badge" :style="{ background: 'var(--theme-light)', color: 'var(--theme)' }">第 {{ index + 1 }} 筆</span>
              <button class="btn-delete" :aria-label="`刪除 ${note.topic}`" @click="deleteNote(note)">🗑️</button>
            </div>
            <h2 class="note-title">{{ note.topic }}</h2>
            <p class="note-intro">{{ note.introduction || '無簡介' }}</p>
            <div class="card-actions">
              <NuxtLink :to="`${subjectPath}/${note.id}`" class="btn-read" :style="{ background: 'var(--theme)' }">📖 閱讀</NuxtLink>
              <NuxtLink :to="{ path: `${subjectPath}/edit`, query: { id: note.id } }" class="btn-edit">⚙️ 編輯</NuxtLink>
            </div>
          </div>
        </div>
      </template>
    </template>

    <AdminCustomNoteImportModal v-if="showImport" :target-subject="subjectName" @close="showImport = false" @imported="onImported" />
  </div>
</template>

<style scoped>
.list-container { max-width: 1200px; margin: 0 auto; padding: 40px 20px; font-family: sans-serif; color: #1e293b; }
.header { text-align: center; margin-bottom: 30px; }
.nav-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
.back-btn { padding: 6px 16px; background: white; border-radius: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); text-decoration: none; color: #64748b; font-weight: bold; transition: 0.2s;}
.back-btn:hover { background: #f1f5f9; color: #1e293b; }

/* 🌟 設定按鈕與面板 CSS */
.btn-settings { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; padding: 6px 16px; border-radius: 20px; font-weight: bold; cursor: pointer; transition: 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.05);}
.btn-settings:hover { background: #e2e8f0; color: #1e293b; }
.settings-panel { background: white; padding: 25px; border-radius: 16px; border: 2px dashed var(--theme); margin-bottom: 30px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); animation: fadeIn 0.3s ease;}
.settings-panel h3 { margin: 0 0 20px 0; color: #1e293b; }
.add-grid { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 15px; margin-bottom: 25px;}
.add-grid label { display: block; font-size: 13px; font-weight: bold; color: #475569; margin-bottom: 5px;}
.add-input { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; outline: none; font-size: 15px;}
.color-picker { width: 100%; height: 42px; border: none; border-radius: 8px; cursor: pointer; padding: 0;}
.settings-actions { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; padding-top: 20px;}
.btn-delete-course { background: #fee2e2; color: #dc2626; border: 1px solid #fca5a5; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; transition: 0.2s;}
.btn-delete-course:hover { background: #fecaca; }
.btn-save-course { background: var(--theme); color: white; border: none; padding: 10px 30px; border-radius: 8px; font-weight: bold; font-size: 15px; cursor: pointer; transition: 0.2s; box-shadow: 0 4px 10px rgba(0,0,0,0.1);}
.btn-save-course:hover { opacity: 0.9; transform: translateY(-2px);}

.header h1 { font-size: 32px; margin: 0 0 10px 0; }
.header p { color: #64748b; }
.actions-bar { display: flex; justify-content: center; margin-bottom: 40px; }
.btn-add-new { color: white; padding: 14px 28px; border-radius: 12px; font-size: 16px; font-weight: bold; text-decoration: none; box-shadow: 0 4px 10px rgba(0,0,0,0.1); transition: transform 0.2s; }
.btn-add-new:hover { transform: translateY(-3px); }
.notes-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; }
.note-card { background: white; border-radius: 16px; border: 1px solid #e2e8f0; padding: 20px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); display: flex; flex-direction: column; transition: 0.2s; }
.note-card:hover { border-color: var(--theme); box-shadow: 0 10px 15px -3px var(--theme-light); }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
.lecture-badge { padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: bold; }
.btn-delete { background: transparent; border: none; cursor: pointer; opacity: 0.5; transition: 0.2s; }
.btn-delete:hover { opacity: 1; transform: scale(1.1); }
.note-title { font-size: 18px; margin: 0 0 10px 0; color: #1e293b; line-height: 1.4; }
.note-intro { font-size: 14px; color: #64748b; line-height: 1.6; flex: 1; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.card-actions { display: flex; gap: 10px; margin-top: 20px; }
.btn-read, .btn-edit { flex: 1; text-align: center; padding: 10px; border-radius: 8px; font-weight: bold; text-decoration: none; font-size: 14px; }
.btn-read { color: white; }
.btn-edit { background: #f1f5f9; color: #475569; }
.loading-state, .empty-state { text-align: center; padding: 60px 20px; color: #94a3b8; }
.empty-state .icon { font-size: 48px; margin-bottom: 15px; }

@keyframes fadeIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 768px) { 
  .add-grid { grid-template-columns: 1fr; gap: 10px; } 
  .settings-actions { flex-direction: column; gap: 15px; }
  .btn-delete-course, .btn-save-course { width: 100%; text-align: center; }
}
.actions-bar { flex-wrap: wrap; gap: 12px; }
.btn-import { background: white; color: var(--theme); border: 2px solid var(--theme); padding: 12px 24px; border-radius: 12px; font-size: 16px; font-weight: bold; cursor: pointer; }
.btn-import:hover { background: var(--theme-light); }
.list-tools { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; color: #64748b; font-size: 14px; font-weight: bold; }
.list-tools select { padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 8px; background: white; }
.header h1, .note-title, .note-intro { overflow-wrap: anywhere; }
@media (max-width: 500px) { .btn-add-new, .btn-import { width: 100%; box-sizing: border-box; text-align: center; } }
</style>
