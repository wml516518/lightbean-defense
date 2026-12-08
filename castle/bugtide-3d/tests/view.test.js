import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { WORLD_BOUNDS, createBattleState } from '../src/rules.js';
import { cloneAsset } from '../src/assets.js';
import { createIsland } from '../src/island.js';
import { updateHeroPose } from '../src/models.js';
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

test('disposing a view releases the sea reflection target and shore texture', () => {
  const view = createView(createBattleState({ mode: 'campaign' }));
  const water = view.scene.getObjectByName('storm sea');
  const released = [];
  water.getRenderTarget().addEventListener('dispose', () => released.push('reflection'));
  water.material.uniforms.shoreDepth.value.addEventListener('dispose', () => released.push('shore'));
  view.dispose();
  assert.deepEqual(released.sort(), ['reflection', 'shore']);
});

test('hero legs swing in opposition and the weapon recoils from its stored resting pose', () => {
  const state = createBattleState({ mode: 'endless' });
  const view = createView(state);
  const { legs, weapon } = view.actors.player.model.userData;
  const rest = weapon.position.clone();
  state.fireTimer = 1000;
  view.sync();
  assert.deepEqual(weapon.position.toArray(), rest.toArray());
  state.elapsed = 0.1;
  state.player.moving = true;
  state.player.lastShotAt = state.elapsed;
  view.sync();
  assert.ok(legs[0].rotation.x * legs[1].rotation.x < 0);
  assert.ok(weapon.position.z < rest.z);
  state.elapsed += 0.2;
  state.player.moving = false;
  for (let frame = 0; frame < 60; frame += 1) view.sync();
  assert.ok(legs.every(leg => Math.abs(leg.rotation.x) < 0.001));
  assert.deepEqual(weapon.position.toArray(), rest.toArray());
  view.dispose();
});

test('hero animation preserves a nonzero imported bind rotation', () => {
  const leg = new Group();
  leg.rotation.set(0.19, 0.22, 0.14);
  const bind = leg.quaternion.clone();
  const weapon = new Group();
  weapon.position.set(0.25, 1.52, 0.46);
  const hero = new Group();
  hero.userData = { weapon, legs: [leg], weaponRest: weapon.position.clone(), legRest: [bind] };
  for (let frame = 0; frame < 30; frame += 1) updateHeroPose(hero, { moving: true }, 0.1);
  assert.ok(leg.quaternion.angleTo(bind) > 0.2);
  for (let frame = 0; frame < 60; frame += 1) updateHeroPose(hero, { moving: false }, 0.2);
  assert.ok(leg.quaternion.angleTo(bind) < 0.001);
  assert.deepEqual(weapon.position.toArray(), [0.25, 1.52, 0.46]);
});

