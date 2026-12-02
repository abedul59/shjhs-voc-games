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
