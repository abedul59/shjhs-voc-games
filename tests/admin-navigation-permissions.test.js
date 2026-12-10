import test from 'node:test';
import assert from 'node:assert/strict';
import { adminFeatureGroups, canTeacherUseAdminPath, defaultTeacherFeatureIds } from '../lib/admin-feature-permissions.js';

test('teacher settings follow dashboard sections without changing saved permission IDs', () => {
  assert.deepEqual(adminFeatureGroups.map(group => group.id), ['reports', 'exams', 'vocabulary', 'games']);
  assert.equal(new Set(adminFeatureGroups.flatMap(group => group.features.map(feature => feature.id))).size, 31);
  assert.equal(defaultTeacherFeatureIds.length, 12);
  assert.equal(defaultTeacherFeatureIds.includes('regular-exam-generator'), true);
});

test('holiday homework permission opens the generator and automation hub', () => {
  assert.equal(canTeacherUseAdminPath('/admin/holiday-homework-generator', ['holiday-homework-generator']), true);
  assert.equal(canTeacherUseAdminPath('/admin/automation-engineering', ['holiday-homework-generator']), true);
  assert.equal(canTeacherUseAdminPath('/admin/holiday-homework-generator', []), false);
});

test('speaking hub requires one speaking permission and only authorized managers open', () => {
  const features = ['speakno2-manager'];
  assert.equal(canTeacherUseAdminPath('/admin/speaking-management', features), true);
  assert.equal(canTeacherUseAdminPath('/admin/speakno2-manager', features), true);
  assert.equal(canTeacherUseAdminPath('/admin/speakno1-manager', features), false);
  assert.equal(canTeacherUseAdminPath('/admin/speaking-management', []), false);
});

test('vocabulary comparison shares the word bank permission', () => {
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-version-reviewer', ['vocabularies']), true);
  assert.equal(canTeacherUseAdminPath('/admin/vocabulary-version-reviewer', []), false);
});

test('student vocabulary preview follows the existing answer analysis permission', () => {
  assert.equal(canTeacherUseAdminPath('/admin/student-vocabulary-mastery', ['stats']), true);
  assert.equal(canTeacherUseAdminPath('/admin/student-vocabulary-mastery', []), false);
});
