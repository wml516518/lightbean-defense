import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { WORLD_BOUNDS, createBattleState } from '../src/rules.js';
import { createIsland } from '../src/island.js';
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
  const outcrops = view.scene.getObjectByName('coastal rocks');
  view.scene.updateMatrixWorld(true);
  for (let x = -8; x <= 8; x += 1) {
    const approach = new Vector3(x, 0.35, WORLD_BOUNDS.maxZ).sub(view.camera.position);
    const sightline = new Raycaster(view.camera.position, approach.clone().normalize(), 0, approach.length());
    assert.equal(sightline.intersectObject(outcrops).length, 0, `shoreline blocked at x=${x}`);
  }
  view.dispose();
});

test('island builds layered terraces and the approved landmark set', () => {
  const terrain = createIsland();
  const start = terrain.heightAt(0, 7);
  const center = terrain.heightAt(0, -6);
  const lighthouse = terrain.heightAt(14, -22.2);
  assert.ok(center - start > 0.35, 'central relay should sit on a raised mesa');
  assert.ok(lighthouse > center, 'lighthouse promontory should be the highest tier');
  for (const name of ['central mesa', 'east terrace', 'dock terrace', 'lighthouse promontory', 'salt pools', 'shipwreck', 'keeper cottage', 'causeway bridge']) {
    assert.ok(terrain.island.getObjectByName(name), name);
  }
  for (let z = 7; z >= -6; z -= 0.1) {
    assert.ok(Math.abs(terrain.heightAt(0, z - 0.1) - terrain.heightAt(0, z)) < 0.12, `abrupt central rise at z=${z}`);
  }
});

test('actors, bullets and relay stations follow the layered ground', () => {
  const state = createBattleState({ mode: 'campaign' });
  state.player.x = 0;
  state.player.z = -6;
  state.bullets = [{ id: 901, x: 0, z: -6, vx: 1, vz: 0 }];
  state.effects = [{ id: 902, x: 0, z: -6, radius: 0.5, life: 0.2, maxLife: 0.2 }];
  const view = createView(state);
  view.sync();
  const center = view.heightAt(0, -6);
  const dock = view.heightAt(-9, 5);
  assert.ok(Math.abs(view.actors.player.model.position.y - center) < 0.001);
  assert.ok(Math.abs(view.actors.bullets.get(901).model.position.y - center - 0.61) < 0.001);
  assert.ok(Math.abs(view.actors.effects.get(902).model.position.y - center - 0.34) < 0.001);
  assert.ok(Math.abs(view.scene.getObjectByName('relay-station-0').position.y - dock) < 0.001);
  view.dispose();
});