test('painted hero alternates its stride morphs and blends back to idle', () => {
  const weapon = new Group();
  const hero = new Group();
  const weights = [0, 0];
  hero.userData = {
    weapon, weaponRest: weapon.position.clone(), legs: [], legRest: [],
    morphs: [{ mesh: { morphTargetInfluences: weights }, indices: [0, 1] }],
  };
  const active = new Set();
  for (let frame = 0; frame < 60; frame += 1) {
    updateHeroPose(hero, { moving: true }, frame / 60);
    assert.equal(weights[0] * weights[1], 0);
    weights.forEach((weight, index) => { if (weight > 0.5) active.add(index); });
  }
  assert.equal(active.size, 2);
  for (let frame = 60; frame < 120; frame += 1) updateHeroPose(hero, { moving: false }, frame / 60);
  assert.ok(weights.every(weight => weight < 0.001));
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

test('removing an enemy disposes its material but preserves cached geometry', () => {
  const state = createBattleState({ mode: 'endless' });
  const first = state.enemies[0];
  const second = { ...first, id: first.id + 100 };
  state.enemies = [first, second];
  const view = createView(state);
  const source = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  const removed = cloneAsset(source, true);
  const survivor = cloneAsset(source, true);
  view.actors.enemies.get(first.id).model.add(removed);
  view.actors.enemies.get(second.id).model.add(survivor);
  const disposals = [];
  source.geometry.addEventListener('dispose', () => disposals.push('shared geometry'));
  removed.material.addEventListener('dispose', () => disposals.push('removed material'));
  survivor.material.addEventListener('dispose', () => disposals.push('surviving material'));
  state.enemies = [second];
  view.sync();
  assert.equal(survivor.geometry, source.geometry);
  assert.deepEqual(disposals, ['removed material']);
  view.dispose();
});

test('armor gait lifts alternating tripods only as the actor moves', () => {
  const state = createBattleState({ mode: 'endless' });
  const enemy = { ...state.enemies[0], kind: 'armor', x: 0, z: 0 };
  state.enemies = [enemy];
  const view = createView(state);
  const model = view.actors.enemies.get(enemy.id).model;
  const weights = [0, 0, 0, 0];
  model.userData.armorMorphs = [{ weights, indices: [0, 1, 2, 3] }];
  for (let step = 0; step < 30; step += 1) {
    state.elapsed += 1 / 60;
    view.sync();
  }
  assert.deepEqual(weights, [0, 0, 0, 0]);
  const lifted = new Set();
  for (let step = 0; step < 30; step += 1) {
    state.elapsed += 1 / 60;
    enemy.z += 0.045;
    view.sync();
    if (weights[2] > 0.1) lifted.add('A');
    if (weights[3] > 0.1) lifted.add('B');
    assert.equal(weights[2] * weights[3], 0);
  }
  assert.equal(lifted.size, 2);
  for (let step = 0; step < 60; step += 1) {
    state.elapsed += 1 / 60;
    view.sync();
  }
  assert.ok(weights.every(weight => weight < 0.001));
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

test('wide battle views show the hero larger from a lower angle', () => {
  const state = createBattleState({ mode: 'campaign' });
  const view = createView(state);
  const { x, z } = state.player;
  const ground = view.heightAt(x, z);
  for (const [width, height] of [[1280, 720], [844, 390]]) {
    view.resize(width, height);
    const pitch = Math.asin(-view.camera.getWorldDirection(new Vector3()).y) * 180 / Math.PI;
    assert.ok(pitch < 30, `${width}x${height} pitch=${pitch}`);
    const heroHeight = view.project(x, ground, z).y - view.project(x, ground + 1.35, z).y;
    assert.ok(heroHeight > 0.027, `${width}x${height} hero height=${heroHeight}`);
  }
  view.dispose();
});

test('portrait view moves closer without losing its smooth player follow', () => {
  const state = createBattleState({ mode: 'endless' });
  const view = createView(state);
  view.resize(390, 844);
  const { x, z } = state.player;
  const ground = view.heightAt(x, z);
  const heroHeight = view.project(x, ground, z).y - view.project(x, ground + 1.35, z).y;
  assert.ok(heroHeight > 0.031, `portrait hero height=${heroHeight}`);

  state.player.x = 17;
  state.player.z = -16;
  view.render(1 / 60);
  assert.ok(view.camera.position.x > x && view.camera.position.x < state.player.x);
  for (let frame = 0; frame < 90; frame += 1) view.render(1 / 60);
  const position = view.project(state.player.x, view.heightAt(state.player.x, state.player.z), state.player.z);
  assert.ok(Math.abs(position.x - 0.5) < 0.01);
  assert.ok(Math.abs(position.y - 0.5) < 0.15);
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

test('near-field terrain, walls and paths use resolved surface detail', () => {
  const terrain = createIsland();
  const land = terrain.island.getObjectByName('island surface');
  assert.ok(land.material.map);
  assert.ok(land.material.normalMap);
  assert.ok(land.material.roughnessMap);

  const walls = terrain.island.getObjectByName('terrace stone walls');
  assert.equal(walls.geometry.type, 'RoundedBoxGeometry');
  assert.ok(walls.material.map);
  assert.ok(walls.material.normalMap);
  assert.ok(walls.material.roughnessMap);

  const caps = terrain.island.getObjectByName('terrace wall caps');
  assert.ok(caps.isInstancedMesh);
  assert.ok(caps.count > 40);

  const trail = terrain.island.getObjectByName('mud paths');
  assert.ok(trail.geometry.getAttribute('uv'));
  assert.ok(trail.material.map);
  assert.ok(trail.material.normalMap);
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
