import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, buildTower, upgradeTower, waveSpec, damageEnemies, TOWERS } from '../src/rules.js';

test('building spends energy only once and rejects occupied or invalid slots', () => {
  const state = createState();
  assert.equal(buildTower(state, 4, 'pea').ok, true);
  assert.equal(state.energy, 320 - TOWERS.pea.cost);
  const balance = state.energy;
  assert.equal(buildTower(state, 4, 'pea').ok, false);
  assert.equal(buildTower(state, -1, 'pea').ok, false);
  assert.equal(buildTower(state, 100, 'pea').ok, false);
  assert.equal(state.energy, balance);
});

test('insufficient funds never change the defense', () => {
  const state = createState();
  state.energy = 0;
  assert.equal(buildTower(state, 2, 'mortar').ok, false);
  assert.equal(state.towers.length, 0);
});

test('upgrades consume energy and stop at level three', () => {
  const state = createState();
  state.energy = 1000;
  buildTower(state, 0, 'pea');
  assert.equal(upgradeTower(state, 0).ok, true);
  assert.equal(upgradeTower(state, 0).ok, true);
  const balance = state.energy;
  assert.equal(upgradeTower(state, 0).ok, false);
  assert.equal(state.towers[0].level, 3);
  assert.equal(state.energy, balance);
});

test('six waves grow stronger and end with a boss', () => {
  assert.ok(waveSpec(6).count > waveSpec(1).count);
  assert.ok(waveSpec(6).health > waveSpec(1).health);
  assert.equal(waveSpec(6).boss, true);
});

test('splash damages only living enemies in radius', () => {
  const enemies = [{ x: 0, z: 0, hp: 20 }, { x: 1, z: 0, hp: 20 }, { x: 4, z: 0, hp: 20 }, { x: 0, z: 0, hp: 0 }];
  damageEnemies(enemies, { x: 0, z: 0 }, 2, 8);
  assert.deepEqual(enemies.map(enemy => enemy.hp), [12, 12, 20, 0]);
});
