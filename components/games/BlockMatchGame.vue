<script setup>
import { resolveVocabularyUnits, resolveVocabularyVolumes } from '~/lib/vocabulary-catalog';
import { prepareEnglishUtterance } from '~/utils/englishSpeech';
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { readSentenceBlockSettings } from '~/lib/sentence-block-settings';
import { useGameOptionOrder } from '~/composables/useGameOptionOrder';
import { vocabularyBlockPairs, vocabularyBrickQuestions } from '~/lib/vocabulary-block-pairs';
import { insertBlockRecord } from '~/lib/block-match-report';
import SentenceBrickQuestion from './SentenceBrickQuestion.vue';
import { SENTENCE_BLOCK_PAIRS, sentenceBlockPairs, sentenceBrickOptions } from '~/lib/sentence-block-pairs';

const props = defineProps({ sentenceMode: Boolean });
const gameType = props.sentenceMode ? '方塊消消樂 改' : '單字方塊消消樂';
const layout = ref('');
const classicVocabulary = computed(() => !props.sentenceMode && layout.value === 'classic');
const arrangeOptions = useGameOptionOrder();
const brickMode = computed(() => layout.value === 'bricks');
const brickQuestions = ref([]);
const roundKey = ref(0);
const roundAdaptivePairs = ref(SENTENCE_BLOCK_PAIRS);
const compactScreen = ref(false);
const loadingBoard = ref(true);
const mobilePairs = 6;
const adaptive = computed(() => layout.value === 'adaptive');
const adaptiveTarget = computed(() => compactScreen.value ? mobilePairs : SENTENCE_BLOCK_PAIRS);
const adaptiveVocabs = computed(() => props.sentenceMode ? allVocabs.value : vocabularyBlockPairs(allVocabs.value));
const adaptivePairCount = computed(() => props.sentenceMode ? adaptiveTarget.value : Math.min(adaptiveTarget.value, adaptiveVocabs.value.length));
const vocabularyBricks = computed(() => props.sentenceMode ? [] : vocabularyBrickQuestions(allVocabs.value, arrangeOptions, SENTENCE_BLOCK_PAIRS));
const availableModes = computed(() => ({
  classic: props.sentenceMode ? allVocabs.value.length >= SENTENCE_BLOCK_PAIRS : allVocabs.value.length > 0,
  adaptive: props.sentenceMode ? allVocabs.value.length >= adaptivePairCount.value : adaptivePairCount.value > 0,
  bricks: props.sentenceMode ? allVocabs.value.length >= SENTENCE_BLOCK_PAIRS : vocabularyBricks.value.length > 0
}));
const pairCount = computed(() => {
  if (brickMode.value) return brickQuestions.value.length;
  if (adaptive.value) return roundAdaptivePairs.value;
  return Math.min(gameConfig.value.match_card_count, allVocabs.value.length);
});
const cardGroups = computed(() => {
  const entries = cards.value.map((card, index) => ({ card, index }));
  if (!adaptive.value) return [{ id: 'mixed', entries }];
  return [
    { id: 'sentences', label: props.sentenceMode ? '例句頁' : '中文頁', entries: entries.filter(({ card }) => card.type === 'zh') },
    { id: 'words', label: props.sentenceMode ? '單字頁' : '英文頁', entries: entries.filter(({ card }) => card.type === 'en') }
  ];
});
const selectedPrompt = computed(() => firstSelection.value?.card.type === 'zh' ? firstSelection.value.card.text : '');
let compactMedia;
const updateCompactScreen = event => { compactScreen.value = event.matches; };
const checkingPair = ref(false);
let mismatchTimer;

const route = useRoute();
const supabase = useSupabaseClient();
const studentCookie = useCookie('currentStudent');

const currentStudent = ref(null);
const allVocabs = ref([]);
const cards = ref([]);
const firstSelection = ref(null);
const score = ref(0);
const matchedPairs = ref(0);
const timeSpent = ref(0);
let timer = null;

const errorMsg = ref('');
const isGameFinished = ref(false);
const attemptNumber = ref(1);

const correctWords = ref(new Set());
const wrongWords = ref(new Set());

const wordStats = ref({});
const defaultModeSettings = readSentenceBlockSettings([]);
const modeSettings = ref(defaultModeSettings);
const brickSettings = computed(() => props.sentenceMode ? modeSettings.value.bricks : defaultModeSettings.bricks);
const gameConfig = ref({ match_card_count: SENTENCE_BLOCK_PAIRS, match_penalty_points: 5 });

