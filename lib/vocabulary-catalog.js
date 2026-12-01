import { isNamedVocabularyVersion, vocabularyVersionLabel } from './vocabulary-version-names.js';

const PREFIX = '@vocabulary-catalog:';
export const UNIT_RANGES = ['U1+U2', 'U3+U4', 'U5+U6'];
export const BOOK_RANGES = Array.from({ length: 6 }, (_, index) => `B${index + 1}全冊`);
export const VOLUME_RANGES = ['B1+B2', 'B3+B4', 'B5+B6'];
export const RANGE_OPTIONS = [...UNIT_RANGES, ...BOOK_RANGES, ...VOLUME_RANGES];

export function readVocabularyCatalog(lockedUnits = []) {
  const entry = (lockedUnits || []).find(value => typeof value === 'string' && value.startsWith(PREFIX));
  if (!entry) return null;
  try {
    const value = JSON.parse(entry.slice(PREFIX.length));
    const ranges = Array.isArray(value.ranges) ? value.ranges.filter(item => RANGE_OPTIONS.includes(item)) : [];
    if (value.schemaVersion !== 2) {
      for (const range of RANGE_OPTIONS) {
        if (!['U1+U2', 'B1全冊'].includes(range) && !ranges.includes(range)) ranges.push(range);
      }
    }
    return {
      versions: Array.isArray(value.versions) ? value.versions.filter(item => typeof item === 'string') : [],
      ranges,
      names: value.names && typeof value.names === 'object' && !Array.isArray(value.names)
        ? Object.fromEntries(Object.entries(value.names).filter(([key, name]) => typeof key === 'string' && typeof name === 'string' && name.trim()).map(([key, name]) => [key, name.trim().slice(0, 60)])) : {}
    };
  } catch { return null; }
}

export function writeVocabularyCatalog(lockedUnits = [], catalog) {
  return [...(lockedUnits || []).filter(value => typeof value === 'string' && !value.startsWith(PREFIX)),
    PREFIX + JSON.stringify({ schemaVersion: 2, versions: catalog.versions, ranges: catalog.ranges, names: catalog.names || {} })];
}

export const catalogVocabularyVersionLabel = (version, catalog) =>
  catalog?.names?.[version]?.trim() || vocabularyVersionLabel(version);

export const visibleVocabularyVersion = (version, catalog) => catalog
  ? catalog.versions.includes(version)
  : !isNamedVocabularyVersion(version);

export const visibleVocabularyUnit = (unit, catalog, volume = '') => {
  if (!catalog) return true;
  if (unit === '全冊' && VOLUME_RANGES.includes(volume)) return Boolean(catalog?.ranges.includes(volume));
  if (RANGE_OPTIONS.includes(unit)) return Boolean(catalog?.ranges.includes(unit));
  return true;
};

export function resolveVocabularyUnits(unit) {
  if (unit === '全冊' || BOOK_RANGES.includes(unit)) return ['Get Ready', ...Array.from({ length: 20 }, (_, index) => `U${index + 1}`), 'CF'];
  if (UNIT_RANGES.includes(unit)) return unit.split('+');
  return [unit];
}

export function resolveVocabularyVolumes(volume) {
  if (VOLUME_RANGES.includes(volume)) return volume.split('+');
  return [volume];
}
