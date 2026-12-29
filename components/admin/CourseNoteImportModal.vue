<script setup>
import NoteImportModal from '~/components/admin/NoteImportModal.vue';
import { courseNoteStore } from '~/utils/courseNoteImport';

defineProps({ targetSubject: { type: String, default: '' } });
defineEmits(['close', 'imported']);
const store = courseNoteStore(useSupabaseClient());
</script>

<template>
  <NoteImportModal :store="store" :target-subject="targetSubject" @close="$emit('close')" @imported="$emit('imported', $event)" />
</template>
