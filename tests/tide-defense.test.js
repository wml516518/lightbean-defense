import test from 'node:test';
import assert from 'node:assert/strict';
import { createTideDefense } from '../castle/tide-prototype/core.js';

test('charging a beacon reroutes the selected spawning wave', () => {
  const game = createTideDefense({ seed: 'prototype' });
  const openSpawner = game.beacons.find(beacon => beacon.id === 'reef').route;
  assert.equal(game.routeForNextSpawn(), openSpawner);
  game.chargeBeacon('reef');
  const closedSpawner = game.routeForNextSpawn();
  assert.notEqual(closedSpawner, openSpawner);
  while (!game.spawns.length) game.update(1 / 60);
  assert.equal(game.spawns[0].route, closedSpawner);
});

test('manually dousing a beacon frees a slot but starts its cooldown', () => {
  const game = createTideDefense();
  assert.equal(game.chargeBeacon('reef'), true);
  assert.equal(game.chargeBeacon('channel'), true);
  assert.equal(game.chargeBeacon('causeway'), false);
  assert.equal(game.douseBeacon('reef'), true);
  assert.equal(game.douseBeacon('reef'), false);
  assert.equal(game.chargeBeacon('reef'), false);
  assert.equal(game.chargeBeacon('causeway'), true);
  for (let tick = 0; tick < 360; tick++) game.update(1 / 60);
  assert.equal(game.beacons[0].cooldown, 0);
  game.douseBeacon('channel');
  assert.equal(game.chargeBeacon('reef'), true);
});

test('beacons and route forecast remain safe after the last wave', () => {
  const game = createTideDefense();
  game.elapsed = 119.99;
  game.waveIndex = 2;
  game.chargeBeacon('causeway');
  game.update(1 / 60);
  assert.equal(game.state, 'cleared');
  assert.equal(game.routeForNextSpawn(), null);
  assert.equal(game.chargeBeacon('reef'), false);
  assert.equal(game.douseBeacon('causeway'), false);
});

test('wave changes preserve lit beacons and let them expire into cooldown', () => {
  const game = createTideDefense();
  game.elapsed = 31.99;
  game.chargeBeacon('reef');
  game.update(1 / 60);
  assert.equal(game.waveIndex, 1);
  assert.equal(game.beacons[0].charged, true);
  for (let tick = 0; tick < 1440; tick++) game.update(1 / 60);
  assert.equal(game.beacons[0].charged, false);
  assert.ok(game.beacons[0].cooldown > 5);
});

test('a spawn due across a wave boundary belongs to the incoming wave', () => {
  const game = createTideDefense();
  game.elapsed = 31.99;
  game.nextSpawn = 0.012;
  assert.equal(game.routeForNextSpawn(), 'channel');
  game.update(1 / 60);
  assert.equal(game.waveIndex, 1);
  assert.equal(game.spawns[0].route, 'channel');
});

test('no new tide spawns after the defense timer expires', () => {
  const game = createTideDefense();
  game.elapsed = 119.99;
  game.waveIndex = 2;
  game.nextSpawn = 0.012;
  game.update(1 / 60);
  assert.equal(game.state, 'cleared');
  assert.equal(game.spawns.length, 0);
});

test('idle defenders lose the gate and cannot finish the prototype', () => {
  const game = createTideDefense({ seed: 'prototype' });
  for (let tick = 0; tick < 6000; tick++) game.update(1 / 60);
  assert.equal(game.state, 'failed');
});

test('rotating pressure clears all waves without losing the gate', () => {
  const game = createTideDefense({ seed: 'prototype' });
  for (let tick = 0; tick < 7300 && game.state === 'running'; tick++) {
    const active = game.beacons.filter(beacon => beacon.charged);
    const target = active.length < 2 ? game.beacons
      .filter(beacon => !beacon.charged && beacon.cooldown <= 0)
      .sort((a, b) => b.threat - a.threat)[0] : null;
    if (target) game.chargeBeacon(target.id);
    game.update(1 / 60);
  }
  assert.equal(game.state, 'cleared');
  assert.ok(game.elapsed > 119);
  assert.ok(game.gateHp > 0);
  assert.ok(game.intercepted > 0);
});

test('a three-second response cadence leaves room for mistakes across different tides', () => {
  for (const seed of ['prototype', 'north', 'cliff', 'swell', 'foam', 'moon', 'storm']) {
    const game = createTideDefense({ seed });
    for (let tick = 0; tick < 7300 && game.state === 'running'; tick++) {
      if (tick > 0 && tick % 180 === 0) {
        const routesUnderPressure = game.beacons.filter(beacon => beacon.threat > 0);
        for (const beacon of game.beacons) {
          if (!routesUnderPressure.includes(beacon)) game.douseBeacon(beacon.id);
        }
        for (const beacon of routesUnderPressure) game.chargeBeacon(beacon.id);
      }
      game.update(1 / 60);
    }
    assert.equal(game.state, 'cleared', seed);
    assert.ok(game.gateHp > 25, `${seed}: ${game.gateHp}% gate durability`);
  }
});
