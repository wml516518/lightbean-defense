import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function readGlbFile(name) {
  const path = fileURLToPath(new URL(`../../../public/models/${name}.glb`, import.meta.url));
  const data = readFileSync(path);
  assert.equal(data.toString('utf8', 0, 4), 'glTF');
  const jsonLength = data.readUInt32LE(12);
  return { data, gltf: JSON.parse(data.subarray(20, 20 + jsonLength).toString()), binaryStart: 28 + jsonLength };
}

const readGlb = name => readGlbFile(name).gltf;

for (const kind of ['swarm', 'tunneler', 'racer', 'crystal', 'mite', 'weaver', 'boss']) {
  test(`${kind} has a textured Blender model with a moving six-legged body`, () => {
    const { gltf, data } = readGlbFile(kind);
    const bodyNode = gltf.nodes.find(node => node.name === 'BugBody');
    assert.ok(bodyNode);
    const body = gltf.meshes[bodyNode.mesh];
    assert.deepEqual(body.extras.targetNames, ['StrideForward', 'StrideBack', 'LiftTripodA', 'LiftTripodB']);
    const shell = gltf.materials.find(material => material.name === `${kind} shell`);
    assert.ok(shell.pbrMetallicRoughness.baseColorTexture);
    assert.ok(shell.normalTexture);
    assert.ok(shell.occlusionTexture);
    for (const side of ['L', 'R']) {
      for (let index = 1; index <= 3; index += 1) assert.ok(gltf.nodes.some(node => node.name === `Leg${side}${index}`));
    }
    assert.ok(triangleCount(gltf) < 15000, `${kind} triangle budget`);
    assert.ok(data.length < 2 * 1024 * 1024, `${kind} download budget`);
    if (kind === 'swarm') {
      assert.ok(gltf.nodes.some(node => node.name === 'WingL'));
      assert.ok(gltf.nodes.some(node => node.name === 'WingR'));
    }
    if (kind === 'boss') assert.ok(gltf.nodes.some(node => node.name === 'CrownCarapace'));
    if (kind === 'weaver') assert.ok(gltf.nodes.some(node => node.name === 'BroodSacs'));
  });
}

test('hero keeps its grounded scale, painted atlas and alternating stride targets', () => {
  const hero = readGlb('hero');
  const body = hero.meshes[hero.nodes.find(node => node.name === 'HeroBody').mesh];
  assert.deepEqual(body.extras?.targetNames, ['HeroStrideA', 'HeroStrideB']);
  for (const primitive of body.primitives) {
    const positions = hero.accessors[primitive.attributes.POSITION];
    assert.ok(Math.abs(positions.min[1]) < 0.015, 'boots start at ground level');
    assert.ok(positions.max[1] > 1.97 && positions.max[1] < 2.15, 'body ends at the collar rather than keeping the old head');
    assert.equal(hero.accessors[primitive.attributes.TEXCOORD_0].count, positions.count);
    const { baseColorTexture, metallicRoughnessTexture } = hero.materials[primitive.material].pbrMetallicRoughness;
    assert.notEqual(baseColorTexture.index, metallicRoughnessTexture.index);
    assert.equal(primitive.targets.length, 2);
    for (const target of primitive.targets) {
      const offsets = hero.accessors[target.POSITION];
      assert.equal(offsets.count, positions.count);
      assert.ok(offsets.min[2] < -0.15 && offsets.max[2] > 0.15, 'stride moves the boots forward and back');
      assert.ok(offsets.min[1] > -0.15 && offsets.max[1] < 0.15, 'stride does not lift or sink the hero excessively');
    }
  }
});

test('hero exposes a separately textured nonmetallic head without the old face cover', () => {
  const hero = readGlb('hero');
  assert.ok(!hero.nodes.some(node => node.name === 'TideMask'), 'face cover must not hide the approved exposed-face design');
  const node = hero.nodes.find(candidate => candidate.name === 'HeroHead');
  assert.ok(node, 'head needs its own texture allocation');
  const mesh = hero.meshes[node.mesh];
  for (const primitive of mesh.primitives) {
    const bounds = hero.accessors[primitive.attributes.POSITION];
    assert.ok(bounds.min[1] > 1.85 && bounds.max[1] > 2.35 && bounds.max[1] < 2.48);
    const surface = hero.materials[primitive.material].pbrMetallicRoughness;
    assert.equal(surface.metallicFactor, 0);
    assert.ok(surface.baseColorTexture);
    assert.ok(surface.metallicRoughnessTexture);
  }
  assert.equal(hero.materials.find(material => material.name === 'Warden painted cloth').pbrMetallicRoughness.metallicFactor, 0);
});

test('lighthouse retains its color and roughness atlas with a separate normal map', () => {
  const { gltf, data } = readGlbFile('lighthouse');
  const material = gltf.materials[0];
  const albedo = material.pbrMetallicRoughness.baseColorTexture.index;
  const packed = material.pbrMetallicRoughness.metallicRoughnessTexture.index;
  const detail = material.normalTexture?.index;
  assert.ok(Number.isInteger(detail) && detail !== albedo && detail !== packed);
  assert.equal(gltf.images[gltf.textures[albedo].source].mimeType, 'image/jpeg');
  assert.ok(material.normalTexture.scale > 0 && material.normalTexture.scale < 1);
  assert.ok(Number.isInteger(material.emissiveTexture?.index));
  assert.ok(data.length < 2 * 1024 * 1024);
});