// 🌟 動態網格樣式：根據總牌數決定欄數，確保排版盡可能接近正方形
const gridStyle = computed(() => {
  const totalCards = gameConfig.value.match_card_count * 2;
  let cols = 4;
  if (totalCards === 12) cols = 3;      // 3x4 或 4x3
  else if (totalCards === 16) cols = 4; // 4x4 (完美正方形)
  else if (totalCards === 20) cols = 4; // 4x5
  else if (totalCards === 24) cols = 4; // 4x6

  // 手機版自適應
  if (typeof window !== 'undefined' && window.innerWidth < 600) {
     cols = totalCards <= 12 ? 3 : 4;
  }

  return {
    gridTemplateColumns: `repeat(${cols}, 1fr)`
  };
});

// =====================================
// 🔊 音效與發音系統
// =====================================
const audioCtx = typeof window !== 'undefined' ? new (window.AudioContext || window.webkitAudioContext)() : null;
const playTone = (freq, type, duration, vol = 0.1) => {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
};

const sfx = {
  click: () => playTone(800, 'square', 0.05, 0.05),
  error: () => playTone(200, 'sawtooth', 0.1, 0.1),
  match: () => { playTone(600, 'sine', 0.1, 0.1); setTimeout(() => playTone(800, 'sine', 0.15, 0.1), 100); },
  shatter: () => { playTone(130, 'triangle', .18, .16); playTone(365, 'sawtooth', .08, .06); },
  launch: () => playTone(720, 'triangle', .38, .08),
  merge: () => { playTone(660, 'sine', .22, .12); playTone(990, 'triangle', .32, .07); },
  win: () => { [523, 659, 783, 1046].forEach((f, i) => setTimeout(() => playTone(f, 'sine', 0.3), i * 150)); }
};

const speakWord = (text) => {
  if ('speechSynthesis' in window && text) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(prepareEnglishUtterance(utterance));
  }
};

const shuffleArray = (array) => {
    let currentIndex = array.length,  randomIndex;
    while (currentIndex != 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
    }
    return array;
};

onMounted(async () => {
  currentStudent.value = studentCookie.value;
  compactMedia = window.matchMedia('(max-width: 700px)');
  updateCompactScreen(compactMedia);
  compactMedia.addEventListener('change', updateCompactScreen);

  const { version, volume, unit } = route.query;
  if (!version || !volume || !unit) {
    loadingBoard.value = false;
    errorMsg.value = '⚠️ 參數錯誤，請返回首頁重新選擇！';
    return;
  }

  try {
    const { data: settingsData } = await supabase.from('system_settings').select('match_card_count, match_penalty_points, locked_units').eq('id', 1).single();
    if (settingsData) {
      if (!props.sentenceMode && settingsData.match_card_count) gameConfig.value.match_card_count = settingsData.match_card_count;
      if (settingsData.match_penalty_points != null) gameConfig.value.match_penalty_points = settingsData.match_penalty_points;
      modeSettings.value = readSentenceBlockSettings(settingsData.locked_units, gameConfig.value.match_penalty_points);
    }
  } catch(e) { console.error("讀取設定失敗", e); }

  try {
    if (currentStudent.value && !currentStudent.value.isAnon) {
      const recordQuery = supabase.from('game_records')
        .select('attempt_number')
        .eq('student_id', currentStudent.value.id)
        .eq('version', version).eq('volume', volume).eq('unit_played', unit)
      const { data: records } = await (props.sentenceMode ? recordQuery.eq('game_type', gameType)
        : recordQuery.or('game_type.eq.單字方塊消消樂,game_type.is.null'))
        .order('attempt_number', { ascending: false }).limit(1);

      if (records && records.length > 0) attemptNumber.value = records[0].attempt_number + 1;
    }

    const { data, error } = await supabase.from('vocabularies')
      .select('*')
      .eq('version', version).in('volume', resolveVocabularyVolumes(volume)).in('unit', resolveVocabularyUnits(unit));

    if (error) throw error;

    if (data && data.length > 0) {
      const shuffled = shuffleArray([...data]);
      allVocabs.value = props.sentenceMode ? sentenceBlockPairs(shuffled) : shuffled;
    } else {
      errorMsg.value = '⚠️ 找不到該單元的單字！';
    }
  } catch (err) {
    console.error(err);
    errorMsg.value = '連線錯誤！';
  } finally {
    loadingBoard.value = false;
  }
});

const chooseLayout = mode => {
  if (loadingBoard.value || !availableModes.value[mode]) return;
  roundAdaptivePairs.value = adaptivePairCount.value;
  layout.value = mode;
  startRound();
  window.scrollTo(0, 0);
};

