import test from 'node:test';
import assert from 'node:assert/strict';
import { auditStudentRoster, compareOfficialRoster, createReferenceAudit } from '../lib/student-identity-audit.js';
import { classSeatLoginAllowed, grade7SchoolIdOnly, withGrade7SchoolIdOnly } from '../lib/student-login-policy.js';

test('名冊核對檢出缺學號及同班座號重複', () => {
  const result = auditStudentRoster([
    { class_name: '701', seat_number: '01', student_id: 'A', school_student_id: '1150001' },
    { class_name: '701', seat_number: 1, student_id: 'B', school_student_id: '' }
  ]);
  assert.equal(result.seventh, 2);
  assert.equal(result.missingSchoolIds.length, 1);
  assert.equal(result.duplicateSeats.length, 1);
  assert.equal(result.ready, false);
});

test('遊戲紀錄分辨既有內部識別碼、錯用正式學號、匿名與無法對應資料', () => {
  const audit = createReferenceAudit([{ class_name: '701', student_id: 'old-701', school_student_id: '1150001' }]);
  const result = audit.summarize([
    { student_id: 'old-701' }, { student_id: '1150001' }, { student_id: 'missing' }, { student_id: 'anon_123' }
  ]);
  assert.deepEqual([result.linkedSeventh, result.usedSchoolIdAsGameId, result.orphan, result.anonymous], [1, 1, 2, 1]);
});

test('後台政策只關閉七年級班級座號登入，八九年級仍可使用', () => {
  const settings = { student_number_login_enabled: true, locked_units: withGrade7SchoolIdOnly([], true) };
  assert.equal(grade7SchoolIdOnly(settings), true);
  assert.equal(classSeatLoginAllowed('701', settings), false);
  assert.equal(classSeatLoginAllowed('710', settings), true);
  assert.equal(classSeatLoginAllowed('801', settings), true);
  assert.equal(classSeatLoginAllowed('901', settings), true);
  assert.equal(classSeatLoginAllowed('701', { ...settings, student_number_login_enabled: false }), true);
  assert.deepEqual(withGrade7SchoolIdOnly(settings.locked_units, false), []);
});

test('校方名冊逐人比對學號、姓名、班級與座號', () => {
  const db = [{ class_name: '701', seat_number: 1, real_name: '王同學', student_id: 'old-701', school_student_id: '1150001' }];
  const same = compareOfficialRoster(db, [{ class_name: '701', seat_number: '01', real_name: '王同學', school_student_id: '1150001' }]);
  assert.equal(same.ready, true);
  const changed = compareOfficialRoster(db, [{ class_name: '701', seat_number: '02', real_name: '王同學', school_student_id: '1150001' }]);
  assert.equal(changed.ready, false);
  assert.equal(changed.mismatches.length, 1);
});

test('710 班不列入正式學號切換門檻，既有資料仍保留', () => {
  const students = [
    { class_name: '701', seat_number: 1, real_name: '甲同學', student_id: 'old-701', school_student_id: '1150001' },
    { class_name: '710', seat_number: 1, real_name: '乙同學', student_id: 'old-710', school_student_id: '' }
  ];
  const roster = auditStudentRoster(students);
  assert.equal(roster.seventh, 1);
  assert.equal(roster.missingSchoolIds.length, 0);
  assert.equal(roster.ready, true);
  const comparison = compareOfficialRoster(students, [
    { class_name: '701', seat_number: 1, real_name: '甲同學', school_student_id: '1150001' }
  ]);
  assert.equal(comparison.ready, true);
  const unrelatedDuplicate = auditStudentRoster([
    students[0], students[1],
    { ...students[1], real_name: '丙同學', student_id: 'old-710' }
  ]);
  assert.equal(unrelatedDuplicate.ready, true);
  const sharedGameId = auditStudentRoster([
    students[0], { ...students[1], student_id: students[0].student_id }
  ]);
  assert.equal(sharedGameId.duplicateGameIds.length, 1);
  assert.equal(sharedGameId.ready, false);
});
