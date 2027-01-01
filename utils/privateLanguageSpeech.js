/**
 * 外語朗讀。優先使用裝置內建的該語言自然語音；沒有時改用網站內附的合成語音。
 * 每次播放都會取代前一次播放，回傳的 ended 在播放結束或被取代時完成。
 */
const MODE_KEY = 'private-language-voice-mode';
const WAV_CACHE_LIMIT = 80;
const voiceLoaders = {
  es: () => import('mespeak/voices/es.json'),
  fr: () => import('mespeak/voices/fr.json'),
  de: () => import('mespeak/voices/de.json')
};

const embeddedEngines = new Map();
const wavCache = new Map();
let configPromise;
let espeakPromise;
let audioContext;
let playToken = 0;
let stopCurrent = () => {};

export function getVoiceMode() {
  try { return localStorage.getItem(MODE_KEY) === 'synthetic' ? 'synthetic' : 'auto'; } catch { return 'auto'; }
}
export function setVoiceMode(mode) {
  try { localStorage.setItem(MODE_KEY, mode); } catch { /* 無法記住選擇時只影響下次開啟 */ }
}

/** 同語言有多個聲音時，依序偏好：指定地區、自然語音、安裝在本機（長句不會中斷）。 */
export function pickNativeVoice(voices, lang) {
  const wanted = lang.toLowerCase();
  const score = voice => {
    const code = voice.lang.replace('_', '-').toLowerCase();
    return (code === wanted ? 4 : 0) + (/natural|premium|enhanced|neural|siri/i.test(voice.name) ? 3 : 0) + (voice.localService ? 1 : 0);
  };
  return voices.filter(voice => voice.lang?.toLowerCase().startsWith(wanted.slice(0, 2)))
    .sort((a, b) => score(b) - score(a))[0] || null;
}

function nativeVoice(speech) {
  if (!window.speechSynthesis || getVoiceMode() === 'synthetic') return null;
  return pickNativeVoice(window.speechSynthesis.getVoices(), speech.lang);
}

export function hasNativeVoice(speech) {
  return Boolean(pickNativeVoice(window.speechSynthesis?.getVoices() || [], speech.lang));
}

/** 回傳目前實際會使用的聲音名稱，供畫面顯示。 */
export function describeVoice(speech) {
  return nativeVoice(speech)?.name || '網站內附合成語音';
}

function loadEmbedded(voice) {
  if (!embeddedEngines.has(voice)) {
    configPromise ||= import('mespeak/src/mespeak_config.json');
    const promise = Promise.all([import('mespeak'), configPromise, voiceLoaders[voice]()]).then(([engineModule, configModule, voiceModule]) => {
      const engine = engineModule.default || engineModule;
      if (!engine.isConfigLoaded()) engine.loadConfig(configModule.default || configModule);
      if (!engine.isVoiceLoaded(voice)) engine.loadVoice(voiceModule.default || voiceModule);
      return engine;
    });
    promise.catch(() => { embeddedEngines.delete(voice); configPromise = undefined; });
    embeddedEngines.set(voice, promise);
  }
  return embeddedEngines.get(voice);
}

async function synthesize(content, speech, rate) {
  const speed = Math.max(80, Math.min(260, Math.round(185 * rate)));
  const key = `${speech.voice}:${speed}:${content}`;
  if (wavCache.has(key)) return wavCache.get(key);
  let wav;
  if (speech.engine === 'embedded') {
    const engine = await loadEmbedded(speech.voice);
    wav = Uint8Array.from(engine.speak(content, { voice: speech.voice, speed, pitch: 48, amplitude: 100, wordgap: 1, rawdata: 'array' }) || []);
  } else {
    espeakPromise ||= import('espeak-ng').then(module => module.default || module);
    espeakPromise.catch(() => { espeakPromise = undefined; });
    const engine = await (await espeakPromise)({ arguments: ['-v', speech.voice, '-s', String(speed), '-a', '170', '-w', '/speech.wav', content] });
    wav = engine.FS.readFile('/speech.wav').slice();
  }
  if (wav.length < 45) throw new Error('empty-audio');
  wavCache.set(key, wav);
  if (wavCache.size > WAV_CACHE_LIMIT) wavCache.delete(wavCache.keys().next().value);
  return wav;
}

