import { createTideDefense, DURATION, SIGNAL, travelTime, WAVE_ENDS } from './core.js';

const ROUTES = { reef: '暗礁', channel: '水道', causeway: '石堤' };
const WAVES = ['夜潮主攻暗礁、水道。', '回涌主攻水道、石堤。', '风暴潮主攻石堤、暗礁。'];
const STEP = 1 / 60;
const byId = id => document.getElementById(id);
const nodes = Object.fromEntries([
  'announcer', 'brief', 'brief-kicker', 'brief-title', 'brief-note', 'clock', 'contacts',
  'deploy', 'forecast', 'gate', 'gate-meter', 'intercepted', 'lane-template', 'lanes',
  'pause', 'slots', 'wave-note',
].map(id => [id, byId(id)]));
const fort = document.querySelector('.fort');
const waves = [...document.querySelectorAll('[data-wave]')];
const contacts = new Map();
let game = createTideDefense();
let mode = 'ready';
let lastFrame = null;
let pendingTime = 0;
let impact = null;

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function announce(message) {
  text(nodes.announcer, message);
}

const lanes = game.beacons.map(({ id }, index) => {
  const button = nodes['lane-template'].content.firstElementChild.cloneNode(true);
  const mapRoute = document.querySelector(`[data-map-route="${id}"]`);
  const path = mapRoute.querySelector('[data-path]');
  button.dataset.lane = id;
  button.setAttribute('aria-keyshortcuts', String(index + 1));
  text(button.querySelector('kbd'), String(index + 1));
  text(button.querySelector('strong'), ROUTES[id]);
  button.addEventListener('click', () => toggleSignal(index));
  nodes.lanes.append(button);
  return {
    button, mapRoute, path, length: path.getTotalLength(),
    status: button.querySelector('.lane-state'), detail: button.querySelector('.lane-detail'),
  };
});

function toggleSignal(index) {
  if (mode !== 'running') return;
  const beacon = game.beacons[index];
  const changed = beacon.charged ? game.douseBeacon(beacon.id) : game.chargeBeacon(beacon.id);
  if (changed) {
    announce(`${ROUTES[beacon.id]}${beacon.charged ? '已点亮' : '熄灭，冷却 6 秒'}`);
  } else if (beacon.cooldown > 0) {
    announce(`${ROUTES[beacon.id]}信标正在冷却`);
  } else {
    announce('两盏灯都亮着。先熄灭一盏再换防。');
  }
  render();
}

function setMode(nextMode) {
  mode = nextMode;
  lastFrame = null;
  pendingTime = 0;
  nodes.brief.dataset.mode = mode;
  nodes.brief.hidden = mode === 'running';
  nodes.pause.disabled = !['running', 'paused'].includes(mode);
  text(nodes.pause, mode === 'paused' ? '继续' : '暂停');
  if (mode === 'paused') {
    showBrief('守备暂停', '潮声暂歇', '战场计时已暂停。继续时，来潮和信标都保持原位。', '继续守备');
  } else if (mode === 'cleared') {
    showBrief('守备完成 / 三波已守住', '海角仍亮着', `城门剩余 ${Math.ceil(game.gateHp)}%，共拦截 ${game.intercepted} 股潮。`, '再守一次');
  } else if (mode === 'failed') {
    showBrief('守备失败 / 城门失守', '潮水越过城门', `已拦截 ${game.intercepted} 股潮。优先照看即将抵门的路线，再应付下一股潮。`, '重新守备');
  } else if (mode === 'running') {
    nodes.pause.focus({ preventScroll: true });
  }
  render();
}

function showBrief(kicker, title, note, action) {
  text(nodes['brief-kicker'], kicker);
  text(nodes['brief-title'], title);
  text(nodes['brief-note'], note);
  nodes.deploy.firstChild.nodeValue = `${action} `;
  nodes.deploy.focus({ preventScroll: true });
  announce(title);
}

nodes.deploy.addEventListener('click', () => {
  if (mode !== 'paused') {
    game = createTideDefense();
    impact = null;
    announce('守备开始，夜潮主攻暗礁和水道。');
  }
  setMode('running');
});
nodes.pause.addEventListener('click', () => setMode(mode === 'paused' ? 'running' : 'paused'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'running') setMode('paused');
});
document.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (['Escape', 'p', 'P'].includes(event.key) && ['running', 'paused'].includes(mode)) {
    event.preventDefault();
    setMode(mode === 'running' ? 'paused' : 'running');
  } else if (['1', '2', '3'].includes(event.key) && mode === 'running') {
    event.preventDefault();
    toggleSignal(Number(event.key) - 1);
  }
});

function arrivalTime(spawn, beacon) {
  const remaining = 1 - spawn.progress;
  const underLight = beacon.charged ? Math.min(beacon.hold, remaining * travelTime(true)) : 0;
  return underLight + (remaining - underLight / travelTime(true)) * travelTime(false);
}

