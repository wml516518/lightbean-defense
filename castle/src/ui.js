import { LEVELS, stageProgress, totalLevelEnemies } from './rules.js';

function text(id, value) { document.getElementById(id).textContent = value; }
const STATE_LABELS = {
  briefing: '准备迎敌',
  playing: '战斗中',
  clearing: '清理余敌',
  cleared: '本关守住',
  failed: '守望中断',
  finished: '全部守住',
  upgrade: '战果强化',
  paused: '战斗暂停',
};

export function bindHud(game) {
  const brief = document.querySelector('#brief');
  const overlay = document.querySelector('#overlay');
  const touch = document.querySelector('#controls');
  const status = document.querySelector('#status');
  const start = document.querySelector('#start');
  const overlayButton = document.querySelector('#overlay-button');
  const ghostCache = { hp: 100, castle: 100 };
  const levelGrid = document.querySelector('#level-grid');
  const guide = document.querySelector('#guide');
  const goal = document.querySelector('#goal');
  const pause = document.querySelector('#pause');
  const hint = document.querySelector('#hint');
  text('move-help', game.coarsePointer ? '左下角摇杆' : 'WASD / 方向键');
  const levelGridTemplate = LEVELS.map((level, index) => `<div data-level="${index}"><span>${['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][index]}</span><b>${level.name}</b></div>`).join('');
  let loadoutKey = '';
  let activeRewards = [];
  levelGrid.innerHTML = levelGridTemplate;
  function showBrief(level) {
    text('brief-tag', `第 ${game.levelIndex + 1} 关 / 守备简报`);
    text('brief-title', level.name);
    document.querySelector('#brief-text').textContent = level.intro;
    if (levelGrid.querySelector('[data-enhance]')) levelGrid.innerHTML = levelGridTemplate;
    brief.hidden = false;
    guide.hidden = false;
    goal.hidden = false;
    goal.textContent = `目标：击退 ${totalLevelEnemies(game.levelIndex)} 只怪兽${level.boss ? '及虫王' : ''}，保护自己与城门。`;
    start.hidden = false;
    start.textContent = game.levelIndex === 0 ? '开始战斗' : '进入下一关';
  }

  function update(data) {
    const fighting = ['playing', 'clearing'].includes(data.state);
    pause.hidden = !fighting && data.state !== 'paused';
    pause.textContent = data.state === 'paused' ? '▶ 继续' : 'Ⅱ 暂停';
    hint.hidden = !fighting || game.coarsePointer;
    if (data.state === 'paused') {
      overlay.hidden = false;
      text('overlay-tag', '休息一下');
      text('overlay-title', '战斗已暂停');
      text('overlay-text', '继续后从当前进度恢复。');
      overlayButton.textContent = '继续战斗';
      overlayButton.onclick = () => game.togglePause();
    } else if (fighting || data.state === 'upgrade') overlay.hidden = true;
    const enemyCount = data.enemies ?? 0;
    text('level-value', data.level);
    document.querySelector('#enemy b').textContent = enemyCount;
    document.querySelector('#kills b').textContent = data.kills ?? 0;
    document.querySelector('#combo b').textContent = `×${Math.max(1, game.multiplier)}`;
    document.querySelector('#combo').classList.toggle('hot', game.multiplier > 1);
    const bars = { hp: data.hp ?? 100, castle: data.castleHp ?? 100 };
    for (const [id, value] of Object.entries(bars)) {
      const bar = document.getElementById(id);
      bar.style.width = `${value}%`;
      document.getElementById(`${id}-text`).textContent = Math.ceil(value);
      const ghost = document.getElementById(`${id}-ghost`);
      ghostCache[id] = Math.max(value, ghostCache[id] - .35 * (ghostCache[id] > value ? 1 : -.5));
      ghost.style.width = `${ghostCache[id]}%`;
    }
    const dashReady = game.dash.cooldown <= 0;
    text('dash-text', dashReady ? '就绪' : `${game.dash.cooldown.toFixed(1)}s`);
    document.getElementById('dash').style.width = `${100 - game.dash.cooldown / 1.2 * 100}%`;
    document.getElementById('damage').style.opacity = Math.min(.85, game.hurtFlash * 1.8);
    const bossBar = document.getElementById('bossbar');
    bossBar.hidden = !game.boss;
    if (game.boss) {
      const percent = Math.max(0, game.boss.hp / game.boss.maxHp * 100);
      text('boss-hp', `${Math.ceil(percent)}%`);
      document.getElementById('boss-fill').style.width = `${percent}%`;
    }
    const loadout = [...new Set(game.enhancements.map(item => `${item.icon} ${item.name}`))];
    const nextLoadoutKey = loadout.join('|');
    if (nextLoadoutKey !== loadoutKey) {
      loadoutKey = nextLoadoutKey;
      document.getElementById('loadout').innerHTML = loadout.map(item => `<span>${item}</span>`).join('');
    }
    const progress = stageProgress(game.levelIndex, game.defeated);
    text('tide-text', `${progress}%`);
    document.getElementById('tide-fill').style.width = `${progress}%`;
    text('wave-label', game.boss ? '首领挑战' : `第 ${game.roundIndex + 1} / 2 波`);
    text('xp-text', `${Math.min(8, game.shardsCollected)} / 8`);
    document.getElementById('xp-fill').style.width = `${Math.min(100, game.shardsCollected / 8 * 100)}%`;
    levelGrid.querySelectorAll('[data-level]').forEach(item => {
      item.classList.toggle('active', Number(item.dataset.level) === game.levelIndex);
      item.classList.toggle('done', Number(item.dataset.level) < game.levelIndex);
    });
    if (data.levelName) status.textContent = `${data.levelName} · ${STATE_LABELS[data.state] || data.state}`;
    touch.hidden = !game.coarsePointer || !['playing', 'clearing'].includes(data.state);
    if (data.state === 'briefing') showBrief(data.brief || LEVELS[data.level - 1]);
    if (data.state === 'upgrade' && JSON.stringify(game.pendingRewards) !== JSON.stringify(activeRewards)) {
      activeRewards = game.pendingRewards;
      brief.hidden = false;
      guide.hidden = true;
      goal.hidden = true;
      text('brief-tag', `第 ${game.levelIndex + 1} 关 · 战果强化`);
      text('brief-title', '选择潮钢强化');
      document.querySelector('#brief-text').textContent = '选择一种强化，立即应用到本关剩余战斗。';
      document.querySelector('.level-grid').innerHTML = activeRewards.map(item => `
        <button class="enhance" type="button" data-enhance="${item.id}">
          <i>${item.icon}</i><strong>${item.name}</strong><span>${item.detail}</span>
        </button>`).join('');
      levelGrid.querySelectorAll('[data-enhance]').forEach(button => button.onclick = () => {
        game.chooseEnhancement(button.dataset.enhance);
        activeRewards = [];
        brief.hidden = true;
      });
      start.hidden = true;
    }
    if (data.state === 'cleared') {
      overlay.hidden = false;
      text('overlay-tag', '防线稳固');
      text('overlay-title', '本关守住');
      document.querySelector('#overlay-text').textContent = `得分 ${data.kills} · 城门耐久 ${Math.ceil(data.castleHp)}%。继续深入海角。`;
      overlayButton.textContent = '下一关';
      overlayButton.onclick = () => { overlay.hidden = true; game.loadLevel(game.levelIndex + 1); };
    }
    if (data.state === 'failed') {
      overlay.hidden = false;
      text('overlay-tag', '潮水漫过前哨');
      text('overlay-title', '守望中断');
      document.querySelector('#overlay-text').textContent = '怪物突破了防线。整关会重新开始。';
      overlayButton.textContent = '重新开始';
      overlayButton.onclick = () => { overlay.hidden = true; game.loadLevel(game.levelIndex); };
    }
    if (data.state === 'finished') {
      overlay.hidden = false;
      text('overlay-tag', '最终胜利');
      text('overlay-title', '潮汐虫王退散');
      document.querySelector('#overlay-text').textContent = `六关全部守住，总战果 ${data.kills}。`;
      overlayButton.textContent = '再战一次';
      overlayButton.onclick = () => { overlay.hidden = true; game.loadLevel(0); };
    }
  }

  game.onStatus = update;
  game.onTick = update;
  update({
    state: game.state,
    level: game.levelIndex + 1,
    levelName: LEVELS[game.levelIndex].name,
    hp: game.hp,
    castleHp: game.castleHp,
    kills: game.kills,
    enemies: 0,
    brief: LEVELS[game.levelIndex],
  });

  start.addEventListener('click', () => {
    if (game.state === 'briefing') {
      brief.hidden = true;
      game.beginRound();
    }
  });

  pause.addEventListener('click', () => game.togglePause());

  document.querySelector('#dash-zone').addEventListener('pointerdown', event => {
    if (game.coarsePointer && game.moveInput.lengthSq() > .04) game.requestDash();
    event.preventDefault();
  });

  return { status, update };
}
