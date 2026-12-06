import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_CONFIG, RELAYS, WORLD_BOUNDS, createBattleState, stepBattle } from '../src/rules.js';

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

test('endless events cycle through the four pressure families', () => {
  const state = createBattleState({ mode: 'endless', seed: 'event-cycle' });
  state.random = () => 0.75;
  state.enemies = [];
  state.bullets = [];
  state.effects = [];
  state.saltCharges = [];
  state.nextSpawnAfter = Infinity;
  state.player.invulnerableFor = 999;
  const observed = [];
  for (let tick = 0; tick < 340; tick += 1) {
    if (state.event && state.event.cycle === observed.length) observed.push(state.event.name);
    stepBattle(state, {}, 1);
    if (state.status === 'upgrade') state.chooseUpgrade(state.choices[0]);
  }
  assert.deepEqual(observed, ['fog', 'storm', 'meteor', 'queen', 'fog']);
});

test('specialized enemies gain their own rules and scoring', () => {
  const state = createBattleState({ mode: 'endless', seed: 'specialist' });
  state.elapsed = 119;
  state.enemies = [];
  state.enemies.push(
    makeTestEnemy(state, 'tunneler', 0, 0, { buried: 0.01 }),
    makeTestEnemy(state, 'racer', -19, -18),
    makeTestEnemy(state, 'crystal', -16, 0, { covering: true }),
    makeTestEnemy(state, 'weaver', 0, 0, { broodTimer: 0 }),
  );
  const racer = state.enemies[1];
  const crystal = state.enemies[2];
  state.player.x = 0;
  state.player.z = 0;
  state.upgrades.damage = 1;
  state.fireTimer = 10;
  state.player.invulnerableFor = 999;
  state.bullets.push({ x: crystal.x, z: crystal.z, vx: 0, vz: 0, damage: 50, life: 1, hits: new Set() });
  stepBattle(state, {}, 1 / 60);
  assert.equal(crystal.health, ENEMY_CONFIG.crystal.health, 'crystal is protected while covering');
  assert.ok(state.enemies.some(enemy => enemy.kind === 'mite'), 'weaver creates reinforcements');
  crystal.x = -10;
  state.bullets = [{ x: crystal.x, z: crystal.z, vx: 0, vz: 0, damage: 100, life: 1, hits: new Set() }];
  stepBattle(state, {}, 1 / 60);
  assert.ok(!state.enemies.includes(crystal), 'crystal loses cover away from the cliffs');
  assert.equal(state.score, ENEMY_CONFIG.crystal.score);
  assert.ok(racer.x > -19, 'racer sweeps along its shore');
  const tunneler = state.enemies.find(enemy => enemy.kind === 'tunneler');
  assert.ok(tunneler.buried <= 0);
});

test('meteor tide warns before damaging the player', () => {
  const state = createBattleState({ mode: 'endless', seed: 'meteor' });
  state.elapsed = 155;
  state.enemies = [];
  state.nextSpawnAfter = Infinity;
  for (let tick = 0; tick < 90 && !state.effects.some(effect => effect.warning); tick += 1) stepBattle(state, {}, 1 / 60);
  assert.equal(state.event.name, 'meteor');
  assert.ok(state.effects.some(effect => effect.warning));
  const health = state.player.health;
  const firstWarning = state.effects.find(effect => effect.warning);
  state.player.x = firstWarning.x;
  state.player.z = firstWarning.z;
  state.player.invulnerableFor = 0;
  for (let tick = 0; tick < 75 && state.player.health === health; tick += 1) stepBattle(state, {}, 1 / 60);
  assert.ok(state.player.health < health);
});

test('salt charges heal at relays and temporarily improve damage', () => {
  const state = createBattleState({ mode: 'endless', seed: 'salt' });
  state.player.health = 35;
  state.saltTimer = 44;
  state.enemies = [];
  state.nextSpawnAfter = Infinity;
  const before = state.upgrades.damage;
  while (!state.saltCharges.length && state.elapsed < 2) stepBattle(state, {}, 0.5);
  const charge = state.saltCharges[0];
  state.player.x = charge.x;
  state.player.z = charge.z;
  stepBattle(state, {}, 1 / 60);
  assert.equal(state.player.health, 35);
  assert.equal(state.carryingSalt, true);
  assert.equal(state.saltCharges.length, 0);
  state.player.x = RELAYS[0].x;
  state.player.z = RELAYS[0].z;
  stepBattle(state, {}, 1 / 60);
  assert.equal(state.player.health, 70);
  assert.equal(state.carryingSalt, false);
  assert.ok(state.boostTimer > 0);
  for (let tick = 0; tick < 60 * 9; tick += 1) stepBattle(state, {}, 1 / 60);
  assert.equal(state.upgrades.damage, before);
  assert.ok(state.boostTimer <= 0);
});

