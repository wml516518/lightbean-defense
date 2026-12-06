import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const lobby = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const legacy = readFileSync(new URL('../castle/index.html', import.meta.url), 'utf8');
const bugtide = new URL('../public/bugtide/index.html', import.meta.url);

test('the lobby exposes one Bug Tide card, while old Cape links open its first chapter', () => {
  assert.equal([...lobby.matchAll(/aria-label="进入《虫潮》"/g)].length, 1);
  assert.doesNotMatch(lobby, /href="\.\/castle\/"/);
  assert.match(legacy, /url=\.\.\/bugtide-3d\/\?chapter=cape/);
});

test('the packaged Bug Tide entry includes both modes and its referenced bundles', () => {
  const html = readFileSync(bugtide, 'utf8');
  for (const id of ['campaign-start', 'endless-start', 'prologue', 'mission-hud']) assert.ok(html.includes(`id="${id}"`));
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^\"]+)"/g)];
  assert.ok(assets.length >= 3);
  for (const [, asset] of assets) assert.ok(existsSync(new URL(asset, bugtide)), `${asset} is missing`);
});
