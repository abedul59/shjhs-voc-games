import { computed, onMounted, onUnmounted, ref } from 'vue';

export function useClassSpell(role, code, game = 'class-spell') {
  const state = ref(null);
  const error = ref('');
  const busy = ref(false);
  const now = ref(0);
  let polling;
  let ticking;
  let heartbeatAt = 0;
  let loading = false;
  let offset = 0;
  let generation = 0;

  const remaining = computed(() => {
    const current = state.value;
    if (!current) return 0;
    const ms = current.phase === 'paused' ? current.remainingMs : current.deadline - (now.value + offset);
    return Math.max(0, Math.ceil(ms / 1000));
  });

  function update(data) {
    offset = data.now - Date.now();
    now.value = Date.now();
    state.value = data;
  }

  function showError(problem) {
    error.value = problem?.data?.message || problem.message || '連線暫時中斷，請稍後再試。';
  }

  async function send(action, body = {}) {
    return $fetch('/api/class-spell', { method: 'POST', body: { action, role, game, code: code.value, ...body } });
  }

  async function refresh() {
    if (!code.value || loading || busy.value || state.value?.phase === 'finished') return;
    const activeCode = code.value;
    const activeGeneration = generation;
    loading = true;
    try {
      const data = await $fetch('/api/class-spell', { query: { role, game, code: activeCode } });
      if (activeCode !== code.value || activeGeneration !== generation || busy.value) return;
      if (state.value?.index === data.index && state.value.submitted && data.phase === 'question') data.submitted = true;
      update(data);
      error.value = '';
      if (role === 'student' && Date.now() - heartbeatAt > 15000 && data.phase !== 'finished') {
        await send('heartbeat');
        heartbeatAt = Date.now();
      }
    } catch (problem) {
      if (activeCode !== code.value || activeGeneration !== generation) return;
      if (problem.status === 401 || problem.status === 404) {
        state.value = null;
        code.value = '';
      }
      if (problem.status !== 401 || role !== 'student') showError(problem);
    } finally {
      loading = false;
    }
  }

  async function act(action, body) {
    if (busy.value) return null;
    generation++;
    busy.value = true;
    error.value = '';
    try {
      const reply = await send(action, body);
      if (reply.phase) update(reply);
      return reply;
    } catch (problem) {
      showError(problem);
      return null;
    } finally {
      busy.value = false;
    }
  }

  onMounted(() => {
    polling = setInterval(refresh, role === 'teacher' ? 3500 : 4000 + Math.random() * 1200);
    ticking = setInterval(() => { now.value = Date.now(); }, 250);
  });
  onUnmounted(() => { clearInterval(polling); clearInterval(ticking); });

  return { state, remaining, error, busy, act, refresh };
}
