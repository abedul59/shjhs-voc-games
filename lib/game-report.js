import { VOCABULARY_BLOCK_GAME, SENTENCE_BLOCK_GAME } from './block-match-report.js';

// 後台「紀錄報表」「英雄榜」「對錯分析」共用的遊戲清單。
// type 必須與遊戲寫入 game_records.game_type 的文字完全相同；新增遊戲時只需加在這裡。
// - aliases：同一遊戲曾用過的其他名稱。
// - scope: 'all'：紀錄不使用課本的版本／冊數／單元，不需選擇單元即可查看。
// - words: false：遊戲沒有逐字對錯；detail 是可查看詳細分析的後台頁面。
const game = (type, label, options = {}) => ({ type, label, aliases: [], scope: 'lesson', words: true, ...options });
const noLesson = { scope: 'all' };

export const VERB_MONOPOLY_TYPES = ['動詞變化大富翁（八年級）', '動詞變化大富翁（九年級）'];

export const REPORT_GAMES = [
  game('單字大富翁', '🏘️ 大富翁'),
  game('單字開心農場', '🌻 開心農場'),
  game('單字異世界悠閒農莊', '✧ 異世界農莊'),
  game('單字鍊金工房', '⚗️ 鍊金工房'),
  game('單字城市建造家', '🏙️ 城市建造家'),
  game('單字模擬動物園', '🦁 模擬動物園'),
  game('單字小朋友下樓梯', '🪜 小朋友下樓梯'),
  game('單字馬戲團', '🎪 單字馬戲團'),
  game('單字Candy Crush', '🍬 單字 Candy Crush'),
  game('單字地鐵跑酷', '🚇 地鐵跑酷'),
  game('單字便利商店', '🏪 便利商店'),
  game('單字西洋棋', '♔ 西洋棋'),
  game('單字圍棋', '⚫ 圍棋'),
  game('單字象棋', '帥 象棋'),
  game('單字鐵路旅遊高手', '🚂 鐵路旅遊'),
  game(VERB_MONOPOLY_TYPES[0], '🏘️ 動詞大富翁（八）', noLesson),
  game(VERB_MONOPOLY_TYPES[1], '🏘️ 動詞大富翁（九）', noLesson),
  game(VOCABULARY_BLOCK_GAME, '🟦 方塊'),
  game(SENTENCE_BLOCK_GAME, '🧩 方塊消消樂 改'),
  game('單字例句排列組合', '🔤 單字例句排列組合'),
  game('單字神移動', '🔠 移動'),
  game('單字選選樂', '✅ 選擇'),
  game('單字填一填', '⌨️ 填空'),
  game('單字例句神絕配', '📝 例句'),
  game('單字例句順風耳', '🎧 聽力'),
  game('單字拼起來', '🧩 拼圖'),
  game('單字口說測一測', '🎙️ 口說測一測'),
  game('單字填字FUN', '🔠 填字'),
  game('單字複習趣', '✍️ 複習'),
  game('單字撲克牌接龍', '🃏 接龍'),
  game('單字踩地雷', '💣 踩地雷'),
  game('單字9x9數獨', '🔢 數獨'),
  game('單人塔羅21點', '🃏 塔羅21(單)', { aliases: ['單字塔羅21點(單人)'] }),
  game('單字塔羅鍊金術(單人)', '🔮 鍊金術(單)'),
  game('單字塔羅UNO(單人)', '🃏 塔羅UNO(單)'),
  game('單字大富翁（雙人）', '🏘️ 大富翁（雙人）'),
  game('單字方塊陣', '⚔️ 對戰方塊', { words: false }),
  game('單字吞食天地', '🐎 吞食天地', { words: false }),
  game('單字塔羅21點', '🃏 塔羅21(雙)'),
  game('單字塔羅鍊金術', '🔮 鍊金術(雙)'),
  game('單字塔羅UNO對決', '⚔️ 塔羅UNO(雙)'),
  game('單字小精靈', '👻 小精靈'),
  game('單字俄羅斯方塊', '🧱 俄羅斯', { words: false }),
  game('單字皮卡丘排球', '🏐 皮卡排球'),
  game('單字皮卡丘排球（雙人）', '🏐 皮卡排球（雙人）'),
  game('單字彈珠台', '🎰 彈珠台'),
  game('單字憤怒鳥', '🐦 憤怒鳥'),
  game('單字憤怒鳥（雙人）', '🐦 憤怒鳥（雙人）'),
  game('飛鼠單字射擊', '🔫 飛鼠射擊'),
  game('單字無繩式跳繩', '🏃 無繩式跳繩', { words: false }),
  game('單字看圖辨義', '🖼️ 看圖辨義'),
  game('單字音節忍者', '🥷 音節忍者'),
  game('單字搖搖杯', '🧋 搖搖杯'),
  game('單字天平', '⚖️ 天平'),
  game('單字迷宮滾滾球', '🔮 迷宮'),
  game('霍格華茲單字杖', '🪄 單字杖'),
  game('AR實境單字狙擊手', '🔫 狙擊手'),
  game('單字地圖 GO', '🌍 地圖GO'),
  game('英語口說學霸', '🗣️ 口說學霸-多元評量', noLesson),
  game('英語口說學霸2', '📖 口說學霸-朗讀與說故事', noLesson),
  game('英語口說學霸3', '🎤 口說學霸-英語歌唱', noLesson),
  game('KK音標初學/複習趣', '🔤 KK音標', noLesson),
  game('自然發音法初學/複習趣', '🔤 自然發音', noLesson),
  game('仿會考辨識句意', '💯 會考聽力'),
  game('會考閱讀考古學(單題)', '📜 會考閱讀(單題)', { ...noLesson, words: false, detail: '/admin/exam-stats' }),
  game('會考閱讀考古學(題組)', '📜 會考閱讀(題組)', { ...noLesson, words: false, detail: '/admin/exam-stats2' }),
  game('文法遊樂園', '🎡 文法遊樂園', { ...noLesson, words: false, detail: '/admin/grammar-stats' }),
  game('動詞變化大師', '🌀 動詞變化大師', { ...noLesson, words: false, detail: '/admin/verb-mastery' }),
  game('動詞對戰大師', '⚔️ 動詞對戰大師', { ...noLesson, words: false, detail: '/admin/verb-mastery' }),
  game('動詞變化遊樂園', '🎢 動詞變化遊樂園', { ...noLesson, words: false, detail: '/admin/verb-mastery' })
];

