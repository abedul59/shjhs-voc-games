import { phaseOneSchoolIdClasses } from './student-identity.js';

// 公告版 PDF 只有年級、班級、正式學號與遮蔽姓名；沒有座號或完整姓名。
export function parsePublishedRosterLines(lines) {
  const rows = [];
  let candidates = 0;
  for (const line of lines) {
    const classMatch = line.match(/^\s*7\s+(\d{1,2})\s+/);
    if (!classMatch || !phaseOneSchoolIdClasses.includes(String(700 + Number(classMatch[1])))) continue;
    candidates++;
    const match = line.match(/^\s*7\s+(\d{1,2})\s+(\d{7,12})\s+(\S+)/);
    if (!match) continue;
    const className = String(700 + Number(match[1]));
    rows.push({ class_name: className, school_student_id: match[2], masked_name: match[3] });
  }
  return { rows, candidates };
}

const maskedNameMatches = (masked, real) => {
  const printed = String(masked || '').trim();
  const actual = String(real || '').trim();
  return printed.length === actual.length && [...printed].every((letter, index) =>
    'O○＊*'.includes(letter) || letter === actual[index]);
};

export function comparePublishedRoster(students, rows) {
  const seventh = students.filter(student => phaseOneSchoolIdClasses.includes(String(student.class_name)));
  const bySchoolId = new Map(students.map(student => [String(student.school_student_id || ''), student]));
  const seen = new Set();
  const duplicateIds = [];
  const missingFromDb = [];
  const mismatches = [];
  for (const row of rows) {
    if (seen.has(row.school_student_id)) duplicateIds.push(row.school_student_id);
    seen.add(row.school_student_id);
    const db = bySchoolId.get(row.school_student_id);
    if (!db) missingFromDb.push(row);
    else if (String(db.class_name) !== row.class_name || !maskedNameMatches(row.masked_name, db.real_name)) {
      mismatches.push({ published: row, database: db });
    }
  }
  const extraInDb = seventh.filter(student => !seen.has(String(student.school_student_id || '')));
  return { publishedCount: rows.length, databaseCount: seventh.length, duplicateIds, missingFromDb, mismatches, extraInDb,
    partialMatch: rows.length > 0 && !duplicateIds.length && !missingFromDb.length && !mismatches.length && !extraInDb.length };
}