const startRound = () => {
  clearTimeout(mismatchTimer);
  checkingPair.value = false;
  correctWords.value.clear();
  wrongWords.value.clear();
  wordStats.value = Object.create(null);
  const roundVocabs = shuffleArray([...allVocabs.value]);

  roundKey.value++;
  brickQuestions.value = [];
  cards.value = [];

  if (brickMode.value) {
    if (props.sentenceMode) {
      brickQuestions.value = roundVocabs.slice(0, SENTENCE_BLOCK_PAIRS).map(vocab => ({
        ...vocab, options: sentenceBrickOptions(vocab, allVocabs.value, items => shuffleArray([...items]))
      }));
    } else {
      const questions = vocabularyBrickQuestions(roundVocabs, arrangeOptions, SENTENCE_BLOCK_PAIRS);
      brickQuestions.value = questions.length >= vocabularyBricks.value.length
        ? questions
        : shuffleArray([...vocabularyBricks.value]);
    }
  } else {
    const selectedVocabs = adaptive.value
      ? shuffleArray([...adaptiveVocabs.value]).slice(0, roundAdaptivePairs.value)
      : roundVocabs.slice(0, pairCount.value);
    const initialCards = [];
    for (const vocab of selectedVocabs) {
      wordStats.value[vocab.en_us] = { totalTime: 0, count: 0, startTime: null };
      initialCards.push({ id: vocab.id + '-en', text: vocab.en_us, pairId: vocab.id, type: 'en', isSelected: false, isMatched: false, vocab });
      initialCards.push({ id: vocab.id + '-zh', text: props.sentenceMode ? vocab.prompt : vocab.zh_tw, pairId: vocab.id, type: 'zh', isSelected: false, isMatched: false, vocab });
    }
    cards.value = shuffleArray(initialCards);
  }

  score.value = 100;
  matchedPairs.value = 0;
  timeSpent.value = 0;
  isGameFinished.value = false;
  firstSelection.value = null;

  clearInterval(timer);
  timer = setInterval(() => { timeSpent.value++; }, 1000);
};

const flipCard = (index) => {
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); // 解除瀏覽器音效限制

  const card = cards.value[index];
  if (checkingPair.value || card.isSelected || card.isMatched || isGameFinished.value) return;

  card.isSelected = true;
  sfx.click();

  // 🌟 點到英文方塊時，用語音唸出來
  if (card.type === 'en' && !props.sentenceMode) {
      speakWord(card.text);
      if (wordStats.value[card.text] && !wordStats.value[card.text].startTime) {
          wordStats.value[card.text].startTime = Date.now();
      }
  }

  if (!firstSelection.value) {
    firstSelection.value = { index, card, selectedAt: Date.now() };
  } else {
    const isMatch = firstSelection.value.card.pairId === card.pairId;
    const enWord = card.vocab.en_us;

    if (isMatch) {
      sfx.match(); // 播放配對成功音效
      cards.value[firstSelection.value.index].isMatched = true;
      card.isMatched = true;
      matchedPairs.value++;

      correctWords.value.add(enWord);
      if (props.sentenceMode && modeSettings.value[layout.value].speak) speakWord(card.vocab.sentence);

      if (props.sentenceMode) wordStats.value[enWord].startTime = firstSelection.value.selectedAt;
      if (wordStats.value[enWord] && wordStats.value[enWord].startTime) {
          const timeDiff = (Date.now() - wordStats.value[enWord].startTime) / 1000;
          wordStats.value[enWord].totalTime += timeDiff;
          wordStats.value[enWord].count += 1;
          wordStats.value[enWord].startTime = null;
      }

      if (matchedPairs.value === pairCount.value) {
        sfx.win(); // 播放通關音效
        finishGame();
      }
    } else {
      sfx.error(); // 播放點錯音效
      score.value = Math.max(0, score.value - (props.sentenceMode ? modeSettings.value[layout.value].penalty : gameConfig.value.match_penalty_points));
      // 兩張中文卡也要記錄各自對應的英文單字，供個人熟練度分析。
      wrongWords.value.add(firstSelection.value.card.vocab.en_us);
      wrongWords.value.add(card.vocab.en_us);

      const firstIdx = firstSelection.value.index;
      checkingPair.value = true;
      mismatchTimer = setTimeout(() => {
        checkingPair.value = false;
        cards.value[firstIdx].isSelected = false;
        cards.value[index].isSelected = false;
      }, 400);
    }
    firstSelection.value = null;
  }
};

const brickMistake = question => {
  sfx.error();
  const { penalty, penaltySeconds } = brickSettings.value;
  score.value = Math.max(0, score.value - penalty);
  timeSpent.value += penaltySeconds;
  wrongWords.value.add(question.en_us);
};

const brickSolved = (question, seconds) => {
  sfx.merge();
  correctWords.value.add(question.en_us);
  wordStats.value[question.en_us] = { totalTime: seconds, count: 1 };
  if (brickSettings.value.speak) speakWord(props.sentenceMode ? question.sentence : question.en_us);
  matchedPairs.value++;
  if (matchedPairs.value === pairCount.value) finishGame();
};

