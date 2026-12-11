import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adminFeatureGroups, adminFeatureLinks, canTeacherUseAdminPath, defaultTeacherFeatureIds, migrateLegacyTeacherFeatureIds, teacherFeatureSelectionMarker } from '../lib/admin-feature-permissions.js';

test('teacher settings follow dashboard sections without changing saved permission IDs', () => {
  assert.deepEqual(adminFeatureGroups.map(group => group.id), ['reports', 'exams', 'vocabulary', 'games']);
  assert.equal(new Set(adminFeatureGroups.flatMap(group => group.features.map(feature => feature.id))).size, 33);
  assert.equal(defaultTeacherFeatureIds.length, 14);
  assert.equal(defaultTeacherFeatureIds.includes('regular-exam-generator'), true);
});

test('old combined exam permissions keep both tools until the new selection is saved', () => {
  assert.deepEqual(migrateLegacyTeacherFeatureIds(['vocab-exam-generator', 'regular-exam-generator'], []), [
    'vocab-exam-generator', 'regular-exam-generator', 'makeup-exam-generator', 'vocabulary-scope-reviewer'
  ]);
  assert.deepEqual(migrateLegacyTeacherFeatureIds(['vocab-exam-generator', teacherFeatureSelectionMarker], []), ['vocab-exam-generator']);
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

test('teacher feature list includes every dashboard link and its grouped tools', () => {
  const features = adminFeatureGroups.flatMap(group => group.features);
  const links = features.flatMap(adminFeatureLinks);
  for (const link of links) assert.equal(canTeacherUseAdminPath(link.path, [link.id]), true, link.path);
  assert.equal(links.some(link => link.path === '/admin/student-vocabulary-mastery' && link.label.includes('診斷簿')), true);
});

test('every teacher feature page enforces route permission middleware', () => {
  const paths = adminFeatureGroups.flatMap(group => [
    ...group.features.flatMap(feature => adminFeatureLinks(feature).map(link => link.path)),
    ...(group.hub ? [group.hub.path] : [])
  ]);
  for (const path of paths) {
    const page = readFileSync(new URL(`../pages${path}.vue`, import.meta.url), 'utf8');
    assert.match(page, /definePageMeta\(\{\s*middleware:\s*['"]auth['"]\s*\}\)/, path);
  }
});
