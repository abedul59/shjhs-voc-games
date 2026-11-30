const clean = value => String(value ?? '').trim();

export const normalizeVocabularyEnglish = value => clean(value).toLocaleLowerCase('en-US')
  .replace(/[’‘]/g, "'").replace(/[^a-z0-9]+/g, ' ').trim();

export const normalizeVocabularyMeaning = value => clean(value)
  .replace(/[\s\p{P}\p{S}]/gu, '').toLocaleLowerCase('zh-TW');

export const hasCompleteExample = row => Boolean(clean(row?.example_en) && clean(row?.example_zh));
export const hasAnyExample = row => Boolean(clean(row?.example_en) || clean(row?.example_zh));

export function buildVocabularyExampleReusePreview(sourceRows, targetRows) {
  const sourceByWord = new Map();
  for (const row of sourceRows) {
    const key = normalizeVocabularyEnglish(row.en_us);
    if (!key) continue;
    sourceByWord.set(key, [...(sourceByWord.get(key) || []), row]);
  }

  const rows = [];
  const unmatched = [];
  const counts = { total: targetRows.length, existing: 0, partial: 0, noMatch: 0, noExample: 0, ready: 0, review: 0 };
  for (const target of targetRows) {
    if (hasCompleteExample(target)) { counts.existing++; continue; }
    if (hasAnyExample(target)) { counts.partial++; continue; }
    const matched = sourceByWord.get(normalizeVocabularyEnglish(target.en_us)) || [];
    if (!matched.length) { counts.noMatch++; unmatched.push({ target, status: '113 版沒有相同英文單字' }); continue; }
    const optionsBySentence = new Map();
    for (const source of matched.filter(hasCompleteExample)) {
      const key = `${clean(source.example_en)}\u0000${clean(source.example_zh)}`;
      const current = optionsBySentence.get(key);
      const score = Number(normalizeVocabularyMeaning(source.zh_tw) === normalizeVocabularyMeaning(target.zh_tw)) * 4
        + Number(source.volume === target.volume) * 2 + Number(source.unit === target.unit && source.volume === target.volume);
      if (!current || score > current.score) optionsBySentence.set(key, { source, score });
    }
    const options = [...optionsBySentence.values()].sort((left, right) => right.score - left.score).map(item => item.source);
    if (!options.length) { counts.noExample++; unmatched.push({ target, status: '113 版沒有完整中英文例句' }); continue; }

    const sameMeaning = options.filter(source => normalizeVocabularyMeaning(source.zh_tw) === normalizeVocabularyMeaning(target.zh_tw));
    const sameLesson = sameMeaning.filter(source => source.volume === target.volume && source.unit === target.unit);
    const preferred = sameLesson.length === 1 ? sameLesson[0] : sameMeaning.length === 1 ? sameMeaning[0] : null;
    const ready = Boolean(preferred);
    counts[ready ? 'ready' : 'review']++;
    rows.push({
      target,
      options,
      sourceId: preferred?.id ?? null,
      selected: ready,
      status: ready ? '可直接沿用' : sameMeaning.length ? '來源例句不只一種' : '中文釋義不同，請核對'
    });
  }
  return { rows, counts, unmatched };
}
