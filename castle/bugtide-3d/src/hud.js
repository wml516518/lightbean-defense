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
    'story-skip', 'campaign-start', 'endless-start', 'hud', 'health', 'health-value', 'health-number', 'vitae-dial', 'experience', 'level', 'timer', 'kills',
    'mission-hud', 'mission-tag', 'mission-title', 'mission-text', 'repair', 'boss', 'score', 'score-row', 'event-note', 'event-time', 'event-copy', 'supply-note', 'supply-copy', 'radar-player', 'radar-goal', 'radar-enemies', 'waypoint', 'waypoint-arrow',
    'waypoint-label', 'pause', 'overlay', 'panel-tag', 'panel-title', 'panel-text', 'panel-actions', 'panel-primary',
    'panel-menu', 'upgrade-options', 'webgl-error',
  ].map(id => [id, byId(id)]));
  const text = (id, value) => {
    if (fields[id].textContent !== value) fields[id].textContent = value;
  };
  const visible = (id, show) => { fields[id].hidden = !show; };
  let storyIndex = 0;
  let panel = '';
  const radarEnemies = new Map();
  let measuredTargetTop = 0.21;
  let targetTopMeasuredAt = -Infinity;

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
    fields['webgl-error'].querySelector('a')?.focus();
  }

  function radarDot(dot, position) {
    const horizontal = (position.x - WORLD_BOUNDS.minX) / (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX);
    const vertical = (position.z - WORLD_BOUNDS.minZ) / (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ);
    dot.style.left = `${(16 + horizontal * 68).toFixed(1)}%`;
    dot.style.top = `${(16 + vertical * 68).toFixed(1)}%`;
  }

  function supplyTarget(state) {
    if (!state.carryingSalt) return state.saltCharges[0];
    return RELAYS.reduce((nearest, relay) => {
      const distance = point => Math.hypot(point.x - state.player.x, point.z - state.player.z);
      return distance(relay) < distance(nearest) ? relay : nearest;
    });
  }

  function update(state) {
    fields.health.value = state.player.health;
    fields['health-value'].textContent = String(Math.ceil(state.player.health));
    text('health-number', `${Math.ceil(state.player.health)} / ${state.player.maxHealth}`);
    fields['vitae-dial'].style.setProperty('--health', `${Math.max(0, Math.min(100, state.player.health / state.player.maxHealth * 100))}%`);
    fields['vitae-dial'].classList.toggle('is-low', state.player.health <= state.player.maxHealth * 0.3);
    fields.experience.max = state.experienceToNext;
    fields.experience.value = state.experience;
    text('level', `LV. ${pad(state.level)}`);
    text('timer', time(state.elapsed));
    text('kills', String(state.kills));

    const endless = state.mode === 'endless';
    const relay = state.mode === 'campaign' && state.mission.phase === 'repair' ? RELAYS[state.mission.repaired] : null;
    const boss = state.enemies.find(enemy => enemy.kind === 'boss');
    const supply = endless ? supplyTarget(state) : null;
    visible('repair', Boolean(relay));
    visible('boss', Boolean(boss));
    visible('score-row', endless);
    visible('event-note', endless && Boolean(state.event));
    visible('supply-note', endless && Boolean(supply || state.boostTimer > 0));
    if (boss) {
      fields.boss.max = boss.maxHealth;
      fields.boss.value = Math.max(0, boss.health);
    }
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
    } else {
      text('mission-tag', '无尽生存');
    text('score', String(state.score));
      text('mission-title', state.event?.title ?? '守住海角');
      visible('mission-text', !state.event);
      text('mission-text', '移动并击退虫群，升级时选择强化。');
      if (state.event) {
        text('event-time', String(Math.max(0, Math.ceil(state.event.remaining))));
        text('event-copy', state.event.text);
      }
      const instruction = state.carryingSalt ? '把盐晶送入任意中继站光圈' : supply ? '拾取蓝色盐晶' : '';
      const boost = state.boostTimer > 0 ? `增伤 50% · ${Math.ceil(state.boostTimer)} 秒` : '';
      text('supply-copy', [instruction, boost].filter(Boolean).join(' · '));
    }
    if (!endless) visible('mission-text', true);
    radarDot(fields['radar-player'], state.player);
    const goal = relay || supply || boss;
    visible('radar-goal', Boolean(goal));
    if (goal) radarDot(fields['radar-goal'], goal);
    const enemies = new Set();
    if (endless) {
      for (const enemy of state.enemies) {
        enemies.add(enemy.id);
        if (!radarEnemies.has(enemy.id)) {
          const dot = document.createElement('i');
          fields['radar-enemies'].append(dot);
          radarEnemies.set(enemy.id, dot);
        }
        radarDot(radarEnemies.get(enemy.id), enemy);
      }
    }
    for (const [id, dot] of radarEnemies) {
      if (enemies.has(id)) continue;
      dot.remove();
      radarEnemies.delete(id);
    }
  }

  function markTarget(state, view) {
    const relay = state.mode === 'campaign' && state.mission.phase === 'repair' ? RELAYS[state.mission.repaired] : null;
    const boss = state.enemies.find(enemy => enemy.kind === 'boss');
    const supply = state.mode === 'endless' ? supplyTarget(state) : null;
    const target = relay || boss || supply;
    visible('waypoint', Boolean(target));
    if (!target) return;
    const { x, y } = view.project(target.x, view.heightAt(target.x, target.z) + (relay ? 2.65 : 2.1), target.z);
    const measuredAt = performance.now();
    if (measuredAt - targetTopMeasuredAt > 350) {
      const missionBottom = fields['mission-hud'].getBoundingClientRect().bottom;
      const waypointHeight = fields.waypoint.offsetHeight || 34;
      measuredTargetTop = Math.min(0.7, Math.max(0.2, (missionBottom + waypointHeight + 10) / window.innerHeight));
      targetTopMeasuredAt = measuredAt;
    }
    const top = measuredTargetTop;
    const left = window.innerWidth <= 680 ? 0.18 : 0.11;
    const screenX = clamp(x, left, 1 - left);
    const screenY = clamp(y, top, 0.79);
    const rotation = screenX === x && screenY === y ? 0 : Math.atan2(y - screenY, x - screenX) - Math.PI / 2;
    fields.waypoint.style.left = `${screenX * 100}%`;
    fields.waypoint.style.top = `${screenY * 100}%`;
    fields['waypoint-arrow'].style.transform = `rotate(${rotation}rad)`;
    text('waypoint-label', relay ? `${pad(state.mission.repaired + 1)} · ${relay.name}` : boss ? '虫王' : supply.name ?? '盐晶');
  }

  function showPanel(kind, state) {
    panel = kind;
    fields.hud.inert = true;
    visible('overlay', true);
    visible('panel-actions', kind !== 'upgrade');
    visible('upgrade-options', kind === 'upgrade');
    if (kind === 'upgrade') {
      text('panel-tag', '战地补给 // REQUISITION');
      text('panel-title', '装备升级');
      text('panel-text', '从本次打捞的虫壳中选一项改造，继续守住海岸。');
      const icons = { damage: '✦', fireRate: '≡', multishot: '⋔', speed: '↟', repair: '✚' };
      const options = state.choices.map((key, index) => {
        const button = document.createElement('button');
        const order = document.createElement('span');
        const icon = document.createElement('i');
        const name = document.createElement('strong');
        const description = document.createElement('small');
        order.className = 'upgrade-index';
        order.textContent = pad(index + 1);
        icon.className = 'upgrade-icon';
        icon.textContent = icons[key];
        name.textContent = UPGRADES[key].name;
        description.textContent = UPGRADES[key].description;
        button.type = 'button';
        button.append(order, icon, name, description);
        button.addEventListener('click', () => {
          if (state.chooseUpgrade(key)) resume();
        });
        return button;
      });
      fields['upgrade-options'].replaceChildren(...options);
      options[0].focus();
      return;
    }
    const report = state.report;
    const defeatText = report
      ? `存活 ${time(report.time)} · 击退 ${report.kills} 只 · 等级 ${report.level} · ${report.score} 分。历史最高 ${report.bestScore} 分，最长存活 ${time(report.bestTime)}。`
      : `坚持了 ${time(state.elapsed)}，击退 ${state.kills} 只虫。保持移动，射击由守望者自动完成。`;
    const content = {
      paused: ['通信静默 // STANDBY', '行动暂停', '虫群与中继站进度已冻结。返回时保持警戒。', '继续战斗'],
      victory: ['航标重启 // BEACON ONLINE', '灯塔重新亮起。', '三座中继站已恢复，虫王被击退。外海的撤离船终于看见了航标。', '再次部署'],
      defeat: ['生命信号丢失 // KIA', '海岸失守。', defeatText, '重新部署'],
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
