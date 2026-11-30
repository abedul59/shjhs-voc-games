<script setup>
import { computed } from 'vue';
import { defaultTeacherFeatureIds, normalizeTeacherFeatureIds } from '~/lib/admin-feature-permissions';
definePageMeta({ middleware: 'auth' });
const isAdmin = useCookie('isAdmin');
const teacherAuth = useCookie('teacher_auth');
const isSuperAdmin = computed(() => isAdmin.value === true || isAdmin.value === 'superadmin' || teacherAuth.value?.classes?.includes('ALL'));
const features = computed(() => normalizeTeacherFeatureIds(teacherAuth.value?.features, defaultTeacherFeatureIds));
const tools = [
  { id: 'speakno1-manager', title: '口說學霸：分年級句子', path: '/admin/speakno1-manager', icon: '🗣️' },
  { id: 'speakno2-manager', title: '口說學霸 2：文章', path: '/admin/speakno2-manager', icon: '📖' },
  { id: 'speakno3-manager', title: '口說學霸 3：歌單', path: '/admin/speakno3-manager', icon: '🎤' }
];
const visibleTools = computed(() => tools.filter(tool => isSuperAdmin.value || features.value.includes(tool.id)));
</script>

<template>
  <main class="page">
    <header><h1>🎙️ 口說學霸管理</h1><NuxtLink to="/admin">← 返回後台</NuxtLink></header>
    <p>選擇要管理的教學內容。</p>
    <nav class="grid" aria-label="口說學霸管理工具">
      <NuxtLink v-for="tool in visibleTools" :key="tool.id" :to="tool.path" class="tool">{{ tool.icon }} {{ tool.title }}</NuxtLink>
    </nav>
  </main>
</template>

<style scoped>
.page{max-width:900px;margin:40px auto;padding:24px;color:#1e293b}.page header{display:flex;justify-content:space-between;align-items:center;gap:20px}.page h1{margin:0}.page a{color:#1d4ed8}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:24px}.tool{display:block;padding:25px;background:#e0f2fe;border:2px solid #0284c7;border-radius:12px;text-decoration:none;font-weight:800;font-size:18px}.tool:hover{background:#bae6fd}
</style>
