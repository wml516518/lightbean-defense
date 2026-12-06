import * as THREE from 'three';
import { RELAYS, WORLD_BOUNDS } from './rules.js';

const relief = (angle, radius) => {
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  const shape = (x ** 4 + z ** 4) ** -0.25;
  const detail = 1 + (Math.sin(angle * 7) * 0.026 + Math.cos(angle * 13) * 0.018) * radius;
  return [x * shape * detail * radius * 26, z * shape * detail * radius * 23.5];
};

export function createIsland() {
  const island = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x3b4650, roughness: 0.67, metalness: 0.08, flatShading: true });
  const cliff = new THREE.MeshStandardMaterial({ color: 0x24313a, roughness: 0.9, flatShading: true });
  const wood = new THREE.MeshStandardMaterial({ color: 0x74482f, roughness: 0.92 });
  const saltWhite = new THREE.MeshStandardMaterial({ color: 0xe8e3d2, roughness: 0.79 });
  const saltStain = new THREE.MeshStandardMaterial({ color: 0x9fb4ae, roughness: 0.86 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x5f8b78, roughness: 0.46, metalness: 0.58 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7e4530, roughness: 0.8, metalness: 0.18 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xffbd6a, emissive: 0xff8a25, emissiveIntensity: 1.7 });
  const sea = new THREE.MeshStandardMaterial({ color: 0x1d5464, roughness: 0.62, metalness: 0.16, emissive: 0x0d3547, emissiveIntensity: 0.58 });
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

  const water = add(new THREE.PlaneGeometry(220, 180), sea, 0, -0.95, -12);
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;

  const facets = [];
  const colors = [];
  const grassTones = Array.from({ length: 16 }, (_, index) => [index / 16 * 0.94, 0, 0x4d6c5d]);
  const slopes = [...grassTones, [0.94, 0, 0x4e665d], [1, -0.05, 0x525c58], [1.025, -0.42, 0x3c484d], [1.08, -0.87, 0x3a4248], [1.105, -1.04, 0x4d6367]];
  const tint = new THREE.Color();
  function facet(points, tone, meadow) {
    facets.push(...points.flat());
    const shale = 0.86 + random() * 0.21;
    for (const [x, , z] of points) {
      const mottling = 0.98 + Math.sin(x * 0.32 + z * 0.18) * Math.cos(z * 0.37 - x * 0.1) * 0.12
        + Math.cos(x * 1.1 + z * 0.92) * 0.031;
      tint.setHex(tone).multiplyScalar(meadow ? mottling : shale);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const sectors = 64;
  const point = ([radius, height], sector) => {
    const [x, z] = relief(sector / sectors * Math.PI * 2, radius);
    return [x, height, z];
  };
  for (let row = 0; row < slopes.length - 1; row += 1) {
    for (let sector = 0; sector < sectors; sector += 1) {
      const near = point(slopes[row], sector);
      const nearNext = point(slopes[row], sector + 1);
      const far = point(slopes[row + 1], sector);
      const farNext = point(slopes[row + 1], sector + 1);
      if (row > 0) facet([near, nearNext, far], slopes[row][2], row < grassTones.length);
      facet([nearNext, farNext, far], slopes[row][2], row < grassTones.length);
    }
  }
  const landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute('position', new THREE.Float32BufferAttribute(facets, 3));
  landGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  landGeometry.computeVertexNormals();
  add(landGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), 0, 0, 0);

  const trail = new THREE.MeshStandardMaterial({ color: 0x6c6353, roughness: 0.98, side: THREE.DoubleSide });
  const route = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-12, 0.014, 21), new THREE.Vector3(-13, 0.014, 11),
    ...RELAYS.map(relay => new THREE.Vector3(relay.x, 0.014, relay.z)), new THREE.Vector3(18, 0.014, -19),
  ]);
  const trailVertices = [];
  const trailIndices = [];
  for (let index = 0; index <= 64; index += 1) {
    const center = route.getPoint(index / 64);
    const direction = route.getTangent(index / 64);
    const width = 0.71 + Math.cos(index * 0.4) * 0.23 + random() * 0.24;
    trailVertices.push(center.x + direction.z * width, center.y, center.z - direction.x * width,
      center.x - direction.z * width, center.y, center.z + direction.x * width);
    const vertex = index * 2;
    if (index) trailIndices.push(vertex - 2, vertex, vertex - 1, vertex, vertex + 1, vertex - 1);
  }
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute('position', new THREE.Float32BufferAttribute(trailVertices, 3));
  trailGeometry.setIndex(trailIndices);
  trailGeometry.computeVertexNormals();
  add(trailGeometry, trail, 0, 0, 0).castShadow = false;

  const rock = new THREE.IcosahedronGeometry(1, 1);
  const scatter = new THREE.InstancedMesh(rock, stone, 180);
  const transform = new THREE.Object3D();
  for (let index = 0; index < scatter.count; index += 1) {
    const shore = index < 95;
    const [x, z] = relief(random() * Math.PI * 2, shore ? 0.92 + random() * 0.19 : random() * 0.86);
    const size = shore ? 0.7 + random() ** 1.7 * 3.0 : 0.1 + random() * 0.19;
    transform.rotation.set(0.36 + random() * 0.2, random() * Math.PI, 0.18 + random() * 0.3);
    transform.scale.set(size * (1.25 + random() * 0.55), size * (0.5 + random() * 0.36), size * (0.72 + random() * 0.36));
    transform.position.set(x, shore ? -0.36 : 0.02, z);
    if (shore) {
      if (Math.abs(x) / WORLD_BOUNDS.maxX > Math.abs(z) / WORLD_BOUNDS.maxZ) {
        transform.position.x = Math.sign(x) * Math.max(Math.abs(x), WORLD_BOUNDS.maxX + transform.scale.x);
      } else if (z > 0) {
        transform.position.z = Math.max(z, WORLD_BOUNDS.maxZ + transform.scale.x + 0.6);
        transform.rotation.set(0.04, transform.rotation.y, 0.055);
        transform.scale.y = Math.min(0.59, transform.scale.y * 0.3);
      } else {
        transform.position.z = Math.min(z, WORLD_BOUNDS.minZ - transform.scale.x * 0.65);
      }
    }
    transform.updateMatrix();
    scatter.setMatrixAt(index, transform.matrix);
  }
  scatter.castShadow = true;
  scatter.receiveShadow = true;
  island.add(scatter);

  const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.105, 0.62, 3), new THREE.MeshStandardMaterial({ color: 0x7d9463, roughness: 1 }), 780);
  let tuft = [];
  for (let index = 0; index < grass.count; index += 1) {
    if (index % 5 === 0) tuft = relief(random() * Math.PI * 2, Math.sqrt(random()) * 0.93);
    const [x, z] = tuft;
    transform.position.set(x + (random() - 0.5) * 0.7, 0.14, z + (random() - 0.5) * 0.7);
    transform.rotation.set(0.2, random() * Math.PI, random() * 0.8 - 0.4);
    transform.scale.setScalar(0.42 + random() * 0.7);
    transform.updateMatrix();
    grass.setMatrixAt(index, transform.matrix);
  }
  grass.receiveShadow = true;
  island.add(grass);

  const foam = new THREE.Group();
  for (let band = 0; band < 2; band += 1) {
    const lines = [];
    for (let segment = 0; segment < 95; segment += 1) {
      if (random() < 0.21) continue;
      const angle = segment / 95 * Math.PI * 2;
      for (const offset of [0, 0.06]) {
        const [x, z] = relief(angle + offset, 1.105 + band * 0.038);
        lines.push(x, -0.925, z);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    foam.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xd5ece6, transparent: true, opacity: band ? 0.34 : 0.73 })));
  }
  island.add(foam);

  const openWater = [];
  for (let index = 0; index < 300; index += 1) {
    const [x, z] = relief(random() * Math.PI * 2, 1.15 + random() ** 2 * 1.48);
    const length = 0.5 + random() * 3;
    openWater.push(x, -0.925, z, x + length, -0.925, z - length * 0.1);
  }
  const rippleGeometry = new THREE.BufferGeometry();
  rippleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(openWater, 3));
  const ripples = new THREE.LineSegments(rippleGeometry, new THREE.LineBasicMaterial({ color: 0x8fc7cc, transparent: true, opacity: 0.3 }));
  island.add(ripples);

  const ship = new THREE.Group();
  ship.position.set(-40, -0.7, -28);
  ship.rotation.set(0, 0.32, -0.025);
  island.add(ship);
  const hull = add(new THREE.BoxGeometry(13.5, 1.25, 4), new THREE.MeshStandardMaterial({ color: 0x37434d, roughness: 0.65, metalness: 0.3 }), 0, 0.95, 0, ship);
  hull.castShadow = false;
  add(new THREE.BoxGeometry(9.6, 1.05, 3.2), saltWhite, -0.25, 2.0, 0, ship);
  add(new THREE.BoxGeometry(2.3, 3.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x4a565f, roughness: 0.58, metalness: 0.34 }), 2.4, 3.1, 0, ship);
  add(new THREE.CylinderGeometry(0.28, 0.32, 3, 8), rust, 3.7, 3.1, 0, ship).rotation.z = 0.14;
  add(new THREE.BoxGeometry(0.6, 0.12, 0.12), brass, 2.4, 4.9, 0, ship);

  const lighthouse = new THREE.Group();
  lighthouse.position.set(14, 0, -22.2);
  lighthouse.scale.setScalar(0.98);
  island.add(lighthouse);
  add(new THREE.CylinderGeometry(2.2, 2.55, 0.7, 9), cliff, 0, 0.32, 0, lighthouse);
  for (let segment = 0; segment < 5; segment += 1) {
    const width = 1.46 - segment * 0.1;
    add(new THREE.CylinderGeometry(width - 0.1, width, 0.95, 12), segment % 2 ? saltStain : saltWhite, 0, 1.1 + segment * 0.94, 0, lighthouse);
  }
  add(new THREE.CylinderGeometry(1.5, 1.32, 0.3, 12), copper, 0, 5.37, 0, lighthouse);
  const lanternPost = new THREE.CylinderGeometry(0.045, 0.045, 0.96, 5);
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    add(lanternPost, copper, Math.cos(angle) * 0.92, 6.02, Math.sin(angle) * 0.92, lighthouse);
  }
  add(new THREE.SphereGeometry(0.54, 12, 8), brass, 0, 6.05, 0, lighthouse);
  add(new THREE.CylinderGeometry(1.03, 1.03, 0.2, 10), copper, 0, 6.57, 0, lighthouse);
  add(new THREE.ConeGeometry(1.28, 1.05, 10), copper, 0, 7.19, 0, lighthouse);
  add(new THREE.BoxGeometry(0.52, 0.86, 0.16), saltStain, 0, 1.02, 1.36, lighthouse);
  const signal = new THREE.Group();
  signal.position.y = 6.02;
  lighthouse.add(signal);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.35, 18, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd891, opacity: 0.13, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 9;
  signal.add(beam);

  const dockPlank = new THREE.BoxGeometry(4.1, 0.16, 0.47);
  for (let plank = 0; plank < 16; plank += 1) add(dockPlank, wood, -12, 0.035, 19 + plank * 0.5).rotation.y = (random() - 0.5) * 0.025;
  for (const side of [-1, 1]) {
    for (let post = 0; post < 4; post += 1) add(new THREE.CylinderGeometry(0.13, 0.19, 1.9, 7), wood, -12 + side * 2, -0.28, 19.3 + post * 2.35);
  }

  function animate(elapsed, beaconOnline) {
    sea.emissiveIntensity = 0.66 + Math.sin(elapsed * 0.8) * 0.07;
    foam.scale.set(1 + Math.sin(elapsed * 1.4) * 0.012, 1, 1 + Math.sin(elapsed * 1.4) * 0.012);
    ripples.position.x = Math.sin(elapsed * 0.6) * 0.45;
    brass.emissiveIntensity = beaconOnline ? 4.4 : 0.9 + Math.sin(elapsed * 2) * 0.16;
    ship.position.y = -0.7 + Math.sin(elapsed * 0.55) * 0.08;
    ship.rotation.z = -0.025 + Math.sin(elapsed * 0.55) * 0.018;
    signal.visible = beaconOnline;
    signal.rotation.y = elapsed * 0.9;
  }
  return { island, animate };
}
