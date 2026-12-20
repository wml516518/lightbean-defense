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
  assert.doesNotMatch(css, /\.fire-button/);
  assert.match(css, /\.phase-defeat \.joystick/);
  assert.match(css, /:not\(\.phase-playing\) \.combat\s*\{display:none/);
  const page = source('public/bugtide-cocos/index.html');
  assert.doesNotMatch(page, /fire-button|fire-cd/);
  assert.match(page, /id="overdrive-button"/);
});

test('Cocos insect models retain the baked surface maps and four gait targets', () => {
  for (const kind of ['worker', 'swift', 'armor', 'boss']) {
    const buffer = readFileSync(new URL(`../cocos/bugtide/assets/resources/models/${kind}.glb`, import.meta.url));
    const model = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
    const shell = model.materials.find(material => material.name.includes('shell'));
    assert.ok(shell.normalTexture, `${kind}: normal texture`);
    assert.ok(shell.pbrMetallicRoughness.metallicRoughnessTexture, `${kind}: roughness texture`);
    assert.ok(shell.occlusionTexture, `${kind}: occlusion texture`);
    const body = model.meshes.find(mesh => mesh.extras?.targetNames?.includes('StrideForward'));
    assert.deepEqual(body.extras.targetNames, ['StrideForward', 'StrideBack', 'LiftTripodA', 'LiftTripodB']);
    assert.ok(body.primitives.every(primitive => primitive.targets.length === 4));
  }
});

test('Cocos keeps the full Blender geometry for the hero and shared insect models', () => {
  const triangleCount = (kind) => {
    const buffer = readFileSync(new URL(`../cocos/bugtide/assets/resources/models/${kind}.glb`, import.meta.url));
    const model = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
    return model.meshes.reduce((total, mesh) => total + mesh.primitives.reduce(
      (meshTotal, primitive) => meshTotal + model.accessors[primitive.indices].count / 3,
      0,
    ), 0);
  };

  assert.ok(triangleCount('hero') >= 59000);
  assert.ok(triangleCount('worker') >= 10000);
  assert.ok(triangleCount('swift') >= 10000);
  assert.ok(triangleCount('lighthouse') >= 10000);
});