/** 必須在點擊當下呼叫，瀏覽器才允許之後播放聲音。 */
function openAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  audioContext ||= new AudioContextClass();
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  return audioContext;
}

export function activatePrivateLanguageSpeech() {
  if (import.meta.client) openAudioContext();
}

export function primePrivateLanguageSpeech(speech) {
  if (!import.meta.client) return;
  // 先要求瀏覽器載入聲音清單；沒有自然語音時才下載合成引擎。
  window.speechSynthesis?.getVoices();
  window.setTimeout(() => {
    if (nativeVoice(speech)) return;
    if (speech.engine === 'embedded') loadEmbedded(speech.voice).catch(() => {});
    else synthesize(speech.primeText || 'a', speech, 0.85).catch(() => {});
  }, 800);
}

export function stopPrivateLanguageSpeech() {
  playToken++;
  stopCurrent();
  stopCurrent = () => {};
}

function speakNative(content, voice, speech, rate) {
  const synthesis = window.speechSynthesis;
  return new Promise(resolve => {
    const utterance = new SpeechSynthesisUtterance(content);
    Object.assign(utterance, { lang: speech.lang, voice, rate });
    let finish;
    const ended = new Promise(done => { finish = done; });
    const timer = window.setTimeout(() => { synthesis.cancel(); finish(); resolve({ ok: false }); }, 2500);
    utterance.onstart = () => { window.clearTimeout(timer); resolve({ ok: true, ended }); };
    utterance.onend = finish;
    utterance.onerror = () => { window.clearTimeout(timer); finish(); resolve({ ok: false }); };
    stopCurrent = () => { window.clearTimeout(timer); synthesis.cancel(); finish(); resolve({ ok: true, ended }); };
    synthesis.cancel();
    synthesis.speak(utterance);
  });
}

async function speakSynthetic(content, speech, rate, token) {
  const context = openAudioContext();
  if (!context) return { ok: false, reason: 'unsupported' };
  const wav = await synthesize(content, speech, rate);
  const buffer = await context.decodeAudioData(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength));
  if (token !== playToken) return { ok: false, reason: 'superseded' };
  if (context.state === 'suspended') await context.resume();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  const ended = new Promise(done => {
    source.onended = done;
    stopCurrent = () => { try { source.stop(); } catch { /* 已停止 */ } done(); };
  });
  source.start();
  return { ok: true, ended };
}

export async function speakPrivateLanguage(text, speech, rate = 0.85) {
  const content = String(text || '').trim();
  if (!content) return { ok: false, reason: 'empty' };
  if (!import.meta.client) return { ok: false, reason: 'unsupported' };
  stopPrivateLanguageSpeech();
  const token = playToken;
  try {
    openAudioContext();
    const voice = nativeVoice(speech);
    if (voice) {
      const result = await speakNative(content, voice, speech, rate);
      if (token !== playToken) return { ok: false, reason: 'superseded' };
      if (result.ok) return result;
    }
    return await speakSynthetic(content, speech, rate, token);
  } catch {
    return { ok: false, reason: 'playback-failed' };
  }
}

/** 逐句播放；onLine 收到目前句子的索引，結束或中斷時收到 -1。 */
export async function playLines(lines, speech, rate, onLine = () => {}) {
  let result = { ok: true };
  for (const [index, line] of lines.entries()) {
    onLine(index);
    result = await speakPrivateLanguage(line, speech, rate);
    if (!result.ok) break;
    const token = playToken;
    await result.ended;
    if (token !== playToken) return { ok: false, reason: 'superseded' };
  }
  onLine(-1);
  return result;
}
