import test from 'node:test';
import assert from 'node:assert/strict';
import { RELAYS, WORLD_BOUNDS, createBattleState, stepBattle } from '../src/rules.js';

test('three uninterrupted relay charges start the boss phase', () => {
  const state = createBattleState({ mode: 'campaign' });
  for (const relay of RELAYS) {
    state.status = 'playing';
    state.player.health = state.player.maxHealth;
    state.enemies = state.enemies.filter(enemy => enemy.health > 0);
    state.player.x = relay.x;
    state.player.z = relay.z;
    for (let tick = 0; tick < 242; tick += 1) stepBattle(state, {}, 1 / 60);
  }
  assert.equal(state.mission.phase, 'boss');
  assert.equal(state.status, 'playing', `status=${state.status} health=${state.player.health} enemies=${state.enemies.map(e=>e.kind)}`);
  assert.equal(state.enemies.length, 1);
  assert.equal(state.enemies[0].kind, 'boss');
});

test('entering the boss phase clears ordinary bugs and spawns only the boss', () => {
  const state = createBattleState({ mode: 'campaign' });
  state.elapsed = 30;
  state.enemies.push(
    { id: 901, kind: 'worker', health: 10, maxHealth: 10, x: 0, z: 0, radius: 0.5, speed: 0, damage: 0, score: 0, reward: 0, color: 0, fireInterval: 1, fireTimer: 1, hitFlash: 0 },
    { id: 902, kind: 'swarm', health: 8, maxHealth: 8, x: 1, z: 1, radius: 0.4, speed: 0, damage: 0, score: 0, reward: 0, color: 0, fireInterval: 1, fireTimer: 1, hitFlash: 0 },
  );
  state.mission.phase = 'boss';
  state.mission.repaired = 3;
  stepBattle(state, {}, 1 / 60);
  assert.equal(state.enemies.length, 1);
  assert.equal(state.enemies[0].kind, 'boss');
});

test('early difficulty stays within the tuned range and later growth continues', () => {
  const state = createBattleState({ mode: 'endless' });
  const early = { ...state.difficulty };
  for (let tick = 0; tick < 180 * 30; tick += 1) stepBattle(state, {}, 1 / 60);
  assert.ok(early.enemySpeedMultiplier <= 0.82);
  assert.ok(early.spawnIntervalMultiplier >= 1.2);
  assert.ok(early.damageMultiplier <= 0.78);
  assert.ok(state.difficulty.healthMultiplier > 1.2);
});

test('campaign victory requires the boss and endless continues spawning', () => {
  const campaign = createBattleState({ mode: 'campaign' });
  stepBattle(campaign, {}, 1 / 60);
  campaign.mission.phase = 'boss';
  assert.equal(stepBattle(campaign, {}, 1 / 60), campaign);
  campaign.enemies[0].health = 1;
  campaign.enemies[0].radius = 5;
  campaign.enemies[0].x = campaign.player.x;
  campaign.enemies[0].z = campaign.player.z;
  stepBattle(campaign, {}, 1 / 60);
  assert.equal(campaign.status, 'victory', `health=${campaign.enemies[0]?.health} enemies=${campaign.enemies.map(e=>e.kind).join(',')}`);

  const endless = createBattleState({ mode: 'endless' });
  for (let tick = 0; tick < 180; tick += 1) stepBattle(endless, {}, 1 / 60);
  assert.equal(endless.status, 'playing');
});

test('player movement stays inside the world bounds', () => {
  const state = createBattleState({ mode: 'endless' });
  for (let tick = 0; tick < 600; tick += 1) {
    stepBattle(state, { move: { x: 1, y: 1 } }, 1 / 60);
  }
  assert.ok(state.player.x <= WORLD_BOUNDS.maxX);
  assert.ok(state.player.z <= WORLD_BOUNDS.maxZ);
});
