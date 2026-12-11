import test from 'node:test';
import assert from 'node:assert/strict';
import { adminDailyPassword } from '../lib/admin-daily-password.js';
import { adminFeatureGroups, adminFeatureLinks, adminHubFeatureIds, canTeacherUseAdminPath } from '../lib/admin-feature-permissions.js';

test('administrator password uses the Taiwan date and 59 suffix', () => {
  assert.equal(adminDailyPassword(new Date('2026-11-29T15:59:59Z')), '26112959');
  assert.equal(adminDailyPassword(new Date('2026-11-29T16:00:00Z')), '26113059');
});

test('automation hub includes every permitted exam and question bank tool', () => {
  const hub = '/admin/automation-engineering';
  assert.equal(canTeacherUseAdminPath(hub, ['vocab-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(`${hub}/`, ['vocab-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['regular-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['makeup-exam-generator']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['vocabulary-scope-reviewer']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['manage-grammar']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['import-exam']), true);
  assert.equal(canTeacherUseAdminPath(hub, ['manage-exam2']), true);
  assert.equal(canTeacherUseAdminPath(hub, []), false);
  assert.equal(canTeacherUseAdminPath('/admin/vocab-exam-generator', ['regular-exam-generator']), false);
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-scope-reviewer', ['regular-exam-generator']), false);
  assert.equal(canTeacherUseAdminPath('/admin/makeup-exam-generator', ['vocab-exam-generator']), false);
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-scope-reviewer', ['vocabulary-scope-reviewer']), true);
  assert.equal(canTeacherUseAdminPath('/admin/makeup-exam-generator', ['makeup-exam-generator']), true);
  const group = adminFeatureGroups.find(item => item.id === 'exams');
  const paths = group.features.filter(feature => adminHubFeatureIds(group).includes(feature.id)).flatMap(adminFeatureLinks).map(link => link.path);
  assert.deepEqual(paths, [
    '/admin/vocab-exam-generator', '/admin/makeup-exam-generator',
    '/admin/regular-exam-generator', '/admin/vocabulary-scope-reviewer',
    '/admin/holiday-homework-generator', '/admin/manage-grammar',
    '/admin/import-exam', '/admin/manage-exam', '/admin/manage-exam2'
  ]);
});