const finishGame = async () => {
  clearInterval(timer);
  isGameFinished.value = true;

  if (score.value < 0) score.value = 0;

  if (currentStudent.value && !currentStudent.value.isAnon) {
      const intervalsObj = {};
      for (const word in wordStats.value) {
          const stat = wordStats.value[word];
          if (stat.count > 0) {
              intervalsObj[word] = parseFloat((stat.totalTime / stat.count).toFixed(2));
          }
      }

      // 🌟 已移除舊版會引發崩潰的背景音樂切換程式碼
      // 🌟 統一使用 time_taken_seconds，避免資料庫欄位報錯
      const { error } = await insertBlockRecord(record => supabase.from('game_records').insert([record]), {
          student_id: currentStudent.value.id,
          version: route.query.version,
          volume: route.query.volume,
          unit_played: route.query.unit,
          score: score.value,
          time_taken_seconds: timeSpent.value,
          attempt_number: attemptNumber.value++,
          correct_words: Array.from(correctWords.value).join(','),
          wrong_words: Array.from(wrongWords.value).join(','),
          word_intervals: JSON.stringify(intervalsObj),
          game_type: gameType,
          play_mode: layout.value
      });

      if (error) {
          console.error("寫入成績失敗：", error);
      }
  }
};

const restartGame = () => {
  startRound();
  window.scrollTo(0, 0);
};

const chooseAnotherMode = () => {
  layout.value = '';
  isGameFinished.value = false;
  cards.value = [];
  brickQuestions.value = [];
  firstSelection.value = null;
  window.scrollTo(0, 0);
};

onUnmounted(() => {
  clearInterval(timer);
  clearTimeout(mismatchTimer);
  compactMedia?.removeEventListener('change', updateCompactScreen);
});
</script>

