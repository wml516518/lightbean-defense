import { LEVELS } from './rules.js';

function text(id, value) { document.getElementById(id).textContent = value; }
const STATE_LABELS = {
  briefing: '准备迎敌',
  playing: '战斗中',
  clearing: '清理余敌',
  cleared: '本关守住',
  failed: '守望中断',
  finished: '全部守住',
};

export function bindHud(game) {
  const brief = document.querySelector('#brief');
  const overlay = document.querySelector('#overlay');
  const touch = document.querySelector('#controls');
  const status = document.querySelector('#status');
  const start = document.querySelector('#start');
  const overlayButton = document.querySelector('#overlay-button');
  function showBrief(level) {
    text('brief-title', `第 ${game.levelIndex + 1} 关 · ${level.name}`);
    document.querySelector('#brief-text').textContent = level.intro;
    brief.hidden = false;
    start.textContent = game.levelIndex === 0 ? '开始战斗' : '进入下一关';
  }

  function update(data) {
    text('level', `关卡 ${data.level} / ${LEVELS.length}`);
    text('enemy', `存活 ${data.enemies ?? 0}`);
    text('kills', `击退 ${data.kills ?? 0}`);
    document.getElementById('hp').style.width = `${data.hp ?? 100}%`;
    document.getElementById('castle').style.width = `${data.castleHp ?? 100}%`;
    if (data.levelName) status.textContent = `${data.levelName} · ${STATE_LABELS[data.state] || data.state}`;
    touch.hidden = !game.coarsePointer || !['playing', 'clearing'].includes(data.state);
    if (data.state === 'briefing') showBrief(data.brief || LEVELS[data.level - 1]);
    if (data.state === 'cleared') {
      overlay.hidden = false;
      text('overlay-tag', '防线稳固');
      text('overlay-title', '本关守住');
      document.querySelector('#overlay-text').textContent = `击退 ${data.kills} 点战果。继续深入海角。`;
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

  return { status, update };
}