function triangleCount(gltf) {
  let triangles = 0;
  for (const mesh of gltf.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const count = primitive.indices === undefined
        ? gltf.accessors[primitive.attributes.POSITION].count
        : gltf.accessors[primitive.indices].count;
      triangles += count / 3;
    }
  }
  return triangles;
}

test('Blender sample keeps the runtime node contract', () => {
  const hero = readGlb('hero');
  const heroNodes = new Set(hero.nodes.map(node => node.name));
  for (const name of ['HeroBody', 'Weapon']) assert.ok(heroNodes.has(name), name);

  const worker = readGlb('worker');
  const workerNodes = new Set(worker.nodes.map(node => node.name));
  for (const name of ['BugBody', 'LegL1', 'LegL2', 'LegL3', 'LegR1', 'LegR2', 'LegR3']) assert.ok(workerNodes.has(name), name);
});

test('Blender sample assets stay within browser budgets', () => {
  const { data, gltf: hero } = readGlbFile('hero');
  assert.ok(triangleCount(hero) < 60000, 'single-player hero exceeds its triangle budget');
  assert.ok(data.length < 6 * 1024 * 1024, 'hero including maps and morphs exceeds its byte budget');
  for (const name of ['worker', 'swift', 'armor', 'lighthouse', 'keeper-cottage', 'relay-station', 'dock-terrace', 'rocks']) {
    const gltf = readGlb(name);
    assert.ok(triangleCount(gltf) < 11000, `${name} exceeds the sample triangle budget`);
  }
});

test('armor beetle exports both swinging tripods and baked shell detail', () => {
  const gltf = readGlb('armor');
  const body = gltf.meshes[gltf.nodes.find(node => node.name === 'BugBody').mesh];
  assert.deepEqual(body.extras?.targetNames, ['StrideForward', 'StrideBack', 'LiftTripodA', 'LiftTripodB']);
  const shellIndex = gltf.materials.findIndex(material => material.name === 'armor shell');
  const shellPrimitive = body.primitives.find(primitive => primitive.material === shellIndex);
  assert.equal(shellPrimitive.targets.length, 4);
  for (const target of shellPrimitive.targets) assert.ok(Number.isInteger(target.POSITION));
  const shell = gltf.materials[shellIndex];
  assert.ok(shell.pbrMetallicRoughness.baseColorTexture);
  assert.ok(shell.pbrMetallicRoughness.metallicRoughnessTexture);
  assert.ok(shell.normalTexture);
});

for (const kind of ['worker', 'swift']) {
  test(`${kind} shares the insect material and animated mesh contract`, () => {
    const gltf = readGlb(kind);
    const body = gltf.meshes[gltf.nodes.find(node => node.name === 'BugBody').mesh];
    assert.deepEqual(body.extras?.targetNames, ['StrideForward', 'StrideBack', 'LiftTripodA', 'LiftTripodB']);
    const shellIndex = gltf.materials.findIndex(material => material.name === `${kind} shell`);
    const primitive = body.primitives.find(candidate => candidate.material === shellIndex);
    assert.equal(primitive.targets.length, 4);
    const shell = gltf.materials[shellIndex];
    assert.ok(shell.pbrMetallicRoughness.baseColorTexture);
    assert.ok(shell.pbrMetallicRoughness.metallicRoughnessTexture);
    assert.ok(shell.normalTexture);
    const positions = gltf.accessors[primitive.attributes.POSITION];
    assert.ok(positions.min[1] >= -0.001, 'feet should start above the ground');
    if (kind === 'swift') {
      const width = positions.max[0] - positions.min[0];
      const length = positions.max[2] - positions.min[2];
      assert.ok(length / width > 1.5, 'swift needs a distinct elongated silhouette');
    }
  });
}

for (const kind of ['armor', 'worker', 'swift']) {
  test(`${kind} shell maps cover its surface and use packed occlusion`, () => {
    const { data, gltf, binaryStart } = readGlbFile(kind);
    assert.ok(data.length < 3 * 1024 * 1024, 'asset including maps and morphs exceeds budget');
    const shellIndex = gltf.materials.findIndex(material => material.name === `${kind} shell`);
    const shell = gltf.materials[shellIndex];
    const body = gltf.meshes[gltf.nodes.find(node => node.name === 'BugBody').mesh];
    const primitive = body.primitives.find(candidate => candidate.material === shellIndex);
    const uv = gltf.accessors[primitive.attributes.TEXCOORD_0];
    const buffer = gltf.bufferViews[uv.bufferView];
    const stride = buffer.byteStride ?? 8;
    const values = new Set();
    for (let index = 0; index < uv.count; index += 1) {
      const offset = binaryStart + (buffer.byteOffset ?? 0) + (uv.byteOffset ?? 0) + index * stride;
      values.add(`${data.readFloatLE(offset).toFixed(4)},${data.readFloatLE(offset + 4).toFixed(4)}`);
    }
    assert.ok(values.size > uv.count * 0.85, 'most shell vertices must have distinct UVs');
    assert.ok(shell.occlusionTexture, 'shader must use baked cavity occlusion');
    assert.equal(shell.occlusionTexture.index, shell.pbrMetallicRoughness.metallicRoughnessTexture.index);
    const normalImage = gltf.images[gltf.textures[shell.normalTexture.index].source];
    assert.equal(normalImage.mimeType, 'image/png');
    const normalOffset = binaryStart + (gltf.bufferViews[normalImage.bufferView].byteOffset ?? 0);
    assert.equal(data.readUInt32BE(normalOffset + 16), 1024);
    assert.equal(data.readUInt32BE(normalOffset + 20), 1024);
  });
}
