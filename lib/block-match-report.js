import { isEnglishVocabularyStat } from './english-word-stat.js';

export const VOCABULARY_BLOCK_GAME = '單字方塊消消樂';
export const SENTENCE_BLOCK_GAME = '方塊消消樂 改';
export const UNKNOWN_BLOCK_MODE = 'unknown';
export const BLOCK_MODES = [
  { value: 'classic', label: '經典配對' },
  { value: 'adaptive', label: '單字魔法書' },
  { value: 'bricks', label: '消去三磚' }
];
// 加入 play_mode 欄位之前的成績沒有模式資料，不可猜測。
export const BLOCK_MODE_FILTERS = [
  { value: '', label: '全部模式' }, ...BLOCK_MODES, { value: UNKNOWN_BLOCK_MODE, label: '未記錄模式' }
];
export const BLOCK_RECORD_SORTS = [
  { value: 'newest', label: '時間：新到舊' },
  { value: 'oldest', label: '時間：舊到新' },
  { value: 'score-desc', label: '分數：高到低' },
  { value: 'score-asc', label: '分數：低到高' },
  { value: 'seconds-asc', label: '耗時：短到長' },
  { value: 'seconds-desc', label: '耗時：長到短' }
];

export const isBlockGame = gameType => [VOCABULARY_BLOCK_GAME, SENTENCE_BLOCK_GAME].includes(gameType);
export const blockModeOf = record => BLOCK_MODES.some(mode => mode.value === record?.play_mode) ? record.play_mode : UNKNOWN_BLOCK_MODE;
export const blockModeLabel = record => BLOCK_MODE_FILTERS.find(mode => mode.value === blockModeOf(record)).label;
export const matchesBlockMode = (record, mode) => !mode || blockModeOf(record) === mode;

// 日期輸入值以使用者當地時區解讀，結束日包含整天。
export function blockDateBounds(from, to) {
  const start = from ? new Date(`${from}T00:00:00`) : null;
  const end = to ? new Date(`${to}T00:00:00`) : null;
  if (end) end.setDate(end.getDate() + 1);
  return { start: start?.toISOString() || '', end: end?.toISOString() || '' };
}

export function dateInputValue(daysAgo = 0, now = new Date()) {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

const time = record => Date.parse(record.played_at) || 0;
const compareNumbers = (field, direction) => (a, b) => {
  const missingA = a[field] == null, missingB = b[field] == null;
  if (missingA || missingB) return missingA - missingB || time(b) - time(a);
  return direction * (a[field] - b[field]) || time(b) - time(a);
};
const comparators = {
  newest: (a, b) => time(b) - time(a),
  oldest: (a, b) => time(a) - time(b),
  'score-desc': compareNumbers('score', -1),
  'score-asc': compareNumbers('score', 1),
  'seconds-asc': compareNumbers('time_taken_seconds', 1),
  'seconds-desc': compareNumbers('time_taken_seconds', -1)
};

export function filterBlockRecords(records, filters, inClass = () => true) {
  return records.filter(record => matchesBlockMode(record, filters.mode)
    && (!filters.version || record.version === filters.version)
    && (!filters.volume || record.volume === filters.volume)
    && (!filters.unit || record.unit_played === filters.unit)
    && inClass(record)
  ).sort(comparators[filters.sort] || comparators.newest);
}

const average = values => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

export function summarizeBlockRecords(records, wordLimit = 5) {
  const words = new Map();
  for (const record of records) {
    // 每局每個單字只計一次，與存檔時的 wrong_words 定義一致。
    const wrong = new Set(String(record.wrong_words || '').split(',').map(word => word.trim()).filter(isEnglishVocabularyStat));
    for (const word of wrong) words.set(word, (words.get(word) || 0) + 1);
  }
  const numbers = field => records.map(record => record[field]).filter(Number.isFinite);
  return {
    players: new Set(records.map(record => record.student_id)).size,
    rounds: records.length,
    averageScore: average(numbers('score')),
    averageSeconds: average(numbers('time_taken_seconds')),
    wrongWords: [...words].map(([word, rounds]) => ({ word, rounds }))
      .sort((a, b) => b.rounds - a.rounds || a.word.localeCompare(b.word)).slice(0, wordLimit)
  };
}

// 三種模式固定並列；有舊成績時才多列未記錄模式。已選定模式時只列該模式。
export function summarizeBlockModes(records, selectedMode = '') {
  const summarize = mode => ({ ...mode, ...summarizeBlockRecords(records.filter(record => matchesBlockMode(record, mode.value))) });
  if (selectedMode) return BLOCK_MODE_FILTERS.filter(mode => mode.value === selectedMode).map(summarize);
  return BLOCK_MODE_FILTERS.map(summarize).filter(mode => mode.value !== UNKNOWN_BLOCK_MODE || mode.rounds > 0);
}

// Supabase 可能限制單次回傳筆數，逐頁讀到沒有資料為止。
export async function loadAllPages(buildQuery, isCurrent = () => true, pageSize = 1000) {
  const rows = [];
  while (isCurrent()) {
    const { data, error } = await buildQuery().range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
  }
  return rows;
}

// 正式資料庫尚未加入 play_mode 時，仍要保住學生成績。
export async function insertBlockRecord(insert, record) {
  const result = await insert(record);
  if (!['PGRST204', '42703'].includes(result.error?.code) || !result.error.message?.includes('play_mode')) return result;
  const { play_mode: _mode, ...legacyRecord } = record;
  return insert(legacyRecord);
}
