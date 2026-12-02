export const SLOTS = [[8,-2],[5,-7],[1,-4],[7,2],[3,5],[-1,0],[-1,6],[-7,1],[-7,-6],[-11,-5],[-12,2],[-6,5]];

export const TOWERS = {
  pea: { name: '光豆射手', subtitle: '稳定连射 · 单体', cost: 80, damage: 16, interval: 0.78, range: 7, color: 0xc0ec70, speed: 17 },
  mortar: { name: '烈焰花蕾', subtitle: '抛物轰炸 · 范围', cost: 140, damage: 30, interval: 2.1, range: 8, color: 0xffae54, speed: 10, splash: 2.5 },
  frost: { name: '霜蓝铃兰', subtitle: '冰晶射击 · 减速', cost: 110, damage: 9, interval: 1.1, range: 7.5, color: 0x89e1f4, speed: 14, slow: true },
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
  return { count: 7 + wave * 3, health: 30 + wave * 15, speed: 0.95 + wave * 0.09, interval: Math.max(0.55, 1.35 - wave * 0.1), boss: wave === 6, reward: 55 + wave * 15 };
}

export function damageEnemies(enemies, center, radius, damage) {
  for (const enemy of enemies) {
    if (enemy.hp > 0 && Math.hypot(enemy.x - center.x, enemy.z - center.z) <= radius) enemy.hp = Math.max(0, enemy.hp - damage);
  }
}
