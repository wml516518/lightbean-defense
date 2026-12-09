import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function loadHud() {
  const listeners = new Map();
  const elements = new Map();
  const document = {
    hidden: false,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        className: '',
        classList: { add() {}, remove() {}, toggle() {} },
        style: { setProperty() {} },
        addEventListener(name, callback) { listeners.set(`${id}:${name}`, callback); },
        setAttribute() {},
        focus() {},
      });
      return elements.get(id);
    },
    addEventListener(name, callback) { listeners.set(name, callback); },
  };
  const window = { document, addEventListener(name, callback, capture) {
    listeners.set(name, callback);
    if (capture) listeners.set(`${name}:capture`, callback);
  } };
  const context = vm.createContext({ window, document, performance: { now: () => 0 } });
  vm.runInContext(readFileSync(new URL('../cocos/bugtide/build-templates/web-mobile/hud.js', import.meta.url), 'utf8'), context);
  const key = (type, code, tagName = code === 'Space' ? 'CANVAS' : 'BUTTON') =>
    listeners.get(type)?.({ code, preventDefault() {}, target: { tagName } });
  return { window, key, listeners, document };
}

test('WASD works when an HTML control has focus and releases on blur', () => {
  const { window, key, listeners } = loadHud();
  window.BugTideHud.setPhase('playing');
  key('keydown', 'KeyD');
  assert.equal(window.BugTideInput.keyboardX, 1);
  key('keydown', 'KeyW');
  assert.equal(window.BugTideInput.keyboardY, -1);
  key('keyup', 'KeyD');
  assert.equal(window.BugTideInput.keyboardX, 0);
  key('keydown', 'Space');
  assert.equal(window.BugTideInput.keyboardOverdrive, true);
  listeners.get('blur')();
  assert.equal(window.BugTideInput.keyboardY, 0);
  assert.equal(window.BugTideInput.keyboardOverdrive, false);
});

test('keyboard input runs before the Cocos canvas stops event propagation', () => {
  const { window, listeners } = loadHud();
  const event = { code: 'Space', preventDefault() {}, target: { tagName: 'CANVAS' } };
  window.BugTideHud.setPhase('playing');
  listeners.get('keydown:capture')?.(event);
  assert.equal(window.BugTideInput.keyboardOverdrive, true);
  listeners.get('keyup:capture')?.(event);
  assert.equal(window.BugTideInput.keyboardOverdrive, false);
});

test('Space can activate a menu button without leaking into combat', () => {
  const { window, key } = loadHud();
  window.BugTideHud.setPhase('intro');
  key('keydown', 'Space', 'BUTTON');
  window.BugTideHud.setPhase('playing');
  assert.equal(window.BugTideInput.keyboardOverdrive, false);
});

test('hiding the page clears held combat input', () => {
  const { window, key, document, listeners } = loadHud();
  window.BugTideHud.setPhase('playing');
  key('keydown', 'KeyA');
  key('keydown', 'Space');
  document.hidden = true;
  listeners.get('visibilitychange')();
  assert.equal(window.BugTideInput.keyboardX, 0);
  assert.equal(window.BugTideInput.keyboardOverdrive, false);
});
