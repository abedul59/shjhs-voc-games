<script setup>
import { ref } from 'vue';
import { adminDailyPassword } from '~/lib/admin-daily-password';
const props = defineProps({ reviewer: Boolean });
const busy = ref(false);
const emit = defineEmits(['verified']);
const password = ref('');
const error = ref('');
const verify = async () => {
  error.value = '';
  if (props.reviewer) {
    busy.value = true;
    try {
      const result = await $fetch('/api/reviewer-password', { method: 'POST', body: { action: 'verify', password: password.value } });
      if (result.verified) emit('verified', result.storage === 'private' ? '' : password.value, result.storage);
      else error.value = '密碼不符，或管理員尚未設定密碼。';
    } catch (problem) {
      error.value = problem.data?.message || '目前無法驗證審題器密碼。';
    } finally {
      busy.value = false;
      password.value = '';
    }
    return;
  }
  const expected = adminDailyPassword();
  if (password.value === expected) {
    // Existing regular-exam RPC functions still accept the date portion.
    emit('verified', password.value.slice(0, 6));
    password.value = '';
  } else {
    password.value = '';
    error.value = '驗證失敗，請重新輸入。';
  }
};
</script>

<template>
  <section class="exam-gate">
    <h1>再次驗證身分</h1>
    <form @submit.prevent="verify">
      <label for="exam-password">{{ reviewer ? '審題器密碼' : '動態密碼' }}</label>
      <input id="exam-password" v-model="password" type="password" autocomplete="off" required autofocus>
      <button type="submit" :disabled="busy">{{ reviewer ? '進入審題器' : '進入出題器' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <NuxtLink to="/admin/automation-engineering">返回自動化工程</NuxtLink>
  </section>
</template>

<style scoped>
.exam-gate{max-width:420px;margin:10vh auto;padding:32px;border:1px solid #94a3b8;border-radius:12px;background:#fff;color:#1e293b;font-family:system-ui,'Noto Sans TC',sans-serif}.exam-gate form{display:grid;gap:12px}.exam-gate input,.exam-gate button{padding:12px;font:inherit}.exam-gate button{background:#1e3a8a;color:#fff;border:0;border-radius:6px;cursor:pointer}.exam-gate p{color:#b91c1c}.exam-gate a{display:inline-block;margin-top:18px}
</style>
