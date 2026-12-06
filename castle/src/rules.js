export const LEVELS = [
  {
    name: '前庭潮声',
    intro: '熟悉守望弩。移动、瞄准，守住城门前的第一波甲壳潮。',
    rounds: [{ beetle: 5, runner: 0, spitter: 0, flyer: 0 }, { beetle: 6, runner: 1, spitter: 0, flyer: 0 }],
    weather: 'dusk',
  },
  {
    name: '石径伏击',
    intro: '疾行掠爪会绕过你的侧翼。保持移动，用冲刺拉开距离。',
    rounds: [{ beetle: 12, runner: 6, spitter: 0, flyer: 0 }, { beetle: 10, runner: 8, spitter: 2, flyer: 0 }],
    weather: 'rain',
  },
  {
    name: '酸雾营地',
    intro: '吐息虫开始远程压制。优先清除它们，并借助岩石躲避酸液。',
    rounds: [{ beetle: 10, runner: 7, spitter: 4, flyer: 0 }, { beetle: 9, runner: 7, spitter: 5, flyer: 2 }],
    weather: 'rain',
  },
  {
    name: '夜翼低鸣',
    intro: '飞翼刺蛉从海上袭来。所有武器都能对空，但它们轨迹更快。',
    rounds: [{ beetle: 9, runner: 7, spitter: 5, flyer: 5 }, { beetle: 8, runner: 8, spitter: 5, flyer: 7 }],
    weather: 'storm',
  },
  {
    name: '风暴崖壁',
    intro: '四类怪兽组成混合潮。生存优先，不要被围在城门。',
    rounds: [{ beetle: 10, runner: 8, spitter: 6, flyer: 6 }, { beetle: 9, runner: 8, spitter: 6, flyer: 7 }],
    weather: 'storm',
  },
  {
    name: '深渊潮口',
    intro: '潮汐虫王抵达。它血量极高，还会不断召唤护卫。',
    boss: true,
    rounds: [{ beetle: 9, runner: 6, spitter: 4, flyer: 4 }, { beetle: 8, runner: 6, spitter: 4, flyer: 5 }],
    weather: 'storm',
  },
];

export const ENEMIES = {
  beetle: { name: '冲撞甲虫', hp: 34, speed: 2.3, damage: 5, radius: 0.52, attack: 1.4, height: 0.45, color: 0x61788f, score: 1 },
  runner: { name: '疾行掠爪', hp: 24, speed: 4.2, damage: 4, radius: 0.42, attack: 1.1, height: 0.42, color: 0xa66c39, score: 2 },
  spitter: { name: '酸液吐息虫', hp: 40, speed: 1.6, damage: 6, radius: 0.56, attack: 2.3, height: 0.52, color: 0x4f8d5e, score: 3, ranged: 8 },
  flyer: { name: '飞翼刺蛉', hp: 27, speed: 3.4, damage: 5, radius: 0.46, attack: 1.3, height: 1.7, color: 0x317d75, score: 3, flying: true },
  boss: { name: '潮汐虫王', hp: 1350, speed: 1.35, damage: 14, radius: 1.65, attack: 1.2, height: 1.2, color: 0x844040, score: 30 },
};

export const ENHANCEMENTS = [
  { id: 'multishot', name: '双弩齐发', detail: '第二支弩箭从侧翼射出。', icon: '⌖' },
  { id: 'pierce', name: '破潮矢', detail: '每箭可贯穿 1 名怪兽。', icon: '➤' },
  { id: 'quickreload', name: '迅捷装填', detail: '射击间隔缩短 18%。', icon: '↻' },
  { id: 'damage', name: '潮钢箭头', detail: '箭矢伤害提升 22%。', icon: '✦' },
  { id: 'magnet', name: '战果磁石', detail: '扩大战果吸收范围。', icon: '◎' },
];

export function levelStatus(level, round, enemies) {
  return { level, round, alive: enemies.length };
}

export function formationFor(levelIndex, roundIndex) {
  const level = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  const round = level.rounds[Math.min(roundIndex, level.rounds.length - 1)];
  return { level, list: Object.entries(round).flatMap(([kind, count]) => Array.from({ length: count }, () => kind)) };
}

export function totalLevelEnemies(levelIndex) {
  const level = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  return level.rounds.reduce((sum, round) => sum + Object.values(round).reduce((a, b) => a + b, 0), 0);
}

export function stageProgress(levelIndex, defeated) {
  const total = totalLevelEnemies(levelIndex) + Number(Boolean(LEVELS[levelIndex].boss));
  return Math.min(100, Math.max(0, Math.floor(defeated / total * 100)));
}
