export const NAMED_VOCABULARY_PREFIX = '版本庫｜';
export const namedVocabularyVersion = name => `${NAMED_VOCABULARY_PREFIX}${String(name || '').trim()}`;
export const isNamedVocabularyVersion = version => String(version || '').startsWith(NAMED_VOCABULARY_PREFIX);
export const vocabularyVersionLabel = version => isNamedVocabularyVersion(version)
  ? `${String(version).slice(NAMED_VOCABULARY_PREFIX.length)}（命名版本）`
  : version;
