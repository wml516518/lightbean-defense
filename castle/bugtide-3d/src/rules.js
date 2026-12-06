import { createMission } from './mission.js';

export const WORLD_BOUNDS = { minX: -21, minZ: -19, maxX: 21, maxZ: 19 };
export const RELAY_RADIUS = 4.5;
export const REPAIR_SECONDS = 4;
export const RELAYS = [
  { name: '码头中继站', x: -9, z: 5 },
  { name: '防波堤中继站', x: 0, z: -6 },
  { name: '灯塔中继站', x: 10, z: 3 },
];

const ENEMY_KINDS = [
  { kind: 'worker', health: 28, speed: 5.8, damage: 6, radius: 0.58, score: 4, reward: 3, color: 0x55e08a, interval: 0.32 },
  { kind: 'swift', health: 18, speed: 9.1, damage: 6, radius: 0.48, score: 5, reward: 4, color: 0xff6b6b, interval: 0.24 },
  { kind: 'armor', health: 76, speed: 4, damage: 8, radius: 0.78, score: 8, reward: 8, color: 0x9d7bff, interval: 0.5 },
  { kind: 'swarm', health: 12, speed: 8.6, damage: 4, radius: 0.36, score: 3, reward: 2, color: 0xffb648, interval: 0.2 },
  { kind: 'boss', health: 320, speed: 6.4, damage: 14, radius: 1.25, score: 80, reward: 36, color: 0xff8a5a, interval: 0.44 },
];

