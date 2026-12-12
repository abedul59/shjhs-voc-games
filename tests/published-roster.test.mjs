import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePublishedRosterLines, comparePublishedRoster } from '../lib/published-roster.js';

test('解析公告版 701 至 709 班學號，不猜測座號或納入 710', () => {
  const result = parsePublishedRosterLines(['7 1 1150001 王O明 男', '7 10 1150240 李O華 女']);
  assert.deepEqual(result.rows.map(row => row.class_name), ['701']);
  assert.equal(result.candidates, 1);
  assert.equal(result.rows[0].seat_number, undefined);
});

test('公告版遮蔽姓名只作局部核對，不能當成完整名冊', () => {
  const roster = [{ class_name: '701', real_name: '王小明', school_student_id: '1150001' }];
  const matching = comparePublishedRoster(roster, [{ class_name: '701', masked_name: '王O明', school_student_id: '1150001' }]);
  assert.equal(matching.partialMatch, true);
  const wrongName = comparePublishedRoster(roster, [{ class_name: '701', masked_name: '李O明', school_student_id: '1150001' }]);
  assert.equal(wrongName.partialMatch, false);
  assert.equal(wrongName.mismatches.length, 1);
});
