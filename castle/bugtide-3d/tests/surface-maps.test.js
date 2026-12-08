import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { createSurfaceDetails, surfaced } from '../src/surface-maps.js';

test('coastal surface sets package base color, relief and roughness at texture resolution', () => {
  const details = createSurfaceDetails();
  assert.deepEqual(Object.keys(details).sort(), ['dirt', 'ground', 'stone', 'wood']);
  for (const [name, set] of Object.entries(details)) {
    assert.equal(set.map.colorSpace, SRGBColorSpace, `${name} color`);
    assert.equal(set.map.wrapS, RepeatWrapping, `${name} horizontal wrapping`);
    assert.equal(set.map.wrapT, RepeatWrapping, `${name} vertical wrapping`);
    assert.equal(set.normalMap.colorSpace, NoColorSpace, `${name} normal color space`);
    assert.equal(set.roughnessMap.colorSpace, NoColorSpace, `${name} roughness color space`);
    assert.equal(set.normalMap.image.width, set.map.image.width);
    assert.equal(set.normalMap.image.height, set.map.image.height);
  }
  assert.equal(details.stone.map.image.width, 512);
  assert.ok(details.wood.map.image.width >= 256);
});

test('packed normals stay unit length and contain real relief instead of flat blue', () => {
  const { normalMap } = createSurfaceDetails().stone;
  const data = normalMap.image.data;
  let tilted = 0;
  for (let pixel = 0; pixel < data.length; pixel += 4) {
    const x = data[pixel] / 127.5 - 1;
    const y = data[pixel + 1] / 127.5 - 1;
    const z = data[pixel + 2] / 127.5 - 1;
    assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.02);
    if (Math.hypot(x, y) > 0.04) tilted += 1;
  }
  assert.ok(tilted > data.length / 4 * 0.2, 'normal map is effectively flat');
});

test('surface synthesis is deterministic for stable local builds', () => {
  const first = createSurfaceDetails({ fresh: true }).stone;
  const second = createSurfaceDetails({ fresh: true }).stone;
  assert.deepEqual(first.map.image.data, second.map.image.data);
  assert.deepEqual(first.normalMap.image.data, second.normalMap.image.data);
});

test('surface finishing clones the material without mutating the imported source', () => {
  const detail = createSurfaceDetails().wood;
  const source = new MeshStandardMaterial({ color: 0x553322 });
  const finished = surfaced(source, detail, { repeat: 3, color: 0x886644, sharedTextures: true });
  assert.notEqual(finished, source);
  assert.equal(source.map, null);
  assert.equal(finished.map, detail.map);
  assert.equal(finished.normalMap, detail.normalMap);
  assert.equal(finished.color.getHexString(), '886644');
});

test('detail relief can preserve painted color and roughness atlases', () => {
  const { wood, stone } = createSurfaceDetails();
  const source = new MeshStandardMaterial({ map: wood.map, roughnessMap: wood.roughnessMap });
  const finished = surfaced(source, stone, { keepColor: true, keepRoughness: true });
  assert.equal(finished.map, wood.map);
  assert.equal(finished.roughnessMap, wood.roughnessMap);
  assert.ok(finished.normalMap);
  assert.equal(finished.normalMap.image, stone.normalMap.image);
});
