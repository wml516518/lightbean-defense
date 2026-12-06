import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattleState } from '../src/rules.js';
import { createThreeDView } from '../src/view.js';

function createView(state) {
  const renderer = { setSize() {}, render() {}, dispose() {} };
  return createThreeDView(null, state, renderer);
}

test('view creates real 3D actors and syncs scene graph children', () => {
  const state = createBattleState({ mode: 'campaign' });
  const view = createView(state);
  view.sync();
  assert.ok(view.scene.children.length > 5);
  assert.ok(view.camera.isPerspectiveCamera);
  assert.ok(view.actors.player.model.isObject3D);
  assert.equal(Math.round(view.actors.player.model.scale.x * 100) / 100, 0.58);
  view.dispose();
});

test('view creates and removes actors as rules mutate', () => {
  const state = createBattleState({ mode: 'endless' });
  const view = createView(state);
  view.sync();
  assert.ok(view.actors.enemies.size > 0);
  state.enemies = [];
  state.bullets = [];
  state.effects = [];
  view.sync();
  assert.equal(view.actors.enemies.size, 0);
  assert.equal(view.actors.bullets.size, 0);
  assert.equal(view.actors.effects.size, 0);
  view.dispose();
});
