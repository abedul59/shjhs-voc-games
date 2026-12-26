<script setup>
import { nextTick, onMounted, ref } from 'vue';
import { CUSTOM_NOTE_LINKS, linkifyText, readPersonalNotes } from '~/utils/customNoteImport';
import { QUIZ_LETTERS, readQuizQuestions } from '~/utils/customNoteQuiz';
import { pastedLawNoteHtml, sanitizeLawNote } from '~/utils/lawNotes';

definePageMeta({ middleware: ['auth', 'law-auth'] });

const route = useRoute();
const router = useRouter();
const supabase = useSupabaseClient();
const subjectName = route.params.subject;
const subjectPath = `/admin/law-exam/custom-note/${encodeURIComponent(subjectName)}`;

const subjectMeta = ref({ icon: '📚', theme_color: '#3b82f6' });
const isLoading = ref(true);
const isSaving = ref(false);
const loadError = ref('');
const activeTab = ref('basic');
const summaryRef = ref(null);
const transcriptRef = ref(null);
const urlsRef = ref(null);
const personalRefs = ref([]);
const noteId = ref(route.query.id || null);
const form = ref({
  topic: '', introduction: '', summary: '', transcript: '', associated_urls: '',
  ...Object.fromEntries(CUSTOM_NOTE_LINKS.map(link => [link.key, '']))
});
let nextBlockId = 0;
const makeBlock = (html = '') => ({ id: nextBlockId++, html });
const personalBlocks = ref([makeBlock()]);
const quizItems = ref([]);

onMounted(async () => {
  const [meta, note] = await Promise.all([
    supabase.from('custom_note_subjects').select('icon, theme_color').eq('subject', subjectName).maybeSingle(),
    noteId.value
      ? supabase.from('custom_notes').select('*').eq('id', noteId.value).eq('subject', subjectName).maybeSingle()
      : { data: null, error: null }
  ]);
  const error = meta.error || note.error;
  if (error) loadError.value = '載入失敗：' + error.message;
  else if (!meta.data) loadError.value = `找不到科目「${subjectName}」。`;
  else if (noteId.value && !note.data) loadError.value = '找不到這篇筆記，可能已被刪除。';
  if (meta.data) subjectMeta.value = meta.data;
  if (note.data) {
    for (const key of Object.keys(form.value)) form.value[key] = note.data[key] || '';
    const stored = readPersonalNotes(note.data.personal_notes);
    personalBlocks.value = (stored.length ? stored : ['']).map(makeBlock);
    quizItems.value = readQuizQuestions(note.data.quiz_questions).map((question, id) => ({ id, question }));
  }
  isLoading.value = false;
  await nextTick();
  if (!loadError.value) fillEditors();
});

const setEditor = (editor, html) => { if (editor) editor.innerHTML = sanitizeLawNote(html || ''); };
const personalEditor = block => personalRefs.value.find(editor => editor.dataset.block === String(block.id));

function fillEditors() {
  setEditor(summaryRef.value, form.value.summary);
  setEditor(transcriptRef.value, form.value.transcript);
  setEditor(urlsRef.value, form.value.associated_urls);
  personalBlocks.value.forEach(block => setEditor(personalEditor(block), block.html));
}

// 過濾內容並把文字中的網址轉成連結；已經是連結或程式碼的部分不重複處理。
function editorHtml(editor, numbered = false) {
  const box = document.createElement('div');
  box.innerHTML = sanitizeLawNote(editor.innerHTML);
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const text of texts) {
    if (!/https?:\/\//.test(text.nodeValue) || text.parentElement.closest('a, pre, code')) continue;
    const template = document.createElement('template');
    template.innerHTML = linkifyText(text.nodeValue);
    text.replaceWith(template.content);
  }
  if (numbered) {
    [...box.querySelectorAll('a')].filter(link => link.textContent.trim()).forEach((link, index) => {
      const first = document.createTreeWalker(link, NodeFilter.SHOW_TEXT).nextNode();
      first.nodeValue = `${index + 1}. ${first.nodeValue.replace(/^\s*(?:\d+\.\s+|\[\d+\]\s*)/, '')}`;
    });
  }
  const html = sanitizeLawNote(box.innerHTML);
  return box.textContent.trim() || /<(?:table|hr)\b/.test(html) ? html : '';
}

