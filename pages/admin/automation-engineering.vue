<script setup>
import { computed, onMounted, ref } from 'vue';
import { adminFeatureGroups, adminFeatureLinks, defaultTeacherFeatureIds, normalizeTeacherFeatureIds } from '~/lib/admin-feature-permissions';

definePageMeta({ middleware: 'auth' });
const isAdmin = useCookie('isAdmin');
const teacherAuth = useCookie('teacher_auth');
const isSuperAdmin = computed(() => isAdmin.value === true || isAdmin.value === 'superadmin' || teacherAuth.value?.classes?.includes('ALL'));
const canManagePassword = computed(() => [true, 'true', 'superadmin'].includes(isAdmin.value));
const features = computed(() => normalizeTeacherFeatureIds(teacherAuth.value?.features, defaultTeacherFeatureIds));
const canUse = id => isSuperAdmin.value || features.value.includes(id);
const examGroup = adminFeatureGroups.find(group => group.id === 'exams');
const tools = computed(() => examGroup.features
  .filter(feature => canUse(feature.id))
  .flatMap(adminFeatureLinks));
const adminKey = ref('');
const needsAdminKey = ref(true);
const passwordSettingsReady = ref(false);
onMounted(async () => {
  if (!canManagePassword.value) return;
  try {
    const result = await $fetch('/api/reviewer-password');
    needsAdminKey.value = !result.verified;
    passwordSettingsReady.value = result.configured;
    if (!result.configured) status.value = '正式站尚未連接管理金鑰或私人儲存。';
  } catch { status.value = '無法讀取密碼設定，請重新整理再試。'; }
});
const reviewerPassword = ref('');
const savingPassword = ref(false);
const status = ref('');
const saveReviewerPassword = async () => {
  savingPassword.value = true;
  status.value = '';
  try {
    await $fetch('/api/reviewer-password', { method: 'POST', body: { adminKey: adminKey.value, password: reviewerPassword.value } });
    needsAdminKey.value = false;
    status.value = '審題器密碼已更新。';
    reviewerPassword.value = '';
  } catch (error) {
    if (error.statusCode === 403) {
      needsAdminKey.value = true;
      status.value = error.data?.message || '請驗證管理員身分後再儲存。';
    } else status.value = error.data?.message || '私人儲存暫時無法使用，請稍後再試。';
  } finally {
    adminKey.value = '';
    savingPassword.value = false;
  }
};
</script>

<template>
  <main class="automation-page">
    <header><div><h1>⚙️ 自動化工程</h1><p>選擇出題或英文單字審題工具。</p></div><NuxtLink to="/admin">← 返回後台</NuxtLink></header>
    <nav class="tool-grid" aria-label="自動化工程工具">
      <NuxtLink v-for="tool in tools" :key="tool.path" :to="tool.path" class="tool" :class="tool.id">{{ tool.label }}</NuxtLink>
    </nav>
    <form v-if="canManagePassword" class="password-settings" @submit.prevent="saveReviewerPassword">
      <h2>單字範圍審題器密碼</h2>
      <ol>
        <li>首次儲存時輸入網站部署時設定的管理金鑰。這組金鑰固定使用，與每日後台登入密碼分開。</li>
        <li>輸入至少 8 字元的新審題密碼後儲存。之後開啟「單字範圍審題器」時輸入新密碼。</li>
      </ol>
      <label v-if="needsAdminKey">網站管理金鑰 <input v-model="adminKey" type="password" required autocomplete="off"></label>
      <label>新密碼（至少 8 字元） <input v-model="reviewerPassword" type="password" required minlength="8" autocomplete="new-password"></label>
      <button :disabled="savingPassword || !passwordSettingsReady">儲存審題器密碼</button>
      <p role="status">{{ status }}</p>
    </form>
  </main>
</template>

<style scoped>
.automation-page{min-height:100vh;box-sizing:border-box;padding:32px 20px;background:#f5f1e8;color:#1e293b;font-family:system-ui,'Noto Sans TC',sans-serif}.automation-page header{max-width:900px;margin:0 auto 24px;display:flex;justify-content:space-between;align-items:start;gap:16px}.automation-page h1{margin:0;font-size:28px}.automation-page p{margin:5px 0;color:#64748b}.automation-page header a{color:#1d4ed8;text-decoration:none;font-weight:700}.tool-grid{max-width:900px;margin:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.tool{display:grid;place-items:center;min-height:64px;padding:10px 14px;border:3px solid;border-radius:8px;color:#fff;text-align:center;text-decoration:none;font-size:18px;font-weight:900;box-shadow:0 4px 0 #334155}.tool{background:#2563eb;border-color:#1e40af}.tool:nth-child(4n+2){background:#7c3aed;border-color:#4c1d95}.tool:nth-child(4n+3){background:#0369a1;border-color:#075985}.tool:nth-child(4n+4){background:#0f766e;border-color:#115e59}.tool:hover{filter:brightness(1.08)}.vocab{background:#7c3aed;border-color:#4c1d95}.makeup{background:#2563eb;border-color:#1e40af}.regular{background:#0369a1;border-color:#075985}.holiday{background:#b45309;border-color:#78350f}.reviewer{background:#0f766e;border-color:#115e59}@media(max-width:600px){.tool-grid{grid-template-columns:1fr}.automation-page header{align-items:flex-start}}
.password-settings{max-width:900px;margin:24px auto;display:grid;gap:10px}.password-settings input{margin-left:8px}.password-settings button{justify-self:start}
</style>
