<script setup>
import { computed } from 'vue';
import { readLawNotes } from '~/utils/lawNotes';

const props = defineProps({ notes: String, legacyRich: Boolean });
const entries = computed(() => readLawNotes(props.notes, props.legacyRich));
</script>

<template>
  <div class="law-note-preview">
    <div v-for="(html, index) in entries" :key="index" class="law-note-content" v-html="html"></div>
  </div>
</template>

<style scoped>
.law-note-preview { min-width: 0; overflow: auto; }
.law-note-preview > div + div { border-top: 1px dashed #cbd5e1; margin-top: 12px; padding-top: 12px; }
</style>