<template>
  <div class="game-container" :class="{ 'sentence-mode': !classicVocabulary, 'sentence-playing': !classicVocabulary && layout && !isGameFinished, 'adaptive-mode': adaptive, 'vocabulary-book': adaptive && !sentenceMode, 'brick-mode': brickMode && !isGameFinished }">
    <section v-if="!layout" class="layout-picker retro-element">
      <h1>{{ sentenceMode ? gameType : "方塊消消樂" }}</h1>
      <h2>選擇遊戲模式</h2>
      <p v-if="loadingBoard" role="status">正在讀取{{ sentenceMode ? "例句" : "單字" }}…</p>
      <p v-else-if="!errorMsg">此範圍有 {{ allVocabs.length }} 組{{ sentenceMode ? "可配對的例句" : "單字" }}。</p>
      <div class="layout-options">
        <button type="button" class="retro-btn" :disabled="loadingBoard || !availableModes.classic" @click="chooseLayout('classic')">
          <strong>{{ sentenceMode ? '經典 4×4' : '經典配對' }}</strong>
          <span>{{ sentenceMode ? '8 組配對。例句與單字混排，小螢幕會調整欄數。' : '延續原本玩法，找出同一組英文單字與中文意思。' }}</span>
        </button>
        <button type="button" class="retro-btn magic-book-option" :disabled="loadingBoard || !availableModes.adaptive" @click="chooseLayout('adaptive')">
          <strong>單字魔法書</strong>
          <span>{{ sentenceMode ? adaptivePairCount + ' 組配對。選一句例句，再找出能填入空格的單字。' : '從中文頁與英文頁選取配對。' }}</span>
        </button>
        <button type="button" class="retro-btn" :disabled="loadingBoard || !availableModes.bricks" @click="chooseLayout('bricks')">
          <strong>消去三磚</strong>
          <span>{{ sentenceMode ? '8 題，每題消去三個錯誤選項。' : '看英文單字，消去三個錯誤的中文選項。' }}</span>
        </button>
      </div>
      <p v-if="!loadingBoard && !errorMsg && (!availableModes.classic || !availableModes.adaptive || !availableModes.bricks)">{{ !sentenceMode && !availableModes.bricks ? '消去三磚需要能組成四個不同中文選項的單字。可回首頁選更大的教材範圍。' : '題庫不足的版面會停用。可回首頁選更大的教材範圍。' }}</p>
      <NuxtLink to="/" class="retro-btn back-btn">返回首頁</NuxtLink>
    </section>
    <aside v-if="!classicVocabulary && layout && !isGameFinished" class="play-rail retro-element" aria-label="遊戲狀態">
      <h1>{{ adaptive ? '單字魔法書' : sentenceMode ? gameType : '方塊消消樂' }}</h1>
      <dl class="rail-stats">
        <div><dt>分數</dt><dd class="score">{{ score }}</dd></div>
        <div><dt>耗時</dt><dd class="time">{{ timeSpent }} 秒</dd></div>
        <div><dt>進度</dt><dd class="progress">{{ matchedPairs }}/{{ pairCount }}</dd></div>
      </dl>
      <NuxtLink to="/" class="retro-btn back-btn">放棄挑戰</NuxtLink>
    </aside>
    <div v-if="classicVocabulary && !isGameFinished" class="header-bar retro-element">
      <div class="stats">
        <span class="stat-item score">💯 分數: {{ score }}</span>
        <span class="stat-item time">⏳ 耗時: {{ timeSpent }}s</span>
        <span class="stat-item progress">✅ 進度: {{ matchedPairs }}/{{ pairCount }}</span>
      </div>
      <NuxtLink to="/" class="retro-btn back-btn">放棄挑戰</NuxtLink>
    </div>

    <p v-if="errorMsg" class="error-msg">{{ errorMsg }}</p>

    <section v-if="brickMode && !isGameFinished" class="brick-board" aria-label="消去三磚">
      <p class="brick-instructions"><strong>消去三磚</strong>　點掉每題的三個錯誤選項，正確磚塊會飛入空格。
        <span class="brick-penalties">誤點正確選項：扣 {{ brickSettings.penalty }} 分、加 {{ brickSettings.penaltySeconds }} 秒。</span>
      </p>
      <ol :key="roundKey" class="brick-questions" aria-label="題目">
        <SentenceBrickQuestion v-for="(question, index) in brickQuestions" :key="question.id"
          :question="question" :number="index + 1" @mistake="brickMistake(question)"
          @shatter="sfx.shatter()" @launch="sfx.launch()" @solved="brickSolved(question, $event)" />
      </ol>
    </section>

    <div v-if="!brickMode && !isGameFinished && layout" class="card-grid-wrapper" :class="{ 'adaptive-board': adaptive }">
      <section v-for="group in cardGroups" :key="group.id" :class="['card-group', group.id]">
        <h2 v-if="group.label">{{ group.label }}</h2>
        <p v-if="group.id === 'words' && selectedPrompt" class="selected-sentence" aria-live="polite">{{ selectedPrompt.replaceAll('＿＿＿', '_____') }}</p>
        <div class="card-grid" :style="classicVocabulary ? gridStyle : null">
          <button
            v-for="{ card, index } in group.entries"
            :key="card.id"
            type="button"
            class="card retro-element"
            :class="{ selected: card.isSelected, matched: card.isMatched, 'en-card': card.type === 'en', 'zh-card': card.type === 'zh' }"
            :disabled="card.isMatched"
            :aria-pressed="card.isSelected"
            @click="flipCard(index)"
          >
            <span>{{ sentenceMode ? card.text.replaceAll('＿＿＿', '_____') : card.text }}</span>
          </button>
        </div>
      </section>
    </div>

    <div v-if="isGameFinished" class="result-box retro-element">
      <h2>🎉 挑戰完成！</h2>
      <div class="result-metrics">
        <p class="final-score"><span>最終得分</span><strong>{{ score }}<small> 分</small></strong></p>
        <p class="final-time"><span>總耗時</span><strong>{{ timeSpent }}<small> 秒</small></strong></p>
      </div>

      <div class="end-actions">
        <button @click="restartGame" class="retro-btn restart-btn">同單元同模式再玩一次</button>
        <button type="button" class="retro-btn home-btn" @click="chooseAnotherMode">同單元換另一個模式</button>
        <NuxtLink :to="sentenceMode ? { path: '/', query: { game: 'sentenceBlocks' } } : '/'" class="retro-btn end-secondary">回首頁選另一單元</NuxtLink>
        <NuxtLink v-if="currentStudent && !currentStudent.isAnon" :to="{ path: '/history', query: { game: gameType } }" class="retro-btn end-secondary">我的紀錄</NuxtLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-container { padding: 15px; max-width: 900px; margin: 0 auto; min-height: 100vh;}
.header-bar { display: flex; justify-content: space-between; align-items: center; background-color: var(--box-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); padding: 15px 20px; margin-bottom: 20px; box-shadow: var(--shadow-box); flex-wrap: wrap; gap: 10px;}
.stats { display: flex; gap: 20px; font-size: 1.2rem; font-weight: 900; }
.score { color: var(--danger-color); }
.time { color: var(--primary-color); }
.progress { color: var(--success-color); }
.back-btn { font-size: 1rem; padding: 8px 15px; background-color: var(--btn-danger-bg); color: var(--text-main); }

/* 包裝層用來讓整個 Grid 置中且緊湊 */
.card-grid-wrapper {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
}

/* 🌟 強制呈現方塊陣列感 */
.card-grid {
  display: grid;
  gap: 12px;
  width: 100%;
  max-width: 700px; /* 限制最大寬度，讓它在大螢幕上也是個緊湊的正方形 */
}

/* 🌟 完美的正方形卡片 */
.card {
  width: 100%;
  aspect-ratio: 1 / 1; /* 強制正方形 */
  cursor: pointer;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  padding: 5px;
  box-sizing: border-box; /* 確保邊框不會撐破寬度 */
  word-break: break-word; /* 允許長單字換行 */
  hyphens: auto; /* 長單字自動加連字符 */
  font-weight: 900;
  line-height: 1.1;
  overflow: hidden; /* 防止文字溢出 */

  background-color: var(--box-bg);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-element);
  box-shadow: var(--shadow-btn);

  transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  user-select: none;
}

