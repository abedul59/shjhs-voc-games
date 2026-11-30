import { resolveVocabularyUnits, resolveVocabularyVolumes } from './vocabulary-catalog.js';

export const farmLessonKey = lesson => `${lesson.version}|${lesson.volume}|${lesson.unit}`;
export const farmPolicyTableMissing = error => ['42P01', 'PGRST205'].includes(error?.code);
export function farmLessonAllowed(policy, lesson) {
  if (!policy || policy.mode === 'all') return true;
  const listed = Array.isArray(policy.units) ? policy.units : [];
  if (listed.includes(farmLessonKey(lesson))) return policy.mode === 'allow';
  const keys = resolveVocabularyVolumes(lesson.volume).flatMap(volume => resolveVocabularyUnits(lesson.unit)
    .map(unit => farmLessonKey({ version: lesson.version, volume, unit })));
  return policy.mode === 'allow' ? keys.every(key => listed.includes(key)) : keys.every(key => !listed.includes(key));
}
