const PREFIX = '@grammar-version-menu:';

export function readHiddenGrammarVersions(lockedUnits = []) {
  const entry = (lockedUnits || []).find(value => typeof value === 'string' && value.startsWith(PREFIX));
  if (!entry) return [];
  try {
    const names = JSON.parse(entry.slice(PREFIX.length));
    return Array.isArray(names) ? names.filter(name => typeof name === 'string') : [];
  } catch { return []; }
}

export function writeHiddenGrammarVersions(lockedUnits = [], hidden = []) {
  return [...(lockedUnits || []).filter(value => typeof value === 'string' && !value.startsWith(PREFIX)),
    PREFIX + JSON.stringify([...new Set(hidden)])];
}

