<script setup>
import { computed, onMounted, ref } from 'vue';
import { CUSTOM_NOTE_LINKS, displayNoteHtml, readPersonalNotes, safeNoteUrl } from '~/utils/customNoteImport';
import { readQuizQuestions } from '~/utils/customNoteQuiz';

definePageMeta({ middleware: ['auth', 'law-auth'] });

const route = useRoute();
const supabase = useSupabaseClient();
const subjectName = route.params.subject;
const subjectPath = `/admin/law-exam/custom-note/${encodeURIComponent(subjectName)}`;

const noteData = ref(null);
const subjectMeta = ref({ icon: '📚', theme_color: '#3b82f6' });
const isLoading = ref(true);
const loadError = ref('');
const activeTab = ref('summary');
const quizQuestions = computed(() => readQuizQuestions(noteData.value?.quiz_questions));
const tabs = computed(() => [
  { key: 'summary', label: '📝 摘要' },
  { key: 'transcript', label: '📜 逐字稿' },
  { key: 'personal', label: '✍️ 筆記' },
  { key: 'urls', label: '🔗 網址' },
  { key: 'quiz', label: `🎯 隨堂測驗 (${quizQuestions.value.length})` }
]);

onMounted(async () => {
  const [meta, note] = await Promise.all([
    supabase.from('custom_note_subjects').select('icon, theme_color').eq('subject', subjectName).maybeSingle(),
    supabase.from('custom_notes').select('*').eq('id', route.params.id).eq('subject', subjectName).maybeSingle()
  ]);
  if (meta.data) subjectMeta.value = meta.data;
  noteData.value = note.data;
  if (note.error) loadError.value = '載入失敗：' + note.error.message;
  else if (!note.data) loadError.value = '找不到這篇筆記，可能已被刪除。';
  isLoading.value = false;
});

const summaryHtml = computed(() => displayNoteHtml(noteData.value?.summary));
const transcriptHtml = computed(() => displayNoteHtml(noteData.value?.transcript));
const urlsHtml = computed(() => displayNoteHtml(noteData.value?.associated_urls));
const personalNotes = computed(() => readPersonalNotes(noteData.value?.personal_notes).map(displayNoteHtml).filter(Boolean));
const portals = computed(() => CUSTOM_NOTE_LINKS.map(link => ({ ...link, url: safeNoteUrl(noteData.value?.[link.key]) })));
const openPortal = url => { if (url) window.open(url, '_blank', 'noopener,noreferrer'); };
</script>

