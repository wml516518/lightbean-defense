export const SLOTS = [[8,-2],[5,-7],[1,-4],[7,2],[3,5],[-1,0],[-1,6],[-7,1],[-7,-6],[-11,-5],[-12,2],[-6,5]];

export const TOWERS = {
  pea: { name: '光豆射手', subtitle: '追踪连射 · 可对空', cost: 80, damage: 16, interval: 0.78, range: 7, color: 0xc0ec70, speed: 17, targetsAir: true },
  mortar: { name: '烈焰花蕾', subtitle: '地面轰炸 · 范围', cost: 140, damage: 30, interval: 2.1, range: 8, color: 0xffae54, speed: 10, splash: 2.5, targetsAir: false },
  frost: { name: '霜蓝铃兰', subtitle: '冰晶减速 · 可对空', cost: 110, damage: 9, interval: 1.1, range: 7.5, color: 0x89e1f4, speed: 14, slow: true, targetsAir: true },
};

export function createState() {
  return { energy: 320, lives: 15, kills: 0, wave: 0, towers: [], status: 'ready', speed: 1, paused: false };
}

export function buildTower(state, slot, type) {
  const config = TOWERS[type];
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS.length || !config) return { ok: false, message: '请选择一个种植位置' };
  if (state.towers.some(tower => tower.slot === slot)) return { ok: false, message: '这里已经有植物了' };
  if (state.energy < config.cost) return { ok: false, message: '能量不足，消灭敌人或等待能量补给' };
  if (['won', 'lost'].includes(state.status)) return { ok: false, message: '本局已结束，请重新开始' };
  state.energy -= config.cost;
  const tower = { slot, type, level: 1, cooldown: 0.25 };
  state.towers.push(tower);
  return { ok: true, tower };
}

export function upgradeCost(tower) { return 65 + tower.level * 35; }

export function upgradeTower(state, slot) {
  const tower = state.towers.find(item => item.slot === slot);
  if (!tower) return { ok: false, message: '先选择一株植物' };
  if (tower.level >= 3) return { ok: false, message: '已经达到最高等级' };
  if (state.energy < upgradeCost(tower)) return { ok: false, message: '升级所需能量不足' };
  if (['won', 'lost'].includes(state.status)) return { ok: false, message: '本局已结束，请重新开始' };
  state.energy -= upgradeCost(tower);
  tower.level++;
  return { ok: true, tower };
}

export function towerStats(tower) {
  const config = TOWERS[tower.type];
  return { ...config, damage: config.damage * (1 + (tower.level - 1) * 0.6), range: config.range + (tower.level - 1) * 0.65, interval: config.interval / (1 + (tower.level - 1) * 0.16) };
}

export function waveSpec(wave) {
  const formations=[
    ['beetle'],
    ['beetle','runner','beetle'],
    ['beetle','runner','flyer','beetle'],
    ['armored','beetle','runner','flyer','runner'],
    ['armored','flyer','runner','flyer','beetle'],
    ['armored','flyer','runner','armored','flyer','runner'],
  ];
  const briefings=['甲壳先锋 · 熟悉弯道火力','疾行虫来袭 · 用冰晶截住突袭','飞翼虫现身 · 光豆与铃兰负责对空','重甲混编 · 轰炸地面、守住天空','双线虫潮 · 升级火力，留意空袭','最终攻势 · 重甲虫王与飞翼护卫'];
  const index=Math.min(5,Math.max(0,wave-1));
  return { count: 8 + wave * 4, health: 30 + wave * 21, speed: 1 + wave * 0.11, interval: Math.max(0.48, 1.25 - wave * 0.105), boss: wave === 6, reward: 55 + wave * 15, variants: [...formations[index]], briefing: briefings[index] };
}

export function damageEnemies(enemies, center, radius, damage) {
  for (const enemy of enemies) {
    if (enemy.hp > 0 && Math.hypot(enemy.x - center.x, enemy.z - center.z) <= radius) enemy.hp = Math.max(0, enemy.hp - damage);
  }
}
