import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceGait } from '../cocos/bugtide/assets/scripts/BeetleGait.ts';

test('travel alternates tripod lifts and stationary insects settle', () => {
  const gait = { phase: 0, drive: 0, weights: [0, 0, 0, 0] };
  advanceGait(gait, 0.25, 0.1, 1);
  assert.ok(gait.weights[0] > 0.6 && gait.weights[2] > 0.6);
  assert.equal(gait.weights[3], 0);
  advanceGait(gait, 0.5, 0.2, 1);
  assert.ok(gait.weights[1] > 0.6 && gait.weights[3] > 0.6);
  assert.equal(gait.weights[2], 0);
  for (let frame = 0; frame < 60; frame += 1) advanceGait(gait, 0, 1 / 60, 1);
  assert.deepEqual(gait.weights, [0, 0, 0, 0]);
});
