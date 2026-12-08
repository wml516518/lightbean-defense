import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RELAYS, WORLD_BOUNDS } from './rules.js';
import { createSea, SEA_LEVEL } from './sea.js';
import { cloneAsset, loadAsset, mountAsset } from './assets.js';
import { createSurfaceDetails, refineImported, repeated } from './surface-maps.js';

const TAU = Math.PI * 2;
const coastDetail = angle => Math.sin(angle * 7) * 0.024 + Math.cos(angle * 13) * 0.016 + Math.sin(angle * 19) * 0.01;

const relief = (angle, radius) => {
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  const shape = (x ** 4 + z ** 4) ** -0.25;
  const detail = 1 + coastDetail(angle);
  return [x * shape * detail * radius * 26, z * shape * detail * radius * (z < 0 ? 26 : 23.5)];
};

const smooth = (start, end, value) => THREE.MathUtils.smoothstep(value, start, end);

function glowTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      const alpha = Math.max(0, 1 - distance) ** 2.7;
      const offset = (y * size + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}
const terraces = [
  { name: 'dock terrace', x: -9, z: 5, width: 4.9, depth: 4.25, top: 1.25, rim: 0.54 },
  { name: 'central mesa', x: 0, z: -6, width: 5.6, depth: 4.5, top: 2.1, rim: 0.55 },
  { name: 'east terrace', x: 10, z: 3, width: 5.55, depth: 4.9, top: 1.73, rim: 0.53 },
  { name: 'lighthouse promontory', x: 16.2, z: -18.2, width: 9.5, depth: 8.0, top: 4.15, rim: 0.73 },
  { name: 'north ridge', x: -7, z: -22, width: 13, depth: 8.4, top: 3.1, rim: 0.69 },
];
const pools = [
  { x: -22.2, z: 5.6, width: 1.8, depth: 1.65 },
  { x: -23.2, z: 1.65, width: 1.55, depth: 1.35 },
  { x: -21.8, z: -2.4, width: 1.66, depth: 1.5 },
];

function coastRadius(x, z) {
  const across = x / 26;
  const along = z / (z < 0 ? 26 : 23.5);
  return (across ** 4 + along ** 4) ** 0.25 / (1 + coastDetail(Math.atan2(along, across)));
}

function terraceRadius(terrace, x, z) {
  const across = (x - terrace.x) / terrace.width;
  const along = (z - terrace.z) / terrace.depth;
  const angle = Math.atan2(along, across);
  return Math.hypot(across, along) / (1 + 0.075 * Math.sin(angle * 5) + 0.045 * Math.cos(angle * 8));
}

function heightAt(x, z) {
  const radius = coastRadius(x, z);
  let height = 0;
  for (const terrace of terraces) {
    height = Math.max(height, terrace.top * (1 - smooth(terrace.rim, 1.12, terraceRadius(terrace, x, z))));
  }
  const meadow = 0.09 * Math.sin(x * 0.48 + z * 0.2) + 0.06 * Math.cos(z * 0.43 - x * 0.33);
  const beach = (1 - smooth(6, 12, Math.abs(x - 0.7))) * smooth(16, 23.5, z);
  const cliff = smooth(0.982, 1.12, radius);
  const sand = smooth(0.82, 1.13, radius);
  const shelf = THREE.MathUtils.lerp(cliff, sand, beach);
  return (height + meadow) * (1 - cliff) - 4.12 * shelf;
}

const paths = [
  [[0, 24], [-1, 16], [-3.1, 10], [-2.5, 3.7], [0, -6], [-2.4, -12], [-0.8, -18], [-0.8, -25]],
  [[-13, 22.5], [-12.2, 14], [-9, 5], [-2.5, 3.7], [4.8, 6.3], [10, 3], [13.6, -3.5], [18.8, -8.8], [16.4, -13.6], [15, -16.2]],
  [[-22.8, 3], [-16.7, 2], [-11.5, -3.5], [-7.5, -8.6], [0, -6], [6, -9.5], [10.8, -13.5], [15, -16.2]],
].map(points => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  return curve.getSpacedPoints(38).slice(1).map((end, index, samples) => {
    const start = samples[index - 1] ?? new THREE.Vector3(points[0][0], 0, points[0][1]);
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    return { x: start.x, z: start.z, dx, dz, lengthSquared: dx * dx + dz * dz };
  });
});

function distanceToPath(x, z) {
  let distanceSquared = Infinity;
  for (const path of paths) {
    for (const segment of path) {
      const across = x - segment.x;
      const along = z - segment.z;
      if (Math.abs(across) > 4 || Math.abs(along) > 4) continue;
      const fraction = THREE.MathUtils.clamp((across * segment.dx + along * segment.dz) / segment.lengthSquared, 0, 1);
      distanceSquared = Math.min(distanceSquared, (across - segment.dx * fraction) ** 2 + (along - segment.dz * fraction) ** 2);
    }
  }
  return Math.sqrt(distanceSquared);
}

function grassTuftGeometry() {
  const blades = [];
  for (let index = 0; index < 7; index += 1) {
    const angle = index * 2.399;
    const height = 0.43 + (index % 3) * 0.07;
    const blade = new THREE.ConeGeometry(0.028, height, 3, 1, true);
    blade.translate(0, height * 0.5, 0);
    blade.rotateZ(0.12 + (index % 2) * 0.18);
    blade.rotateX(Math.sin(angle) * 0.14);
    blade.rotateY(angle);
    blade.translate(Math.cos(angle) * 0.075, 0, Math.sin(angle) * 0.075);
    blades.push(blade);
  }
  return mergeGeometries(blades);
}

