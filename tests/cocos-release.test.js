import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));

test('the lobby exposes the Cocos build without replacing the old Bug Tide entry', () => {
  const lobby = source('index.html');
  assert.match(lobby, /href="\.\/bugtide-cocos\/"/);
  assert.match(lobby, /href="\.\/bugtide-3d\/"/);
  assert.match(lobby, /src="\.\/media\/bugtide-cocos\.jpg"/);
  assert.ok(exists('public/media/bugtide-cocos.jpg'));
});

test('the packaged Cocos build has a playable entry and local runtime assets', () => {
  const page = source('public/bugtide-cocos/index.html');
  for (const id of ['GameCanvas', 'start-button', 'restart-button', 'boss-wrap', 'upgrade-screen', 'result-screen']) {
    assert.ok(page.includes(`id="${id}"`), id);
  }
  for (const path of [
    'public/bugtide-cocos/application.js',
    'public/bugtide-cocos/hud.css',
    'public/bugtide-cocos/hud.js',
    'public/bugtide-cocos/cocos-js/cc.js',
    'public/bugtide-cocos/src/settings.json',
    'public/bugtide-cocos/assets/main/config.json',
    'public/bugtide-cocos/assets/resources/config.json',
  ]) {
    assert.ok(exists(path), path);
  }
});

test('victory and defeat both dismiss the combat controls', () => {
  const css = source('public/bugtide-cocos/hud.css');
  assert.match(css, /\.phase-victory \.joystick/);
  assert.match(css, /\.phase-victory \.fire-button/);
  assert.match(css, /\.phase-defeat \.joystick/);
  assert.match(css, /\.phase-defeat \.fire-button/);
});
