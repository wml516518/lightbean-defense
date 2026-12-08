import test from 'node:test';
import assert from 'node:assert/strict';
import { createSea, sampleSeaHeight, SEA_LEVEL } from '../src/sea.js';

test('sea has bounded moving swells and preserves the mean waterline', () => {
  let maximum = 0;
  let movement = 0;
  for (let index = 0; index < 120; index += 1) {
    const start = sampleSeaHeight(index - 60, index * 0.8, 0);
    const later = sampleSeaHeight(index - 60, index * 0.8, 2);
    assert.ok(Number.isFinite(start));
    maximum = Math.max(maximum, Math.abs(start - SEA_LEVEL));
    movement = Math.max(movement, Math.abs(later - start));
  }
  assert.ok(maximum > 0.1 && maximum < 0.55);
  assert.ok(movement > 0.1);
});

test('sea uses a tessellated reflective surface, sampled shore depth and explicit disposal', () => {
  const { water, animateSea, dispose } = createSea({ heightAt: (across, along) => across > 0 && along > 0 ? 1 : -8 });
  assert.equal(water.name, 'storm sea');
  assert.ok(water.isReflector);
  assert.ok(water.geometry.attributes.position.count > 20000);
  assert.ok(water.geometry.index.count / 3 < 65000);
  assert.equal(water.material.fog, true);
  const depth = water.material.uniforms.shoreDepth.value;
  assert.equal(depth.image.width, 256);
  assert.notEqual(depth.image.data[4 * (100 * 256 + 100)], depth.image.data[4 * (150 * 256 + 150)]);
  animateSea(4, { position: { x: -38, z: -31 }, rotation: { y: 0.32 } });
  assert.equal(water.material.uniforms.tideTime.value, 4);
  assert.deepEqual(water.material.uniforms.vesselPosition.value.toArray(), [-38, -31]);
  const disposed = [];
  depth.addEventListener('dispose', () => disposed.push('depth'));
  water.getRenderTarget().addEventListener('dispose', () => disposed.push('reflection'));
  dispose();
  assert.deepEqual(disposed.sort(), ['depth', 'reflection']);
});
