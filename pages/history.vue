<script setup>
import { ref, onMounted, computed } from 'vue';
import { REPORT_GAMES, VERB_MONOPOLY_TYPES as verbMonopolyTypes, filterGameType, recordOutcome, recordWords } from '~/lib/game-report';
import { BLOCK_MODE_FILTERS, blockModeLabel, isBlockGame, loadAllPages, matchesBlockMode } from '~/lib/block-match-report';

const supabase = useSupabaseClient();
const studentCookie = useCookie('currentStudent');
const historyRecords = ref([]);
const isLoading = ref(true);
const loadError = ref('');
let request = 0;
const selectedBlockMode = ref('');
const shownRecords = computed(() => isBlockGame(selectedGameType.value)
  ? historyRecords.value.filter(record => matchesBlockMode(record, selectedBlockMode.value)) : historyRecords.value);

const route = useRoute();
const selectedGameType = ref(REPORT_GAMES.some(item => item.type === route.query.game) ? route.query.game : '單字方塊消消樂');

// 🌟 統一定義所有 PvP 對戰遊戲
const pvpGames = ['單字大富翁（雙人）', '單字皮卡丘排球（雙人）', '單字憤怒鳥（雙人）', '單字方塊陣', '單字吞食天地', '單字塔羅21點', '單字塔羅鍊金術', '單字塔羅UNO對決', '動詞對戰大師'];

const fetchHistory = async () => {
  if (!studentCookie.value) return;
  const current = ++request;
  const isCurrent = () => current === request;
  isLoading.value = true;
  loadError.value = '';
  historyRecords.value = [];
  try {
    const rows = await loadAllPages(() => filterGameType(supabase.from('game_records').select('*'), selectedGameType.value)
      .eq('student_id', studentCookie.value.id).order('played_at', { ascending: false }).order('id', { ascending: false }), isCurrent);
    if (isCurrent()) historyRecords.value = rows;
  } catch (error) {
    console.error('歷史紀錄讀取失敗', error);
    if (isCurrent()) loadError.value = '紀錄讀取失敗，請重新整理。';
  } finally {
    if (isCurrent()) isLoading.value = false;
  }
};

onMounted(() => {
  if (!studentCookie.value) navigateTo('/');
  else fetchHistory();
});

const formatDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
};

const formatIntervals = (jsonObj) => {
  if (!jsonObj) return [];
  let parsedObj = jsonObj;
  if (typeof jsonObj === 'string') { try { parsedObj = JSON.parse(jsonObj); } catch (e) { return []; } }
  return Object.entries(parsedObj)
    .filter(([word, time]) => time !== null && time !== undefined && time !== '' && !isNaN(parseFloat(time)))
    .map(([word, time]) => ({ word, time: parseFloat(time) })).sort((a, b) => b.time - a.time);
};

const rangeLabel = item => verbMonopolyTypes.includes(item.game_type) || !item.version
  ? item.unit_played : `${item.version} ${item.volume || ''} - ${item.unit_played}`;
// 口說評量的 correct_words 是明細資料，改列出說對的單字。
const correctText = item => String(item.correct_words || '').startsWith('SPEAKING_V2:')
  ? [...new Set(recordWords(item).correct)].join(', ') : item.correct_words;

// 🌟 解析對戰結果
const getBattleResult = recordOutcome;

// 🌟 計算對戰總計
const pvpTotalWins = computed(() => historyRecords.value.filter(r => getBattleResult(r) === '勝').length);
const pvpTotalLosses = computed(() => historyRecords.value.filter(r => getBattleResult(r) === '敗').length);
const pvpTotalEscapes = computed(() => historyRecords.value.filter(r => getBattleResult(r) === '逃').length);
</script>

<template>
  <div class="history-container">
    <div class="header-box retro-element">
      <h1>📊 我的學習紀錄</h1>
      <p v-if="studentCookie">👤 {{ studentCookie.name }} ({{ studentCookie.isAnon ? '匿名訪客' : studentCookie.class }})</p>
    </div>
    <div class="top-nav"><NuxtLink to="/" class="retro-btn back-btn">← 回首頁</NuxtLink></div>

    <div class="filter-box retro-element">
