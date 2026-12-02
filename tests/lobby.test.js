import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const readPage = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('lobby links to the game without loading the 3D bundle', async () => {
  const html = await readPage('index.html');

  assert.match(html, /href="\.\/game\.html"/);
  assert.match(html, /AILOONG ARCADE/);
  assert.match(html, /光屿游戏厅/);
  assert.doesNotMatch(html, /src\/main\.js/);
});

test('game page loads the playable Three.js entry', async () => {
  const html = await readPage('game.html');

  assert.match(html, /<title>光豆防线 · 暮光小岛<\/title>/);
  assert.match(html, /src="\/src\/main\.js"/);
});
