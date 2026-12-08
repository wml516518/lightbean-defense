import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetScheduler } from '../src/asset-scheduler.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

function deferredTask() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { task: () => promise, resolve, reject };
}

test('critical gameplay assets start before delayed scenery', async () => {
  let clock = 0;
  const started = [];
  const scheduler = createAssetScheduler({
    backgroundDelay: 1000,
    now: () => clock,
    setTimer: callback => {
      const timer = { callback };
      return timer;
    },
    clearTimer: () => {},
  });

  const scenery = deferredTask();
  const sceneryLoad = scheduler.enqueue('background', () => {
    started.push('scenery');
    return scenery.task();
  });
  clock = 1;
  const hero = deferredTask();
  scheduler.enqueue('critical', () => {
    started.push('hero');
    return hero.task();
  });
  await flush();

  assert.deepEqual([...started], ['hero']);
  clock = 1000;
  hero.resolve();
  await flush();
  assert.deepEqual([...started], ['hero', 'scenery']);
  scenery.resolve();
  await sceneryLoad;
});

test('only one background model downloads at a time', async () => {
  const started = [];
  const tasks = [deferredTask(), deferredTask()];
  const scheduler = createAssetScheduler({
    backgroundDelay: 0,
    setTimer: callback => ({ callback }),
    clearTimer: () => {},
  });

  const loads = tasks.map((entry, index) => scheduler.enqueue('background', () => {
    started.push(index);
    return entry.task();
  }));
  await flush();
  assert.deepEqual([...started], [0]);

  tasks[0].resolve();
  await flush();
  assert.deepEqual([...started], [0, 1]);
  tasks[1].resolve();
  await Promise.all(loads);
});

test('foreground models load in order without competing for bandwidth', async () => {
  const started = [];
  const hero = deferredTask();
  const worker = deferredTask();
  const scheduler = createAssetScheduler({
    backgroundDelay: 0,
    setTimer: callback => ({ callback }),
    clearTimer: () => {},
  });

  const loads = [
    scheduler.enqueue('critical', () => {
      started.push('hero');
      return hero.task();
    }),
    scheduler.enqueue('critical', () => {
      started.push('worker');
      return worker.task();
    }),
  ];
  await flush();
  assert.deepEqual([...started], ['hero']);

  hero.resolve();
  await flush();
  assert.deepEqual([...started], ['hero', 'worker']);
  worker.resolve();
  await Promise.all(loads);
});
