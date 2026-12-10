export const schoolGrades = ['7', '8', '9'];

export function gradeFromClass(className) {
  const match = String(className || '').match(/^([789])/);
  return match?.[1] || null;
}

const accessFields = [
  'theme_mode', 'theme_favorites', 'theme_task_version', 'theme_task_volume', 'theme_task_unit', 'theme_task_count', 'theme_task_score',
  'bgm_mode', 'bgm_task_version', 'bgm_task_volume', 'bgm_task_unit', 'bgm_task_count', 'bgm_task_score',
  'school_days', 'school_start_time', 'school_end_time'
];

export function legacyAccessSettings(settings = {}) {
  return Object.fromEntries(accessFields.map(field => [field, settings[field]]));
}

export function initializeGradeAccessSettings(settings = {}) {
  const fallback = legacyAccessSettings(settings);
  return Object.fromEntries(schoolGrades.map(grade => [grade, {
    ...Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value])),
    ...(settings.grade_access_settings?.[grade] || {})
  }]));
}

export function resolveGradeAccessSettings(settings = {}, className) {
  const grade = gradeFromClass(className);
  return { ...settings, ...(grade ? settings.grade_access_settings?.[grade] : null) };
}

export function resolveTarotGradeRule(settings = {}, className) {
  const grade = gradeFromClass(className);
  const rule = grade ? settings.tarot_grade_rules?.[grade] : null;
  return {
    count: Math.max(1, Number(rule?.count || settings.tarot_unlock_count || 10)),
    score: Number(rule?.score ?? settings.tarot_unlock_score ?? 60)
  };
}
