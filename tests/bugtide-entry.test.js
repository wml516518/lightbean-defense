import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const lobby = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const legacy = readFileSync(new URL('../castle/index.html', import.meta.url), 'utf8');

test('the lobby retires the legacy Bug Tide entries and keeps the Cocos remake primary', () => {
  assert.equal([...lobby.matchAll(/aria-label="进入《虫潮》"/g)].length, 0);
  assert.doesNotMatch(lobby, /href="\.\/bugtide-3d\//);
  assert.doesNotMatch(lobby, /href="\.\/bugtide\/"/);
  assert.doesNotMatch(lobby, /href="\.\/castle\/"/);
  assert.match(lobby, /href="\.\/bugtide-cocos\/"/);
  assert.match(legacy, /url=\.\.\/bugtide-3d\/\?chapter=cape/);
});

test('the classic Phaser package is removed from the site publish', () => {
  assert.equal(existsSync(new URL('../public/bugtide/index.html', import.meta.url)), false);
});