function paintLane(beacon, index, active) {
  const { button, status, detail, mapRoute } = lanes[index];
  const incoming = game.spawns.filter(spawn => spawn.route === beacon.route);
  const eta = Math.min(...incoming.map(spawn => arrivalTime(spawn, beacon)));
  const warning = mode === 'running' && eta < 3 && (!beacon.charged || beacon.hold <= eta);
  button.disabled = mode !== 'running';
  button.setAttribute('aria-disabled', String(button.disabled || beacon.cooldown > 0 || (!beacon.charged && active >= SIGNAL.slots)));
  button.setAttribute('aria-pressed', String(beacon.charged));
  button.classList.toggle('lit', beacon.charged);
  button.classList.toggle('warning', warning);
  mapRoute.classList.toggle('lit', beacon.charged);
  mapRoute.classList.toggle('warning', warning);
  const label = beacon.charged ? `熄灯 · ${Math.ceil(beacon.hold)}s`
    : beacon.cooldown > 0 ? `冷却 · ${Math.ceil(beacon.cooldown)}s`
    : active >= SIGNAL.slots ? '席位已满' : '点亮';
  text(status, label);
  text(detail, incoming.length ? `${incoming.length} 股在途 · ${Math.ceil(eta)}s 抵门`
    : beacon.threat > 0 ? '本波来路 · 暂无在途' : '暂无在途');
  const progress = beacon.charged ? beacon.hold / SIGNAL.hold : beacon.cooldown / SIGNAL.cooldown;
  button.style.setProperty('--progress', `${progress * 100}%`);
}

function paintContacts() {
  const live = new Set(game.spawns);
  for (const [spawn, marker] of contacts) {
    if (!live.has(spawn)) {
      marker.remove();
      contacts.delete(spawn);
    }
  }
  for (const spawn of live) {
    const index = game.beacons.findIndex(beacon => beacon.route === spawn.route);
    const { path, length } = lanes[index];
    const point = path.getPointAtLength(spawn.progress * length);
    let marker = contacts.get(spawn);
    if (!marker) {
      marker = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      marker.setAttribute('d', 'M-8 -7 8 0 -8 7 -4 0Z');
      nodes.contacts.append(marker);
      contacts.set(spawn, marker);
    }
    marker.setAttribute('class', game.beacons[index].charged ? 'foe slowed' : 'foe');
    marker.setAttribute('transform', `translate(${point.x} ${point.y})`);
  }
}

function render() {
  const seconds = Math.ceil(Math.max(0, DURATION - game.elapsed));
  const wave = Math.min(game.waveIndex, WAVES.length - 1);
  const active = game.beacons.filter(beacon => beacon.charged).length;
  nodes.gate.firstChild.nodeValue = String(Math.ceil(game.gateHp));
  nodes['gate-meter'].style.width = `${game.gateHp}%`;
  nodes['gate-meter'].classList.toggle('low', game.gateHp < 33);
  text(nodes.clock, `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`);
  text(nodes.slots, `${active} / ${SIGNAL.slots}`);
  text(nodes.intercepted, String(game.intercepted));
  const nextWaveIn = WAVE_ENDS[wave] - game.elapsed;
  const forecast = mode === 'ready' ? '待开始' : game.state !== 'running' ? '本局已结束'
    : game.nextSpawn >= nextWaveIn ? (wave < WAVES.length - 1 ? '换波后更新' : '没有新来潮')
    : `${ROUTES[game.routeForNextSpawn()]} · ${Math.ceil(game.nextSpawn)}s`;
  text(nodes.forecast, forecast);
  text(nodes['wave-note'], wave < WAVES.length - 1 && nextWaveIn <= 5 && game.state === 'running'
    ? `${Math.ceil(nextWaveIn)} 秒后换波。${WAVES[wave + 1]}` : WAVES[wave]);
  waves.forEach((element, index) => {
    const start = WAVE_ENDS[index - 1] ?? 0;
    const progress = Math.min(1, Math.max(0, (game.elapsed - start) / (WAVE_ENDS[index] - start)));
    element.style.setProperty('--progress', `${progress * 100}%`);
    if (index === wave) element.setAttribute('aria-current', 'step');
    else element.removeAttribute('aria-current');
  });
  game.beacons.forEach((beacon, index) => paintLane(beacon, index, active));
  paintContacts();
  const recentImpact = impact && game.elapsed - impact.time < .38;
  fort.classList.toggle('hit', Boolean(recentImpact && impact.kind === 'hit'));
  fort.classList.toggle('saved', Boolean(recentImpact && impact.kind === 'saved'));
}

function animate(now) {
  if (mode === 'running') {
    pendingTime += Math.min(.1, (now - (lastFrame ?? now)) / 1000);
    lastFrame = now;
    if (pendingTime >= STEP) {
      const { gateHp, intercepted, waveIndex } = game;
      while (pendingTime >= STEP && game.state === 'running') {
        game.update(STEP);
        pendingTime -= STEP;
      }
      if (game.gateHp < gateHp || game.intercepted > intercepted) {
        impact = { time: game.elapsed, kind: game.gateHp < gateHp ? 'hit' : 'saved' };
      }
      if (game.state !== 'running') {
        setMode(game.state);
      } else {
        if (game.waveIndex !== waveIndex) announce(WAVES[game.waveIndex]);
        render();
      }
    }
  }
  requestAnimationFrame(animate);
}

render();
requestAnimationFrame(animate);