function readEditors() {
  form.value.summary = editorHtml(summaryRef.value);
  form.value.transcript = editorHtml(transcriptRef.value);
  form.value.associated_urls = editorHtml(urlsRef.value, true);
  personalBlocks.value.forEach(block => { block.html = editorHtml(personalEditor(block)); });
}

function pasteRichText(event) {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const html = pastedLawNoteHtml(clipboard.getData('text/html'), clipboard.getData('text/plain'));
  if (!html) return;
  event.preventDefault();
  // 使用瀏覽器原生插入，保留 Ctrl+Z 復原。
  document.execCommand('insertHTML', false, html);
}

function switchTab(tab) {
  readEditors();
  fillEditors();
  activeTab.value = tab;
}

async function addPersonalNote() {
  const block = makeBlock();
  personalBlocks.value.push(block);
  await nextTick();
  personalEditor(block)?.focus();
}

function removePersonalNote(block) {
  if (!confirm('確定要刪除這個筆記區塊嗎？')) return;
  personalBlocks.value = personalBlocks.value.filter(item => item.id !== block.id);
  if (!personalBlocks.value.length) personalBlocks.value.push(makeBlock());
}

// 完全空白的題目直接略過；其餘題目必須能作答與批改。
function collectQuiz() {
  const questions = [];
  for (const [index, { question }] of quizItems.value.entries()) {
    const values = Object.fromEntries(Object.entries(question).map(([key, value]) => [key, value.trim()]));
    if (!Object.values(values).some(Boolean)) continue;
    const missing = !values.question_text ? '題幹'
      : QUIZ_LETTERS.filter(letter => values[`opt_${letter}`]).length < 2 ? '至少兩個選項'
        : !values.answer ? '正確答案'
          : !values[`opt_${values.answer.toLowerCase()}`] ? '正確答案的選項內容' : '';
    if (missing) return { error: `隨堂測驗第 ${index + 1} 題缺少${missing}。` };
    questions.push(values);
  }
  return { questions };
}

async function handleSave() {
  if (isSaving.value) return;
  readEditors();
  fillEditors();
  const topic = form.value.topic.trim();
  if (!topic) {
    activeTab.value = 'basic';
    return alert('請填寫講次/主題！');
  }
  const quiz = collectQuiz();
  if (quiz.error) {
    activeTab.value = 'quiz';
    return alert(quiz.error);
  }
  isSaving.value = true;
  const payload = {
    ...form.value, topic, quiz_questions: quiz.questions,
    personal_notes: JSON.stringify(personalBlocks.value.map(block => block.html).filter(Boolean))
  };
  const table = supabase.from('custom_notes');
  const { data, error } = await (noteId.value
    ? table.update(payload).eq('id', noteId.value)
    : table.insert({ ...payload, subject: subjectName })).select('id').maybeSingle();
  isSaving.value = false;
  if (error) return alert('儲存失敗：' + error.message);
  if (!data) return alert('儲存失敗：這篇筆記已被刪除。');
  if (!noteId.value) {
    noteId.value = data.id;
    // 補上編號，重新整理後仍會開啟同一篇筆記。
    await router.replace({ path: `${subjectPath}/edit`, query: { id: data.id } });
  }
  alert('✅ 儲存成功！');
}
</script>

