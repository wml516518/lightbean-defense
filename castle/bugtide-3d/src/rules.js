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
  { kind: 'boss', health: 320, speed: 6.4, damage: 14, radius: 1.25, score: 80, reward: 36, color: 0xa94b51, interval: 0.44 },
  { kind: 'tunneler', health: 38, speed: 6.2, damage: 8, radius: 0.62, score: 10, reward: 6, color: 0x8f6f48, interval: 0.28 },
  { kind: 'racer', health: 24, speed: 10.8, damage: 7, radius: 0.46, score: 12, reward: 7, color: 0xf46a5a, interval: 0.22 },
  { kind: 'crystal', health: 80, speed: 3.4, damage: 9, radius: 0.75, score: 18, reward: 10, color: 0x77d4dc, interval: 0.52 },
  { kind: 'mite', health: 10, speed: 9.3, damage: 3, radius: 0.34, score: 4, reward: 3, color: 0xffb648, interval: 0.18 },
  { kind: 'weaver', health: 115, speed: 2.1, damage: 6, radius: 0.88, score: 30, reward: 15, color: 0xd76a8d, interval: 0.44 },
];

export const ENEMY_CONFIG = Object.fromEntries(ENEMY_KINDS.map(config => [config.kind, config]));
export const UPGRADES = {
  damage: { name: '过载弹芯', description: '子弹伤害 +35%' },
  fireRate: { name: '快循环机匣', description: '射击速度 +25%' },
  multishot: { name: '分流弹匣', description: '额外发射一枚偏向弹' },
  speed: { name: '轻量护靴', description: '移动速度 +12%' },
  repair: { name: '应急补给', description: '回复 35 点生命' },
};
export const ENDLESS_EVENTS = [
  { name: 'fog', title: '浓雾压岸', text: '自动索敌距离缩短，注意雷达上的红点。', duration: 28 },
  { name: 'storm', title: '风暴潮', text: '移动变慢，沿海疾行虫会发起扫荡。', duration: 22 },
  { name: 'meteor', title: '陨石潮', text: '躲开红色预警圈，接触会受伤。', duration: 26 },
  { name: 'queen', title: '虫王试炼', text: '时限内击退虫王可拿额外分数。', duration: 32 },
];

export const BEST_RECORD_KEY = 'bugtide3d.best';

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
    score: config.score,
    reward: config.reward,
    color: config.color,
    fireInterval: config.interval,
    fireTimer: 1.2,
    buried: kind === 'tunneler' ? 0.65 : 0,
    broodTimer: kind === 'weaver' ? 3 : 0,
    sweepTimer: kind === 'racer' ? 1.25 : 0,
    sweepDirection: position.x < 0 ? 1 : -1,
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

export function crystalInCover(enemy) {
  return enemy.kind === 'crystal' && Math.min(enemy.x - WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX - enemy.x) < 6;
}

