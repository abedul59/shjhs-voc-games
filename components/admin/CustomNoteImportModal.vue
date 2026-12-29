<script setup>
import NoteImportModal from '~/components/admin/NoteImportModal.vue';
import { customNoteStore } from '~/utils/customNoteStore';

defineProps({ targetSubject: { type: String, default: '' } });
defineEmits(['close', 'imported']);
const store = customNoteStore(useSupabaseClient());
</script>

<template>
  <NoteImportModal :store="store" :target-subject="targetSubject" @close="$emit('close')" @imported="$emit('imported', $event)" />
</template>
