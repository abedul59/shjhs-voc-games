import { phaseOneSchoolIdClasses } from './student-identity.js';

// 使用既有 system_settings.locked_units 存放登入政策，避免尚未執行 SQL 時出現半套開關。
export const GRADE7_SCHOOL_ID_ONLY = '@student-login:grade7-school-id-only';

export const grade7SchoolIdOnly = (settings) =>
  settings?.student_number_login_enabled === true &&
  Array.isArray(settings.locked_units) && settings.locked_units.includes(GRADE7_SCHOOL_ID_ONLY);

export const withGrade7SchoolIdOnly = (lockedUnits, enabled) => {
  const rest = (lockedUnits || []).filter(value => value !== GRADE7_SCHOOL_ID_ONLY);
  return enabled ? [...rest, GRADE7_SCHOOL_ID_ONLY] : rest;
};

export const classSeatLoginAllowed = (className, settings) =>
  !grade7SchoolIdOnly(settings) || !phaseOneSchoolIdClasses.includes(String(className));
