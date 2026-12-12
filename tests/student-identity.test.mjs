import test from 'node:test';
import assert from 'node:assert/strict';
import { findStudentForLogin, phaseOneSchoolIdClasses } from '../lib/student-identity.js';

const roster = [
  { student_id: '70101', school_student_id: '1150001', class_name: '801', seat_number: 12, pin_code: '1234' },
  { student_id: '70202', school_student_id: '1150002', class_name: '702', seat_number: '02', pin_code: '5678' },
  { student_id: '71001', school_student_id: '1150240', class_name: '710', seat_number: '01', pin_code: '9012' }
];

function fakeSupabase() {
  const filters = [];
  const query = {
    select: () => query,
    eq: (field, value) => { filters.push(row => String(row[field]) === String(value)); return query; },
    in: (field, values) => { filters.push(row => values.includes(String(row[field]))); return query; },
    maybeSingle: async () => {
      const matches = roster.filter(row => filters.every(filter => filter(row)));
      return matches.length === 1 ? { data: matches[0], error: null } : { data: null, error: matches.length > 1 ? Error('ambiguous') : null };
    }
  };
  return { from: table => { assert.equal(table, 'students'); return query; } };
}

test('班級和座號更動後，登入仍取得原有遊戲紀錄識別碼', async () => {
  const { data } = await findStudentForLogin(fakeSupabase(), { mode: 'class_seat', className: '801', seatNumber: '12', pin: '1234' });
  assert.equal(data?.student_id, '70101');
});

test('正式學號與班級座號指向同一名七年級學生', async () => {
  const byNumber = await findStudentForLogin(fakeSupabase(), { mode: 'school_student_id', schoolStudentId: '1150002', pin: '5678' });
  const bySeat = await findStudentForLogin(fakeSupabase(), { mode: 'class_seat', className: '702', seatNumber: 2, pin: '5678' });
  assert.equal(byNumber.data?.student_id, bySeat.data?.student_id);
});

test('第一階段正式學號只開放 701 至 709 班', async () => {
  assert.deepEqual([phaseOneSchoolIdClasses[0], phaseOneSchoolIdClasses.at(-1)], ['701', '709']);
  const result = await findStudentForLogin(fakeSupabase(), { mode: 'school_student_id', schoolStudentId: '1150001', pin: '1234' });
  assert.equal(result.data, null);
  const excluded = await findStudentForLogin(fakeSupabase(), { mode: 'school_student_id', schoolStudentId: '1150240', pin: '9012' });
  assert.equal(excluded.data, null);
});
