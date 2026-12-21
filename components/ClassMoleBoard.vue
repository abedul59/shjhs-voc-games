<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { prepareEnglishUtterance } from '~/utils/englishSpeech';

const props = defineProps({ state: { type: Object, required: true }, canAnswer: Boolean, screen: Boolean });
const emit = defineEmits(['answer']);
const listening = computed(() => props.state.mode === 'listening');
const active = computed(() => props.state.phase === 'question' && !props.state.submitted);
const revealed = computed(() => ['revealed', 'finished'].includes(props.state.phase));
const played = ref(0);
const playing = ref(false);
const audioError = ref('');
const hit = ref('');
let generation = 0;
let pauseTimer;
const playbackKey = `class-moles-audio:${props.state.code}:${props.state.index}`;

onMounted(() => {
  if (!listening.value || props.screen) return;
  try { played.value = Math.min(2, Number(sessionStorage.getItem(playbackKey)) || 0); } catch { /* Playback still works without browser storage. */ }
});

function stop() {
  ++generation;
  clearTimeout(pauseTimer);
  if (playing.value) window.speechSynthesis?.cancel();
  playing.value = false;
}

function play() {
  if (props.screen || !props.canAnswer || playing.value || played.value >= 2 || !props.state.question.audio) return;
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    audioError.value = '這台裝置的瀏覽器無法播放例句，請告訴老師。';
    return;
  }
  audioError.value = '';
  playing.value = true;
  const sequence = ++generation;
  const next = () => {
    if (sequence !== generation) return;
    if (!props.canAnswer || played.value >= 2) { playing.value = false; return; }
    const utterance = new SpeechSynthesisUtterance(props.state.question.audio);
    utterance.lang = 'en-US';
    prepareEnglishUtterance(utterance);
    utterance.rate = .9;
    utterance.onend = () => {
      if (sequence !== generation) return;
      ++played.value;
      try { sessionStorage.setItem(playbackKey, String(played.value)); } catch { /* Browser storage is optional. */ }
      if (played.value < 2) pauseTimer = setTimeout(next, 600);
      else playing.value = false;
    };
    utterance.onerror = () => {
      if (sequence !== generation) return;
      playing.value = false;
      audioError.value = '例句播放中斷。請按播放繼續，或請老師延長時間。';
    };
    window.speechSynthesis.speak(utterance);
  };
  next();
}

watch(() => props.canAnswer, allowed => { if (!allowed && playing.value) stop(); });
onUnmounted(stop);

function strike(choice) {
  if (!props.canAnswer || (listening.value && played.value < 2)) return;
  hit.value = choice;
  emit('answer', choice);
}
</script>

<template>
  <div class="mole-round">
    <h2 v-if="!listening" class="mole-sentence">{{ state.question.prompt }}</h2>
    <template v-else>
      <h2>聽例句，打單字</h2>
      <p v-if="screen">學生可在自己的裝置播放例句。</p>
      <button v-else-if="active && played < 2" type="button" :disabled="playing || !canAnswer" @click="play">
        {{ playing ? `正在播放第 ${played + 1} 遍` : played ? '繼續播放第 2 遍' : '播放例句兩遍' }}
      </button>
      <p v-if="audioError" role="alert">{{ audioError }}</p>
    </template>
    <div class="mole-field" aria-label="單字地鼠">
      <div v-for="(choice, index) in state.question.choices" :key="choice" class="mole-hole"
        :style="{ '--appear-delay': `${index * 65}ms` }">
        <component :is="screen ? 'span' : 'button'" :type="screen ? undefined : 'button'"
          class="mole-target"
          :class="{ 'mole-hit': hit === choice, 'mole-correct': revealed && choice === state.question.word }"
          :disabled="screen ? undefined : !canAnswer || (listening && played < 2)"
          @click="!screen && strike(choice)">
          <span aria-hidden="true" class="mole-face"></span>
          <span class="mole-word">{{ choice }}</span>
        </component>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mole-round { color:#263721; }
.mole-sentence { padding:.6em; border-radius:12px; background:#fffdf4; font-family:Georgia,serif; }
.mole-field { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; max-width:690px; margin:18px auto; padding:16px; border-radius:18px; background:repeating-linear-gradient(105deg,#35583e 0 48px,#3c6547 48px 96px); }
.mole-hole { position:relative; display:grid; justify-items:center; padding:4px 4px 14px; }
.mole-hole::before { content:''; position:absolute; bottom:3px; width:90%; height:31%; background:#271c19; border:5px solid #a57854; border-radius:50%; }
.mole-field .mole-target { position:relative; z-index:1; width:100%; max-width:190px; min-height:105px; padding:8px 7px; border-radius:50% 50% 18px 18px; border:2px solid #4b2d21; background:#a36c44; color:#20150f; display:grid; place-items:center; gap:7px; box-shadow:0 5px 0 #4a271b; animation:mole-pop .32s both; animation-delay:var(--appear-delay); }
.mole-field .mole-target:hover:enabled { background:#bc865d; }
.mole-field .mole-target:disabled { opacity:1; cursor:default; }
.mole-face { display:block; width:41px; height:29px; border-radius:45%; background:radial-gradient(circle at 27% 27%,#21150f 0 3px,transparent 4px),radial-gradient(circle at 73% 27%,#21150f 0 3px,transparent 4px),radial-gradient(ellipse at 50% 65%,#6f3d36 0 6px,#eac3a3 7px); }
.mole-word { width:100%; padding:5px 3px; border-radius:6px; background:#fff6d8; font-weight:800; overflow-wrap:anywhere; }
.mole-field .mole-hit { box-shadow:0 0 0 4px #ffd447,0 5px 0 #4a271b; }
.mole-field .mole-correct { box-shadow:0 0 0 4px #83f082,0 5px 0 #4a271b; }
@keyframes mole-pop { from { opacity:0; transform:translateY(18px) scale(.9); } to { opacity:1; transform:translateY(0) scale(1); } }
@media (min-width:750px) { .mole-field { grid-template-columns:repeat(4,minmax(0,1fr)); } }
@media (prefers-reduced-motion:reduce) { .mole-field .mole-target { animation:none; } }
</style>