test('endless failure records score, time and persistent bests', () => {
  const state = createBattleState({ mode: 'endless', seed: 'score' });
  state.player.health = 1;
  state.kills = 5;
  state.score = 74;
  state.elapsed = 61;
  const storage = new Map();
  state.storage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)) };
  state.damage(1);
  assert.equal(state.status, 'defeat');
  assert.equal(state.report.kills, 5);
  assert.equal(state.report.score, 74);
  assert.equal(state.report.bestScore, 74);
  const second = createBattleState({ mode: 'endless' });
  second.storage = state.storage;
  second.elapsed = 120;
  second.damage(100);
  assert.equal(second.report.bestTime, 120);
  assert.equal(second.report.bestScore, 74);
  assert.deepEqual(JSON.parse(storage.get('bugtide3d.best')), { bestTime: 120, bestScore: 74 });
});

test('queen trial spawns a real boss and rewards a kill without ending endless mode', () => {
  const state = createBattleState({ mode: 'endless' });
  state.elapsed = 242;
  stepBattle(state, {}, 0.05);
  const queen = state.enemies.find(enemy => enemy.kind === 'boss');
  assert.ok(queen);
  state.bullets.push({ x: queen.x, z: queen.z, vx: 0, vz: 0, damage: queen.health, life: 1, hits: new Set() });
  stepBattle(state, {}, 0.05);
  assert.equal(state.score, ENEMY_CONFIG.boss.score);
  assert.equal(state.status, 'upgrade');
});

test('storage errors cannot break defeat and campaign does not replace survival records', () => {
  for (const storage of [
    { getItem: () => '{broken', setItem() {} },
    { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } },
    { getItem: () => '{"bestTime":"invalid","bestScore":null}', setItem() {} },
  ]) {
    const state = createBattleState({ mode: 'endless' });
    state.storage = storage;
    state.damage(100);
    assert.equal(state.status, 'defeat');
    assert.equal(state.report.bestScore, 0);
    assert.equal(state.report.bestTime, 0);
  }
  const campaign = createBattleState({ mode: 'campaign' });
  campaign.storage = { getItem() { assert.fail('campaign must not read survival records'); } };
  campaign.damage(100);
  assert.equal(campaign.status, 'defeat');
  assert.equal(campaign.report, undefined);
});

test('event hazards respect pause and cannot replace defeat with an upgrade', () => {
  const state = createBattleState({ mode: 'endless' });
  state.enemies = [];
  state.nextSpawnAfter = Infinity;
  state.effects = [{ id: 'lethal-meteor', x: state.player.x, z: state.player.z, radius: 2, warning: true, life: 0.04, maxLife: 1.2 }];
  state.player.health = 1;
  state.experience = state.experienceToNext;
  state.status = 'upgrade';
  stepBattle(state, {}, 2);
  assert.equal(state.effects[0].life, 0.04);
  assert.equal(state.player.health, 1);
  state.status = 'playing';
  stepBattle(state, {}, 0.05);
  assert.equal(state.status, 'defeat');
});

test('burrowing bugs emerge before they can be targeted and fog has shorter range', () => {
  const state = createBattleState({ mode: 'endless' });
  state.nextSpawnAfter = Infinity;
  state.enemies = [makeTestEnemy(state, 'tunneler', state.player.x + 2, state.player.z, { buried: 0.65 })];
  stepBattle(state, {}, 0.3);
  assert.equal(state.bullets.length, 0);
  assert.equal(state.player.health, 100);
  stepBattle(state, {}, 0.7);
  assert.ok(state.enemies[0].health < ENEMY_CONFIG.tunneler.health);
  state.enemies = [makeTestEnemy(state, 'worker', state.player.x + 12, state.player.z, { speed: 0 })];
  state.bullets = [];
  state.fireTimer = 0;
  stepBattle(state, {}, 0.05);
  assert.equal(state.bullets.length, 0);
  state.event = null;
  stepBattle(state, {}, 0.05);
  assert.equal(state.bullets.length, 1);
});

function makeTestEnemy(state, kind, x, z, extra = {}) {
  const config = ENEMY_CONFIG[kind];
  return {
    id: state.nextEnemyId += 1,
    kind,
    x,
    z,
    radius: config.radius,
    health: config.health,
    maxHealth: config.health,
    speed: config.speed,
    damage: config.damage,
    reward: config.reward,
    score: config.score,
    color: config.color,
    fireInterval: config.interval,
    fireTimer: 10,
    hitFlash: 0,
    ...extra,
  };
}