function targetEnemy(state) {
  let nearest = null;
  let nearestDistance = state.event?.name === 'fog' ? 10.5 : 14;
  for (const enemy of state.enemies) {
    if (enemy.buried > 0 || crystalInCover(enemy)) continue;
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
  state.score += enemy.score ?? ENEMY_CONFIG[enemy.kind]?.score ?? 0;
  state.experience += enemy.reward;
  state.effects.push({ id: enemy.id, x: enemy.x, z: enemy.z, radius: enemy.radius, life: 0.28, maxLife: 0.28 });
  state.enemies = state.enemies.filter(candidate => candidate !== enemy);
  if (enemy.kind === 'boss' && state.mode === 'campaign') state.status = 'victory';
}

function damagePlayer(state, amount) {
  if (state.player.invulnerableFor > 0) return;
  state.player.health = Math.max(0, state.player.health - amount);
  state.player.invulnerableFor = 0.7;
  if (state.player.health === 0) {
    state.status = 'defeat';
    if (state.mode === 'endless') state.report = buildReport(state);
  }
}

function beginEvent(state, cycle) {
  const event = ENDLESS_EVENTS[cycle % ENDLESS_EVENTS.length];
  state.event = { ...event, cycle, remaining: event.duration, nextImpact: 0.65 };
  if (event.name === 'queen') {
    const x = state.player.x < 0 ? WORLD_BOUNDS.maxX - 2 : WORLD_BOUNDS.minX + 2;
    const queen = makeEnemy('boss', { x, z: 1 }, state.nextEnemyId += 1, { ...state.difficulty, healthMultiplier: Math.min(2.5, state.difficulty.healthMultiplier) });
    state.event.queenId = queen.id;
    state.enemies.push(queen);
  }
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
  const speed = state.player.speed * (state.event?.name === 'storm' ? 0.8 : 1);
  state.player.x = clamp(state.player.x + move.x * speed * delta, WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1);
  state.player.z = clamp(state.player.z + move.y * speed * delta, WORLD_BOUNDS.minZ + 1, WORLD_BOUNDS.maxZ - 1);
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
  state.player.lastShotAt = state.elapsed;
  const damage = state.upgrades.damage * (state.boostTimer > 0 ? 1.5 : 1);
  for (let shot = 0; shot < state.upgrades.multishot; shot += 1) {
    const angle = baseAngle + (shot === 0 ? 0 : (shot % 2 ? 1 : -1) * Math.ceil(shot / 2) * 0.14);
    state.bullets.push(makeBullet(state, state.player.x, state.player.z, angle, { damage: 12 * damage }));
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
      const hit = state.enemies.find(enemy => !bullet.hits.has(enemy.id) && !(enemy.buried > 0) && !crystalInCover(enemy) && hitsAlongPath(bullet, enemy, 0.18));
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
    if (enemy.kind === 'tunneler') {
      enemy.buried = Math.max(0, (enemy.buried ?? 0) - delta);
      if (enemy.buried === 0 && !enemy.burstShown) {
        enemy.burstShown = true;
        state.effects.push({ id: `burrow-${enemy.id}`, x: enemy.x, z: enemy.z, radius: 0.8, life: 0.25, maxLife: 0.25 });
      }
      if (enemy.buried > 0) continue;
    }
    const toPlayerX = state.player.x - enemy.x;
    const toPlayerZ = state.player.z - enemy.z;
    const distance = Math.max(0.01, Math.hypot(toPlayerX, toPlayerZ));
    let desiredX = toPlayerX / distance;
    let desiredZ = toPlayerZ / distance;
    if (enemy.kind === 'swarm') {
      const turn = Math.sin(state.elapsed * 6 + enemy.id) * 0.45;
      [desiredX, desiredZ] = [desiredX - desiredZ * turn, desiredZ + desiredX * turn];
    }
    if (enemy.kind === 'mite') {
      const tangent = Math.sin(state.elapsed * 1.2 + enemy.id * 0.7) * 1.1;
      [desiredX, desiredZ] = [desiredX - desiredZ * tangent, desiredZ + desiredX * tangent];
    }
    if (enemy.kind === 'racer' && enemy.sweepTimer > 0) {
      enemy.sweepTimer -= delta;
      [desiredX, desiredZ] = [enemy.sweepDirection, 0];
    }
    if (enemy.kind === 'crystal' && crystalInCover(enemy)) {
      [desiredX, desiredZ] = [-Math.sign(enemy.x), 0];
    }
    if (enemy.kind === 'weaver') {
      enemy.broodTimer -= delta;
      if (enemy.broodTimer <= 0 && state.enemies.length < 19) {
        enemy.broodTimer = 5.5;
        state.enemies.push(makeEnemy('mite', { x: enemy.x + desiredX, z: enemy.z + desiredZ }, state.nextEnemyId += 1, state.difficulty));
      }
    }
    enemy.x += desiredX * enemy.speed * delta;
    enemy.z += desiredZ * enemy.speed * delta;
    enemy.x = clamp(enemy.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    enemy.z = clamp(enemy.z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
    enemy.hitFlash = Math.max(0, enemy.hitFlash - delta);
    enemy.fireTimer -= delta;
    const contactDistance = enemy.radius + state.player.radius;
    const active = !enemy.buried;
    if (distance < contactDistance && active && enemy.fireTimer <= 0) {
      enemy.fireTimer = enemy.fireInterval;
      damagePlayer(state, enemy.damage);
      if (state.status === 'defeat') return;
    } else if (['armor', 'boss', 'crystal', 'weaver'].includes(enemy.kind) && distance < 12 && enemy.fireTimer <= 0) {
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
  let pool = state.elapsed < 45 ? ['worker', 'worker', 'swarm'] : state.elapsed < 100 ? ['worker', 'swarm', 'swift', 'armor'] : ['worker', 'swift', 'armor', 'swarm'];
  if (state.mode === 'endless' && state.event) {
    const specialists = { storm: ['racer', 'racer', 'tunneler'], meteor: ['crystal', 'mite', 'worker'], queen: ['weaver', 'mite', 'worker'], fog: ['tunneler', 'worker', 'swarm'] };
    pool = [...pool, ...specialists[state.event.name], ...specialists[state.event.name]];
  }
  const kind = pool[Math.floor(state.random() * pool.length)];
  const options = Array.from({ length: 4 }, () => kind === 'racer'
    ? { x: state.random() < 0.5 ? -13 : 13, z: state.random() < 0.5 ? WORLD_BOUNDS.minZ : WORLD_BOUNDS.maxZ }
    : spawnPosition(state.random));
  const distance = point => Math.hypot(point.x - state.player.x, point.z - state.player.z);
  const position = options.find(point => distance(point) >= 12) ?? options.sort((left, right) => distance(right) - distance(left))[0];
  const enemy = makeEnemy(kind, position, state.nextEnemyId += 1, state.difficulty);
  state.enemies.push(enemy);
  state.effects.push({ id: `arrival-${enemy.id}`, x: enemy.x, z: enemy.z, radius: 0.7, life: 0.45, maxLife: 0.45, arrival: true });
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

function updateEvents(state, delta) {
  if (state.mode !== 'endless') return;
  const cycle = Math.max(1, Math.floor((state.elapsed - 62) / 90) + 1);
  if (state.elapsed >= 62 && cycle !== state.eventCycle) {
    state.eventCycle = cycle;
    beginEvent(state, cycle);
  }
  if (state.event) {
    state.event.remaining -= delta;
    if (state.event.remaining <= 0) {
      const queenId = state.event.queenId;
      if (queenId) state.enemies = state.enemies.filter(enemy => enemy.id !== queenId);
      state.event = null;
    }
  }
  if (state.event?.name === 'meteor') {
    state.event.nextImpact -= delta;
    if (state.event.nextImpact <= 0) {
      state.event.nextImpact = Math.max(1.55, 2.5 - state.event.cycle * 0.12);
      const x = clamp(state.player.x + (state.random() - 0.5) * 6, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2);
      const z = clamp(state.player.z + (state.random() - 0.5) * 6, WORLD_BOUNDS.minZ + 2, WORLD_BOUNDS.maxZ - 2);
      state.effects.push({ id: `meteor-${state.nextEffectId += 1}`, x, z, warning: true, life: 1.2, maxLife: 1.2, radius: 2 });
    }
  }
  for (const effect of state.effects) {
    if (!effect.warning || effect.life > delta) continue;
    if (Math.hypot(state.player.x - effect.x, state.player.z - effect.z) < effect.radius + state.player.radius) damagePlayer(state, 10 * state.difficulty.damageMultiplier);
    state.effects.push({ id: `impact-${effect.id}`, x: effect.x, z: effect.z, radius: effect.radius, life: 0.26, maxLife: 0.26, impact: true });
    if (state.status !== 'playing') return;
  }
  if (!state.carryingSalt && !state.saltCharges.length) state.saltTimer += delta;
  if (state.saltTimer >= 45 && !state.carryingSalt && !state.saltCharges.length) {
    state.saltTimer = 0;
    const x = (state.random() - 0.5) * 26;
    const z = state.random() < 0.5 ? -13 : 13;
    state.saltCharges.push({ id: `salt-${state.nextEffectId += 1}`, x, z });
  }
  const charge = state.saltCharges[0];
  if (charge && Math.hypot(state.player.x - charge.x, state.player.z - charge.z) <= 1.1) {
    state.saltCharges = [];
    state.carryingSalt = true;
  }
  if (state.carryingSalt && RELAYS.some(relay => Math.hypot(state.player.x - relay.x, state.player.z - relay.z) <= RELAY_RADIUS)) {
    state.carryingSalt = false;
    state.boostTimer = 8;
    state.player.health = Math.min(state.player.maxHealth, state.player.health + 35);
    state.effects.push({ id: `delivery-${state.nextEffectId += 1}`, x: state.player.x, z: state.player.z, radius: 0.8, life: 0.3, maxLife: 0.3 });
  }
  state.boostTimer = Math.max(0, state.boostTimer - delta);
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

function buildReport(state) {
  const report = { time: state.elapsed, kills: state.kills, score: state.score, level: state.level };
  let previous;
  try {
    previous = JSON.parse(state.storage?.getItem(BEST_RECORD_KEY) ?? 'null');
  } catch {}
  report.bestScore = Math.max(Number.isFinite(previous?.bestScore) ? previous.bestScore : 0, report.score);
  report.bestTime = Math.max(Number.isFinite(previous?.bestTime) ? previous.bestTime : 0, report.time);
  try {
    state.storage?.setItem(BEST_RECORD_KEY, JSON.stringify({ bestScore: report.bestScore, bestTime: report.bestTime }));
  } catch {}
  return report;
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
    nextEffectId: 0,
    kills: 0,
    score: 0,
    level: 1,
    experience: 0,
    experienceToNext: 12,
    upgrades: { damage: 1, fireRate: 1, multishot: 1 },
    choices: [],
    chooseUpgrade: key => chooseUpgrade(state, key),
    fireTimer: 0,
    event: null,
    boostTimer: 0,
    saltTimer: 38,
    saltCharges: [],
    carryingSalt: false,
    eventCycle: 0,
    damage: amount => damagePlayer(state, amount),
  };
  if (mode === 'endless') state.enemies.push(makeEnemy('worker', spawnPosition(state.random), state.nextEnemyId += 1, difficulty));
  if (mode === 'endless') beginEvent(state, 0);
  return state;
}

export function stepBattle(state, input, deltaSeconds) {
  if (state.status !== 'playing' || deltaSeconds <= 0) return state;
  let remaining = deltaSeconds;
  while (remaining > 0 && state.status === 'playing') {
    const delta = Math.min(remaining, 0.05);
    remaining -= delta;
    state.elapsed += delta;
    updateDifficulty(state);
    updatePlayer(state, input, delta);
    updateShooting(state, delta);
    updateBullets(state, delta);
    if (state.status !== 'playing') break;
    updateEnemies(state, delta);
    if (state.status !== 'playing') break;
    updateMission(state, delta);
    updateSpawning(state, delta);
    updateEvents(state, delta);
    updateEffects(state, delta);
    if (state.status === 'playing') offerUpgrade(state);
  }
  return state;
}
