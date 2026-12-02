const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
const volumeValue = value => {
  const text = clean(value).toUpperCase();
  const match = text.match(/(B|E|BOOK|冊\s*第?|第\s*)\s*(\d{1,2})/);
  return match ? `${match[1] === 'E' ? 'E' : 'B'}${Number(match[2])}` : '';
};
const unitValue = value => {
  const text = clean(value).toUpperCase();
  if (/GET\s*READY|課前準備/.test(text)) return 'Get Ready';
  if (text === 'CF') return 'CF';
  const match = text.match(/(?:U|UNIT|LESSON|L|課\s*第?|第\s*)\s*(\d{1,2})/);
  return match ? `U${Number(match[1])}` : '';
};
const headerWord = /^(?:英文|單字|word|english|vocabulary|詞彙)$/i;
const englishWord = /^[A-Za-z][A-Za-z0-9\s'’\-./()!?…&,]*$/;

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
  const sourceLines = String(text || '').split(/\r?\n/);
  const alignedLines = [];
  for (let index = 0; index < sourceLines.length; index++) {
    const line = sourceLines[index];
    const scope = line.match(/\b[1-6]-(?:\d{1,2}|CF)\b/);
    // PDF.js 有時將同一表格列的英文與中文拆成相鄰兩行。
    if (scope && !/[\u3400-\u9fff]/.test(line.slice(0, scope.index))) {
      const next = sourceLines[index + 1] || '';
      const meaning = next.split(/\t+|\s{2,}/).map(clean).find(part => /[\u3400-\u9fff]/.test(part) || /^…/.test(part));
      if (meaning && !/^(?:應用字彙|認識字彙|一字多義)$/.test(meaning)) {
        alignedLines.push(`${line.slice(0, scope.index)}  ${meaning}  ${scope[0]}`);
        index++;
        continue;
      }
    }
    alignedLines.push(line);
  }
  const rows = alignedLines.map(line => {
    const trimmed = line.trim();
    // 佳音／翰林總表：單字、詞性、解釋、冊次單元（1-1）、字彙分類。
    const publisherScope = trimmed.match(/\b([1-6])-(\d{1,2}|CF)\b/);
    if (publisherScope) {
      const beforeScope = trimmed.slice(0, publisherScope.index).trim();
      const columns = beforeScope.split(/\t+|\s{2,}/).filter(Boolean);
      let word = columns[0] || '';
      let meaning = columns[1] || '';
      if (/^\([a-z.]+\)/i.test(meaning)) meaning = columns[2] || '';
      if (word && meaning) return [`B${publisherScope[1]}`, publisherScope[2] === 'CF' ? 'CF' : `U${Number(publisherScope[2])}`, word, meaning];
    }
    const separated = trimmed.split(/\t+|\s{2,}|\s*[，,|｜]\s*/).filter(Boolean);
    if (separated.length > 1) return separated;
    const bilingual = trimmed.match(/^([A-Za-z][A-Za-z\s'’\-./]*?)\s+([\u3400-\u9fff].*)$/);
    return bilingual ? [bilingual[1], bilingual[2]] : [trimmed];
  });
  return normalizeVocabularyRows(rows, fallbackVolume);
}

const fixedHeaders = {
  volume: ['volume', 'book', '冊次', '冊數'],
  unit: ['unit', 'lesson', '課次', '單元'],
  en_us: ['en_us', 'english', 'word', '英文', '單字'],
  zh_tw: ['zh_tw', 'chinese', 'meaning', '中文', '解釋', '釋義']
};

export function normalizeFixedVocabularyRows(rows) {
  if (!Array.isArray(rows) || !rows.length) return { words: [], errors: [{ line: 1, text: '沒有資料' }] };
  const header = rows[0].map(value => clean(value).toLowerCase().replace(/^\ufeff/, ''));
  const columns = Object.fromEntries(Object.entries(fixedHeaders).map(([field, names]) => [field, header.findIndex(value => names.includes(value))]));
  if (Object.values(columns).some(index => index < 0)) return { words: [], errors: [{ line: 1, text: '第一列需要 volume,unit,en_us,zh_tw 四個欄位（或冊次、課次、英文、中文）。' }] };
  const words = [];
  const errors = [];
  const seen = new Set();
  rows.slice(1).forEach((row, index) => {
    if (!row.some(value => clean(value))) return;
    const volume = volumeValue(row[columns.volume]);
    const rawUnit = clean(row[columns.unit]).toUpperCase();
    const unit = rawUnit === 'CF' ? 'CF' : unitValue(row[columns.unit]);
    const en_us = clean(row[columns.en_us]);
    const zh_tw = clean(row[columns.zh_tw]);
    const line = index + 2;
    if (!volume || !unit || !englishWord.test(en_us) || !zh_tw) {
      errors.push({ line, text: `${row.join(' | ')}（請檢查冊次、課次、英文與中文）` });
      return;
    }
    const id = `${volume}|${unit}|${en_us.toLowerCase()}`;
    if (seen.has(id)) { errors.push({ line, text: `${en_us} 在 ${volume} ${unit} 重複，請合併釋義後再匯入。` }); return; }
    seen.add(id);
    words.push({ volume, unit, en_us, zh_tw });
  });
  return { words, errors };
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

export const normalizeHeadword = value => clean(value).normalize('NFKC').toLowerCase()
  .replace(/[‐‑‒–—-]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

const lessonSort = (a, b) => {
  const parse = value => {
    const [book, unit] = value.split('|');
    const bookNumber = Number(book?.slice(1)) || 999;
    const unitNumber = unit === 'GET READY' ? 0 : /^U\d+$/.test(unit) ? Number(unit.slice(1)) : 999;
    return [book?.[0] === 'B' ? 0 : 1, bookNumber, unitNumber];
  };
  const left = parse(a), right = parse(b);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2] || a.localeCompare(b);
};

export function compareVocabularyByUnit(newWords, oldWords) {
  const scopeKey = row => `${clean(row.volume).toUpperCase()}|${clean(row.unit).toUpperCase()}`;
  const names = rows => new Set(rows.map(row => normalizeHeadword(row.en_us)).filter(Boolean));
  const newGlobal = names(newWords), oldGlobal = names(oldWords);
  const lessons = [...new Set([...newWords, ...oldWords].map(scopeKey))].sort(lessonSort);
  const units = lessons.map(key => {
    const old = oldWords.filter(row => scopeKey(row) === key);
    const current = newWords.filter(row => scopeKey(row) === key);
    const oldMap = new Map(old.map(row => [normalizeHeadword(row.en_us), row]));
    const newMap = new Map(current.map(row => [normalizeHeadword(row.en_us), row]));
    const rows = [...new Set([...oldMap.keys(), ...newMap.keys()])].filter(Boolean).sort().map(id => {
      const previous = oldMap.get(id) || null;
      const next = newMap.get(id) || null;
      const status = previous && next ? 'same' : previous ? (newGlobal.has(id) ? 'moved-out' : 'removed') : (oldGlobal.has(id) ? 'moved-in' : 'added');
      return { key: id, old: previous, new: next, status };
    });
    const [volume, unit] = key.split('|');
    return { volume, unit, oldCount: oldMap.size, newCount: newMap.size, rows,
      added: rows.filter(row => row.status === 'added').length,
      removed: rows.filter(row => row.status === 'removed').length,
      movedIn: rows.filter(row => row.status === 'moved-in').length,
      movedOut: rows.filter(row => row.status === 'moved-out').length };
  });
  const addedWords = [...newGlobal].filter(id => !oldGlobal.has(id)).length;
  const removedWords = [...oldGlobal].filter(id => !newGlobal.has(id)).length;
  const movedWords = new Set(units.flatMap(unit => unit.rows.filter(row => row.status === 'moved-in' || row.status === 'moved-out').map(row => row.key))).size;
  return { units, oldCount: oldGlobal.size, newCount: newGlobal.size, addedWords, removedWords, movedWords,
    totalChanged: addedWords + removedWords + movedWords };
}