<template>
  <div class="edit-container" :style="{ '--theme': subjectMeta.theme_color, '--theme-light': subjectMeta.theme_color + '1A' }">
    <div class="header">
      <NuxtLink :to="noteId ? `${subjectPath}/${noteId}` : subjectPath" class="back-btn">← 返回</NuxtLink>
      <div class="title-wrap">
        <h1>筆記編輯器</h1>
        <span class="subject-tag" :style="{ background: 'var(--theme)' }">{{ subjectMeta.icon }} {{ subjectName }}</span>
      </div>
    </div>

    <div v-if="isLoading" class="loading-state">載入中，請稍候...</div>
    <div v-else-if="loadError" class="loading-state">{{ loadError }}</div>
    <template v-else>
      <div class="tabs-nav">
        <button :class="{ active: activeTab === 'basic' }" @click="switchTab('basic')">⚙️ 基礎與連結</button>
        <button :class="{ active: activeTab === 'ai' }" @click="switchTab('ai')">🤖 AI 匯出內容</button>
        <button :class="{ active: activeTab === 'study' }" @click="switchTab('study')">✍️ 個人筆記區</button>
        <button :class="{ active: activeTab === 'quiz' }" @click="switchTab('quiz')">🎯 隨堂測驗編輯</button>
      </div>

      <section v-show="activeTab === 'basic'" class="tab-content">
        <div class="form-section">
          <h3>講次基本資訊</h3>
          <div class="form-group"><label for="note-topic">主題名稱 (必填)</label><input id="note-topic" v-model="form.topic" type="text" class="input-field" placeholder="請輸入主題名稱" /></div>
          <div class="form-group"><label for="note-introduction">簡介</label><textarea id="note-introduction" v-model="form.introduction" rows="3" class="input-field"></textarea></div>
        </div>
        <div class="form-section link-grid-section">
          <h3>🤖 資源連結</h3>
          <div class="link-grid">
            <div v-for="link in CUSTOM_NOTE_LINKS" :key="link.key" class="form-group">
              <label :for="link.key">{{ link.icon }} {{ link.label }}</label>
              <input :id="link.key" v-model.trim="form[link.key]" type="url" class="input-field" placeholder="https://" />
            </div>
          </div>
        </div>
      </section>

      <section v-show="activeTab === 'ai'" class="tab-content">
        <div class="form-section">
          <h3>AI 生成文本</h3>
          <div class="form-group"><label>📝 重點摘要</label><div ref="summaryRef" contenteditable="true" aria-label="重點摘要" class="rich-textarea input-field" @paste="pasteRichText"></div></div>
          <div class="form-group"><label>📜 完整逐字稿</label><div ref="transcriptRef" contenteditable="true" aria-label="完整逐字稿" class="rich-textarea input-field transcript-bg" @paste="pasteRichText"></div></div>
        </div>
      </section>

      <section v-show="activeTab === 'study'" class="tab-content">
        <div class="form-section">
          <h3>專屬學習筆記</h3>
          <div v-for="(block, index) in personalBlocks" :key="block.id" class="personal-note-wrapper">
            <div class="note-header">
              <span class="note-badge">區塊 {{ index + 1 }}</span>
              <button class="btn-remove-note" :aria-label="`刪除區塊 ${index + 1}`" @click="removePersonalNote(block)">🗑️</button>
            </div>
            <div ref="personalRefs" :data-block="block.id" contenteditable="true" :aria-label="`個人筆記區塊 ${index + 1}`" class="rich-textarea input-field personal-bg" placeholder="在此整理筆記..." @paste="pasteRichText"></div>
          </div>
          <button class="btn-add-note" @click="addPersonalNote">➕ 新增筆記區塊</button>
          <hr class="divider">
          <div class="form-group">
            <label>🔗 關聯網址 (自動編號)</label>
            <div ref="urlsRef" contenteditable="true" aria-label="關聯網址" class="rich-textarea input-field urls-font" placeholder="貼上網址..." @paste="pasteRichText"></div>
          </div>
        </div>
      </section>

      <section v-show="activeTab === 'quiz'" class="tab-content">
        <AdminCustomNoteQuizEditor v-model="quizItems" />
      </section>

      <div class="tab-actions"><button class="save-btn" :disabled="isSaving" @click="handleSave">{{ isSaving ? '儲存中...' : '💾 儲存' }}</button></div>
    </template>
  </div>
</template>

