import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeFromClass, initializeGradeAccessSettings, resolveGradeAccessSettings, resolveTarotGradeRule } from '../lib/grade-access-settings.js';

test('grade settings keep independent rules and preserve legacy defaults', () => {
  const settings = { theme_mode: 'always_on', theme_favorites: ['theme-retro'], bgm_mode: 'always_off', tarot_unlock_count: 10, tarot_unlock_score: 60,
    grade_access_settings: { '8': { theme_mode: 'achievement_unlock' } },
    tarot_grade_rules: { '9': { count: 5, score: 80 } } };
  const grades = initializeGradeAccessSettings(settings);
  assert.equal(grades['7'].theme_mode, 'always_on');
  assert.equal(grades['8'].theme_mode, 'achievement_unlock');
  grades['7'].theme_mode = 'always_off';
  grades['7'].theme_favorites.push('theme-dark');
  assert.equal(grades['9'].theme_mode, 'always_on');
  assert.deepEqual(grades['9'].theme_favorites, ['theme-retro']);
  assert.equal(gradeFromClass('807'), '8');
  assert.equal(resolveGradeAccessSettings(settings, '807').theme_mode, 'achievement_unlock');
  assert.equal(resolveGradeAccessSettings(settings, '901').theme_mode, 'always_on');
  assert.deepEqual(resolveTarotGradeRule(settings, '901'), { count: 5, score: 80 });
  assert.deepEqual(resolveTarotGradeRule(settings, '701'), { count: 10, score: 60 });
});