export const ENEMY_CONFIG = Object.fromEntries(ENEMY_KINDS.map(config => [config.kind, config]));
export const UPGRADES = {
  damage: { name: '过载弹芯', description: '子弹伤害 +35%' },
  fireRate: { name: '快循环机匣', description: '射击速度 +25%' },
  multishot: { name: '分流弹匣', description: '额外发射一枚偏向弹' },
  speed: { name: '轻量护靴', description: '移动速度 +12%' },
  repair: { name: '应急补给', description: '回复 35 点生命' },
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function spawnPosition(random) {
  const side = Math.floor(random() * 4);
  const edge = side === 0 ? WORLD_BOUNDS.minZ : side === 1 ? WORLD_BOUNDS.maxZ : side === 2 ? WORLD_BOUNDS.minX : WORLD_BOUNDS.maxX;
  const along = -8 + random() * 16;
  return side < 2 ? { x: along, z: edge } : { x: edge, z: along };
}

function initialDifficulty(elapsed) {
  const minutes = elapsed / 60;
  const easing = clamp(minutes / 2.2, 0, 1);
  const healthMultiplier = 1 + minutes * 0.56 + minutes * minutes * 0.09;
  return {
    enemySpeedMultiplier: 0.70 + easing * 0.32 + clamp((minutes - 2.2) * 0.09, 0, 0.48),
    spawnIntervalMultiplier: Math.max(0.46, 1.32 - easing * 0.33 - Math.max(0, minutes - 2.2) * 0.09),
    damageMultiplier: 0.72 + easing * 0.28 + Math.max(0, minutes - 2.2) * 0.08,
    healthMultiplier,
  };
}

function randomFactory(seed) {
  let state = Array.from(seed).reduce((value, character) => (value * 31 + character.charCodeAt(0)) % 2147483647, 7);
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function makeEnemy(kind, position, id, difficulty) {
  const config = ENEMY_CONFIG[kind];
  return {
    id,
    kind,
    x: position.x,
    z: position.z,
    radius: config.radius,
    health: Math.max(1, Math.round(config.health * difficulty.healthMultiplier)),
    maxHealth: Math.max(1, Math.round(config.health * difficulty.healthMultiplier)),
    speed: config.speed * difficulty.enemySpeedMultiplier,
    damage: config.damage * difficulty.damageMultiplier,
    reward: config.reward,
    color: config.color,
    fireInterval: config.interval,
    fireTimer: 1.2,
    hitFlash: 0,
    visualId: `enemy-${id}`,
  };
}

function makeBullet(state, x, z, angle, extra = {}) {
  state.nextBulletId += 1;
  const speed = 23;
  return {
    id: state.nextBulletId,
    x,
    z,
    previousX: x,
    previousZ: z,
    vx: Math.cos(angle) * speed,
    vz: Math.sin(angle) * speed,
    life: 1.15,
    pierce: extra.pierce ?? 0,
    damage: extra.damage ?? 11,
    hits: new Set(),
    visualId: `bullet-${state.nextBulletId}`,
  };
}

function targetEnemy(state) {
  let nearest = null;
  let nearestDistance = 14;
  for (const enemy of state.enemies) {
    const distance = Math.hypot(enemy.x - state.player.x, enemy.z - state.player.z);
    if (distance < nearestDistance) {
      nearest = enemy;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function damageEnemy(state, enemy, amount) {
  if (enemy.health <= 0) return;
  enemy.health -= amount;
  enemy.hitFlash = 0.16;
  if (enemy.health > 0) return;
  state.kills += 1;
  state.experience += enemy.reward;
  state.effects.push({ id: enemy.id, x: enemy.x, z: enemy.z, radius: enemy.radius, life: 0.28, maxLife: 0.28 });
  state.enemies = state.enemies.filter(candidate => candidate !== enemy);
  if (enemy.kind === 'boss' && state.mode === 'campaign') state.status = 'victory';
}

function damagePlayer(state, amount) {
  if (state.player.invulnerableFor > 0) return;
  state.player.health = Math.max(0, state.player.health - amount);
  state.player.invulnerableFor = 0.7;
  if (state.player.health === 0) state.status = 'defeat';
}

function updatePlayer(state, input, delta) {
  const move = { x: input.move?.x ?? input.x ?? 0, y: input.move?.y ?? input.y ?? 0 };
  const length = Math.hypot(move.x, move.y);
  if (length > 1) {
    move.x /= length;
    move.y /= length;
  }
  state.player.moving = length > 0.1;
  if (state.player.moving) state.player.heading = Math.atan2(move.x, move.y);
  state.player.x = clamp(state.player.x + move.x * state.player.speed * delta, WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1);
  state.player.z = clamp(state.player.z + move.y * state.player.speed * delta, WORLD_BOUNDS.minZ + 1, WORLD_BOUNDS.maxZ - 1);
  state.player.invulnerableFor = Math.max(0, state.player.invulnerableFor - delta);
}

function updateShooting(state, delta) {
  state.fireTimer = (state.fireTimer ?? 0) - delta;
  const target = targetEnemy(state);
  if (!target) return;
  const baseAngle = Math.atan2(target.z - state.player.z, target.x - state.player.x);
  state.player.heading = Math.PI / 2 - baseAngle;
  if (state.fireTimer > 0) return;
  state.fireTimer = 0.32 / state.upgrades.fireRate;
  for (let shot = 0; shot < state.upgrades.multishot; shot += 1) {
    const angle = baseAngle + (shot === 0 ? 0 : (shot % 2 ? 1 : -1) * Math.ceil(shot / 2) * 0.14);
    state.bullets.push(makeBullet(state, state.player.x, state.player.z, angle, { damage: 12 * state.upgrades.damage }));
  }
}

function hitsAlongPath(bullet, target, padding) {
  const dx = bullet.x - bullet.previousX;
  const dz = bullet.z - bullet.previousZ;
  const lengthSquared = dx * dx + dz * dz;
  const progress = lengthSquared === 0 ? 0 : clamp(((target.x - bullet.previousX) * dx + (target.z - bullet.previousZ) * dz) / lengthSquared, 0, 1);
  return Math.hypot(bullet.previousX + progress * dx - target.x, bullet.previousZ + progress * dz - target.z) < target.radius + padding;
}

function updateBullets(state, delta) {
  for (const bullet of [...state.bullets]) {
    bullet.previousX = bullet.x;
    bullet.previousZ = bullet.z;
    bullet.x += bullet.vx * delta;
    bullet.z += bullet.vz * delta;
    bullet.life -= delta;
    if (bullet.hostile) {
      if (hitsAlongPath(bullet, state.player, 0.15)) {
        damagePlayer(state, bullet.damage);
        bullet.life = 0;
      }
    } else {
      const hit = state.enemies.find(enemy => !bullet.hits.has(enemy.id) && hitsAlongPath(bullet, enemy, 0.18));
      if (hit) {
        bullet.hits.add(hit.id);
        damageEnemy(state, hit, bullet.damage);
        if (bullet.pierce > 0) bullet.pierce -= 1;
        else bullet.life = 0;
      }
    }
    if (bullet.life <= 0) state.bullets = state.bullets.filter(candidate => candidate !== bullet);
    if (state.status !== 'playing') break;
  }
}

function updateEnemies(state, delta) {
  if (state.mission.phase === 'boss') state.enemies = state.enemies.filter(enemy => enemy.kind === 'boss');
  for (const enemy of [...state.enemies]) {
    const toPlayerX = state.player.x - enemy.x;
    const toPlayerZ = state.player.z - enemy.z;
    const distance = Math.max(0.01, Math.hypot(toPlayerX, toPlayerZ));
    let desiredX = toPlayerX / distance;
    let desiredZ = toPlayerZ / distance;
    if (enemy.kind === 'swarm') {
      const turn = Math.sin(state.elapsed * 6 + enemy.id) * 0.45;
      [desiredX, desiredZ] = [desiredX - desiredZ * turn, desiredZ + desiredX * turn];
    }
    enemy.x += desiredX * enemy.speed * delta;
    enemy.z += desiredZ * enemy.speed * delta;
    enemy.x = clamp(enemy.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    enemy.z = clamp(enemy.z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
    enemy.hitFlash = Math.max(0, enemy.hitFlash - delta);
    enemy.fireTimer -= delta;
    const contactDistance = enemy.radius + state.player.radius;
    if (distance < contactDistance && enemy.fireTimer <= 0) {
      enemy.fireTimer = enemy.fireInterval;
      damagePlayer(state, enemy.damage);
      if (state.status === 'defeat') return;
    } else if ((enemy.kind === 'armor' || enemy.kind === 'boss') && distance < 12 && enemy.fireTimer <= 0) {
      enemy.fireTimer = 2.4;
      const bullet = makeBullet(state, enemy.x, enemy.z, Math.atan2(toPlayerZ, toPlayerX), { damage: enemy.damage * 0.55 });
      bullet.hostile = true;
      bullet.vx *= 0.68;
      bullet.vz *= 0.68;
      bullet.life = 1.3;
      state.bullets.push(bullet);
    }
  }
}

function updateSpawning(state, delta) {
  if (state.mission.phase === 'boss') {
    state.enemies = state.enemies.filter(enemy => enemy.kind === 'boss' && enemy.health > 0);
    if (state.enemies.length === 0) {
      state.bullets = state.bullets.filter(bullet => !bullet.hostile);
      const bossDifficulty = { ...state.difficulty, healthMultiplier: Math.min(1.2, state.difficulty.healthMultiplier), enemySpeedMultiplier: Math.min(1, state.difficulty.enemySpeedMultiplier) };
      state.enemies.push(makeEnemy('boss', { x: WORLD_BOUNDS.maxX - 2, z: 2 }, state.nextEnemyId += 1, bossDifficulty));
    }
    return;
  }
  state.spawnTimer += delta;
  if (state.spawnTimer < state.nextSpawnAfter) return;
  state.spawnTimer = 0;
  state.nextSpawnAfter = (1.84 + state.random() * 0.26) * state.difficulty.spawnIntervalMultiplier;
  const maximum = state.elapsed < 30 ? 3 : Math.min(22, 6 + Math.floor(state.elapsed / 20));
  if (state.enemies.length >= maximum) return;
  const pool = state.elapsed < 45 ? ['worker', 'worker', 'swarm'] : state.elapsed < 100 ? ['worker', 'swarm', 'swift', 'armor'] : ['worker', 'swift', 'armor', 'swarm'];
  const kind = pool[Math.floor(state.random() * pool.length)];
  const options = Array.from({ length: 4 }, () => spawnPosition(state.random));
  const distance = point => Math.hypot(point.x - state.player.x, point.z - state.player.z);
  const position = options.find(point => distance(point) >= 12) ?? options.sort((left, right) => distance(right) - distance(left))[0];
  state.enemies.push(makeEnemy(kind, position, state.nextEnemyId += 1, state.difficulty));
}

function updateMission(state, delta) {
  if (state.mode !== 'campaign' || state.mission.phase !== 'repair') return;
  const relay = RELAYS[state.mission.repaired];
  const close = Math.hypot(relay.x - state.player.x, relay.z - state.player.z) <= RELAY_RADIUS;
  state.mission.charge = close ? state.mission.charge + delta : 0;
  if (state.mission.charge + 1e-9 >= REPAIR_SECONDS) {
    state.mission.repaired = Math.min(RELAYS.length, state.mission.repaired + 1);
    state.mission.charge = 0;
    state.mission.phase = state.mission.repaired === RELAYS.length ? 'boss' : 'repair';
  }
}

function updateEffects(state, delta) {
  for (const effect of [...state.effects]) {
    effect.life -= delta;
    if (effect.life <= 0) state.effects = state.effects.filter(candidate => candidate !== effect);
  }
}

function updateDifficulty(state) {
  state.difficulty = initialDifficulty(state.elapsed);
}

function offerUpgrade(state) {
  if (state.experience < state.experienceToNext) return;
  const choices = Object.keys(UPGRADES).filter(key => key !== 'multishot' || state.upgrades.multishot < 5);
  state.choices = [];
  while (state.choices.length < 3) {
    state.choices.push(choices.splice(Math.floor(state.random() * choices.length), 1)[0]);
  }
  state.status = 'upgrade';
}

function chooseUpgrade(state, key) {
  if (state.status !== 'upgrade' || !state.choices.includes(key)) return false;
  if (key === 'repair') state.player.health = Math.min(state.player.maxHealth, state.player.health + 35);
  else if (key === 'speed') state.player.speed *= 1.12;
  else if (key === 'multishot') state.upgrades.multishot += 1;
  else state.upgrades[key] *= key === 'damage' ? 1.35 : 1.25;
  state.experience -= state.experienceToNext;
  state.experienceToNext = Math.round(state.experienceToNext * 1.23 + 3);
  state.level += 1;
  state.choices = [];
  state.status = 'playing';
  return true;
}

export function createBattleState({ mode = 'endless', seed = 'bugtide-3d' } = {}) {
  const difficulty = initialDifficulty(0);
  const state = {
    mode,
    random: randomFactory(seed),
    elapsed: 0,
    status: 'playing',
    player: { x: 0, z: 7, heading: Math.PI, moving: false, radius: 0.5, health: 100, maxHealth: 100, speed: 7.2, invulnerableFor: 0 },
    bullets: [],
    enemies: [],
    effects: [],
    mission: createMission(mode),
    difficulty,
    spawnTimer: 0,
    nextSpawnAfter: 2.5,
    nextEnemyId: 1,
    nextBulletId: 1,
    kills: 0,
    level: 1,
    experience: 0,
    experienceToNext: 12,
    upgrades: { damage: 1, fireRate: 1, multishot: 1 },
    choices: [],
    chooseUpgrade: key => chooseUpgrade(state, key),
    fireTimer: 0,
  };
  if (mode === 'endless') state.enemies.push(makeEnemy('worker', spawnPosition(state.random), state.nextEnemyId += 1, difficulty));
  return state;
}

export function stepBattle(state, input, deltaSeconds) {
  if (state.status !== 'playing' || deltaSeconds <= 0) return state;
  const delta = Math.min(deltaSeconds, 0.05);
  state.elapsed += delta;
  updateDifficulty(state);
  updatePlayer(state, input, delta);
  updateShooting(state, delta);
  updateBullets(state, delta);
  if (state.status !== 'playing') return state;
  updateEnemies(state, delta);
  if (state.status !== 'playing') return state;
  updateMission(state, delta);
  updateSpawning(state, delta);
  updateEffects(state, delta);
  offerUpgrade(state);
  return state;
}