/* 🌟 動態文字大小 clamp(最小值, 理想值, 最大值)，防止撐破正方形 */
.card.en-card {
  font-family: monospace;
  color: var(--primary-color);
  font-size: clamp(0.9rem, 2.5vw, 1.6rem);
}
.card.zh-card {
  font-family: 'Noto Sans TC', sans-serif;
  color: var(--danger-color);
  font-size: clamp(0.9rem, 2.2vw, 1.4rem);
}

.card:hover:not(.matched):not(.selected) {
  transform: translateY(-2px);
  filter: brightness(0.95);
}
.card:active:not(.matched):not(.selected) {
  transform: var(--transform-active);
  box-shadow: var(--shadow-btn-active);
}

/* ✨ 選取狀態 */
.card.selected {
  background-color: var(--tab-active-bg);
  border-color: #ff9800;
  color: var(--text-main);
  transform: scale(0.95);
  box-shadow: inset 0 3px 5px rgba(0,0,0,0.1);
}

/* 🌟 成功配對後：完全消失！ */
.card.matched {
  opacity: 0;
  visibility: hidden; /* 隱藏但保留佔位，維持網格形狀 */
  transform: scale(0); /* 縮小消失的動畫感 */
  pointer-events: none;
  box-shadow: none;
}

.result-box {
  text-align: center;
  padding: 40px 20px;
  background-color: var(--success-bg);
  border: var(--border-width) solid var(--success-color);
  border-radius: var(--radius-box);
  margin-top: 40px;
  box-shadow: var(--shadow-box);
}
.result-box h2 { margin: 0; font-size: clamp(1.6rem, 4vw, 2.5rem); color: var(--success-color); }
.result-metrics, .end-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  max-width: 620px;
  margin: 22px auto 0;
}
.result-metrics p { display: grid; gap: 4px; margin: 0; padding: 12px; background: var(--box-bg); border-radius: var(--radius-element); }
.result-metrics strong { font-size: clamp(1.3rem, 3vw, 2rem); }
.result-metrics small { font-size: .55em; }
.final-score strong { color: var(--danger-color); }
.end-actions > * {
  display: grid;
  place-items: center;
  min-height: 48px;
  padding: .65rem;
  box-sizing: border-box;
  border: 2px solid var(--border-color);
  border-radius: var(--radius-element);
  font: inherit;
  font-weight: 700;
  text-align: center;
  text-decoration: none;
}
.end-actions > :last-child:nth-child(3) { grid-column: 1 / -1; }
.end-secondary { color: var(--text-main); background: var(--box-bg); }
@media (max-width: 520px) {
  .end-actions { grid-template-columns: minmax(0, 1fr); }
}
.error-msg { background: var(--danger-bg); border: 2px dashed var(--danger-color); color: var(--danger-color); padding: 15px; text-align: center; font-weight: 900; border-radius: var(--radius-element); margin-bottom: 20px;}

.restart-btn {
  background-color: #4caf50;
  color: white;
  border-color: #2e7d32;
  box-shadow: 0 4px 0 #2e7d32;
}
.home-btn {
  background-color: #2196f3;
  color: white;
  border-color: #1565c0;
  box-shadow: 0 4px 0 #1565c0;
}

@media (max-width: 600px) {
  .header-bar { flex-direction: column; align-items: stretch; }
  .stats { justify-content: space-between; font-size: 1rem; }
  .card-grid { gap: 8px; }
}
/* Share one text scale across all three sentence games. */
.sentence-mode {
  --sentence-size: clamp(1.125rem, min(1.55vw, 2.9dvh), 1.625rem);
  --sentence-line-height: 1.32;
  --sentence-font: system-ui, sans-serif;
  --board-gap: clamp(6px, .9vw, 14px);
  box-sizing: border-box;
  font-family: var(--sentence-font);
}

.sentence-mode .card-grid {
  max-width: none;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--board-gap);
}

.sentence-mode .card:is(.zh-card, .en-card) {
  min-width: 0;
  aspect-ratio: auto;
  padding: clamp(6px, 1vw, 16px);
  font: 650 var(--sentence-size) / var(--sentence-line-height) var(--sentence-font);
}