function shrubGeometry() {
  const lobes = [];
  for (let index = 0; index < 5; index += 1) {
    const angle = index * 2.399;
    const lobe = new THREE.IcosahedronGeometry(0.66, 1);
    lobe.scale(0.86 + (index % 2) * 0.16, 0.62 + (index % 3) * 0.08, 0.82);
    lobe.translate(Math.cos(angle) * 0.32, 0.2 + (index % 2) * 0.09, Math.sin(angle) * 0.3);
    lobes.push(lobe);
  }
  return mergeGeometries(lobes);
}

export function createIsland() {
  const island = new THREE.Group();
  const standard = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.81, ...options });
  const details = createSurfaceDetails();
  const glowMap = glowTexture();
  const glowMaterial = color => new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const stone = standard(0xffffff, {
    flatShading: true,
    map: repeated(details.stone.map, 1.35),
    normalMap: repeated(details.stone.normalMap, 1.35),
    roughnessMap: repeated(details.stone.roughnessMap, 1.35),
    normalScale: new THREE.Vector2(1.25, 1.25),
  });
  const wallStone = stone.clone();
  wallStone.color.setHex(0x999c8c);
  const cliff = standard(0x8a938f, {
    flatShading: true,
    map: repeated(details.stone.map, 3.2),
    normalMap: repeated(details.stone.normalMap, 3.2),
    roughnessMap: repeated(details.stone.roughnessMap, 3.2),
    normalScale: new THREE.Vector2(1.5, 1.5),
  });
  const wood = standard(0xb09374, {
    map: repeated(details.wood.map, 2),
    normalMap: repeated(details.wood.normalMap, 2),
    roughnessMap: repeated(details.wood.roughnessMap, 2),
    normalScale: new THREE.Vector2(0.9, 0.9),
  });
  const woodDark = standard(0x765d48, {
    map: repeated(details.wood.map, 2.4),
    normalMap: repeated(details.wood.normalMap, 2.4),
    roughnessMap: repeated(details.wood.roughnessMap, 2.4),
    normalScale: new THREE.Vector2(0.85, 0.85),
  });
  const slate = standard(0xb8b6a8, {
    map: repeated(details.stone.map, 2.3),
    normalMap: repeated(details.stone.normalMap, 2.3),
    roughnessMap: repeated(details.stone.roughnessMap, 2.3),
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  const saltWhite = new THREE.MeshStandardMaterial({ color: 0xd9d9cd, roughness: 0.82 });
  const saltStain = new THREE.MeshStandardMaterial({ color: 0x9fb4ae, roughness: 0.86 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x5f8b78, roughness: 0.46, metalness: 0.58 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7e4530, roughness: 0.8, metalness: 0.18 });
  const brass = standard(0xffbd6a, { emissive: 0xff8a25, emissiveIntensity: 1.7 });
  const glass = standard(0xffb45f, { emissive: 0xff7618, emissiveIntensity: 3.4 });
  let seed = 99231;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function add(geometry, material, x, y, z, parent = island) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const { water, animateSea } = createSea();
  island.add(water);

  function group(name, x, y, z, parent = island) {
    const result = new THREE.Group();
    result.name = name;
    result.position.set(x, y, z);
    parent.add(result);
    return result;
  }

  function glow(parent, x, y, z, color, scale) {
    const sprite = new THREE.Sprite(glowMaterial(color));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    parent.add(sprite);
    return sprite;
  }

  const vertices = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const tint = new THREE.Color();
  const moss = new THREE.Color(0x596743);
  const loam = new THREE.Color(0x806c53);
  const basalt = new THREE.Color(0x343e46);
  const sand = new THREE.Color(0x9b8568);
  const sectors = 176;
  const rows = 97;
  for (let row = 0; row <= rows; row += 1) {
    for (let sector = 0; sector < sectors; sector += 1) {
      const radius = (row + (row && row < rows ? (random() - 0.5) * 0.62 : 0)) / rows * 1.155;
      const [x, z] = relief((sector + (random() - 0.5) * 0.55) / sectors * TAU, radius);
      const y = heightAt(x, z);
      vertices.push(x, y, z);
      uvs.push((x + 27) / 54, (z + 27) / 54);
      const slope = Math.hypot(heightAt(x + 0.18, z) - y, heightAt(x, z + 0.18) - y) / 0.18;
      const path = distanceToPath(x, z);
      const flecks = 0.5 + Math.sin(x * 1.21 + Math.cos(z * 0.61)) * Math.cos(z * 1.87 - x * 0.24) * 0.5;
      const patch = 0.5 + Math.cos(x * 0.38 - z * 0.19) * Math.sin(z * 0.51 + x * 0.31) * 0.5;
      const track = 1 - smooth(0.42, 1.55, path + (flecks - 0.5) * 1.4);
      const beach = smooth(16, 22.5, z) * (1 - smooth(5.2, 10, Math.abs(x - 0.7)));
      tint.copy(moss).lerp(loam, Math.min(1, track * 0.67 + patch * flecks * 0.55));
      tint.lerp(basalt, Math.max(smooth(0.32, 2.2, slope) * (1 - track * 0.34), smooth(0.981, 1.045, radius)));
      tint.lerp(sand, beach * (0.72 + flecks * 0.28));
      tint.multiplyScalar(0.65 + patch * 0.27 + random() * 0.22);
      colors.push(tint.r, tint.g, tint.b);
      if (row < rows) {
        const index = row * sectors + sector;
        const next = row * sectors + (sector + 1) % sectors;
        if (row) indices.push(index, next, index + sectors);
        indices.push(next, next + sectors, index + sectors);
      }
    }
  }
  const landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  landGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  landGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  landGeometry.setIndex(indices);
  landGeometry.computeVertexNormals();
  add(landGeometry, standard(0xffffff, {
    vertexColors: true,
    roughness: 0.86,
    map: repeated(details.ground.map, 15),
    normalMap: repeated(details.ground.normalMap, 15),
    roughnessMap: repeated(details.ground.roughnessMap, 15),
    normalScale: new THREE.Vector2(0.72, 0.72),
  }), 0, 0, 0).name = 'island surface';

  function instanced(geometry, material, entries) {
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    const matrix = new THREE.Object3D();
    entries.forEach((entry, index) => {
      matrix.position.set(entry.x, entry.y, entry.z);
      matrix.rotation.set(entry.rx || 0, entry.ry || 0, entry.rz || 0);
      matrix.scale.set(entry.sx || 1, entry.sy || entry.sx || 1, entry.sz || entry.sx || 1);
      matrix.updateMatrix();
      mesh.setMatrixAt(index, matrix.matrix);
      if (entry.color) mesh.setColorAt(index, entry.color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  const pebble = [];
  for (let index = 0; index < 320; index += 1) {
    const [x, z] = relief(random() * TAU, Math.sqrt(random()) * 0.96);
    if (distanceToPath(x, z) < 0.9) continue;
    const size = 0.04 + random() ** 2 * 0.2;
    pebble.push({ x, y: heightAt(x, z) + 0.01, z, sx: size * 1.6, sy: size * 0.48, sz: size, rx: random(), ry: random() * TAU, color: new THREE.Color(0xa0a59b).multiplyScalar(0.78 + random() * 0.3) });
  }
  island.add(instanced(new THREE.DodecahedronGeometry(1, 0), stone, pebble));

  const coastal = [];
  for (let index = 0; index < 105; index += 1) {
    const angle = index / 105 * TAU + (random() - 0.5) * 0.05;
    if (Math.sin(angle) > 0.62 && Math.abs(Math.cos(angle)) < 0.58) continue;
    const [x, z] = relief(angle, 1.015 + random() * 0.1);
    const size = 0.64 + random() ** 1.8 * 2.05;
    coastal.push({
      x, y: -1.25 + random() * 1.0, z,
      sx: size * (1.05 + random() * 0.5), sy: size * (0.72 + random() * 0.75), sz: size * (0.72 + random() * 0.5),
      rx: random() * 0.28 - 0.14, ry: random() * TAU, rz: random() * 0.42 - 0.21,
      color: new THREE.Color(0x899396).multiplyScalar(0.72 + random() * 0.28),
    });
    if (size > 1.45) {
      coastal.push({
        x: x + (random() - 0.5) * 1.4, y: -1.1, z: z + (random() - 0.5) * 1.4,
        sx: size * 0.69, sy: size * (0.95 + random() * 0.7), sz: size * 0.6,
        rx: random() * 0.45, ry: random() * TAU, rz: random() * 0.35,
        color: new THREE.Color(0x647177).multiplyScalar(0.72 + random() * 0.28),
      });
    }
  }
  const coastalRocks = group('coastal rocks', 0, 0, 0);
  coastalRocks.add(instanced(new THREE.IcosahedronGeometry(1, 2), stone, coastal));

  const spires = [];
  for (let index = 0; index < 42; index += 1) {
    const angle = index / 42 * TAU + (random() - 0.5) * 0.1;
    if (Math.sin(angle) > 0.22 && Math.abs(Math.cos(angle)) < 0.82) continue;
    const [x, z] = relief(angle, 1.0 + random() * 0.13);
    const height = 1.1 + random() ** 1.3 * 4.2;
    spires.push({
      x, y: -1.3 + height * 0.47, z,
      sx: 0.34 + random() * 0.88, sy: height * 0.5, sz: 0.32 + random() * 0.82,
      rx: (random() - 0.5) * 0.18, ry: random() * TAU, rz: (random() - 0.5) * 0.2,
      color: new THREE.Color(0x8b9598).multiplyScalar(0.72 + random() * 0.3),
    });
  }
  coastalRocks.add(instanced(new THREE.ConeGeometry(1, 2, 9), stone, spires));

  const boulders = [];
  const rockClusters = [[-15.7, -11.5], [5.2, 11.6], [15.7, 10.4], [-4.4, -15.4], [-18.4, 11.7], [7.4, -15.6], [-8.3, -15.8], [17.6, -3.8], [7.5, 3.4], [-4.2, -2.6]];
  for (const [centerX, centerZ] of rockClusters) {
    for (let index = 0; index < 6; index += 1) {
      const angle = random() * TAU;
      const distance = random() * 1.15;
      const x = centerX + Math.cos(angle) * distance;
      const z = centerZ + Math.sin(angle) * distance;
      const size = 0.22 + random() ** 1.8 * 0.6;
      boulders.push({
        x, y: heightAt(x, z) - 0.06, z,
        sx: size * (1.2 + random() * 0.55), sy: size * (0.62 + random() * 0.52), sz: size,
        rx: random() * 0.4, ry: random() * TAU, rz: random() * 0.4,
        color: new THREE.Color(0x8b948d).multiplyScalar(0.74 + random() * 0.3),
      });
    }
  }
  const boulderField = instanced(new THREE.IcosahedronGeometry(1, 1), stone, boulders);
  island.add(boulderField);
  const blenderBoulders = group('blender boulders', 0, 0, 0);
  loadAsset('rocks').then(gltf => {
    if (!gltf) return;
    const variants = ['RockBasaltA', 'RockBasaltB', 'RockBasaltC', 'RockBasaltD'];
    rockClusters.forEach(([centerX, centerZ], clusterIndex) => {
      for (let index = 0; index < 2; index += 1) {
        const source = gltf.scene.getObjectByName(variants[(clusterIndex + index) % variants.length]);
        const model = cloneAsset(source);
        if (!model) continue;
        refineImported(model, material => {
          const name = material.name.toLowerCase();
          if (name.includes('basalt')) {
            return { detail: details.stone, repeat: 1.8, normalScale: 1.18, color: 0x788481, roughness: 0.76 };
          }
          if (name.includes('moss')) {
            return { detail: details.ground, repeat: 2.4, normalScale: 0.72, color: 0x68734c, roughness: 0.9 };
          }
          return null;
        });
        model.position.set(0, 0, 0);
        model.rotation.set(0, random() * TAU, 0);
        model.scale.setScalar(0.3 + random() * 0.22);
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const x = centerX + (random() - 0.5) * 2.0;
        const z = centerZ + (random() - 0.5) * 1.8;
        model.position.set(x, heightAt(x, z) - bounds.min.y, z);
        blenderBoulders.add(model);
      }
    });
    boulderField.visible = false;
  });

  const wallStones = [];
  const wallCaps = [];
  for (const terrace of terraces.slice(0, 3)) {
    const circumference = TAU * Math.sqrt((terrace.width ** 2 + terrace.depth ** 2) / 2);
    const count = Math.round(circumference * 1.1);
    for (let index = 0; index < count; index += 1) {
      const angle = index / count * TAU;
      if (Math.abs(Math.sin(angle)) < 0.2 && Math.cos(angle) < 0) continue;
      const x = terrace.x + Math.cos(angle) * terrace.width * 0.94;
      const z = terrace.z + Math.sin(angle) * terrace.depth * 0.94;
      const height = 0.44 + random() * 0.62;
      const width = 0.58 + random() * 0.34;
      const depth = 0.48 + random() * 0.3;
      wallStones.push({
        x, y: heightAt(x, z) + height * 0.22, z,
        sx: width, sy: height, sz: depth,
        ry: -angle + Math.PI / 2, rz: (random() - 0.5) * 0.12,
        color: new THREE.Color(0x91998f).multiplyScalar(0.8 + random() * 0.3),
      });
      const capHeight = 0.09 + random() * 0.045;
      wallCaps.push({
        x: terrace.x + (x - terrace.x) * 0.988,
        y: heightAt(x, z) + height * 0.72 + capHeight * 0.18,
        z: terrace.z + (z - terrace.z) * 0.988,
        sx: width * 1.04, sy: capHeight, sz: depth * 1.02,
        ry: -angle + Math.PI / 2, rz: (random() - 0.5) * 0.08,
        color: new THREE.Color(0x7e8277).multiplyScalar(0.8 + random() * 0.24),
      });
    }
  }
  const wallGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.065);
  const walls = instanced(wallGeometry, stone, wallStones);
  walls.name = 'terrace stone walls';
  island.add(walls);
  const caps = instanced(wallGeometry, wallStone, wallCaps);
  caps.name = 'terrace wall caps';
  island.add(caps);

  const pavement = [];
  for (const terrace of terraces.slice(0, 3)) {
    const count = terrace.name === 'central mesa' ? 74 : 45;
    for (let index = 0; index < count; index += 1) {
      const angle = random() * TAU;
      const distance = Math.sqrt(random()) * 0.89;
      const x = terrace.x + Math.cos(angle) * terrace.width * distance;
      const z = terrace.z + Math.sin(angle) * terrace.depth * distance;
      if (distance > 0.46 && distance < 0.67) continue;
      pavement.push({
        x, y: heightAt(x, z) + 0.035, z,
        sx: 0.39 + random() * 0.22, sy: 0.07, sz: 0.32 + random() * 0.19,
        ry: (random() - 0.5) * 0.1,
        color: new THREE.Color(0x8e918b).multiplyScalar(0.8 + random() * 0.3),
      });
    }
  }
  island.add(instanced(new THREE.BoxGeometry(1, 1, 1), slate, pavement));

  const trailMaterial = standard(0xb99a74, {
    side: THREE.DoubleSide,
    roughness: 0.93,
    map: repeated(details.dirt.map, 1),
    normalMap: repeated(details.dirt.normalMap, 1),
    roughnessMap: repeated(details.dirt.roughnessMap, 1),
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  const trailVertices = [];
  const trailUvs = [];
  const trailIndices = [];
  for (const path of paths) {
    for (let index = 0; index < path.length; index += 1) {
      const segment = path[index];
      const length = Math.sqrt(segment.lengthSquared) || 1;
      const nx = -segment.dz / length;
      const nz = segment.dx / length;
      const width = 0.43 + Math.sin(index * 0.67) * 0.08;
      const x = segment.x + segment.dx;
      const z = segment.z + segment.dz;
      const v = index * 0.2;
      trailVertices.push(x + nx * width, heightAt(x + nx * width, z + nz * width) + 0.035, z + nz * width,
        x - nx * width, heightAt(x - nx * width, z - nz * width) + 0.035, z - nz * width);
      trailUvs.push(0, v, 1, v + 0.2);
      const vertex = trailVertices.length / 3 - 2;
      if (index) trailIndices.push(vertex - 2, vertex, vertex - 1, vertex, vertex + 1, vertex - 1);
    }
  }
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute('position', new THREE.Float32BufferAttribute(trailVertices, 3));
  trailGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(trailUvs, 2));
  trailGeometry.setIndex(trailIndices);
  trailGeometry.computeVertexNormals();
  const trail = add(trailGeometry, trailMaterial, 0, 0, 0);
  trail.castShadow = false;
  trail.name = 'mud paths';

  const transform = new THREE.Object3D();
  const grass = new THREE.InstancedMesh(grassTuftGeometry(), standard(0x7b8d5d, { roughness: 1 }), 850);
  grass.name = 'grass tufts';
  let tuft = [];
  for (let index = 0; index < grass.count; index += 1) {
    if (index % 4 === 0) {
      const angle = random() * TAU;
      const radius = Math.sqrt(random()) * 0.91;
      const [x, z] = relief(angle, radius);
      tuft = [x, z];
    }
    const [x, z] = tuft;
    const bladeX = x + (random() - 0.5) * 0.65;
    const bladeZ = z + (random() - 0.5) * 0.65;
    const occupied = terraces.some(terrace => terraceRadius(terrace, bladeX, bladeZ) < 0.88);
    transform.position.set(bladeX, heightAt(bladeX, bladeZ) + 0.23, bladeZ);
    transform.rotation.set(0.16 + random() * 0.3, random() * Math.PI, (random() - 0.5) * 0.55);
    transform.scale.set(
      occupied ? 0.001 : 0.54 + random() * 0.8,
      occupied ? 0.001 : 0.6 + random() * 0.9,
      occupied ? 0.001 : 0.54 + random() * 0.8,
    );
    transform.updateMatrix();
    grass.setMatrixAt(index, transform.matrix);
  }
  grass.castShadow = true;
  grass.receiveShadow = true;
  island.add(grass);

  const shrubs = [];
  for (let index = 0; index < 95; index += 1) {
    const [x, z] = relief(random() * TAU, Math.sqrt(random()) * 0.9);
    if (distanceToPath(x, z) < 1.2) continue;
    if (terraces.some(terrace => terraceRadius(terrace, x, z) < 0.9)) continue;
    const size = 0.17 + random() * 0.34;
    shrubs.push({
      x, y: heightAt(x, z) + size * 0.55, z, sx: size * 1.5, sy: size * 0.74, sz: size * 1.3,
      rx: random() * 0.25, ry: random() * TAU,
      color: new THREE.Color(0x506844).multiplyScalar(0.72 + random() * 0.48),
    });
  }
  const shrubField = instanced(shrubGeometry(), standard(0x95a676, { flatShading: true }), shrubs);
  shrubField.name = 'coastal shrubs';
  island.add(shrubField);

  const spray = [];
  for (let index = 0; index < 230; index += 1) {
    const angle = random() * TAU;
    if (Math.sin(angle) > 0.35 && Math.abs(Math.cos(angle)) < 0.7 && random() < 0.72) continue;
    const [x, z] = relief(angle, 1.055 + random() ** 2 * 0.42);
    const radius = 0.08 + random() ** 2 * 0.38;
    spray.push({
      x, y: -1.15 + random() * 1.9, z,
      sx: radius * 1.7, sy: radius * 0.28, sz: radius,
      ry: random() * TAU, rz: (random() - 0.5) * 0.3,
      color: new THREE.Color(0xc8dee0),
    });
  }
  island.add(instanced(new THREE.DodecahedronGeometry(1, 0), standard(0xc5dcda, { roughness: 0.36 }), spray));

  const foam = new THREE.Group();
  foam.name = 'shore foam';
  for (let band = 0; band < 3; band += 1) {
    const streaks = [];
    for (let index = 0; index < 130; index += 1) {
      if (random() < 0.16 + band * 0.08) continue;
      const angle = index / 130 * TAU;
      if (Math.sin(angle) > 0.6 && Math.abs(Math.cos(angle)) < 0.6) continue;
      const radius = 1.07 + band * 0.018 + random() * 0.028;
      for (const offset of [0, 0.015 + random() * 0.018]) {
        const [x, z] = relief(angle + offset, radius);
        streaks.push(x, SEA_LEVEL + 0.025, z);
      }
    }
    const streaksGeometry = new THREE.BufferGeometry();
    streaksGeometry.setAttribute('position', new THREE.Float32BufferAttribute(streaks, 3));
    foam.add(new THREE.LineSegments(streaksGeometry, new THREE.LineBasicMaterial({ color: 0xe0f1ee, transparent: true, opacity: 0.54 - band * 0.13, depthWrite: false })));
  }
  island.add(foam);

  const rainDrops = [];
  for (let index = 0; index < 540; index += 1) {
    const x = -39 + random() * 78;
    const z = -48 + random() * 88;
    const y = 1 + random() * 27;
    const length = 0.55 + random() * 1.5;
    rainDrops.push(x, y, z, x + 0.06, y + length, z + 0.12);
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rainDrops, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xaacbd2, transparent: true, opacity: 0.17, depthWrite: false }));
  rain.name = 'storm rain';
  island.add(rain);

  const openWater = [];
  for (let index = 0; index < 300; index += 1) {
    const [x, z] = relief(random() * TAU, 1.15 + random() ** 2 * 1.48);
    const length = 0.5 + random() * 3;
    openWater.push(x, -3.41, z, x + length, -3.41, z - length * 0.1);
  }
  const rippleGeometry = new THREE.BufferGeometry();
  rippleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(openWater, 3));
  const ripples = new THREE.LineSegments(rippleGeometry, new THREE.LineBasicMaterial({ color: 0x8fc7cc, transparent: true, opacity: 0.14 }));
  island.add(ripples);

  const central = group('central mesa', 0, heightAt(0, -6), -6);
  add(new THREE.CylinderGeometry(2.58, 2.8, 0.19, 24), slate, 0, 0.03, 0, central);
  add(new THREE.TorusGeometry(2.08, 0.035, 4, 32), stone, 0, 0.14, 0, central).rotation.x = -Math.PI / 2;
  for (let index = 0; index < 8; index += 1) {
    const angle = index * TAU / 8;
    add(new THREE.BoxGeometry(1.2, 0.035, 0.09), stone, Math.cos(angle) * 2.08, 0.14, Math.sin(angle) * 2.08, central).rotation.y = -angle;
  }
  for (let index = 0; index < 11; index += 1) {
    const south = index > 2 && index < 4;
    if (south) continue;
    const angle = index / 11 * TAU;
    const x = Math.cos(angle) * 5.0;
    const z = Math.sin(angle) * 3.95;
    add(new THREE.BoxGeometry(1.1 + random() * 0.35, 0.45 + random() * 0.45, 0.46), wallStone, x, heightAt(x, -6 + z) - heightAt(0, -6) + 0.28, z, central).rotation.y = -angle;
  }
  for (const [x, z, rotation] of [[2.0, 0.4, 0.2], [-2.4, 1.5, -0.2], [-1.8, -2.6, 0.05]]) {
    const stub = add(new THREE.BoxGeometry(1.2, 0.72, 0.4), wallStone, x, 0.42, z, central);
    stub.rotation.y = rotation;
  }
  const stair = group('central stairs', 0, 0, 2.58, central);
  for (let step = 0; step < 5; step += 1) {
    add(new THREE.BoxGeometry(2.55 - step * 0.09, 0.12, 0.38), slate, 0, -0.09 - step * 0.13, step * 0.3, stair);
  }

  const dock = group('dock terrace', -9, heightAt(-9, 5), 5);
  const dockFallback = group('dock fallback', 0, 0, 0, dock);
  for (let plank = 0; plank < 14; plank += 1) {
    add(new THREE.BoxGeometry(4.1, 0.14, 0.43), wood, 0, 0.06 + Math.sin(plank * 1.6) * 0.006, -3.1 + plank * 0.43, dockFallback).rotation.y = (random() - 0.5) * 0.025;
  }
  for (const side of [-1, 1]) {
    for (let post = 0; post < 5; post += 1) {
      add(new THREE.CylinderGeometry(0.08, 0.12, 1.65, 7), woodDark, side * 2.0, -0.62, -3.05 + post * 1.55, dockFallback);
      add(new THREE.BoxGeometry(0.08, 0.1, 1.55), wood, side * 2.0, 0.24, -3.05 + post * 1.55, dockFallback);
    }
  }
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.32, 0.35, 0.32), woodDark, side * 2.28, 0.21, 2.84, dockFallback);
  for (const [x, z] of [[-4.3, 0.7], [4.3, 0.7], [-4.3, 2.5], [4.3, 2.5]]) add(new THREE.CylinderGeometry(0.13, 0.17, 1.2, 7), stone, x, -0.15, z, dockFallback);
  mountAsset('dock-terrace', dock, dockFallback, {
    cloneMaterials: true,
    onReady: model => refineImported(model, material => {
      const name = material.name.toLowerCase();
      if (name.includes('timber')) {
        return {
          detail: details.wood,
          repeat: 3.2,
          normalScale: 0.72,
          color: name.includes('wet') ? 0x76513a : 0x8c694c,
          roughness: name.includes('wet') ? 0.5 : 0.72,
        };
      }
      if (name.includes('salt')) {
        return { detail: details.stone, repeat: 2.6, normalScale: 0.48, color: 0xb4ad97, roughness: 0.9 };
      }
      if (name.includes('rope')) {
        return { detail: details.wood, repeat: 7, normalScale: 0.38, color: 0xb89a6d, roughness: 0.88 };
      }
      return null;
    }),
  });

  const east = group('east terrace', 10, heightAt(10, 3), 3);
  add(new THREE.CylinderGeometry(2.46, 2.68, 0.16, 8), slate, 0, 0.02, 0, east);
  for (let index = 0; index < 6; index += 1) {
    const angle = index * TAU / 6;
    const x = Math.cos(angle) * 4.55;
    const z = Math.sin(angle) * 4.05;
    add(new THREE.BoxGeometry(0.95, 0.55 + random() * 0.32, 0.42), stone, x, heightAt(10 + x, 3 + z) - heightAt(10, 3) + 0.22, z, east).rotation.y = -angle;
  }
  for (let crate = 0; crate < 4; crate += 1) {
    const x = -1.7 + (crate % 2) * 0.85;
    const z = -1.7 + Math.floor(crate / 2) * 0.88;
    add(new THREE.BoxGeometry(0.65, 0.57, 0.65), wood, x, 0.35, z, east).rotation.y = random() * 0.3;
    add(new THREE.BoxGeometry(0.72, 0.06, 0.08), woodDark, x, 0.44, z, east);
  }
  const rope = add(new THREE.TorusGeometry(0.48, 0.025, 4, 18), standard(0x9f8660), 1.4, 0.22, 1.8, east);
  rope.rotation.x = Math.PI / 2;

  const salt = group('salt pools', -19.3, heightAt(-19.3, 2.5), 2.5);
  const poolWater = standard(0x277986, { emissive: 0x0f5c66, emissiveIntensity: 1.1, roughness: 0.35, transparent: true, opacity: 0.84 });
  for (const [x, z, scale] of [[0, 0, 1], [1.85, 1.35, 0.67], [-1.45, 2.2, 0.55]]) {
    const pool = add(new THREE.CylinderGeometry(1.48 * scale, 1.65 * scale, 0.07, 12), poolWater, x, 0.045, z, salt);
    pool.scale.z = 0.83;
    add(new THREE.TorusGeometry(1.55 * scale, 0.035, 4, 14), saltStain, x, 0.02, z, salt).rotation.x = -Math.PI / 2;
  }
  const crystals = [];
  for (let index = 0; index < 22; index += 1) {
    const angle = random() * TAU;
    const radius = 1.0 + random() * 1.9;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.8;
    const size = 0.18 + random() * 0.58;
    crystals.push({
      x, y: heightAt(-19.3 + x, 2.5 + z) - heightAt(-19.3, 2.5) + size * 0.55, z,
      sx: size * 0.42, sy: size * 1.55, sz: size * 0.42,
      rx: (random() - 0.5) * 0.55, rz: (random() - 0.5) * 0.55,
      ry: random() * Math.PI,
    });
  }
  const crystalMesh = instanced(new THREE.OctahedronGeometry(1, 0), standard(0x9edfe7, { emissive: 0x43d5e6, emissiveIntensity: 1.2, roughness: 0.24 }), crystals);
  salt.add(crystalMesh);
  salt.add(new THREE.PointLight(0x58d7de, 5, 8, 2).translateY(1.1));
  glow(salt, 0.15, 1.1, 0.35, 0x76e2e8, 4.2);

  const bridge = group('causeway bridge', 0, 0, 0);
  const bridgeStart = new THREE.Vector3(3.4, 0, -3.4);
  const bridgeEnd = new THREE.Vector3(7.3, 0, 0.1);
  for (let index = 0; index < 13; index += 1) {
    const fraction = index / 12;
    const x = THREE.MathUtils.lerp(bridgeStart.x, bridgeEnd.x, fraction);
    const z = THREE.MathUtils.lerp(bridgeStart.z, bridgeEnd.z, fraction);
    add(new THREE.BoxGeometry(0.45, 0.14, 1.35), wood, x, heightAt(x, z) + 0.12, z, bridge).rotation.y = Math.PI / 4;
    if (index % 3 === 0) {
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 6), woodDark, x, heightAt(x, z) + 0.33, z + side * 0.72, bridge);
        add(new THREE.BoxGeometry(0.08, 0.07, 1.42), woodDark, x, heightAt(x, z) + 0.7, z, bridge).rotation.y = Math.PI / 4;
      }
    }
  }

  const lighthouse = group('lighthouse promontory', 16.2, heightAt(16.2, -18.2), -18.2);
  const lighthouseTower = group('lighthouse', -1.2, heightAt(15, -16.2) - heightAt(16.2, -18.2), 2.0, lighthouse);
  const lighthouseFallback = group('lighthouse fallback', 0, 0, 0, lighthouseTower);
  add(new THREE.CylinderGeometry(2.26, 2.65, 0.72, 11), cliff, 0, 0.29, 0, lighthouseFallback);
  for (let segment = 0; segment < 6; segment += 1) {
    const width = 1.43 - segment * 0.085;
    add(new THREE.CylinderGeometry(width - 0.08, width, 0.91, 12), segment % 2 ? saltStain : saltWhite, 0, 0.97 + segment * 0.91, 0, lighthouseFallback);
    for (let patch = 0; patch < 3; patch += 1) {
      const angle = patch * 2.1 + segment * 0.87;
      const x = Math.cos(angle) * (width + 0.01);
      const z = Math.sin(angle) * (width + 0.01);
      add(new THREE.BoxGeometry(0.32, 0.24 + random() * 0.28, 0.12), saltStain, x, 0.89 + segment * 0.91, z, lighthouseFallback).rotation.y = Math.PI / 2 - angle;
    }
  }
  add(new THREE.CylinderGeometry(1.48, 1.28, 0.3, 12), copper, 0, 6.4, 0, lighthouseFallback);
  for (let index = 0; index < 10; index += 1) {
    const angle = index * TAU / 10;
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 5), copper, Math.cos(angle) * 0.92, 6.98, Math.sin(angle) * 0.92, lighthouseFallback);
  }
  add(new THREE.SphereGeometry(0.52, 12, 8), glass, 0, 7.0, 0, lighthouseFallback);
  add(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 12), copper, 0, 7.46, 0, lighthouseFallback);
  add(new THREE.ConeGeometry(1.25, 1.1, 12), copper, 0, 8.07, 0, lighthouseFallback);
  add(new THREE.SphereGeometry(0.12, 8, 5), brass, 0, 8.7, 0, lighthouseFallback);
  glow(lighthouseTower, 0, 7.52, 0, 0xffd08b, 2.7);
  add(new THREE.BoxGeometry(0.56, 0.92, 0.12), woodDark, 0, 1.17, 1.31, lighthouseFallback);
  lighthouseTower.add(new THREE.PointLight(0xffa95c, 19, 16, 2).translateY(7.52));
  mountAsset('lighthouse', lighthouseTower, lighthouseFallback);
  const signal = new THREE.Group();
  signal.position.y = 7.52;
  lighthouseTower.add(signal);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.55, 24, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe3ae, opacity: 0.16, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 12;
  signal.add(beam);

  const cottage = group('keeper cottage', 2.7, heightAt(18.9, -15.8) - heightAt(16.2, -18.2), 2.4, lighthouse);
  const cottageFallback = group('cottage fallback', 0, 0, 0, cottage);
  add(new THREE.BoxGeometry(2.7, 1.55, 1.9), saltWhite, 0, 0.8, 0, cottageFallback);
  const roof = add(new THREE.ConeGeometry(1.85, 0.95, 4), copper, 0, 1.93, 0, cottageFallback);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.72;
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.23, 0.55, 0.1), glass, side * 0.51, 0.88, 0.97, cottageFallback);
  add(new THREE.BoxGeometry(0.45, 1.0, 0.14), woodDark, 0, 0.53, 0.98, cottageFallback);
  add(new THREE.BoxGeometry(0.29, 0.92, 0.29), stone, 0.76, 2.05, -0.25, cottageFallback);
  add(new THREE.BoxGeometry(3.0, 0.13, 2.2), woodDark, 0, 1.59, 0, cottageFallback);
  for (const [x, z] of [[-1.55, 1.25], [1.55, 1.25], [-1.55, -1.25], [1.55, -1.25]]) add(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 6), woodDark, x, 0.56, z, cottageFallback);
  mountAsset('keeper-cottage', cottage, cottageFallback, {
    cloneMaterials: true,
    onReady: model => refineImported(model, material => {
      const name = material.name.toLowerCase();
      if (name.includes('foundation')) {
        return { detail: details.stone, repeat: 2.2, normalScale: 1, color: 0x66716d, roughness: 0.78 };
      }
      if (name.includes('plaster')) {
        return { detail: details.ground, repeat: 3.4, normalScale: 0.34, color: 0xd0c9b5, roughness: 0.84 };
      }
      if (name.includes('timber')) {
        return { detail: details.wood, repeat: 3, normalScale: 0.62, color: 0x8d6848, roughness: 0.72 };
      }
      if (name.includes('copper roof')) {
        return { detail: details.stone, repeat: 2.8, normalScale: 0.31, color: 0x74968a, roughness: 0.77, metalness: 0.27 };
      }
      return null;
    }),
  });

  const lanternPost = new THREE.CylinderGeometry(0.045, 0.062, 1.18, 6);
  const lanternGlow = standard(0xffc879, { emissive: 0xff8e2e, emissiveIntensity: 1.5 });
  const lanternIron = standard(0x454947, { metalness: 0.3, roughness: 0.6 });
  for (const [x, z] of [[-2.85, -2.25], [2.6, -2.1], [5.2, 3.55], [-2.57, 3.53]]) {
    const height = heightAt(16.2 + x, -18.2 + z) - heightAt(16.2, -18.2);
    add(lanternPost, woodDark, x, height + 0.58, z, lighthouse);
    add(new THREE.BoxGeometry(0.158, 0.21, 0.158), lanternGlow, x, height + 1.25, z, lighthouse);
    add(new THREE.BoxGeometry(0.22, 0.04, 0.22), lanternIron, x, height + 1.135, z, lighthouse);
    add(new THREE.CylinderGeometry(0.075, 0.158, 0.09, 4), lanternIron, x, height + 1.39, z, lighthouse).rotation.y = Math.PI / 4;
    for (const [offsetX, offsetZ] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      add(new THREE.BoxGeometry(0.02, 0.235, 0.02), lanternIron, x + offsetX * 0.084, height + 1.25, z + offsetZ * 0.084, lighthouse);
    }
    glow(lighthouse, x, height + 1.25, z, 0xffbd6a, 0.8);
  }
  for (const [center, xOffset] of [[central, -2.8], [east, -3.0]]) {
    for (const zOffset of [-1.45, 1.45]) {
      add(lanternPost, woodDark, xOffset, 0.58, zOffset, center);
      add(new THREE.BoxGeometry(0.2, 0.27, 0.2), lanternGlow, xOffset, 1.28, zOffset, center);
      glow(center, xOffset, 1.29, zOffset, 0xffbd6a, 1.02);
    }
  }

  const ship = group('shipwreck', 13.6, -0.3, 18.4);
  ship.rotation.set(0.04, -0.72, -0.09);
  const wreckWood = standard(0x5f4632, { roughness: 0.95 });
  add(new THREE.BoxGeometry(5.98, 0.48, 1.55), wreckWood, 0, 0.23, 0, ship);
  add(new THREE.BoxGeometry(4.6, 0.19, 0.34), wreckWood, -0.1, 0.82, 0.68, ship).rotation.z = -0.12;
  add(new THREE.BoxGeometry(4.45, 0.17, 0.32), wreckWood, 0.1, 0.71, -0.69, ship).rotation.z = 0.16;
  for (let rib = 0; rib < 6; rib += 1) {
    const x = -2.22 + rib * 0.88;
    add(new THREE.BoxGeometry(0.14, 1.16, 0.14), wreckWood, x, 0.6, 0.64, ship).rotation.x = 0.24;
    add(new THREE.BoxGeometry(0.14, 1.22, 0.14), wreckWood, x, 0.58, -0.64, ship).rotation.x = -0.24;
  }
  const mast = add(new THREE.CylinderGeometry(0.08, 0.12, 3.35, 7), wreckWood, 0.95, 1.3, -0.05, ship);
  mast.rotation.z = 0.24;
  add(new THREE.BoxGeometry(2.0, 0.06, 0.07), wreckWood, 1.16, 2.25, -0.05, ship).rotation.z = 0.24;
  add(new THREE.BoxGeometry(0.22, 0.28, 0.22), rust, -2.0, 0.58, 0.15, ship);
  add(new THREE.BoxGeometry(1.4, 0.06, 0.08), wreckWood, 3.1, 0.2, 1.15, ship).rotation.y = 0.45;

  const evacuation = group('evacuation vessel', -38, SEA_LEVEL + 1.2, -31);
  evacuation.rotation.set(0, 0.32, -0.025);
  const hull = add(new THREE.BoxGeometry(14.4, 1.35, 4.3), standard(0x222d36, { roughness: 0.57, metalness: 0.35 }), 0, 0.4, 0, evacuation);
  hull.castShadow = false;
  add(new THREE.BoxGeometry(9.8, 1.05, 3.2), saltWhite, -0.25, 1.49, 0, evacuation);
  add(new THREE.BoxGeometry(2.3, 3.4, 1.9), standard(0x48545c, { roughness: 0.58, metalness: 0.34 }), 2.4, 2.68, 0, evacuation);
  add(new THREE.CylinderGeometry(0.28, 0.32, 3.2, 8), rust, 3.7, 2.8, 0, evacuation).rotation.z = 0.14;
  add(new THREE.BoxGeometry(0.6, 0.12, 0.12), brass, 2.4, 4.43, 0, evacuation);
  for (const x of [-5.3, -2.0, 1.3]) add(new THREE.SphereGeometry(0.095, 6, 4), glass, x, 1.17, 2.17, evacuation);
  function animate(elapsed, beaconOnline) {
    animateSea(elapsed);
    ripples.position.x = Math.sin(elapsed * 0.6) * 0.45;
    foam.position.x = Math.sin(elapsed * 0.72) * 0.18;
    foam.scale.setScalar(1 + Math.sin(elapsed * 1.15) * 0.005);
    rain.position.y = -((elapsed * 6.2) % 14);
    rain.position.x = Math.sin(elapsed * 0.13) * 1.4;
    crystalMesh.material.emissiveIntensity = 0.8 + Math.sin(elapsed * 1.8) * 0.26;
    brass.emissiveIntensity = beaconOnline ? 4.4 : 0.9 + Math.sin(elapsed * 2) * 0.16;
    evacuation.position.y = SEA_LEVEL + 1.2 + Math.sin(elapsed * 0.55) * 0.08;
    evacuation.rotation.z = -0.025 + Math.sin(elapsed * 0.55) * 0.018;
    signal.visible = beaconOnline;
    signal.rotation.y = elapsed * 0.9;
  }
  return { island, animate, heightAt };
}