<div class="game-type-tabs">
        <button v-for="item in REPORT_GAMES" :key="item.type" class="type-btn" :class="{ active: selectedGameType === item.type }" @click="selectedGameType = item.type; fetchHistory()">{{ item.label }}</button>
      </div>
      <div v-if="isBlockGame(selectedGameType)" class="mode-tabs" role="group" aria-label="遊戲模式">
        <button v-for="mode in BLOCK_MODE_FILTERS" :key="mode.value" type="button" class="type-btn" :class="{ active: selectedBlockMode === mode.value }" :aria-pressed="selectedBlockMode === mode.value" @click="selectedBlockMode = mode.value">{{ mode.label }}</button>
      </div>
    </div>

    <div v-if="pvpGames.includes(selectedGameType) && historyRecords.length > 0" class="pvp-summary-box retro-element">
      <h3>⚔️ 個人對戰總成績</h3>
      <div class="pvp-stats">
        <div class="p-stat win">🏆 {{ pvpTotalWins }} 勝</div>
        <div class="p-stat lose">💀 {{ pvpTotalLosses }} 敗</div>
        <div v-if="['單字大富翁（雙人）', '單字皮卡丘排球（雙人）', '單字憤怒鳥（雙人）'].includes(selectedGameType)" class="p-stat">🤝 {{ historyRecords.filter(r => getBattleResult(r) === '平').length }} 平</div>
        <div class="p-stat escape">🏃 {{ pvpTotalEscapes }} 逃</div>
      </div>
    </div>

    <p v-if="isLoading" class="loading-msg">⏳ 紀錄讀取中...</p>
    <p v-else-if="loadError" class="empty-msg retro-element" role="alert">{{ loadError }}</p>
    <div v-else-if="historyRecords.length === 0" class="empty-msg retro-element">目前還沒有「{{ selectedGameType }}」的紀錄喔！趕快去挑戰吧！</div>
    <div v-else-if="shownRecords.length === 0" class="empty-msg retro-element">這個模式還沒有紀錄。</div>

    <div class="history-list" v-else>
      <div class="history-card retro-element" v-for="item in shownRecords" :key="item.id">
        <div class="card-header">
          <span class="unit-badge">{{ rangeLabel(item) }}<template v-if="isBlockGame(selectedGameType)">｜{{ blockModeLabel(item) }}</template></span>
          <span class="time-text">{{ formatDateTime(item.played_at) }}</span>
        </div>
        <div class="card-body">
          <div class="score-section">
            
            <div class="score-circle" v-if="pvpGames.includes(item.game_type)">
              <strong v-if="getBattleResult(item) === '勝'" style="color:#4caf50; font-size:2.5rem;">勝</strong>
              <strong v-else-if="getBattleResult(item) === '敗'" style="color:#f44336; font-size:2.5rem;">敗</strong>
              <strong v-else-if="getBattleResult(item) === '逃'" style="color:#ff9800; font-size:2.5rem;">逃</strong>
              <strong v-else-if="getBattleResult(item) === '平'">平</strong>
              <strong v-else>-</strong>
              <small v-if="getBattleResult(item) !== ''">戰果</small>
            </div>
            <div class="score-circle" v-else>
              <strong>{{ item.score }}</strong><small>分</small>
            </div>

            <div class="stats-text">
              <p v-if="item.game_type === '單字大富翁'">🏘️ 分數＝結算現金 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字開心農場'">🌻 每答對一題得 10 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字異世界悠閒農莊'">✧ 每答對一題得 10 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字模擬動物園'">🦁 動物園經營與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字便利商店'">🏪 便利商店經營與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字小朋友下樓梯'">🪜 下樓梯與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字馬戲團'">🎪 馬戲演出與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字Candy Crush'">🍬 糖果消除與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字地鐵跑酷'">🚇 跑酷與單字：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字鍊金工房'">⚗️ 每答對一題得 10 分 · 第 {{ item.attempt_number || 1 }} 次 · ❌ {{ item.mistakes || 0 }} 次</p>
              <p v-if="item.game_type === '單字鐵路旅遊高手'">🚂 經營分：{{ item.score }} · 第 {{ item.attempt_number || 1 }} 次 · ❌ {{ item.mistakes || 0 }} 次</p>
              <p v-if="verbMonopolyTypes.includes(item.game_type)">🏘️ 動詞變化購地 · 分數＝結算現金 · 第 {{ item.attempt_number || 1 }} 次</p>
              <p v-if="item.game_type === '單字大富翁（雙人）'">🏘️ 結算現金：{{ item.score }} 分 · 第 {{ item.attempt_number || 1 }} 次 · ❌ {{ item.mistakes || 0 }} 次</p>
              <p v-if="item.game_type === '單字皮卡丘排球（雙人）'">🏐 對戰與拼字：{{ item.score }} 分 · ❌ {{ item.mistakes || 0 }} 次</p>
              <p v-if="item.game_type === '單字憤怒鳥（雙人）'">🐦 射擊與拼字：{{ item.score }} 分 · ❌ {{ item.mistakes || 0 }} 次</p>
              <p>⏱️ 花費時間：{{ item.time_taken_seconds ?? item.time_spent ?? 0 }} 秒</p>
              <p v-if="item.mistakes !== null && !pvpGames.includes(item.game_type)">❌ 錯誤次數：{{ item.mistakes }} 次</p>
            </div>
          </div>
          
          <div class="words-section">
            <div v-if="item.game_type === '單字方塊陣' || item.game_type === '單字吞食天地'" class="word-box correct" style="font-size: 1.1rem;">
              <strong>📝 戰況紀錄：</strong>{{ item.correct_words }}
            </div>
            
            <template v-else>
              <div v-if="item.wrong_words" class="word-box wrong"><strong>⚠️ {{ verbMonopolyTypes.includes(item.game_type) ? '待加強動詞' : '待加強單字' }}：</strong>{{ item.wrong_words }}</div>
              <div v-if="correctText(item)" class="word-box correct"><strong>🌟 {{ verbMonopolyTypes.includes(item.game_type) ? '答對動詞' : '戰況與熟練單字' }}：</strong>{{ correctText(item) }}</div>
              <div v-if="item.word_intervals && Object.keys(item.word_intervals).length > 0" class="word-box intervals"><strong>⏱️ 各單字耗時：</strong>
                <span v-for="i in formatIntervals(item.word_intervals)" :key="i.word" class="time-tag">{{ i.word }}({{ i.time }}s)</span>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.history-container { padding: 20px; max-width: 800px; margin: 0 auto; box-sizing: border-box; }
