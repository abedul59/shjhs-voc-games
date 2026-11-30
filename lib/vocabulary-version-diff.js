const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
const volumeValue = value => {
  const text = clean(value).toUpperCase();
  const match = text.match(/(B|E|BOOK|冊\s*第?|第\s*)\s*(\d{1,2})/);
  return match ? `${match[1] === 'E' ? 'E' : 'B'}${Number(match[2])}` : '';
};
const unitValue = value => {
  const text = clean(value).toUpperCase();
  if (/GET\s*READY|課前準備/.test(text)) return 'Get Ready';
  const match = text.match(/(?:U|UNIT|LESSON|L|課\s*第?|第\s*)\s*(\d{1,2})/);
  return match ? `U${Number(match[1])}` : '';
};
const headerWord = /^(?:英文|單字|word|english|vocabulary|詞彙)$/i;
const englishWord = /^[A-Za-z][A-Za-z\s'’\-./]*$/;

export function normalizeVocabularyRows(rows, fallbackVolume = '') {
  let volume = volumeValue(fallbackVolume);
  let unit = '';
  const words = [];
  const skipped = [];
  rows.forEach((row, index) => {
    const cells = row.map(clean);
    const joined = cells.join(' ');
    volume = volumeValue(cells[0]) || volumeValue(joined.match(/(?:B|E|BOOK|冊\s*第?|第\s*)\s*\d{1,2}/i)?.[0]) || volume;
    unit = unitValue(cells[0]) || unitValue(joined.match(/(?:U|UNIT|LESSON|L|課\s*第?|第\s*)\s*\d{1,2}/i)?.[0]) || unit;
    if (cells.length === 1 && (volumeValue(cells[0]) || unitValue(cells[0]))) return;
    let word = '';
    let meaning = '';
    if (cells.length >= 4 && volumeValue(cells[0]) && unitValue(cells[1])) {
      volume = volumeValue(cells[0]); unit = unitValue(cells[1]); word = cells[2]; meaning = cells[3];
    } else if (cells.length >= 3 && unitValue(cells[0])) {
      unit = unitValue(cells[0]); word = cells[1]; meaning = cells[2];
    } else if (cells.length >= 2) {
      word = cells[0]; meaning = cells[1];
    } else {
      const match = cells[0]?.match(/^([A-Za-z][A-Za-z\s'’\-./]*?)\s{2,}(.+)$/);
      if (match) { word = match[1]; meaning = match[2]; }
    }
    if (headerWord.test(word) || !word && !meaning) return;
    if (!englishWord.test(word) || !meaning || !volume || !unit) {
      if (/[A-Za-z\u3400-\u9fff]/.test(joined)) skipped.push({ line: index + 1, text: joined });
      return;
    }
    words.push({ volume, unit, en_us: word, zh_tw: meaning });
  });
  return { words, skipped };
}

export function parseVocabularyText(text, fallbackVolume = '') {
  const rows = String(text || '').split(/\r?\n/).map(line => {
    const trimmed = line.trim();
    const separated = trimmed.split(/\t+|\s{2,}|\s*[，,|｜]\s*/).filter(Boolean);
    if (separated.length > 1) return separated;
    const bilingual = trimmed.match(/^([A-Za-z][A-Za-z\s'’\-./]*?)\s+([\u3400-\u9fff].*)$/);
    return bilingual ? [bilingual[1], bilingual[2]] : [trimmed];
  });
  return normalizeVocabularyRows(rows, fallbackVolume);
}

export function compareVocabularyLists(reference, database) {
  const key = row => `${clean(row.volume).toUpperCase()}|${clean(row.unit).toUpperCase()}|${clean(row.en_us).toLowerCase()}`;
  const name = row => clean(row.en_us).toLowerCase();
  const db = new Map(database.map(row => [key(row), row]));
  const ref = new Map(reference.map(row => [key(row), row]));
  const byName = new Map();
  database.forEach(row => { const list = byName.get(name(row)) || []; list.push(row); byName.set(name(row), list); });
  const results = [];
  ref.forEach((row, id) => {
    const existing = db.get(id);
    if (existing) {
      if (clean(existing.zh_tw) !== clean(row.zh_tw)) results.push({ type: '釋義變更', ...row, previous: clean(existing.zh_tw) });
    } else {
      const elsewhere = byName.get(name(row))?.find(other => !ref.has(key(other)));
      if (elsewhere) results.push({ type: '課次異動', ...row, previous: `${elsewhere.volume} ${elsewhere.unit}／${elsewhere.zh_tw}` });
      else results.push({ type: '總表新增', ...row, previous: '' });
    }
  });
  db.forEach((row, id) => {
    if (!ref.has(id) && !results.some(result => result.type === '課次異動' && name(result) === name(row))) results.push({ type: '資料庫獨有', ...row, previous: '' });
  });
  return results.sort((a, b) => `${a.volume}${a.unit}${a.en_us}`.localeCompare(`${b.volume}${b.unit}${b.en_us}`, 'en'));
}
