<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { customNoteRows, decodeNoteFile, findDuplicateTopics, parseCustomNotes } from '~/utils/customNoteImport';

const props = defineProps({ targetSubject: { type: String, default: '' } });
const emit = defineEmits(['close', 'imported']);
const supabase = useSupabaseClient();

const NEW_SUBJECT = '\u0000new';
const subjects = ref([]);
const target = ref('');
const newSubject = ref('');
const filename = ref('');
const notes = ref([]);
const selected = ref([]);
const duplicates = ref([]);
const warnings = ref([]);
const errorMessage = ref('');
const isChecking = ref(false);
const isImporting = ref(false);
const isReady = ref(false);

const targetName = computed(() => (target.value === NEW_SUBJECT ? newSubject.value.trim() : target.value));
const isNewTarget = computed(() => !subjects.value.includes(targetName.value));
const selectedCount = computed(() => selected.value.filter(Boolean).length);
const canImport = computed(() => isReady.value && targetName.value && selectedCount.value && !isImporting.value);
const allSelected = computed({
  get: () => selected.value.length > 0 && selected.value.every(Boolean),
  set: value => { selected.value = notes.value.map(() => value); }
});

async function loadSubjects() {
  const { data, error } = await supabase.from('custom_note_subjects').select('subject').order('sort_order').order('created_at');
  if (error) { errorMessage.value = '無法讀取科目：' + error.message; return; }
  subjects.value = data.map(item => item.subject);
}

const closeOnEscape = event => { if (event.key === 'Escape') close(); };
const close = () => { if (!isImporting.value) emit('close'); };
onMounted(() => { window.addEventListener('keydown', closeOnEscape); loadSubjects(); });
onUnmounted(() => window.removeEventListener('keydown', closeOnEscape));

async function readFile(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  notes.value = [];
  warnings.value = [];
  errorMessage.value = '';
  filename.value = file.name;
  try {
    const parsed = parseCustomNotes(file.name, decodeNoteFile(await file.arrayBuffer()));
    await loadSubjects();
    const fileSubjects = [...new Set(parsed.notes.map(note => note.subject).filter(Boolean))];
    if (fileSubjects.length > 1) parsed.warnings.push(`檔案包含多個科目（${fileSubjects.join('、')}），勾選的筆記都會寫入你選擇的目標科目。`);
    const preferred = props.targetSubject || fileSubjects[0] || '';
    target.value = subjects.value.includes(preferred) ? preferred : NEW_SUBJECT;
    newSubject.value = target.value === NEW_SUBJECT ? preferred : '';
    notes.value = parsed.notes;
    warnings.value = parsed.warnings;
    await checkDuplicates();
  } catch (error) {
    errorMessage.value = error.message;
  }
}

// 目標科目改變時重新比對，並把可能重複與非講次的項目預設為不勾選。
let checkId = 0;
async function checkDuplicates() {
  const id = ++checkId;
  isReady.value = false;
  if (!notes.value.length) return;
  let topics = [];
  if (!isNewTarget.value) {
    isChecking.value = true;
    const { data, error } = await supabase.from('custom_notes').select('topic').eq('subject', targetName.value);
    if (id !== checkId) return;
    isChecking.value = false;
    if (error) { errorMessage.value = '無法比對現有筆記：' + error.message; return; }
    topics = data.map(note => note.topic);
  }
  isChecking.value = false;
  errorMessage.value = '';
  duplicates.value = findDuplicateTopics(notes.value, topics);
  selected.value = notes.value.map((note, index) => !note.optional && !duplicates.value[index]);
  isReady.value = true;
}
watch(() => (isNewTarget.value ? '' : targetName.value), checkDuplicates);