export const reportGame = type => REPORT_GAMES.find(item => item.type === type || item.aliases.includes(type)) || game(type, type);
export const needsLesson = type => reportGame(type).scope === 'lesson';

export function filterGameType(query, type) {
  // 早期的方塊消消樂紀錄沒有 game_type。
  if (type === VOCABULARY_BLOCK_GAME) return query.or(`game_type.eq.${VOCABULARY_BLOCK_GAME},game_type.is.null`);
  const { aliases } = reportGame(type);
  return aliases.length ? query.in('game_type', [type, ...aliases]) : query.eq('game_type', type);
}

/** 對戰結果：'勝'、'敗'、'逃'、'平'，沒有則為空字串。 */
export function recordOutcome(record) {
  const text = String(record?.correct_words || '');
  // 「勝:對手」是動詞對戰大師的舊格式。
  for (const mark of ['勝', '敗']) {
    if (text.includes(`【${mark}】`) || text.includes(`結果: ${mark}`) || text.startsWith(`${mark}:`)) return mark;
  }
  if (/【逃】|逃跑|逃走/.test(text)) return '逃';
  return text.startsWith('【平】') ? '平' : '';
}

// 存在 correct_words 內、但不是單字的戰績說明。
const STATUS_TEXT = /結果:|剩餘血量:|【[勝敗逃平]】|^完成單字數[:：]|^跳躍總數[:：]|^方塊分[:：]|^答對 \d|^[勝敗]:/;
const splitWords = value => String(value || '').split(',').map(word => word.trim()).filter(word => word && !STATUS_TEXT.test(word));

function speakingWords(text) {
  const words = value => (String(value || '').toLowerCase().replace(/’/g, "'").match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g) || []);
  try {
    const sentences = JSON.parse(text.slice('SPEAKING_V2:'.length)).sentences || [];
    const correct = [], wrong = [];
    for (const sentence of sentences) {
      const missed = (sentence.missedWords || []).flatMap(words);
      for (const word of words(sentence.target)) {
        const index = missed.indexOf(word);
        if (index < 0) correct.push(word);
        else { missed.splice(index, 1); wrong.push(word); }
      }
    }
    return { correct, wrong };
  } catch { return { correct: [], wrong: [] }; }
}

/** 一筆紀錄中答對與答錯的單字，已排除勝敗與分數說明。 */
export function recordWords(record) {
  const text = String(record?.correct_words || '');
  if (text.startsWith('SPEAKING_V2:')) return speakingWords(text);
  // 更早的口說紀錄只有分項成績文字，沒有單字。
  if (record?.game_type === '英語口說學霸') return { correct: [], wrong: [] };
  return { correct: splitWords(text), wrong: splitWords(record?.wrong_words) };
}

export const isStatusText = text => STATUS_TEXT.test(text);

/** 紀錄中實際出現的單元，供不使用課本範圍的遊戲篩選。 */
export const recordUnits = records => [...new Set(records.map(record => record.unit_played).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
