import { phaseOneSchoolIdClasses } from './student-identity.js';

const nonempty = value => String(value ?? '').trim();
const addGroup = (groups, key, row) => {
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
};

export function auditStudentRoster(students) {
  const seventh = students.filter(row => phaseOneSchoolIdClasses.includes(nonempty(row.class_name)));
  const schoolIds = new Map();
  const seats = new Map();
  const gameIds = new Map();
  for (const row of students) {
    const gameId = nonempty(row.student_id);
    const schoolId = nonempty(row.school_student_id);
    const cls = nonempty(row.class_name);
    const seat = Number(row.seat_number);
    if (gameId) addGroup(gameIds, gameId, row);
    if (schoolId) addGroup(schoolIds, schoolId, row);
    if (cls && Number.isInteger(seat) && seat > 0) addGroup(seats, `${cls}|${seat}`, row);
  }
  // 只讓涉及本次切換班級的重複資料阻擋切換；若與 710 共用識別碼仍須阻擋。
  const duplicateValues = groups => [...groups].filter(([, rows]) => rows.length > 1 &&
    rows.some(row => phaseOneSchoolIdClasses.includes(nonempty(row.class_name))))
    .map(([value, rows]) => ({ value, count: rows.length }));
  const missingSchoolIds = seventh.filter(row => !nonempty(row.school_student_id));
  const invalidSchoolIds = seventh.filter(row => nonempty(row.school_student_id) && !/^\d{7,12}$/.test(nonempty(row.school_student_id)));
  const missingGameIds = seventh.filter(row => !nonempty(row.student_id));
  const missingSeats = seventh.filter(row => !Number.isInteger(Number(row.seat_number)) || Number(row.seat_number) < 1);
  const duplicateSchoolIds = duplicateValues(schoolIds);
  const duplicateSeats = duplicateValues(seats);
  const duplicateGameIds = duplicateValues(gameIds);
  return {
    students: students.length, seventh: seventh.length,
    withSchoolId: seventh.length - missingSchoolIds.length,
    missingSchoolIds, invalidSchoolIds, missingGameIds, missingSeats,
    duplicateSchoolIds, duplicateSeats, duplicateGameIds,
    classes: phaseOneSchoolIdClasses.map(cls => ({
      className: cls, total: seventh.filter(row => nonempty(row.class_name) === cls).length,
      withSchoolId: seventh.filter(row => nonempty(row.class_name) === cls && nonempty(row.school_student_id)).length
    })),
    ready: seventh.length > 0 && !missingSchoolIds.length && !invalidSchoolIds.length &&
      !missingGameIds.length && !missingSeats.length && !duplicateSchoolIds.length &&
      !duplicateSeats.length && !duplicateGameIds.length
  };
}

export function createReferenceAudit(students) {
  const byGameId = new Map(students.filter(row => nonempty(row.student_id)).map(row => [nonempty(row.student_id), row]));
  const bySchoolId = new Map(students.filter(row => nonempty(row.school_student_id)).map(row => [nonempty(row.school_student_id), row]));
  return {
    summarize(rows, previous = null) {
      const result = previous || { total: 0, linkedSeventh: 0, linkedOther: 0, anonymous: 0, blank: 0, orphan: 0, usedSchoolIdAsGameId: 0, orphanExamples: [] };
      for (const row of rows) {
        result.total++;
        const id = nonempty(row.student_id);
        if (!id) { result.blank++; continue; }
        if (id.startsWith('anon_')) { result.anonymous++; continue; }
        const student = byGameId.get(id);
        if (student) {
          if (phaseOneSchoolIdClasses.includes(nonempty(student.class_name))) result.linkedSeventh++;
          else result.linkedOther++;
        } else {
          result.orphan++;
          if (bySchoolId.has(id)) result.usedSchoolIdAsGameId++;
          if (result.orphanExamples.length < 10) result.orphanExamples.push(id);
        }
      }
      return result;
    }
  };
}

export function compareOfficialRoster(students, officialRows) {
  const schoolRows = officialRows.filter(row => phaseOneSchoolIdClasses.includes(nonempty(row.class_name)));
  const dbRows = students.filter(row => phaseOneSchoolIdClasses.includes(nonempty(row.class_name)));
  const dbBySchoolId = new Map(dbRows.map(row => [nonempty(row.school_student_id), row]));
  const officialIds = new Map();
  const officialSeats = new Map();
  const invalidRows = [];
  const missingFromDb = [];
  const mismatches = [];
  for (const row of schoolRows) {
    const schoolId = nonempty(row.school_student_id);
    const seat = Number(row.seat_number);
    if (!/^\d{7,12}$/.test(schoolId) || !nonempty(row.real_name) || !Number.isInteger(seat) || seat < 1) invalidRows.push(row);
    if (schoolId) addGroup(officialIds, schoolId, row);
    if (Number.isInteger(seat) && seat > 0) addGroup(officialSeats, `${row.class_name}|${seat}`, row);
    const db = dbBySchoolId.get(schoolId);
    if (!db) missingFromDb.push(row);
    else if (nonempty(db.class_name) !== nonempty(row.class_name) || Number(db.seat_number) !== seat || nonempty(db.real_name) !== nonempty(row.real_name)) {
      mismatches.push({ official: row, database: db });
    }
  }
  const duplicateIds = [...officialIds].filter(([, rows]) => rows.length > 1).map(([value, rows]) => ({ value, count: rows.length }));
  const duplicateSeats = [...officialSeats].filter(([, rows]) => rows.length > 1).map(([value, rows]) => ({ value, count: rows.length }));
  const extraInDb = dbRows.filter(row => !officialIds.has(nonempty(row.school_student_id)));
  return { officialCount: schoolRows.length, databaseCount: dbRows.length, invalidRows, missingFromDb, mismatches, extraInDb, duplicateIds, duplicateSeats,
    ready: schoolRows.length > 0 && !invalidRows.length && !missingFromDb.length && !mismatches.length && !extraInDb.length && !duplicateIds.length && !duplicateSeats.length };
}
