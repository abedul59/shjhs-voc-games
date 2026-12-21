<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { CLASS_MOLES, MOLE_MODES } from '~/lib/class-moles';
import '~/assets/css/class-spell.css';

const props = defineProps({ moles: Boolean });
const game = props.moles ? CLASS_MOLES : 'class-spell';
const title = props.moles ? '全班打地鼠' : '全班解咒';
const roomStorage = `${game}-student-room`;

const route = useRoute();
const student = useCookie('currentStudent');
const screen = typeof route.query.screen === 'string';
const roomCode = ref('');
const join = ref({ code: String(route.query.room || '').slice(0, 8), className: student.value?.class || '', seat: '', schoolId: '', pin: '' });
const mode = ref(/^70[1-9]$/.test(join.value.className) ? 'school' : 'seat');
const letter = ref('');
const { state, remaining, error, busy, act, refresh } = useClassSpell(screen ? 'screen' : 'student', roomCode, game);
const canAnswer = computed(() => !screen && !busy.value && state.value?.phase === 'question' && remaining.value > 0 && !state.value.submitted);
const reveal = computed(() => ['revealed', 'finished'].includes(state.value?.phase));
const labels = ['A', 'B', 'C', 'D'];

watch(() => state.value?.index, () => { letter.value = ''; });

onMounted(() => {
  roomCode.value = screen ? route.query.screen : sessionStorage.getItem(roomStorage) || '';
  if (roomCode.value) refresh();
});

async function joinRoom() {
  const { code, schoolId, ...details } = join.value;
  const entered = code.trim().toUpperCase();
  const result = await act('join', { ...details, code: entered, schoolId: mode.value === 'school' ? schoolId : '' });
  join.value.pin = '';
  if (result) {
    roomCode.value = entered;
    sessionStorage.setItem(roomStorage, entered);
  }
}

async function answer(value) {
  if (!canAnswer.value) return;
  const index = state.value.index;
  const reply = await act('answer', { index, answer: value });
  if (reply?.submitted && state.value?.index === index) state.value.submitted = true;
}

function leave() {
  sessionStorage.removeItem(roomStorage);
  roomCode.value = '';
  state.value = null;
  error.value = '';
}
</script>

<template>
  <main class="spell">
    <div class="spell-shell">
      <header>
        <h1>{{ title }}</h1>
        <NuxtLink v-if="!screen" to="/">返回首頁</NuxtLink>
        <span v-else>課堂投影</span>
      </header>
      <p v-if="error" class="spell-error" role="alert">{{ error }}</p>
      <form v-if="!screen && !state" class="spell-panel" @submit.prevent="joinRoom">
        <h2>加入房間</h2>
        <div class="spell-grid">
          <label>房間代碼 <input v-model.trim="join.code" maxlength="8" autocomplete="off" required></label>
          <label>登入方式
            <select v-model="mode">
              <option value="school">正式學號</option>
              <option value="seat">班級與座號</option>
            </select>
          </label>
          <label v-if="mode === 'school'">正式學號 <input v-model.trim="join.schoolId" inputmode="numeric" maxlength="12" required></label>
          <template v-else>
            <label>班級 <input v-model.trim="join.className" inputmode="numeric" maxlength="3" required></label>
            <label>座號 <input v-model.trim="join.seat" inputmode="numeric" maxlength="2" required></label>
          </template>
          <label>學生密碼 <input v-model="join.pin" type="password" autocomplete="current-password" required></label>
        </div>
        <button :disabled="busy">{{ busy ? '驗證中…' : '加入房間' }}</button>
      </form>
      <section v-else-if="state?.phase === 'lobby'" class="spell-panel spell-question">
        <h2>等待老師開始</h2>
        <p v-if="moles">{{ MOLE_MODES[state.mode] }}</p>
        <p v-if="screen" class="spell-code">{{ state.code }}</p>
        <p v-if="screen">{{ state.joined }}／{{ state.expected }} 人已加入</p>
      </section>
      <section v-else-if="state?.phase === 'finished'" class="spell-panel spell-question">
        <h2>{{ moles ? '打地鼠完成！' : '解咒完成！' }}</h2>
        <p v-if="!screen">你答對了 <strong>{{ state.score }}／{{ state.count }}</strong> 題。</p>
        <p v-else>本場共 {{ state.count }} 題，{{ state.joined }} 人參與。</p>
        <button v-if="!screen" type="button" @click="leave">加入另一個房間</button>
      </section>
      <section v-else-if="state?.question" class="spell-panel spell-question">
        <p class="spell-progress">
          第 {{ state.index + 1 }}／{{ state.count }} 題
          <span v-if="state.phase === 'paused'"> · 已暫停（剩 {{ remaining }} 秒）</span>
          <span v-else-if="!reveal"> · {{ remaining ? `剩 ${remaining} 秒` : '作答時間到' }}</span>
        </p>
        <ClassMoleBoard v-if="moles" :key="`${state.code}:${state.index}`" :state="state"
          :screen="screen" :can-answer="canAnswer" @answer="answer" />
        <h2 v-else>{{ state.question.prompt }}</h2>
        <div v-if="!moles && state.question.format === 'choice'" class="spell-choices">
          <template v-for="(choice, index) in state.question.choices" :key="choice">
            <span v-if="screen">({{ labels[index] }}) {{ choice }}</span>
            <button v-else type="button" :disabled="!canAnswer" @click="answer(choice)">({{ labels[index] }}) {{ choice }}</button>
          </template>
        </div>
        <template v-else-if="!moles">
          <p class="spell-clue">{{ state.question.clue }}</p>
          <form v-if="!screen && !reveal" class="spell-actions" style="justify-content: center" @submit.prevent="answer(letter)">
            <label>填入一個英文字母 <input v-model.trim="letter" maxlength="1" pattern="[A-Za-z]" autocomplete="off" required :disabled="!canAnswer"></label>
            <button :disabled="!canAnswer">送出答案</button>
          </form>
          <p v-else-if="screen && !reveal">填入一個英文字母</p>
        </template>
        <p v-if="screen">已交卷 {{ state.submittedCount }}／{{ state.expected }} 人</p>
        <p v-if="reveal" class="spell-answer">正解 {{ state.question.word }}</p>
        <div v-if="screen && reveal && state.summary">
          <p>{{ state.summary.correct }} 人答對</p>
          <p v-for="(count, choice) in state.summary.distribution" :key="choice">{{ choice }} · {{ count }} 人</p>
        </div>
        <p v-else-if="!screen && reveal" aria-live="polite">
          {{ state.correct === null ? '本題未交卷' : state.correct ? '答對了！' : `你的答案是 ${state.answer}` }}
        </p>
        <p v-else-if="!screen && state.submitted" aria-live="polite">已交卷，等待老師公布答案。</p>
      </section>
      <p v-else-if="screen && !error" role="status">正在連線…</p>
    </div>
  </main>
</template>
