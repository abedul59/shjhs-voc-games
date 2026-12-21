<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { CLASS_MOLES, MOLE_MODES } from '~/lib/class-moles';
import { schoolClassNames } from '~/lib/admin-class-permissions';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';
import '~/assets/css/class-spell.css';

const props = defineProps({ moles: Boolean });
const title = props.moles ? '全班打地鼠' : '全班解咒';
const game = props.moles ? CLASS_MOLES : 'class-spell';
const studentPath = `/${game}`;
const teacherPath = `/admin/${game}`;
const roomStorage = `${game}-teacher-room`;

const db = useSupabaseClient();
const teacher = ref(null);
const roomCode = ref('');
const reconnect = ref('');
const catalog = ref([]);
const handlingCatalog = ref(false);
const form = ref({ target: '', version: '', volume: '', unit: '', count: 10, missing: 2, mode: 'reading', seconds: props.moles ? 40 : 25 });
const { state, remaining, error, busy, act, refresh } = useClassSpell('teacher', roomCode, game);
const special = useSpecialClassOptions(() => teacher.value?.classes || [], () => !!teacher.value?.admin);
const classes = computed(() => {
  const available = schoolClassNames().filter(value => value !== '710' &&
    (teacher.value?.admin || teacher.value?.classes.includes('ALL') || teacher.value?.classes.includes(value)));
  return [...available.map(value => ({ value, label: `${value} 班` })), ...special.options.value];
});
const unique = values => [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
const versions = computed(() => unique(catalog.value.map(row => row.version)));
const volumes = computed(() => unique(catalog.value.filter(row => row.version === form.value.version).map(row => row.volume)));
const units = computed(() => unique(catalog.value.filter(row => row.version === form.value.version && row.volume === form.value.volume).map(row => row.unit)));
const phaseLabel = computed(() => ({
  lobby: '等待學生', question: remaining.value ? `作答中 · 剩 ${remaining.value} 秒` : '作答時間到',
  paused: `已暫停 · 剩 ${remaining.value} 秒`, revealed: '已公布答案', finished: '場次已結束'
})[state.value?.phase]);

watch(classes, list => { if (!list.some(item => item.value === form.value.target)) form.value.target = list[0]?.value || ''; });
watch(versions, list => { if (!list.includes(form.value.version)) form.value.version = list[0] || ''; });
watch(volumes, list => { if (!list.includes(form.value.volume)) form.value.volume = list[0] || ''; });
watch(units, list => { if (!list.includes(form.value.unit)) form.value.unit = list[0] || ''; });

async function loadSetup() {
  handlingCatalog.value = true;
  try {
    const found = new Map();
    for (let offset = 0; ; offset += 1000) {
      const { data, error: problem } = await db.from('vocabularies').select('version,volume,unit').order('id').range(offset, offset + 999);
      if (problem) throw problem;
      for (const row of data) found.set(JSON.stringify([row.version, row.volume, row.unit]), row);
      if (data.length < 1000) break;
    }
    catalog.value = [...found.values()];
    await special.load();
  } catch {
    error.value = '教材範圍載入失敗，請重新整理。';
  } finally {
    handlingCatalog.value = false;
  }
}

onMounted(async () => {
  reconnect.value = localStorage.getItem(roomStorage) || '';
  const session = await act('teacher-session');
  if (!session) return;
  teacher.value = session;
  if (reconnect.value) await restore();
  await loadSetup();
});

async function restore() {
  roomCode.value = reconnect.value.trim().toUpperCase();
  await refresh();
}

async function create() {
  const result = await act('create', form.value);
  if (!result?.code) return;
  roomCode.value = result.code;
  reconnect.value = result.code;
  localStorage.setItem(roomStorage, result.code);
  await refresh();
}

function reset() {
  state.value = null;
  roomCode.value = '';
  error.value = '';
}

async function copyJoin() {
  const url = new URL(studentPath, location.origin);
  url.searchParams.set('room', state.value.code);
  try { await navigator.clipboard.writeText(url.href); } catch { error.value = '無法複製，請直接提供房間代碼。'; }
}
</script>

<template>
  <main class="spell">
    <div class="spell-shell">
      <header>
        <h1>{{ title }}</h1>
        <NuxtLink to="/admin">返回教師後台</NuxtLink>
      </header>
      <p v-if="error" class="spell-error" role="alert">{{ error }}</p>
      <section v-if="!teacher && error" class="spell-panel">
        <h2>請重新登入後台</h2>
        <NuxtLink class="spell-button" :to="{ path: '/admin/login', query: { returnTo: teacherPath } }">前往後台登入</NuxtLink>
      </section>
      <p v-else-if="!teacher" role="status">正在確認登入狀態…</p>
      <template v-else-if="!state">
        <form class="spell-panel" @submit.prevent="create">
          <h2>開一個班級房間</h2>
          <p v-if="handlingCatalog" role="status">正在讀取教材…</p>
          <div class="spell-grid">
            <label>班級 <select v-model="form.target" required><option v-for="item in classes" :key="item.value" :value="item.value">{{ item.label }}</option></select></label>
            <label>版本 <select v-model="form.version" required><option v-for="version in versions" :key="version" :value="version">{{ vocabularyVersionLabel(version) }}</option></select></label>
            <label>冊次 <select v-model="form.volume" required><option v-for="volume in volumes" :key="volume">{{ volume }}</option></select></label>
            <label>單元 <select v-model="form.unit" required><option v-for="unit in units" :key="unit">{{ unit }}</option></select></label>
            <label>總題數 <input v-model.number="form.count" type="number" min="4" max="20" required></label>
            <label v-if="moles">遊戲版本 <select v-model="form.mode"><option v-for="(label,id) in MOLE_MODES" :key="id" :value="id">{{ label }}</option></select></label>
            <label v-else>其中幾題填一個字母 <input v-model.number="form.missing" type="number" min="0" :max="Math.min(6, form.count - 1)" required></label>
            <label>每題秒數 <input v-model.number="form.seconds" type="number" min="10" max="90" required></label>
          </div>
          <p v-if="moles && form.mode === 'listening'">請讓學生使用耳機。每題播放兩遍後才可打地鼠，老師可延長作答時間。</p>
          <button :disabled="busy || handlingCatalog">建立房間</button>
        </form>
        <form class="spell-panel" @submit.prevent="restore">
          <h2>恢復房間</h2>
          <div class="spell-grid"><label>房間代碼 <input v-model.trim="reconnect" maxlength="8" required></label></div>
          <button :disabled="busy">開啟房間</button>
        </form>
      </template>
      <template v-else>
        <section class="spell-panel">
          <h2>房間 <strong class="spell-code">{{ state.code }}</strong></h2>
          <p class="spell-progress"><span v-if="moles">{{ MOLE_MODES[state.mode] }} · </span>{{ phaseLabel }} <span v-if="state.index >= 0"> · 第 {{ state.index + 1 }}／{{ state.count }} 題</span></p>
          <p>{{ state.joined }}／{{ state.expected }} 人已加入<span v-if="state.index >= 0"> · {{ state.submittedCount }} 人已交卷</span></p>
          <p v-if="state.question"><strong>{{ state.question.prompt }}</strong> {{ state.question.clue }}
            <span v-if="state.question.choices"> · {{ state.question.choices.join(' ／ ') }}</span>
            <span v-if="state.question.word" class="spell-answer"> · 正解 {{ state.question.word }}</span>
          </p>
          <div v-if="state.summary" class="spell-actions">
            <span>{{ state.summary.correct }} 人答對</span>
            <span v-for="(count, choice) in state.summary.distribution" :key="choice">{{ choice }} × {{ count }}</span>
          </div>
          <div class="spell-actions">
            <button v-if="state.phase === 'lobby'" :disabled="busy" @click="act('start')">開始第一題</button>
            <button v-if="state.phase === 'question' && remaining > 0" :disabled="busy" @click="act('pause')">暫停</button>
            <button v-if="state.phase === 'paused'" :disabled="busy" @click="act('resume')">繼續</button>
            <template v-if="['question', 'paused'].includes(state.phase)">
              <button :disabled="busy" @click="act('extend')">延長 10 秒</button>
              <button :disabled="busy" @click="act('reveal')">公布答案</button>
            </template>
            <button v-if="state.phase === 'revealed'" :disabled="busy" @click="act('next')">{{ state.index + 1 === state.count ? '完成場次' : '下一題' }}</button>
            <button v-if="state.phase === 'finished'" :disabled="busy" @click="reset">開新房間</button>
            <NuxtLink class="spell-button" :to="{ path: studentPath, query: { screen: state.code } }" target="_blank" rel="noopener">開啟投影畫面</NuxtLink>
            <button v-if="state.phase !== 'finished'" type="button" @click="copyJoin">複製學生加入連結</button>
          </div>
        </section>
        <section class="spell-panel">
          <h2>學生作答狀態</h2>
          <div class="spell-table">
            <table>
              <thead><tr><th>班級／座號</th><th>姓名</th><th>連線</th><th>本題</th><th>累計答對</th></tr></thead>
              <tbody>
                <tr v-for="student in state.students" :key="`${student.className}-${student.seat}`">
                  <td>{{ student.className }}／{{ student.seat }}</td><td>{{ student.name }}</td>
                  <td>{{ student.online ? '在線' : student.joined ? '離線' : '未加入' }}</td>
                  <td>{{ student.correct === true ? '答對' : student.correct === false ? '答錯' : student.submitted ? '已交卷' : '—' }}</td>
                  <td>{{ student.score }} 題</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section v-if="state.review" class="spell-panel">
          <h2>全班單字複習</h2>
          <div class="spell-table">
            <table>
              <thead><tr><th>單字</th><th>中文題目</th><th>答錯</th><th>已交卷</th></tr></thead>
              <tbody><tr v-for="item in state.review" :key="item.word"><td>{{ item.word }}</td><td>{{ item.prompt }}</td><td>{{ item.submitted - item.correct }}</td><td>{{ item.submitted }}</td></tr></tbody>
            </table>
          </div>
        </section>
      </template>
    </div>
  </main>
</template>
