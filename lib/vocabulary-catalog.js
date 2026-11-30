import { isNamedVocabularyVersion } from './vocabulary-version-names.js';

const PREFIX = '@vocabulary-catalog:';
export const RANGE_OPTIONS = ['U1+U2', 'B1全冊'];

export function readVocabularyCatalog(lockedUnits = []) {
  const entry = (lockedUnits || []).find(value => typeof value === 'string' && value.startsWith(PREFIX));
  if (!entry) return null;
  try {
    const value = JSON.parse(entry.slice(PREFIX.length));
    return {
      versions: Array.isArray(value.versions) ? value.versions.filter(item => typeof item === 'string') : [],
      ranges: Array.isArray(value.ranges) ? value.ranges.filter(item => RANGE_OPTIONS.includes(item)) : []
    };
  } catch { return null; }
}

export function writeVocabularyCatalog(lockedUnits = [], catalog) {
  return [...(lockedUnits || []).filter(value => typeof value === 'string' && !value.startsWith(PREFIX)),
    PREFIX + JSON.stringify({ versions: catalog.versions, ranges: catalog.ranges })];
}

export const visibleVocabularyVersion = (version, catalog) => catalog
  ? catalog.versions.includes(version)
  : !isNamedVocabularyVersion(version);

export const visibleVocabularyUnit = (unit, catalog) => {
  if (RANGE_OPTIONS.includes(unit)) return Boolean(catalog?.ranges.includes(unit));
  return true;
};

export function resolveVocabularyUnits(unit) {
  if (unit === 'B1全冊') return Array.from({ length: 20 }, (_, index) => `U${index + 1}`);
  if (unit === 'U1+U2') return ['U1', 'U2'];
  return [unit];
}