<style scoped>
.edit-container { max-width: 1000px; margin: 0 auto; padding: 20px; font-family: sans-serif; color: #334155; }
.header { margin-bottom: 20px; }
.back-btn { padding: 6px 14px; border-radius: 20px; border: 1px solid #ddd; background: white; cursor: pointer; font-weight: bold; box-shadow: 0 2px 4px rgba(0,0,0,0.05);}
.title-wrap { display: flex; align-items: center; gap: 15px; margin-top: 10px;}
.header h1 { margin: 0; font-size: 24px; color: #1e293b; }
.subject-tag { color: white; padding: 4px 10px; border-radius: 6px; font-size: 13px; font-weight: bold; }

.tabs-nav { display: flex; gap: 5px; margin-bottom: 20px; border-bottom: 2px solid #e2e8f0; flex-wrap: wrap;}
.tabs-nav button { padding: 12px 24px; border: none; background: #f1f5f9; color: #64748b; font-weight: bold; cursor: pointer; border-radius: 10px 10px 0 0; transition: 0.2s; }
.tabs-nav button.active { background: var(--theme); color: white; }

.form-section { background: white; padding: 25px; border-radius: 15px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); margin-bottom: 20px; }
.form-section h3 { margin: 0 0 20px 0; font-size: 18px; color: #1e293b; border-left: 5px solid var(--theme); padding-left: 12px; }

.link-grid-section { background: #f8fafc; }
.link-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; }
.form-group { margin-bottom: 18px; }
.form-group label { display: block; font-weight: bold; margin-bottom: 8px; font-size: 14px; color: #475569; }
.input-field { width: 100%; padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 15px; box-sizing: border-box; background: #fff; line-height: 1.6;}
.rich-textarea { min-height: 250px; overflow-y: auto; }
.rich-textarea:empty:before { content: attr(placeholder); color: #94a3b8; pointer-events: none; }
.transcript-bg { background: #fafaf9; }

.personal-note-wrapper { margin-bottom: 20px; background: #f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #e2e8f0;}
.note-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.note-badge { background: #1e293b; color: white; padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: bold; }
.btn-remove-note { background: #fee2e2; color: #ef4444; border: 1px solid #fca5a5; padding: 4px 10px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: bold;}
.btn-remove-note:hover { background: #fecaca; }

/* 🌟 動態套用背景顏色 */
.personal-bg { background: var(--theme-light); border-color: var(--theme); min-height: 200px;}
.btn-add-note { display: block; width: 100%; padding: 12px; background: var(--theme-light); color: var(--theme); border: 2px dashed var(--theme); border-radius: 10px; font-weight: bold; font-size: 15px; cursor: pointer; transition: 0.2s;}
.btn-add-note:hover { opacity: 0.8; }

.divider { border: none; border-top: 1px dashed #cbd5e1; margin: 30px 0; }
:deep(table) { width: 100%; border-collapse: collapse; margin: 10px 0; }
:deep(td), :deep(th) { border: 1px solid #cbd5e1; padding: 8px; }
:deep(a) { color: #2563eb; text-decoration: underline; font-weight: 500; cursor: pointer; }
:deep(.urls-font a) { display: block; padding: 5px; margin: 5px 0; background: #f1f5f9; border-radius: 5px; border: 1px solid #cbd5e1; }

.tab-actions { display: flex; justify-content: flex-end; padding-bottom: 40px; }
.save-btn { background: var(--theme); color: white; border: none; padding: 15px 40px; border-radius: 12px; font-size: 16px; font-weight: bold; cursor: pointer; box-shadow: 0 4px 10px rgba(0,0,0,0.1); }
.loading-state { text-align: center; padding: 100px; font-weight: bold; color: #94a3b8; font-size: 18px;}

@media (max-width: 768px) { .link-grid { grid-template-columns: 1fr; } .tabs-nav button { flex: 1; text-align: center; padding: 10px;} .tab-actions { justify-content: stretch; } .save-btn { width: 100%; } }
.back-btn { display: inline-block; color: #475569; text-decoration: none; }
.save-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.title-wrap { flex-wrap: wrap; }
.rich-textarea { overflow-x: auto; overflow-wrap: anywhere; }
@media (max-width: 768px) { .form-section { padding: 16px; } }
</style>
