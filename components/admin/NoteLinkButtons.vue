<script setup>
import { computed } from 'vue';
import { NOTE_LINKS, safeNoteUrl } from '~/utils/noteLinks';

const props = defineProps({ note: { type: Object, required: true } });
const links = computed(() => NOTE_LINKS.map(link => ({ ...link, url: safeNoteUrl(props.note[link.key]) })));
</script>

<template>
  <div class="portal-list">
    <template v-for="link in links" :key="link.key">
      <a v-if="link.url" class="portal-btn" :href="link.url" target="_blank" rel="noopener noreferrer"><span class="icon">{{ link.icon }}</span><strong>{{ link.label }}</strong></a>
      <button v-else class="portal-btn" disabled><span class="icon">{{ link.icon }}</span><strong>{{ link.label }}</strong></button>
    </template>
  </div>
</template>

<style scoped>
.portal-list { display: flex; flex-direction: column; gap: 8px; }
.portal-btn { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid #cbd5e1; background: white; border-radius: 10px; color: #1e293b; font-size: 14px; text-align: left; text-decoration: none; transition: 0.2s; }
.portal-btn .icon { font-size: 22px; }
a.portal-btn:hover { border-color: var(--theme); box-shadow: 0 4px 6px rgba(0,0,0,0.05); }
.portal-btn:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
