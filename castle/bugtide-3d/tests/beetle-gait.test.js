import test from 'node:test';
import assert from 'node:assert/strict';
import { updateBeetleGait } from '../src/beetle-gait.js';

function travel(strideLength, frames, distance = 1) {
  const weights = [0, 0, 0, 0];
  const data = { gaitStrideLength: strideLength, armorMorphs: [{ weights, indices: [0, 1, 2, 3] }] };
  updateBeetleGait(data, 0, 0, 0);
  for (let step = 1; step <= frames; step += 1) {
    updateBeetleGait(data, 0, distance * step / frames, 1 / frames);
    data.sweepMax = Math.max(data.sweepMax ?? 0, weights[0], weights[1]);
  }
  return data;
}

test('swift has a faster gait than worker and armor at the same travel speed', () => {
  const armor = travel(1.35, 60);
  const worker = travel(1.0, 60);
  const swift = travel(0.75, 60);
  assert.ok(swift.gaitPhase > worker.gaitPhase);
  assert.ok(worker.gaitPhase > armor.gaitPhase);
  assert.ok(worker.sweepMax > 0.15, 'sweep must be visible');
});

test('insect stride advances the same distance at 30, 60, and 120 fps', () => {
  for (const distance of [1, 6]) {
    const samples = [30, 60, 120].map(frames => travel(0.75, frames, distance));
    for (const data of samples) {
      assert.ok(Math.abs(data.gaitPhase - samples[0].gaitPhase) < 0.0001);
      assert.ok(data.armorMorphs[0].weights.every(Number.isFinite));
      for (let step = 0; step < 90; step += 1) updateBeetleGait(data, 0, distance, 1 / 60);
      assert.deepEqual(data.armorMorphs[0].weights, [0, 0, 0, 0]);
    }
  }
});