async function importNotes() {
  if (!canImport.value) return;
  const subject = targetName.value;
  isImporting.value = true;
  errorMessage.value = '';
  try {
    if (isNewTarget.value) {
      const { data: last } = await supabase.from('custom_note_subjects').select('sort_order').order('sort_order', { ascending: false }).limit(1).maybeSingle();
      const { error } = await supabase.from('custom_note_subjects').insert({ subject, sort_order: (last?.sort_order ?? -1) + 1 });
      if (error?.code === '23505') {
        await loadSubjects();
        target.value = subject;
        throw new Error(`「${subject}」剛剛已經建立，請核對預覽後再匯入一次。`);
      }
      if (error) throw new Error('建立科目失敗：' + error.message);
      subjects.value.push(subject);
      target.value = subject;
    }
    const rows = customNoteRows(notes.value.filter((_, index) => selected.value[index]), subject);
    // 一次寫入：失敗時整批都不會留下。
    const { error } = await supabase.from('custom_notes').insert(rows);
    if (error) throw new Error('匯入失敗，沒有寫入任何筆記：' + error.message);
    alert(`✅ 已匯入 ${rows.length} 篇筆記到「${subject}」。`);
    emit('imported', subject);
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    isImporting.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="close">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div class="modal-header">
        <h2 id="import-title">📥 匯入我的筆記</h2>
        <button class="btn-close" aria-label="關閉" :disabled="isImporting" @click="close">✕</button>
      </div>

      <div class="modal-body">
        <label class="file-picker">
          <input type="file" accept=".json,.csv,.md,.markdown" :disabled="isImporting" @change="readFile" />
          <strong>{{ filename || '選擇檔案' }}</strong>
          <span>支援 JSON（course_notes）、CSV 與 Markdown（以「## 」分講）</span>
        </label>

        <p v-if="errorMessage" class="message error" role="alert">{{ errorMessage }}</p>
        <ul v-if="warnings.length" class="message warning"><li v-for="warning in warnings" :key="warning">{{ warning }}</li></ul>

        <template v-if="notes.length">
          <div class="target-row">
            <div>
              <label for="import-target">目標科目</label>
              <select id="import-target" v-model="target" :disabled="isImporting">
                <option v-for="subject in subjects" :key="subject" :value="subject">{{ subject }}</option>
                <option :value="NEW_SUBJECT">➕ 建立新科目</option>
              </select>
            </div>
            <div v-if="target === NEW_SUBJECT">
              <label for="import-new-subject">新科目名稱</label>
              <input id="import-new-subject" v-model="newSubject" :disabled="isImporting" placeholder="例如：憲法" />
            </div>
          </div>

          <div class="preview-head">
            <label><input v-model="allSelected" type="checkbox" :disabled="!isReady || isImporting" /> 全選</label>
            <span>{{ isChecking ? '比對現有筆記中...' : `解析出 ${notes.length} 筆，已選 ${selectedCount} 筆` }}</span>
          </div>
          <ol class="preview-list">
            <li v-for="(note, index) in notes" :key="index">
              <label>
                <input v-model="selected[index]" type="checkbox" :disabled="!isReady || isImporting" />
                <span class="preview-text">
                  <strong>{{ index + 1 }}. {{ note.topic }}</strong>
                  <small v-if="note.introduction">{{ note.introduction }}</small>
                  <span class="badges">
                    <em v-if="duplicates[index]" class="badge duplicate">可能重複</em>
                    <em v-if="note.optional" class="badge">非講次</em>
                    <em v-if="note.subject && note.subject !== targetName" class="badge">原科目：{{ note.subject }}</em>
                  </span>
                </span>
              </label>
            </li>
          </ol>
        </template>
      </div>

      <div class="modal-footer">
        <button class="btn-cancel" :disabled="isImporting" @click="close">取消</button>
        <button class="btn-confirm" :disabled="!canImport" @click="importNotes">
          {{ isImporting ? '匯入中...' : `確認匯入 ${selectedCount} 筆` }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop { position: fixed; inset: 0; z-index: 100000; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(15, 23, 42, 0.55); text-align: left; }
.modal { display: flex; flex-direction: column; width: 100%; max-width: 720px; max-height: 90vh; background: white; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.25); color: #1e293b; font-family: sans-serif; }
.modal-header, .modal-footer { display: flex; align-items: center; padding: 16px 20px; }
.modal-header { justify-content: space-between; border-bottom: 1px solid #e2e8f0; }
.modal-header h2 { margin: 0; font-size: 20px; }
.modal-footer { justify-content: flex-end; gap: 10px; border-top: 1px solid #e2e8f0; }
.modal-body { padding: 20px; overflow-y: auto; }
.btn-close { background: none; border: none; font-size: 18px; color: #64748b; cursor: pointer; padding: 6px 10px; }
.file-picker { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 22px; border: 2px dashed #94a3b8; border-radius: 12px; background: #f8fafc; cursor: pointer; text-align: center; overflow-wrap: anywhere; }
.file-picker:hover, .file-picker:focus-within { border-color: #3b82f6; }
.file-picker input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.file-picker span { color: #64748b; font-size: 13px; }
.message { margin: 15px 0 0; padding: 12px 15px; border-radius: 10px; font-size: 14px; line-height: 1.6; }
.error { background: #fee2e2; color: #b91c1c; }
.warning { background: #fef9c3; color: #854d0e; padding-left: 32px; }
.target-row { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 20px; }
.target-row label { display: block; margin-bottom: 5px; font-size: 13px; font-weight: bold; color: #475569; }
.target-row select, .target-row input { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; font-size: 15px; background: white; }
.preview-head { display: flex; justify-content: space-between; gap: 10px; margin: 20px 0 8px; font-size: 14px; font-weight: bold; color: #475569; }
.preview-list { list-style: none; margin: 0; padding: 0; border: 1px solid #e2e8f0; border-radius: 10px; }
.preview-list li + li { border-top: 1px solid #e2e8f0; }
.preview-list label { display: flex; gap: 12px; padding: 12px; cursor: pointer; }
.preview-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; overflow-wrap: anywhere; font-size: 15px; line-height: 1.5; }
.preview-text small { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: #64748b; }
.badges { display: flex; flex-wrap: wrap; gap: 6px; }
.badge { padding: 2px 8px; border-radius: 6px; background: #e2e8f0; color: #475569; font-size: 12px; font-style: normal; font-weight: bold; }
.duplicate { background: #ffedd5; color: #c2410c; }
.btn-cancel, .btn-confirm { padding: 10px 20px; border-radius: 8px; font-weight: bold; font-size: 15px; cursor: pointer; }
.btn-cancel { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
.btn-confirm { background: #2563eb; color: white; border: none; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 600px) {
  .modal-backdrop { padding: 10px; }
  .target-row { grid-template-columns: 1fr; }
  .modal-footer button { flex: 1; }
}
</style>
