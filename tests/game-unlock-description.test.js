import test from 'node:test';
import assert from 'node:assert/strict';
import { unlockProgressText, unlockRequirementText } from '../lib/game-unlock-access.js';

test('unlock goals distinguish both required targets from either target', () => {
  const status = { requiredPlays: 2, requiredScore: 80, playCount: 1, bestScore: 85, rule: { condition_mode: 'both' } };
  assert.equal(unlockRequirementText(status), '累積完成至少 2 次，並且單次最高分至少 80 分');
  assert.match(unlockProgressText(status), /兩者皆須達成/);
  assert.equal(unlockRequirementText({ ...status, rule: { condition_mode: 'either' } }), '累積完成至少 2 次，或單次最高分至少 80 分');
});
