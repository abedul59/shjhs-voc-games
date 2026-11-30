import test from 'node:test';
import assert from 'node:assert/strict';
import { adminDailyPassword } from '../lib/admin-daily-password.js';
import { canTeacherUseAdminPath } from '../lib/admin-feature-permissions.js';

test('administrator password uses the Taiwan date and 59 suffix', () => {
  assert.equal(adminDailyPassword(new Date('2026-11-29T15:59:59Z')), '26112959');
  assert.equal(adminDailyPassword(new Date('2026-11-29T16:00:00Z')), '26113059');
});

test('automation hub reuses the two existing tool permissions', () => {
  const hub = '/admin/automation-engineering';
  assert.equal(canTeacherUseAdminPath(hub, ['vocab-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(`${hub}/`, ['vocab-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['regular-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(hub, []), false);
  assert.equal(canTeacherUseAdminPath('/admin/vocab-exam-generator', ['regular-exam-generator']), false);
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-scope-reviewer', ['regular-exam-generator']), true);
});
