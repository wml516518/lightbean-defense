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
  for (let tick = 0; tick < 180 * 30; tick += 1) {
    stepBattle(state, {}, 1 / 60);
    if (state.status === 'upgrade') state.chooseUpgrade(state.choices[0]);
  }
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

test('hostile shots hurt the player, never other bugs', () => {
  const state = createBattleState({ mode: 'endless' });
  const enemy = state.enemies[0];
  Object.assign(enemy, { x: state.player.x, z: state.player.z, speed: 0, fireTimer: 10 });
  const health = enemy.health;
  state.fireTimer = 10;
  state.bullets.push({ x: enemy.x, z: enemy.z, vx: 0, vz: 0, hostile: true, damage: 4, life: 1, hits: new Set() });
  stepBattle(state, {}, 1 / 60);
  assert.equal(enemy.health, health);
  assert.equal(state.player.health, 96);
  assert.equal(state.bullets.length, 0);
});

test('XP unlocks one of three upgrades without advancing the clock during selection', () => {
  const state = createBattleState();
  state.experience = state.experienceToNext;
  stepBattle(state, {}, 1 / 60);
  assert.equal(state.status, 'upgrade');
  assert.equal(state.choices.length, 3);
  const elapsed = state.elapsed;
  stepBattle(state, {}, 1);
  assert.equal(state.elapsed, elapsed);
  assert.equal(state.chooseUpgrade(state.choices[0]), true);
  assert.equal(state.status, 'playing');
  assert.equal(state.level, 2);
});

test('early spawn cadence is gentler than later waves', () => {
  const early = createBattleState({ mode: 'campaign' });
  const late = createBattleState({ mode: 'endless' });
  late.elapsed = 150;
  for (const state of [early, late]) {
    state.nextSpawnAfter = 0;
    stepBattle(state, {}, 1 / 60);
  }
  assert.ok(early.nextSpawnAfter >= 2.4 && early.nextSpawnAfter <= 2.8);
  assert.ok(late.nextSpawnAfter < early.nextSpawnAfter * 0.8);
});

test('a new run can finish the campaign through movement and automatic shooting', () => {
  const state = createBattleState({ mode: 'campaign' });
  let peakOpeningEnemies = 0;
  for (let tick = 0; tick < 3600; tick += 1) {
    const relay = RELAYS[state.mission.repaired];
    const axis = (target, current) => Math.abs(target - current) > 0.9 ? Math.sign(target - current) : 0;
    const circuit = [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
    const move = relay ? { x: axis(relay.x, state.player.x), y: axis(relay.z, state.player.z) }
      : circuit[Math.max(0, Math.floor((state.elapsed - 15) / 2.2)) % circuit.length];
    stepBattle(state, { move }, 1 / 60);
    if (state.status === 'upgrade') state.chooseUpgrade(state.choices[0]);
    if (state.elapsed < 30) peakOpeningEnemies = Math.max(peakOpeningEnemies, state.enemies.length);
    if (state.status !== 'playing') break;
  }
  assert.equal(state.mission.repaired, 3);
  assert.equal(state.status, 'victory');
  assert.ok(peakOpeningEnemies <= 3);
});
