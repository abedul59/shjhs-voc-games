<script setup>
import { NOTE_LINKS } from '~/utils/noteLinks';

// addedReady：資料庫是否已有新增的連結欄位；沒有時停用，避免填了卻存不進去。
defineProps({ form: { type: Object, required: true }, addedReady: { type: Boolean, required: true } });
</script>

<template>
  <div>
    <p v-if="!addedReady" class="hint">報告、心智圖等新欄位尚未啟用，連結請先放在「關聯網址」，會顯示在閱讀頁的「網址」分頁。</p>
    <div class="link-grid">
      <div v-for="link in NOTE_LINKS" :key="link.key">
        <label :for="link.key">{{ link.icon }} {{ link.label }}</label>
        <input :id="link.key" v-model.trim="form[link.key]" type="url" placeholder="https://" :disabled="link.added && !addedReady" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.hint { margin: 0 0 15px; padding: 10px 14px; border-radius: 10px; background: #fef9c3; color: #854d0e; font-size: 14px; line-height: 1.6; }
.link-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px 15px; }
label { display: block; font-weight: bold; margin-bottom: 8px; font-size: 14px; color: #475569; }
input { width: 100%; padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 15px; box-sizing: border-box; background: #fff; line-height: 1.6; }
input:disabled { background: #e2e8f0; cursor: not-allowed; }
@media (max-width: 768px) { .link-grid { grid-template-columns: 1fr; } }
</style>
