import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the old Cape entrance still routes to the 3D Bug Tide game', () => {
  assert.match(source('castle/index.html'), /url=\.\.\/bugtide-3d\/\?chapter=cape/);
  assert.match(source('vite.config.js'), /\.\/bugtide-3d\/index\.html/);
});

test('3D entry offers both modes, the story and battle HUD without legacy links', () => {
  const page = source('bugtide-3d/index.html');
  assert.match(page, /<canvas id="scene"/);
  for (const id of ['campaign-start', 'endless-start', 'prologue', 'mission-hud', 'joystick', 'vitae-dial', 'health-value', 'score-row', 'event-note', 'event-time', 'event-copy', 'supply-note', 'supply-copy', 'webgl-error']) {
    assert.ok(page.includes(`id="${id}"`), id);
  }
  assert.doesNotMatch(page, /href="[^"]*\.\.\/bugtide\//);
  assert.doesNotMatch(page, /打开经典版/);
});