.sentence-mode .card.en-card { font-weight: 800; }
.sentence-mode .card span { max-width: 100%; overflow-wrap: anywhere; }
.sentence-mode .card:focus-visible { outline: 3px solid var(--primary-color, #2456a6); outline-offset: 1px; }

.sentence-playing:not(.adaptive-mode) .card-grid {
  grid-auto-rows: minmax(clamp(96px, calc((100dvh - 6 * var(--board-gap)) / 4), 236px), 1fr);
}

.card-group.mixed { display: contents; }
.sentence-mode:not(.sentence-playing) { max-width: 1140px; }
.layout-picker {
  margin: clamp(12px, 5vh, 56px) auto;
  padding: clamp(18px, 4vw, 48px);
  background: var(--box-bg);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-box);
  box-shadow: var(--shadow-box);
}
.layout-picker h1 { margin: 0 0 1rem; font-size: clamp(1.8rem, 4vw, 2.8rem); }
.layout-picker h2 { margin: 0; font-size: clamp(1.15rem, 2vw, 1.55rem); }
.layout-picker .back-btn { display: inline-block; text-decoration: none; }
.layout-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: clamp(10px, 2vw, 20px); margin: 1rem 0 1.4rem; }
.layout-options button {
  display: grid;
  align-content: center;
  gap: .55rem;
  min-height: clamp(90px, 18vh, 158px);
  padding: clamp(12px, 2vw, 24px);
  text-align: left;
  font: inherit;
  color: var(--text-main);
  background: var(--btn-primary-bg);
  border: 2px solid var(--border-color);
  border-radius: var(--radius-element);
  cursor: pointer;
}
.layout-options strong { font-size: clamp(1.12rem, 2vw, 1.5rem); }
.layout-options span { line-height: 1.4; }
.layout-options button:hover:enabled { box-shadow: var(--shadow-box); }
.layout-options button:disabled { opacity: .55; cursor: not-allowed; }
.layout-options .magic-book-option {
  color: #fff2d1;
  border-color: #94713b;
  background: linear-gradient(140deg, #472645, #221a33 75%);
  box-shadow: inset 0 0 0 3px #d8ae6345;
}
.layout-options .magic-book-option strong::before { content: '✦'; margin-inline-end: .45em; color: #f6cf7e; }
.adaptive-mode .play-rail {
  color: #fff2d1;
  background: #30213b;
  border-color: #ad8647;
  box-shadow: 4px 5px 0 #1d1326;
}
.adaptive-mode .play-rail dd { color: #ffdf9b; }
.adaptive-mode .play-rail .back-btn { color: #fff2d1; background: #61364b; text-decoration: none; }
.sentence-playing {
  width: 100%;
  max-width: none;
  min-height: 100dvh;
  display: grid;
  grid-template-columns: clamp(136px, 12vw, 206px) minmax(0, 1fr);
  gap: clamp(10px, 1.5vw, 24px);
  align-content: start;
  align-items: start;
  padding: var(--board-gap);
}
.play-rail {
  position: sticky;
  top: .75rem;
  padding: .8rem;
  min-width: 0;
  background: var(--box-bg);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-element);
  box-shadow: var(--shadow-box);
}
.play-rail h1 { margin: 0 0 .7rem; font-size: clamp(.9rem, 1.8vw, 1.35rem); line-height: 1.3; }
.rail-stats { display: grid; gap: .6rem; margin: 0 0 1rem; }
.rail-stats dt { font-size: .85rem; }
.rail-stats dd { margin: .1rem 0 0; font-weight: 800; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.play-rail .back-btn { display: block; padding: .45rem; text-align: center; overflow-wrap: anywhere; }
.adaptive-board {
  --book-paper: #fcf0ce;
  --book-cover: #3f2640;
  --book-spine: #916434;
  --book-ink: #352133;
  position: relative;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  align-items: stretch;
  padding: 5px 7px 10px;
  border: 2px solid #b38a4f;
  border-radius: 18px 18px 12px 12px;
  background: linear-gradient(120deg, #59324c, var(--book-cover) 45%, #24172c);
  box-shadow: 0 4px 0 #e5ca91, 0 7px 0 var(--book-cover), 0 12px 18px #22152c44;
}
.adaptive-board .card-group { min-width: 0; padding: clamp(.5rem, 1.6vw, 1.25rem); color: var(--book-ink); background: radial-gradient(ellipse at top, #fff7e3, var(--book-paper) 75%, #edd2a0); }
.adaptive-board .sentences { border-radius: 12px 4px 16px 7px; box-shadow: inset -11px 0 12px -12px #0008; }
.adaptive-board .words { border-radius: 4px 12px 7px 16px; box-shadow: inset 11px 0 12px -12px #0008; }
.adaptive-board .card-group h2 {
  margin: 0 0 .65rem;
  padding-bottom: .45rem;
  border-bottom: 3px double var(--book-spine);
  color: var(--book-ink);
  font-family: Georgia, serif;
  font-size: clamp(1.05rem, 2vw, 1.35rem);
}
.adaptive-board .card-group h2::before { content: '✧'; margin-inline-end: .45em; color: #775022; }
.adaptive-board .card {
  color: var(--book-ink);
  background: #fff8e5;
  border-color: #896334;
  box-shadow: 0 2px 0 var(--book-spine);
}
.adaptive-board .card:hover:not(:disabled), .adaptive-board .card:focus-visible {
  outline: 2px solid #79527f;
  outline-offset: 2px;
}
.adaptive-board .card.selected {
  color: #2d1b31;
  background: #ffdc8c;
  border-color: #81502b;
  box-shadow: 0 0 12px #b8793966;
}

.adaptive-board .card-group {
  display: grid;
  grid-template-rows: auto 1fr;
}

.sentence-mode .adaptive-board .card-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: minmax(clamp(94px, calc((100dvh - 124px) / 4), 205px), 1fr);
}

.adaptive-board .card.zh-card { text-align: left; justify-content: flex-start; }
.selected-sentence { display: none; }
.brick-board { min-width: 0; }
.brick-penalties { display: inline-block; font-weight: 700; }
.brick-instructions { margin: 0 0 .65rem; font-size: clamp(.95rem, 1.3vw, 1.15rem); line-height: 1.4; }
.brick-questions {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: clamp(4px, .75dvh, 10px);
  min-height: calc(100dvh - 82px - 2 * var(--board-gap));
  grid-auto-rows: minmax(0, auto);
}

@media (max-width: 700px) {
  .sentence-mode {
    --sentence-size: clamp(1rem, 3.5vw, 1.2rem);
    --board-gap: 7px;
  }

  .sentence-playing {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--board-gap);
    padding-bottom: max(.75rem, env(safe-area-inset-bottom));
  }

  .play-rail {
    position: static;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: .4rem .65rem;
    padding: .5rem .65rem;
  }

  .play-rail h1 { margin: 0; font-size: 1rem; }
  .rail-stats { display: flex; flex-wrap: wrap; gap: .25rem .65rem; margin: 0; }
  .rail-stats > div { display: flex; align-items: baseline; gap: .25rem; }
  .rail-stats dd { margin: 0; }
  .play-rail .back-btn { display: grid; place-items: center; min-height: 44px; box-sizing: border-box; font-size: .875rem; }

  .sentence-playing:not(.adaptive-mode) .card-grid { grid-auto-rows: minmax(80px, auto); }

  .adaptive-board {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    padding: 4px 4px 7px;
    border-radius: 8px 16px 9px 8px;
  }

  .adaptive-board .card-group { display: block; }
  .adaptive-board .sentences { border-radius: 4px 12px 0 0; box-shadow: inset 7px 0 8px -8px #0007; }
  .sentence-mode .adaptive-board .sentences .card-grid { grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(50px, auto); }

  .adaptive-board .words {
    position: sticky;
    bottom: 0;
    z-index: 2;
    background: var(--book-paper);
    border-top: 1px solid var(--book-spine);
    border-radius: 0 0 6px 4px;
    padding: .5rem .5rem max(.5rem, env(safe-area-inset-bottom));
    box-shadow: 0 -5px 10px #0002;
  }

  .adaptive-board .words h2 { font-size: 1rem; margin: 0 0 .4rem; }
  .sentence-mode .adaptive-board .words .card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: minmax(44px, auto); }
  .selected-sentence { display: block; margin: 0 0 .4rem; overflow-wrap: anywhere; font-size: var(--sentence-size); }

  .brick-questions { min-height: 0; gap: 8px; }
}

@media (max-width: 520px) {
  .sentence-playing:not(.adaptive-mode) .card-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-height: 480px) and (max-width: 700px) {
  .adaptive-board .words { position: static; }
}

.vocabulary-book.sentence-playing {
  --sentence-size: clamp(1rem, 1.55vw, 1.2rem);
  --board-gap: 8px;
  grid-template-columns: clamp(128px, 14vw, 152px) minmax(0, 1fr);
}

@media (min-width: 701px) {
  .vocabulary-book.sentence-playing {
    --sentence-size: clamp(1.0625rem, 1.55vw, 1.375rem);
    max-width: clamp(1100px, 90vw, 1320px);
    padding-block-start: clamp(10px, 3.5dvh, 34px);
  }
}

.vocabulary-book .adaptive-board .card-group { padding: clamp(.65rem, 1.25vw, .95rem); }

.sentence-mode.vocabulary-book .adaptive-board .card-grid {
  grid-auto-rows: minmax(clamp(52px, 15dvh, 144px), 1fr);
}

.sentence-mode.vocabulary-book .adaptive-board .card:is(.zh-card, .en-card) {
  justify-content: center;
  padding: .45rem .6rem;
  text-align: center;
}

@media (max-width: 700px) {
  .vocabulary-book.sentence-playing { grid-template-columns: minmax(0, 1fr); }

  .sentence-mode.vocabulary-book .adaptive-board :is(.sentences, .words) .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: minmax(44px, auto);
  }
}
</style>
