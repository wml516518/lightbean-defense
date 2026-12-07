import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the lobby and old Cape entrance point to the same 3D Bug Tide game', () => {
  assert.match(source('index.html'), /href="\.\/bugtide-3d\/" aria-label="进入《虫潮》"/);
  assert.match(source('castle/index.html'), /url=\.\.\/bugtide-3d\/\?chapter=cape/);
  assert.match(source('vite.config.js'), /\.\/bugtide-3d\/index\.html/);
});

test('3D entry offers both modes, the story, battle HUD and a WebGL fallback link', () => {
  const page = source('bugtide-3d/index.html');
  assert.match(page, /<canvas id="scene"/);
  for (const id of ['campaign-start', 'endless-start', 'prologue', 'mission-hud', 'joystick', 'vitae-dial', 'health-value', 'score-row', 'event-note', 'event-time', 'event-copy', 'supply-note', 'supply-copy', 'webgl-error']) {
    assert.ok(page.includes(`id="${id}"`), id);
  }
  assert.match(page, /href="\.\.\/bugtide\/"/);
});
