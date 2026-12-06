import assert from 'node:assert/strict';
import test from 'node:test';
import { ENHANCEMENTS, stageProgress, totalLevelEnemies } from '../src/rules.js';
import { GuardGame } from '../src/game.js';

test('enhancement pool offers five named combat upgrades', () => {
  assert.equal(ENHANCEMENTS.length, 5);
  assert.deepEqual([...new Set(ENHANCEMENTS.map(item => item.id))].sort(), ['damage', 'magnet', 'multishot', 'pierce', 'quickreload']);
  for (const item of ENHANCEMENTS) assert.ok(item.name && item.detail && item.icon);
});

test('stage progress includes both waves and starts empty', () => {
  assert.equal(stageProgress(0, 0), 0);
  assert.equal(stageProgress(0, totalLevelEnemies(0)), 100);
  assert.ok(stageProgress(0, 5) < 100);
  assert.ok(stageProgress(5, totalLevelEnemies(5)) < 100);
});

test('level progression resets collected shards', () => {
  const game = Object.create(GuardGame.prototype);
  game.shardsCollected = 7;
  game.resetProgression();
  assert.equal(game.shardsCollected, 0);
});

test('pausing can be toggled but cannot skip a reward selection', () => {
  const game = Object.assign(Object.create(GuardGame.prototype), { state: 'playing', paused: false, pendingRewards: [], firing: true });
  game.togglePause();
  assert.equal(game.paused, true);
  game.togglePause();
  assert.equal(game.paused, false);
  game.pendingRewards = [ENHANCEMENTS[0]];
  game.paused = true;
  game.togglePause();
  assert.equal(game.paused, true);
});
