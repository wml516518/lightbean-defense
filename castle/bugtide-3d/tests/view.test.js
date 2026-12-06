import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { WORLD_BOUNDS, createBattleState } from '../src/rules.js';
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

test('landscape view fits the four battle boundaries on screen', () => {
  const state = createBattleState({ mode: 'campaign' });
  const view = createView(state);
  for (const [width, height] of [[1280, 720], [844, 390], [1024, 768], [800, 750]]) {
    view.resize(width, height);
    for (const x of [WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX]) {
      for (const z of [WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ]) {
        const corner = view.project(x, 0, z);
        assert.ok(corner.x > 0.06 && corner.x < 0.94, `${width}x${height} x=${corner.x}`);
        assert.ok(corner.y > 0.24 && corner.y < 0.85, `${width}x${height} y=${corner.y}`);
      }
    }
  }
  view.dispose();
});

test('view renders pickup and meteor danger areas and removes them on restart', () => {
  const state = createBattleState({ mode: 'endless' });
  const view = createView(state);
  state.saltCharges.push({ id: 'charge', x: 2, z: 3 });
  state.effects.push({ id: 'meteor', x: -2, z: 3, radius: 2, warning: true, life: 1, maxLife: 1.2 });
  view.sync();
  assert.equal(view.actors.charges.get('charge').model.position.x, 2);
  assert.equal(view.actors.effects.get('meteor').model.geometry.type, 'RingGeometry');
  view.reset(createBattleState({ mode: 'campaign' }));
  assert.equal(view.actors.charges.size, 0);
  assert.equal(view.actors.effects.size, 0);
  view.dispose();
});

test('coastal rocks do not hide enemies arriving at the front of the island', () => {
  const view = createView(createBattleState({ mode: 'endless' }));
  const outcrops = view.scene.getObjectsByProperty('isInstancedMesh', true).filter(mesh => mesh.geometry.type === 'IcosahedronGeometry');
  view.scene.updateMatrixWorld(true);
  for (let x = -8; x <= 8; x += 1) {
    const approach = new Vector3(x, 0.35, WORLD_BOUNDS.maxZ).sub(view.camera.position);
    const sightline = new Raycaster(view.camera.position, approach.clone().normalize(), 0, approach.length());
    assert.equal(sightline.intersectObjects(outcrops).length, 0, `shoreline blocked at x=${x}`);
  }
  view.dispose();
});
