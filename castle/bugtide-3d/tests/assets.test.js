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
  for (const name of ['HeroBody', 'HeroGloves', 'HeroSleeves', 'Weapon']) assert.ok(heroNodes.has(name), name);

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

test('coastal rock kit has reusable boulder and split sea-stack meshes', () => {
  const { data, gltf, binaryStart } = readGlbFile('rocks');
  for (const name of ['RockBasaltA', 'RockBasaltB', 'RockBasaltC', 'RockBasaltD', 'RockStackA', 'RockStackB']) {
    const node = gltf.nodes.find(candidate => candidate.name === name);
    assert.ok(node, name);
    const [primitive] = gltf.meshes[node.mesh].primitives;
    assert.ok(Number.isInteger(primitive.attributes.COLOR_0), `${name} surface variation`);
    const colors = gltf.accessors[primitive.attributes.COLOR_0];
    const buffer = gltf.bufferViews[colors.bufferView];
    const colorStart = binaryStart + (buffer.byteOffset ?? 0) + (colors.byteOffset ?? 0);
    const channelSize = { 5121: 1, 5123: 2, 5126: 4 }[colors.componentType];
    const colorStride = buffer.byteStride ?? channelSize * (colors.type === 'VEC4' ? 4 : 3);
    const tones = new Set();
    for (let index = 0; index < colors.count; index += 1) {
      const offset = colorStart + index * colorStride;
      tones.add(data.toString('hex', offset, offset + channelSize * 3));
    }
    assert.ok(tones.size > 10, `${name} must export its painted surface, not white defaults`);
    assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_0), `${name} material detail UVs`);
    assert.ok(gltf.accessors[primitive.indices].count / 3 <= 220, `${name} instance budget`);
    const { min, max } = gltf.accessors[primitive.attributes.POSITION];
    for (const span of max.map((value, axis) => value - min[axis])) assert.ok(span >= 1.9 && span <= 2.01, `${name} placement envelope`);
  }
  assert.ok(data.length < 240 * 1024);
});

test('evacuation vessel reads as a weathered rescue cutter rather than a clean prop', () => {
  const { data, gltf } = readGlbFile('evacuation-vessel');
  const labels = [
    'VesselHull',
    'VesselDeck',
    'VesselSuperstructure',
    'VesselDeckGear',
    'VesselRigging',
    'VesselRescueGear',
  ];
  for (const label of labels) assert.ok(gltf.nodes.some(node => node.name === label), label);

  const hull = gltf.nodes.find(node => node.name === 'VesselHull');
  const positions = gltf.meshes[hull.mesh].primitives.map(primitive => gltf.accessors[primitive.attributes.POSITION]);
  const span = Math.max(...positions.map(position => position.max[0])) - Math.min(...positions.map(position => position.min[0]));
  assert.ok(span > 14 && span < 16, `hull length ${span}`);
  assert.ok(positions.reduce((total, position) => total + position.count, 0) > 300, 'hull needs a resolved sheer, bilge and bow');

  for (const name of ['Marine enamel weathered white', 'Deck nonskid', 'Wheelhouse annealed glass']) {
    const surface = gltf.materials.find(material => material.name === name);
    assert.ok(surface, name);
    assert.ok(surface.pbrMetallicRoughness.baseColorTexture, `${name} colour map`);
  }
  for (const name of ['Marine enamel weathered white', 'Deck nonskid']) {
    const surface = gltf.materials.find(material => material.name === name);
    assert.ok(surface.normalTexture, `${name} relief map`);
    assert.ok(surface.pbrMetallicRoughness.metallicRoughnessTexture, `${name} roughness map`);
  }
  assert.ok(gltf.materials.filter(material => material.pbrMetallicRoughness.baseColorTexture).length >= 4);
  for (const surface of gltf.materials) {
    assert.equal(surface.occlusionTexture?.texCoord, 1, `${surface.name} uses the baked contact UVs`);
  }
  for (const mesh of gltf.meshes) {
    for (const primitive of mesh.primitives) {
      assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_1), `${mesh.name} contact UVs exported`);
    }
  }
  assert.ok(gltf.images.length >= 5, 'cutter needs separate paint, deck and glass surface maps');
  assert.ok(triangleCount(gltf) < 30000);
  assert.ok(data.length < 4 * 1024 * 1024);
});

test('shipwreck stays a curved, broken hull within its browser budget', () => {
  const { data, gltf } = readGlbFile('shipwreck');
  const labels = ['WreckPlanking', 'WreckRibs', 'WreckFittings'];
  const hull = gltf.nodes.find(node => node.name === labels[0]);
  assert.ok(hull);
  for (const label of labels) assert.ok(gltf.nodes.some(node => node.name === label), label);
  const positions = gltf.meshes[hull.mesh].primitives.map(primitive => gltf.accessors[primitive.attributes.POSITION]);
  const span = Math.max(...positions.map(position => position.max[0])) - Math.min(...positions.map(position => position.min[0]));
  assert.ok(span > 5 && span < 7, `hull length ${span}`);
  assert.ok(positions.some(position => position.count > 24), 'hull is not a box');
  assert.ok(triangleCount(gltf) < 11000);
  assert.ok(data.length < 600 * 1024);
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
    const compressed = primitive.extensions?.KHR_draco_mesh_compression;
    if (compressed) {
      assert.ok(Number.isInteger(compressed.attributes.TEXCOORD_0), 'Draco payload must include shell UVs');
    } else {
      const buffer = gltf.bufferViews[uv.bufferView];
      const stride = buffer.byteStride ?? 8;
      const values = new Set();
      for (let index = 0; index < uv.count; index += 1) {
        const offset = binaryStart + (buffer.byteOffset ?? 0) + (uv.byteOffset ?? 0) + index * stride;
        values.add(`${data.readFloatLE(offset).toFixed(4)},${data.readFloatLE(offset + 4).toFixed(4)}`);
      }
      assert.ok(values.size > uv.count * 0.85, 'most shell vertices must have distinct UVs');
    }
    assert.ok(shell.occlusionTexture, 'shader must use baked cavity occlusion');
    assert.equal(shell.occlusionTexture.index, shell.pbrMetallicRoughness.metallicRoughnessTexture.index);
    const normalTexture = gltf.textures[shell.normalTexture.index];
    const normalImage = gltf.images[normalTexture.source ?? normalTexture.extensions?.EXT_texture_webp?.source];
    assert.ok(['image/png', 'image/webp'].includes(normalImage.mimeType));
    const normalOffset = binaryStart + (gltf.bufferViews[normalImage.bufferView].byteOffset ?? 0);
    if (normalImage.mimeType === 'image/png') {
      assert.equal(data.readUInt32BE(normalOffset + 16), 1024);
      assert.equal(data.readUInt32BE(normalOffset + 20), 1024);
    } else {
      assert.equal(data.toString('ascii', normalOffset, normalOffset + 4), 'RIFF');
      const chunk = data.toString('ascii', normalOffset + 12, normalOffset + 16);
      const width = chunk === 'VP8X' ? data.readUIntLE(normalOffset + 24, 3) + 1 : data.readUInt16LE(normalOffset + 26) & 0x3fff;
      const height = chunk === 'VP8X' ? data.readUIntLE(normalOffset + 27, 3) + 1 : data.readUInt16LE(normalOffset + 28) & 0x3fff;
      assert.equal(width, 1024);
      assert.equal(height, 1024);
    }
  });
}
