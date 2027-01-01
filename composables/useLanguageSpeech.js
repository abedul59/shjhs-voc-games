import { onBeforeUnmount, onMounted, ref } from 'vue';
import { speakableText } from '~/lib/language/answers';
import { describeVoice, getVoiceMode, hasNativeVoice, playLines, primePrivateLanguageSpeech, setVoiceMode, speakPrivateLanguage, stopPrivateLanguageSpeech } from '~/utils/privateLanguageSpeech';

const RATES = { normal: 0.88, slow: 0.6 };

export function useLanguageSpeech(course) {
  const error = ref('');
  const slow = ref(false);
  const playing = ref(-1);
  const voiceName = ref('');
  const synthetic = ref(false);
  const canSwitch = ref(false);
  const rate = () => (slow.value ? RATES.slow : RATES.normal);

  function report(result) {
    voiceName.value = describeVoice(course.speech);
    error.value = result.ok || ['empty', 'superseded'].includes(result.reason) ? ''
      : `無法播放${course.name}語音。請確認裝置沒有靜音，重新整理後再試；也可在系統設定安裝${course.name}語音。`;
  }
  async function speak(text, atRate) {
    playing.value = -1;
    report(await speakPrivateLanguage(speakableText(text), course.speech, atRate || rate()));
  }
  async function playAll(lines) {
    if (playing.value >= 0) { stopPrivateLanguageSpeech(); playing.value = -1; return; }
    report(await playLines(lines, course.speech, rate(), index => { playing.value = index; }));
  }
  function toggleVoice() {
    synthetic.value = !synthetic.value;
    setVoiceMode(synthetic.value ? 'synthetic' : 'auto');
    voiceName.value = describeVoice(course.speech);
  }
  const refreshVoice = () => { canSwitch.value = hasNativeVoice(course.speech); voiceName.value = describeVoice(course.speech); };
  onMounted(() => {
    synthetic.value = getVoiceMode() === 'synthetic';
    primePrivateLanguageSpeech(course.speech);
    refreshVoice();
    window.speechSynthesis?.addEventListener('voiceschanged', refreshVoice);
  });
  onBeforeUnmount(() => {
    window.speechSynthesis?.removeEventListener('voiceschanged', refreshVoice);
    stopPrivateLanguageSpeech();
  });
  return { error, slow, playing, voiceName, synthetic, canSwitch, speak, playAll, toggleVoice };
}