.header-box { background: var(--box-bg); border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); padding: 20px; text-align: center; margin-bottom: 20px; box-shadow: var(--shadow-box); }
.header-box h1 { margin: 0 0 5px 0; color: var(--text-main); font-weight: 900; }
.header-box p { margin: 0; font-weight: bold; color: var(--text-muted); }

.top-nav { margin-bottom: 20px; }
.retro-btn { display: inline-block; padding: 10px 20px; background: var(--btn-secondary-bg); color: var(--btn-secondary-text); text-decoration: none; font-weight: 900; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); box-shadow: var(--shadow-btn); transition: all 0.15s; }
.retro-btn:active { transform: var(--transform-active); box-shadow: var(--shadow-btn-active); }

.filter-box { background: var(--tab-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); padding: 15px; margin-bottom: 25px; box-shadow: var(--shadow-btn); }
.game-type-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.mode-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-color); }
.type-btn { flex: 1; min-width: 18%; padding: 10px 5px; font-size: 0.9rem; font-weight: 900; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); cursor: pointer; box-shadow: var(--shadow-btn); background: var(--box-bg); color: var(--text-main); transition: all 0.2s; }
.type-btn.active { background: var(--tab-active-bg); color: var(--tab-active-text); transform: var(--transform-active); box-shadow: var(--shadow-btn-active); }

/* 🌟 對戰專屬總計看板 CSS */
.pvp-summary-box { background: #333; color: white; padding: 15px; border-radius: 10px; margin-bottom: 20px; text-align: center; border: 4px solid var(--border-color);}
.pvp-summary-box h3 { margin: 0 0 10px 0; color: #ffeb3b; }
.pvp-stats { display: flex; justify-content: center; gap: 15px; font-size: 1.2rem; font-weight: bold; flex-wrap: wrap;}
.p-stat { padding: 5px 15px; border-radius: 8px; background: #222; border: 2px solid #555;}
.p-stat.win { color: #4caf50; border-color: #4caf50;}
.p-stat.lose { color: #f44336; border-color: #f44336;}
.p-stat.escape { color: #ff9800; border-color: #ff9800;}

.loading-msg, .empty-msg { text-align: center; font-weight: bold; font-size: 1.2rem; padding: 30px; }
.empty-msg { background: var(--box-bg); border: 2px dashed var(--border-color); border-radius: var(--radius-element); color: var(--text-muted); }

.history-list { display: flex; flex-direction: column; gap: 20px; }
.history-card { background: var(--box-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-box); padding: 20px; box-shadow: var(--shadow-box); }
.card-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px dashed var(--border-color); padding-bottom: 10px; margin-bottom: 15px; }
.unit-badge { background: var(--text-main); color: var(--box-bg); padding: 4px 10px; border-radius: 12px; font-weight: 900; font-size: 0.9rem; }
.time-text { color: var(--text-muted); font-weight: bold; font-size: 0.9rem; }

.card-body { display: flex; flex-direction: column; gap: 15px; }
@media (min-width: 600px) { .card-body { flex-direction: row; } }

.score-section { display: flex; align-items: center; gap: 20px; min-width: 250px; }
.score-circle { width: 80px; height: 80px; border-radius: 50%; border: 4px solid var(--danger-color); display: flex; flex-direction: column; justify-content: center; align-items: center; color: var(--danger-color); }
.score-circle strong { font-size: 2rem; font-weight: 900; line-height: 1; }
.stats-text p { margin: 5px 0; font-weight: bold; color: var(--text-main); font-size: 0.95rem; }

.words-section { flex: 1; display: flex; flex-direction: column; gap: 8px; background: var(--tab-bg); padding: 15px; border-radius: var(--radius-element); border: 1px dashed var(--border-color); justify-content: center;}
.word-box { font-size: 0.95rem; line-height: 1.5; }
.word-box.wrong { color: var(--danger-color); }
.word-box.correct { color: var(--success-color); }
.word-box.intervals { color: var(--text-muted); font-size: 0.85rem; border-top: 1px dashed var(--border-color); padding-top: 8px; margin-top: 5px; }
.time-tag { display: inline-block; background: var(--info-bg); padding: 2px 6px; border-radius: 4px; margin: 2px; color: var(--text-main); font-weight: bold; border: 1px solid var(--border-color); }
</style>
