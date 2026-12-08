import { byId, createHud } from './hud.js';
import { createBattleState, stepBattle } from './rules.js';
import { createThreeDView } from './view.js';
import './style.css';

const canvas = byId('scene');
const joystick = byId('joystick');
const stick = joystick.firstElementChild;
const movementKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
const pressed = new Set();
const touch = { x: 0, y: 0, pointer: null };
let state;
let view;
let active = false;
let paused = false;
let frame = 0;
let lastFrame = 0;
let lastHud = 0;
let lostContext = false;
const hud = createHud({ start, resume, menu });

function updateStick(event) {
  const bounds = joystick.getBoundingClientRect();
  const x = (event.clientX - bounds.left - bounds.width / 2) / 37;
  const y = (event.clientY - bounds.top - bounds.height / 2) / 37;
  const distance = Math.max(1, Math.hypot(x, y));
  touch.x = x / distance;
  touch.y = y / distance;
  stick.style.transform = `translate(${touch.x * 34}px, ${touch.y * 34}px)`;
}

function resetStick() {
  const pointer = touch.pointer;
  touch.pointer = null;
  touch.x = touch.y = 0;
  stick.style.transform = '';
  if (pointer !== null && joystick.hasPointerCapture(pointer)) joystick.releasePointerCapture(pointer);
}

function clearInput() {
  pressed.clear();
  resetStick();
}

function moveInput() {
  const down = (...keys) => keys.some(key => pressed.has(key)) ? 1 : 0;
  return { move: {
    x: down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA') + touch.x,
    y: down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW') + touch.y,
  } };
}

function draw(delta) {
  view.sync(delta);
  view.render(delta);
  hud.markTarget(state, view);
}

function tick(now) {
  frame = 0;
  if (!active || paused || state.status !== 'playing') return;
  const delta = lastFrame ? Math.min(0.085, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  const input = moveInput();
  const substeps = Math.ceil(delta * 60);
  for (let step = 0; step < substeps && state.status === 'playing'; step += 1) stepBattle(state, input, delta / substeps);
  draw(delta);
  if (now - lastHud >= 80 || state.status !== 'playing') {
    hud.update(state);
    lastHud = now;
  }
  if (state.status === 'playing') frame = requestAnimationFrame(tick);
  else {
    clearInput();
    hud.showPanel(state.status, state);
  }
}

function resize() {
  if (!view || !active) return;
  view.resize(canvas.clientWidth, canvas.clientHeight);
  draw(0);
}

function start(mode = state?.mode ?? 'campaign') {
  if (lostContext) return;
  cancelAnimationFrame(frame);
  clearInput();
  state = createBattleState({ mode });
  if (mode === 'endless') {
    state.storage = {
      getItem: key => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    };
  }
  try {
    if (view) view.reset(state);
    else view = createThreeDView(canvas, state);
  } catch (error) {
    console.warn('Bug Tide 3D could not start', error);
    hud.showError();
    return;
  }
  active = true;
  paused = false;
  lastFrame = lastHud = 0;
  hud.showBattle();
  hud.update(state);
  resize();
  frame = requestAnimationFrame(tick);
}

function pause() {
  if (!active || paused || state.status !== 'playing') return;
  paused = true;
  cancelAnimationFrame(frame);
  frame = 0;
  clearInput();
  hud.showPanel('paused', state);
}

function resume() {
  if (!active || state.status !== 'playing' || frame !== 0) return;
  paused = false;
  lastFrame = 0;
  hud.showBattle();
  hud.update(state);
  byId('pause').focus({ preventScroll: true });
  frame = requestAnimationFrame(tick);
}

function menu() {
  cancelAnimationFrame(frame);
  frame = 0;
  active = paused = false;
  clearInput();
  hud.showMenu();
}

byId('pause').addEventListener('click', pause);
window.addEventListener('resize', resize);
window.addEventListener('blur', clearInput);
joystick.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  lostContext = true;
  menu();
  hud.showError();
});
canvas.addEventListener('webglcontextrestored', () => {
  view?.dispose();
  view = undefined;
  lostContext = false;
  byId('front').inert = false;
  menu();
});
window.addEventListener('keydown', event => {
  if (event.code === 'Escape' && active && state.status === 'playing' && !event.repeat) {
    if (paused) resume();
    else pause();
  }
  if (!active || paused || state.status !== 'playing' || !movementKeys.has(event.code)) return;
  event.preventDefault();
  pressed.add(event.code);
});
window.addEventListener('keyup', event => pressed.delete(event.code));

joystick.addEventListener('pointerdown', event => {
  if (touch.pointer !== null || !active || paused) return;
  event.preventDefault();
  touch.pointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  updateStick(event);
});
joystick.addEventListener('pointermove', event => { if (touch.pointer === event.pointerId) updateStick(event); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  joystick.addEventListener(type, event => { if (touch.pointer === event.pointerId) resetStick(); });
}

if (new URLSearchParams(location.search).get('chapter') === 'cape') hud.episode(0);
window.__bugTide3D = { get state() { return state; }, get view() { return view; }, start, pause, resume, restart: () => start() };
