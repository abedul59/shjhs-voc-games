import { UNIT_RANGES, VOLUME_RANGES } from './vocabulary-catalog.js';

export async function loadVocabularyMenu(supabase) {
  const menu = new Map();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('vocabularies').select('version,volume,unit').order('id').range(from, from + 999);
    if (error) throw error;
    for (const item of data || []) {
      if (item.version && item.volume && item.unit) menu.set(`${item.version}\u0000${item.volume}\u0000${item.unit}`, item);
    }
    if (!data || data.length < 1000) break;
  }
  return [...menu.values()];
}

/** 補上學生首頁可選的組合範圍（U1+U2、B1全冊、B1+B2 全冊），成績也以這些名稱存檔。 */
export function withVocabularyRanges(items) {
  const menu = [...items];
  const keys = new Set(items.map(item => `${item.version}\u0000${item.volume}\u0000${item.unit}`));
  const books = new Map();
  for (const item of items) {
    if (/^B[1-6]$/.test(item.volume) && /^U\d+$/.test(item.unit)) books.set(`${item.version}\u0000${item.volume}`, item);
  }
  for (const item of books.values()) {
    for (const range of UNIT_RANGES) {
      if (range.split('+').every(unit => keys.has(`${item.version}\u0000${item.volume}\u0000${unit}`))) menu.push({ ...item, unit: range });
    }
    menu.push({ ...item, unit: `${item.volume}全冊` });
  }
  for (const version of new Set(items.map(item => item.version))) {
    for (const range of VOLUME_RANGES) {
      if (range.split('+').every(volume => books.has(`${version}\u0000${volume}`))) menu.push({ version, volume: range, unit: '全冊' });
    }
  }
  return menu;
}
