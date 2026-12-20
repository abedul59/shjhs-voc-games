<script setup>
import { computed } from 'vue';

definePageMeta({ middleware: 'auth' });
const route = useRoute();
const part = computed(() => route.query.part === 'listening' ? 'listening' : 'reading');
</script>

<template>
  <nav class="subject-nav" aria-label="歸仁國中考卷類別">
    <NuxtLink :to="{ query: { part: 'reading' } }" :aria-current="part === 'reading' ? 'page' : undefined">閱讀書寫</NuxtLink>
    <NuxtLink :to="{ query: { part: 'listening' } }" :aria-current="part === 'listening' ? 'page' : undefined">英聽</NuxtLink>
  </nav>
  <KeepAlive>
    <AdminRegularExamBuilder :key="part" :part="part" />
  </KeepAlive>
</template>

<style scoped>
.subject-nav { display:flex; gap:8px; padding:16px 24px; background:#eef2f7; }
.subject-nav a { padding:9px 18px; border:1px solid #334155; border-radius:7px; color:#1e293b; font-weight:700; }
.subject-nav a[aria-current="page"] { background:#1e3a8a; color:white; }
</style>
