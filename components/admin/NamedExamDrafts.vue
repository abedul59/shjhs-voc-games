<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
  tool: { type: String, required: true },
  accessCode: { type: String, required: true },
  draftStorage: { type: String, default: '' },
  getPayload: { type: Function, required: true }
});
const emit = defineEmits(['loaded']);
const supabase = useSupabaseClient();
const authCookie = useCookie('teacher_auth');
const owner = computed(() => `${props.tool}:${authCookie.value?.role === 'admin' ? 'superadmin' : `teacher:${authCookie.value?.name || 'unknown'}`}`);
const name = ref('');
const selectedId = ref('');
const drafts = ref([]);
const busy = ref(false);
const status = ref('');

const privateDrafts = computed(() => props.tool === 'vocabulary-scope-reviewer' && props.draftStorage === 'private');
const legacyCode = ref('');
const usingLegacyDrafts = ref(false);
const draftRequest = async (action, params = {}) => {
  if (privateDrafts.value && !usingLegacyDrafts.value) {
    try {
      const data = await $fetch('/api/reviewer-password', { method: 'POST', body: {
        action: 'draft', draftAction: action, id: params.p_id, name: params.p_name, payload: params.p_payload
      } });
      return { data };
    } catch (problem) {
      return { error: { message: problem.data?.message || '請稍後再試。' } };
    }
  }
  const method = action === 'load' ? 'get' : action;
  return supabase.rpc(`${method}_regular_exam_draft${action === 'list' ? 's' : ''}`, {
    ...params, p_owner: owner.value, p_code: usingLegacyDrafts.value ? legacyCode.value : props.accessCode
  });
};
async function switchDraftStorage(legacy) {
  usingLegacyDrafts.value = legacy;
  selectedId.value = '';
  drafts.value = [];
  name.value = '';
  status.value = '';
  await refresh();
}

const refresh = async () => {
  if (!props.accessCode && !privateDrafts.value) return;
  const { data, error } = await draftRequest('list');
  if (error) status.value = `草稿讀取失敗：${error.message}。請確認已安裝段考草稿資料庫函式。`;
  else drafts.value = data || [];
};
watch(() => [props.accessCode, props.draftStorage], refresh, { immediate: true });
const selectDraft = () => { name.value = drafts.value.find(row => row.id === selectedId.value)?.name || ''; };
const save = async () => {
  const trimmed = name.value.trim();
  if (!trimmed) { status.value = '請先輸入草稿名稱。'; return; }
  busy.value = true;
  try {
    const payload = JSON.parse(JSON.stringify(props.getPayload()));
    const id = selectedId.value || crypto.randomUUID();
    const { error } = await draftRequest('save', {
      p_id: id, p_name: trimmed, p_payload: payload
    });
    if (error) throw error;
    selectedId.value = id;
    await refresh();
    status.value = `「${trimmed}」已儲存。`;
  } catch (error) { status.value = `儲存失敗：${error.message}`; }
  finally { busy.value = false; }
};
const load = async () => {
  if (!selectedId.value) return;
  busy.value = true;
  try {
    const { data, error } = await draftRequest('load', {
      p_id: selectedId.value
    });
    if (error || !data?.payload) throw error || new Error('找不到草稿');
    emit('loaded', data.payload);
    name.value = data.name;
    status.value = `已載入「${data.name}」。`;
  } catch (error) { status.value = `載入失敗：${error.message}`; }
  finally { busy.value = false; }
};
const remove = async () => {
  if (!selectedId.value || !window.confirm('確定刪除此份資料庫草稿？')) return;
  busy.value = true;
  try {
    const { data, error } = await draftRequest('delete', {
      p_id: selectedId.value
    });
    if (error || !data) throw error || new Error('找不到草稿');
    selectedId.value = '';
    name.value = '';
    await refresh();
    status.value = '草稿已刪除。';
  } catch (error) { status.value = `刪除失敗：${error.message}`; }
  finally { busy.value = false; }
};
const createNew = () => { selectedId.value = ''; name.value = ''; status.value = '請輸入新草稿名稱。'; };
</script>

<template>
  <section class="named-drafts">
    <h2>資料庫暫存</h2>
    <p>輸入名稱後儲存目前內容；選擇草稿可重新載入或更名。</p>
    <div class="draft-controls">
      <input v-model="name" maxlength="120" placeholder="自訂草稿名稱" aria-label="草稿名稱">
      <button type="button" :disabled="busy" @click="save">{{ busy ? '處理中…' : selectedId ? '更新草稿' : '儲存新草稿' }}</button>
      <select v-model="selectedId" aria-label="已存草稿" @change="selectDraft"><option value="">選擇已存草稿</option><option v-for="draft in drafts" :key="draft.id" :value="draft.id">{{ draft.name }}｜{{ new Date(draft.updated_at).toLocaleDateString('zh-TW') }}</option></select>
      <button type="button" :disabled="busy || !selectedId" @click="load">載入</button>
      <button type="button" :disabled="busy || !selectedId" @click="remove">刪除</button>
      <button type="button" :disabled="busy" @click="createNew">建立另一份</button>
    </div>
    <details v-if="privateDrafts">
      <summary>讀取舊版資料庫草稿</summary>
      <form class="draft-controls" @submit.prevent="switchDraftStorage(true)">
        <input v-model="legacyCode" type="password" placeholder="舊版審題器密碼" aria-label="舊版審題器密碼" autocomplete="off" required>
        <button :disabled="busy">讀取舊版草稿</button>
        <button v-if="usingLegacyDrafts" type="button" @click="switchDraftStorage(false)">返回目前草稿</button>
      </form>
    </details>
    <p v-if="status" role="status">{{ status }}</p>
  </section>
</template>

<style scoped>
.named-drafts{box-sizing:border-box;max-width:1450px;margin:0 auto 18px;padding:18px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#1e293b}.named-drafts h2{margin:0 0 8px;color:#1d4ed8}.named-drafts p{margin:6px 0}.draft-controls{display:flex;gap:8px;flex-wrap:wrap}.draft-controls input,.draft-controls select{min-width:200px;flex:1;padding:9px;border:1px solid #94a3b8;border-radius:7px;font:inherit}.draft-controls button{padding:9px 12px;border:1px solid #64748b;border-radius:7px;background:#eff6ff;font:inherit;font-weight:700;cursor:pointer}.draft-controls button:disabled{opacity:.5;cursor:default}
</style>
