<script setup>
import { nextTick, ref, useId, watch } from 'vue';
import { plainLawNoteHtml, readLawNotes, sanitizeLawNote, writeLawNotes } from '~/utils/lawNotes';

const props = defineProps({ legacyRich: Boolean });
const notes = defineModel({ type: String });
const editorId = useId();
const entries = ref([]);
let nextId = 0;

const makeEntry = (html = '') => ({ id: nextId++, initialHtml: html, html });
const serialize = () => writeLawNotes(entries.value.map(entry => entry.html));

watch(notes, value => {
  if (entries.value.length && value === serialize()) return;
  const stored = readLawNotes(value, props.legacyRich);
  entries.value = (stored.length ? stored : ['']).map(makeEntry);
}, { immediate: true });

const inputId = entry => `${editorId}-note-${entry.id}`;
const focusNote = entry => document.getElementById(inputId(entry))?.focus();
const syncNotes = () => { notes.value = serialize(); };

function updateEntry(entry, editor) {
  entry.html = sanitizeLawNote(editor.innerHTML);
  syncNotes();
}

function pasteNote(event, entry) {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const editor = event.currentTarget;
  const rich = clipboard.getData('text/html');
  const plain = clipboard.getData('text/plain');
  const html = rich ? sanitizeLawNote(rich) || plainLawNoteHtml(plain) : plainLawNoteHtml(plain);
  if (!html) return;

  // Native insertion preserves the browser's undo history.
  if (!document.execCommand('insertHTML', false, html)) {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    range.deleteContents();
    range.insertNode(fragment);
    if (last) range.setStartAfter(last);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  updateEntry(entry, editor);
}

async function addNote() {
  const entry = makeEntry();
  entries.value.push(entry);
  await nextTick();
  focusNote(entry);
}

function removeNote(index) {
  entries.value.splice(index, 1);
  if (!entries.value.length) entries.value.push(makeEntry());
  syncNotes();
}
</script>

<template>
  <div class="law-notes-editor">
    <div v-for="(entry, index) in entries" :key="entry.id" class="law-note">
      <div class="law-note-heading">
        <span :id="`${inputId(entry)}-label`" @click="focusNote(entry)">筆記 {{ index + 1 }}</span>
        <button
          v-if="entries.length > 1 || entry.text"
          type="button"
          class="remove-note"
          :aria-label="`移除筆記 ${index + 1}`"
          @click="removeNote(index)"
        >移除</button>
      </div>
      <div
        :id="inputId(entry)"
        :aria-labelledby="`${inputId(entry)}-label`"
        aria-multiline="true"
        contenteditable="true"
        role="textbox"
        class="law-note-input law-note-content"
        data-placeholder="輸入筆記或貼上保留格式的內容…"
        @input="updateEntry(entry, $event.currentTarget)"
        @paste.prevent="pasteNote($event, entry)"
        @drop.prevent
        v-html="entry.initialHtml"
      ></div>
    </div>
    <button type="button" class="add-note" @click="addNote">＋ 新增筆記</button>
  </div>
</template>

<style scoped>
.law-notes-editor { display: grid; gap: 14px; margin-bottom: 20px; }
.law-note { min-width: 0; }
.law-note-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; min-height: 32px; }
.law-note-heading span { color: #334155; font-size: 14px; font-weight: 700; }
.law-note-input { display: block; box-sizing: border-box; width: 100%; min-height: 9rem; overflow: auto; padding: 12px 14px; border: 1px solid #d9e1eb; border-radius: 10px; background: #fffbeb; color: #1e293b; font: inherit; font-size: 15px; line-height: 1.6; resize: vertical; }
.law-note-input:empty::before { content: attr(data-placeholder); color: #64748b; pointer-events: none; }
.add-note, .remove-note { border-radius: 7px; padding: 6px 12px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.add-note { justify-self: start; color: #3730a3; background: #eef2ff; border: 1px solid #c7d2fe; }
.remove-note { color: #9f1239; background: #fff1f2; border: 1px solid #fecdd3; }
</style>

<style>
.law-note-content { white-space: pre-wrap; overflow-wrap: anywhere; }
.law-note-content :is(ol, ul) { padding-inline-start: 2em; }
.law-note-content table { border-collapse: collapse; max-width: 100%; }
.law-note-content :is(th, td) { border: 1px solid #cbd5e1; padding: 0.3em 0.55em; }
.law-note-content a { text-decoration: underline; }
</style>
