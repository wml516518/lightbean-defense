import { RELAYS, REPAIR_SECONDS, UPGRADES, WORLD_BOUNDS } from './rules.js';

export const byId = id => document.getElementById(id);
const pad = value => String(value).padStart(2, '0');
const time = seconds => `${pad(Math.floor(seconds / 60))}:${pad(Math.floor(seconds % 60))}`;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

const TRANSMISSIONS = [
  ['虫群从地底涌出', '2086 年，连续的地震裂开了沿海地层。沉睡的巨型虫群随之苏醒，沿着地下隧道涌进城市。不到一周，大陆的撤离信号就断了。'],
  ['海角是最后一座前哨', '退潮时，虫群顺着礁滩爬上海岛，毁掉了连接灯塔的三座中继站。没有灯塔的航标，满载幸存者的船不敢驶过暗礁。'],
  ['由你重启信标', '你是仍能出战的守望者。修好三座中继站，击退尾随而来的虫王，让幸存者先靠岸。等灯塔重新亮起，再循着失联前的坐标寻找虫灾源头。'],
];

export function createHud({ start, resume, menu }) {
  const fields = Object.fromEntries([
    'front', 'menu-screen', 'cover', 'prologue', 'story-count', 'story-title', 'story-text', 'story-next', 'story-back',
    'story-skip', 'campaign-start', 'endless-start', 'hud', 'health', 'health-number', 'experience', 'level', 'timer', 'kills',
    'mission-tag', 'mission-title', 'mission-text', 'repair', 'boss', 'radar-player', 'radar-goal', 'waypoint', 'waypoint-arrow',
    'waypoint-label', 'pause', 'overlay', 'panel-tag', 'panel-title', 'panel-text', 'panel-actions', 'panel-primary',
    'panel-menu', 'upgrade-options', 'webgl-error',
  ].map(id => [id, byId(id)]));
  const text = (id, value) => {
    if (fields[id].textContent !== value) fields[id].textContent = value;
  };
  const visible = (id, show) => { fields[id].hidden = !show; };
  let storyIndex = 0;
  let panel = '';

  function episode(index) {
    storyIndex = index;
    const [heading, message] = TRANSMISSIONS[index];
    text('story-count', `灾变档案 · ${pad(index + 1)} / 03`);
    text('story-title', heading);
    text('story-text', message);
    text('story-next', index === TRANSMISSIONS.length - 1 ? '部署至守望海角 →' : '下一段 →');
    visible('menu-screen', false);
    visible('prologue', true);
    fields['story-next'].focus();
  }

  function showMenu() {
    panel = '';
    for (const id of ['hud', 'overlay', 'waypoint', 'prologue', 'webgl-error']) visible(id, false);
    for (const id of ['cover', 'front', 'menu-screen']) visible(id, true);
    fields['campaign-start'].focus();
  }

  function showBattle() {
    panel = '';
    for (const id of ['cover', 'front', 'overlay']) visible(id, false);
    visible('hud', true);
    fields.hud.inert = false;
  }

  function showError() {
    fields.front.inert = true;
    fields.hud.inert = true;
    visible('webgl-error', true);
    fields['webgl-error'].querySelector('a').focus();
  }

  function radarDot(id, position) {
    const horizontal = (position.x - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX);
    const vertical = (position.z - WORLD_BOUNDS.minZ) / (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ);
    fields[id].style.left = `${(16 + horizontal * 68).toFixed(1)}%`;
    fields[id].style.top = `${(16 + vertical * 68).toFixed(1)}%`;
  }

  function update(state) {
    fields.health.value = state.player.health;
    text('health-number', `${Math.ceil(state.player.health)} / ${state.player.maxHealth}`);
    fields.experience.max = state.experienceToNext;
    fields.experience.value = state.experience;
    text('level', `LV. ${pad(state.level)}`);
    text('timer', time(state.elapsed));
    text('kills', String(state.kills));

    const relay = state.mode === 'campaign' && state.mission.phase === 'repair' ? RELAYS[state.mission.repaired] : null;
    const boss = state.enemies.find(enemy => enemy.kind === 'boss');
    visible('repair', Boolean(relay));
    visible('boss', Boolean(boss));
    if (relay) {
      text('mission-tag', `当前目标 · 已修复 ${state.mission.repaired} / ${RELAYS.length}`);
      text('mission-title', relay.name);
      text('mission-text', state.mission.charge > 0 ? '正在修复，留在光圈内。' : '走进金色光圈，停留 4 秒。');
      fields.repair.max = REPAIR_SECONDS;
      fields.repair.value = state.mission.charge;
    } else if (state.mode === 'campaign') {
      text('mission-tag', '最终目标 · 3 / 3 中继站在线');
      text('mission-title', '击退虫王');
      text('mission-text', '保持移动，靠近时会自动射击。');
      if (boss) {
        fields.boss.max = boss.maxHealth;
        fields.boss.value = Math.max(0, boss.health);
      }
    } else {
      text('mission-tag', '无尽生存');
      text('mission-title', '撑得越久，虫群越强');
      text('mission-text', '移动拉开距离，击退虫群获得强化。');
    }
    radarDot('radar-player', state.player);
    visible('radar-goal', Boolean(relay || boss));
    if (relay || boss) radarDot('radar-goal', relay || boss);
  }

  function markTarget(state, view) {
    const relay = state.mode === 'campaign' && state.mission.phase === 'repair' ? RELAYS[state.mission.repaired] : null;
    const boss = state.enemies.find(enemy => enemy.kind === 'boss');
    const target = relay || boss;
    visible('waypoint', Boolean(target));
    if (!target) return;
    const { x, y } = view.project(target.x, relay ? 2.65 : 2.1, target.z);
    const top = window.innerWidth <= 680 ? 0.28 : 0.22;
    const left = window.innerWidth <= 680 ? 0.18 : 0.11;
    const screenX = clamp(x, left, 1 - left);
    const screenY = clamp(y, top, 0.79);
    const rotation = screenX === x && screenY === y ? 0 : Math.atan2(y - screenY, x - screenX) - Math.PI / 2;
    fields.waypoint.style.left = `${screenX * 100}%`;
    fields.waypoint.style.top = `${screenY * 100}%`;
    fields['waypoint-arrow'].style.transform = `rotate(${rotation}rad)`;
    text('waypoint-label', relay ? `${pad(state.mission.repaired + 1)} · ${relay.name}` : '虫王');
  }

  function showPanel(kind, state) {
    panel = kind;
    fields.hud.inert = true;
    visible('overlay', true);
    visible('panel-actions', kind !== 'upgrade');
    visible('upgrade-options', kind === 'upgrade');
    if (kind === 'upgrade') {
      text('panel-tag', '获得强化');
      text('panel-title', '战地补给');
      text('panel-text', '选一项强化，继续迎战。');
      const options = state.choices.map(key => {
        const button = document.createElement('button');
        const name = document.createElement('strong');
        const description = document.createElement('small');
        name.textContent = UPGRADES[key].name;
        description.textContent = UPGRADES[key].description;
        button.type = 'button';
        button.append(name, description);
        button.addEventListener('click', () => {
          if (state.chooseUpgrade(key)) resume();
        });
        return button;
      });
      fields['upgrade-options'].replaceChildren(...options);
      options[0].focus();
      return;
    }
    const content = {
      paused: ['战斗暂停', '信号待命', '虫群和修复进度已暂停。', '继续战斗'],
      victory: ['任务完成', '灯塔重新亮起。', '三座中继站已恢复，虫王被击退。外海的撤离船终于看见了航标。', '再次部署'],
      defeat: ['作战结束', '信号中断。', `坚持了 ${time(state.elapsed)}，击退 ${state.kills} 只虫。保持移动，射击由守望者自动完成。`, '再试一次'],
    }[kind];
    for (const [index, id] of ['panel-tag', 'panel-title', 'panel-text', 'panel-primary'].entries()) text(id, content[index]);
    fields['panel-primary'].focus();
  }

  fields['campaign-start'].addEventListener('click', () => episode(0));
  fields['endless-start'].addEventListener('click', () => start('endless'));
  fields['story-next'].addEventListener('click', () => {
    if (storyIndex === TRANSMISSIONS.length - 1) start('campaign');
    else episode(storyIndex + 1);
  });
  fields['story-back'].addEventListener('click', showMenu);
  fields['story-skip'].addEventListener('click', () => start('campaign'));
  fields['panel-menu'].addEventListener('click', menu);
  fields['panel-primary'].addEventListener('click', () => panel === 'paused' ? resume() : start());
  fields.overlay.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const buttons = [...fields[panel === 'upgrade' ? 'upgrade-options' : 'panel-actions'].querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement);
    event.preventDefault();
    buttons[(index + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
  });
  return { episode, showMenu, showBattle, showError, showPanel, markTarget, update };
}
