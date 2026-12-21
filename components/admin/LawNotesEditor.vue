<script setup>
import { nextTick, ref, useId, watch } from 'vue';
import { readLawNotes, writeLawNotes } from '~/utils/lawNotes';

const notes = defineModel({ type: String });
const editorId = useId();
const entries = ref([]);
let nextId = 0;

const makeEntry = (text = '') => ({ id: nextId++, text });
const serialize = () => writeLawNotes(entries.value.map(entry => entry.text));

watch(notes, value => {
  if (entries.value.length && value === serialize()) return;
  const stored = readLawNotes(value);
  entries.value = (stored.length ? stored : ['']).map(makeEntry);
}, { immediate: true });

const inputId = entry => `${editorId}-note-${entry.id}`;
const syncNotes = () => { notes.value = serialize(); };

async function addNote() {
  const entry = makeEntry();
  entries.value.push(entry);
  await nextTick();
  document.getElementById(inputId(entry))?.focus();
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
        <label :for="inputId(entry)">筆記 {{ index + 1 }}</label>
        <button
          v-if="entries.length > 1 || entry.text"
          type="button"
          class="remove-note"
          :aria-label="`移除筆記 ${index + 1}`"
          @click="removeNote(index)"
        >移除</button>
      </div>
      <textarea
        :id="inputId(entry)"
        v-model="entry.text"
        rows="7"
        placeholder="輸入筆記或實務見解…"
        @input="syncNotes"
      ></textarea>
    </div>
    <button type="button" class="add-note" @click="addNote">＋ 新增筆記</button>
  </div>
</template>

<style scoped>
.law-notes-editor { display: grid; gap: 14px; margin-bottom: 20px; }
.law-note { min-width: 0; }
.law-note-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; min-height: 32px; }
.law-note-heading label { color: #334155; font-size: 14px; font-weight: 700; }
.law-note textarea { display: block; box-sizing: border-box; width: 100%; padding: 12px 14px; border: 1px solid #d9e1eb; border-radius: 10px; background: #fffbeb; color: #1e293b; font: inherit; font-size: 15px; line-height: 1.6; resize: vertical; }
.add-note, .remove-note { border-radius: 7px; padding: 6px 12px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.add-note { justify-self: start; color: #3730a3; background: #eef2ff; border: 1px solid #c7d2fe; }
.remove-note { color: #9f1239; background: #fff1f2; border: 1px solid #fecdd3; }
</style>