<template>
  <div class="reader-container" :style="{ '--theme': subjectMeta.theme_color, '--theme-light': subjectMeta.theme_color + '1A' }">
    <div v-if="isLoading" class="state-message">載入中...</div>
    <div v-else-if="!noteData" class="state-message">
      <p>{{ loadError }}</p>
      <NuxtLink :to="subjectPath" class="btn-back">← 回列表</NuxtLink>
    </div>
    <template v-else>
      <div class="reader-header">
        <div class="nav-bar">
          <NuxtLink :to="subjectPath" class="btn-back">← 回列表</NuxtLink>
          <NuxtLink :to="{ path: `${subjectPath}/edit`, query: { id: noteData.id } }" class="btn-edit">⚙️ 編輯</NuxtLink>
        </div>
        <div class="title-section">
          <span class="subject-label" :style="{ background: 'var(--theme)' }">{{ subjectMeta.icon }} {{ noteData.subject }}</span>
          <h1>{{ noteData.topic }}</h1>
        </div>
      </div>

      <div class="content-layout">
        <main class="text-area">
          <section v-if="noteData.introduction" class="intro-card" :style="{ borderLeftColor: 'var(--theme)', background: 'var(--theme-light)' }">
            <p>{{ noteData.introduction }}</p>
          </section>

          <div class="tabs-nav">
            <button v-for="tab in tabs" :key="tab.key" :class="{ active: activeTab === tab.key }" @click="activeTab = tab.key">{{ tab.label }}</button>
          </div>

          <div class="reading-window">
            <div v-show="activeTab === 'summary'" class="formatted-rich-text">
              <div v-if="summaryHtml" v-html="summaryHtml"></div><p v-else class="empty-hint">尚未新增</p>
            </div>
            <div v-show="activeTab === 'transcript'" class="formatted-rich-text transcript-font">
              <div v-if="transcriptHtml" v-html="transcriptHtml"></div><p v-else class="empty-hint">尚未新增</p>
            </div>
            <div v-show="activeTab === 'personal'" class="formatted-rich-text personal-font">
              <p v-if="!personalNotes.length" class="empty-hint">尚未新增筆記</p>
              <div v-else class="notes-stack">
                <div v-for="(note, index) in personalNotes" :key="index" class="note-display-card">
                  <div class="note-badge">筆記 {{ index + 1 }}</div><div class="note-content" v-html="note"></div>
                </div>
              </div>
            </div>
            <div v-show="activeTab === 'urls'" class="formatted-rich-text urls-font">
              <div v-if="urlsHtml" v-html="urlsHtml"></div><p v-else class="empty-hint">尚未新增</p>
            </div>
            <div v-show="activeTab === 'quiz'">
              <AdminCustomNoteQuiz v-if="quizQuestions.length" :questions="quizQuestions" />
              <p v-else class="empty-hint">尚未新增題目，可在編輯頁的「隨堂測驗編輯」建立。</p>
            </div>
          </div>
        </main>

        <aside class="portal-sidebar">
          <div class="portal-group">
            <h3>🤖 資源</h3>
            <div class="portal-list">
              <button v-for="portal in portals" :key="portal.key" class="portal-btn" :disabled="!portal.url" @click="openPortal(portal.url)">
                <span class="icon">{{ portal.icon }}</span><div class="label"><strong>{{ portal.label }}</strong></div>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.reader-container { max-width: 1400px; margin: 0 auto; padding: 20px; font-family: sans-serif; color: #1e293b; }
.nav-bar { display: flex; justify-content: space-between; margin-bottom: 20px; }
.btn-back, .btn-edit { text-decoration: none; font-weight: bold; font-size: 14px; padding: 8px 16px; border-radius: 8px; }
.btn-back { background: #f1f5f9; color: #475569; }
.btn-edit { background: var(--theme-light); color: var(--theme); border: 1px solid var(--theme); }
.subject-label { color: white; padding: 4px 12px; border-radius: 6px; font-size: 14px; font-weight: 900; }
.title-section h1 { margin: 10px 0 0 0; font-size: 32px; color: #0f172a; }
.content-layout { display: grid; grid-template-columns: 1fr 300px; gap: 30px; align-items: start; }
.intro-card { padding: 20px; border-radius: 12px; margin-bottom: 25px; border-left: 6px solid; }

.tabs-nav { display: flex; gap: 5px; flex-wrap: wrap;}
.tabs-nav button { padding: 12px 20px; border: none; background: #e2e8f0; color: #64748b; font-weight: 900; cursor: pointer; border-radius: 12px 12px 0 0; }
.tabs-nav button.active { background: white; color: var(--theme); border-top: 3px solid var(--theme); }

.reading-window { background: white; border: 1px solid #e2e8f0; border-radius: 0 12px 12px 12px; padding: 40px; min-height: 600px; }
.formatted-rich-text { line-height: 1.8; font-size: 17px; color: #334155; }
:deep(.formatted-rich-text table) { width: 100%; border-collapse: collapse; margin: 20px 0; border: 1px solid #cbd5e1; }
:deep(.formatted-rich-text th), :deep(.formatted-rich-text td) { border: 1px solid #cbd5e1; padding: 12px; }
.empty-hint { color: #94a3b8; font-style: italic; text-align: center; }

.notes-stack { display: flex; flex-direction: column; gap: 25px; }
.note-display-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 25px; position: relative;}
.note-badge { position: absolute; top: -12px; left: 20px; background: #334155; color: white; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: bold; box-shadow: 0 2px 4px rgba(0,0,0,0.1);}
.note-content { margin-top: 5px; }

:deep(.formatted-rich-text a) { color: #2563eb; word-break: break-all; }
:deep(.urls-font a) { display: block; background: #f1f5f9; padding: 10px 15px; border-radius: 8px; margin-bottom: 10px; text-decoration: none; font-weight: 500; border: 1px solid #cbd5e1; transition: 0.2s; }
:deep(.urls-font a:hover) { background: var(--theme-light); border-color: var(--theme); }

.portal-sidebar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 20px; padding: 20px; position: sticky; top: 20px; }
.portal-group h3 { margin: 0 0 15px 0; font-size: 18px; border-bottom: 2px solid var(--theme); padding-bottom: 8px;}
.portal-list { display: flex; flex-direction: column; gap: 8px; }
.portal-btn { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid #cbd5e1; background: white; border-radius: 10px; cursor: pointer; transition: 0.2s; }
.portal-btn .icon { font-size: 22px; }
.portal-btn:hover:not(:disabled) { border-color: var(--theme); box-shadow: 0 4px 6px rgba(0,0,0,0.05); }
.portal-btn:disabled { opacity: 0.4; cursor: not-allowed; }

@media (max-width: 1000px) { .content-layout { grid-template-columns: 1fr; } .portal-sidebar { position: static; } }
@media (max-width: 600px) { .reading-window { padding: 20px; } }
.state-message { text-align: center; padding: 80px 20px; color: #64748b; font-weight: bold; }
.intro-card p { margin: 0; line-height: 1.7; white-space: pre-line; }
.text-area { min-width: 0; }
.title-section h1 { margin-bottom: 24px; overflow-wrap: anywhere; }
.formatted-rich-text { overflow-wrap: anywhere; }
@media (max-width: 600px) {
  .title-section h1 { font-size: 24px; }
  .reading-window { padding: 16px; }
  .tabs-nav button { flex: 1; padding: 10px 6px; white-space: nowrap; }
  :deep(.formatted-rich-text table) { display: block; overflow-x: auto; }
  :deep(.formatted-rich-text th), :deep(.formatted-rich-text td) { min-width: 110px; padding: 8px; }
}
</style>
