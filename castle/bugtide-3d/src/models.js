import * as THREE from 'three';

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.14, ...options });
}

function addMesh(group, geometry, selectedMaterial, position, scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, selectedMaterial);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function createHeroModel() {
  const root = new THREE.Group();
  const group = new THREE.Group();
  group.scale.setScalar(2.45);
  root.add(group);
  const navy = material(0x273846);
  const uniform = material(0x407977, { roughness: 0.8 });
  const jacket = material(0xf0a24f, { roughness: 0.68 });
  const visor = material(0x114b60, { metalness: 0.36, roughness: 0.26, emissive: 0x2b9aaf, emissiveIntensity: 0.65 });
  addMesh(group, new THREE.CapsuleGeometry(0.205, 0.20, 5, 10), uniform, [0, 0.53, 0]);
  addMesh(group, new THREE.BoxGeometry(0.33, 0.29, 0.15), jacket, [0, 0.58, 0.15]);
  addMesh(group, new THREE.BoxGeometry(0.27, 0.34, 0.16), navy, [0, 0.58, -0.22]);
  addMesh(group, new THREE.BoxGeometry(0.20, 0.055, 0.02), visor, [0, 0.65, -0.31]);
  addMesh(group, new THREE.SphereGeometry(0.194, 12, 8), jacket, [0, 0.88, 0.01], [1, 0.96, 1.12]);
  addMesh(group, new THREE.SphereGeometry(0.159, 12, 6), visor, [0, 0.88, 0.148], [1, 0.55, 0.54]);
  const legs = [];
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.CapsuleGeometry(0.069, 0.18, 4, 8), uniform, [side * 0.24, 0.62, 0.1], [1, 1, 1], [-0.85, 0, 0]);
    addMesh(group, new THREE.SphereGeometry(0.091, 10, 7), jacket, [side * 0.225, 0.69, 0]);
    const leg = new THREE.Group();
    leg.position.set(side * 0.105, 0.37, 0);
    addMesh(leg, new THREE.CapsuleGeometry(0.076, 0.19, 4, 8), uniform, [0, -0.14, 0]);
    addMesh(leg, new THREE.BoxGeometry(0.16, 0.106, 0.21), navy, [0, -0.31, 0.027]);
    group.add(leg);
    legs.push(leg);
  }
  const weapon = new THREE.Group();
  addMesh(weapon, new THREE.BoxGeometry(0.105, 0.115, 0.43), navy, [0, 0, 0.16]);
  addMesh(weapon, new THREE.CylinderGeometry(0.043, 0.043, 0.22, 8), jacket, [0, 0, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]);
  addMesh(weapon, new THREE.SphereGeometry(0.042, 8, 6), visor, [0, 0, 0.54]);
  weapon.position.set(0.22, 0.55, 0.12);
  group.add(weapon);
  root.userData = { weapon, legs };
  return root;
}

export function createBugModel(color, kind) {
  const group = new THREE.Group();
  const shell = material(color, { metalness: 0.24, roughness: 0.40, flatShading: true, emissive: color, emissiveIntensity: 0.05 });
  const dark = material(0x262332);
  const eyes = material(0xffbb5a, { emissive: 0xd4651e, emissiveIntensity: 1.8 });
  const legs = [];
  const body = addMesh(group, new THREE.SphereGeometry(0.4, 12, 8), shell, [0, 0.38, -0.1], [1, 0.84, 1.35]);
  body.receiveShadow = false;
  addMesh(group, new THREE.SphereGeometry(0.235, 10, 7), dark, [0, 0.29, 0.35], [0.95, 0.8, 1]);
  addMesh(group, new THREE.CapsuleGeometry(0.041, 0.46, 4, 7), dark, [0, 0.658, -0.12], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.SphereGeometry(0.083, 8, 6), eyes, [side * 0.146, 0.39, 0.49], [0.9, 0.72, 0.92]);
    addMesh(group, new THREE.ConeGeometry(0.071, 0.27, 7), shell, [side * 0.12, 0.22, 0.64], [1, 1, 1], [Math.PI / 2, 0, -side * 0.24]);
    for (let leg = 0; leg < 3; leg += 1) {
      const joint = new THREE.Group();
      joint.position.set(side * 0.24, 0.28, -0.3 + leg * 0.24);
      addMesh(joint, new THREE.CapsuleGeometry(0.052, 0.26, 3, 6), shell, [side * 0.16, 0.025, 0], [1, 1, 1], [0, 0, side * 1.34]);
      addMesh(joint, new THREE.CapsuleGeometry(0.039, 0.24, 3, 6), dark, [side * 0.32, -0.10, 0], [1, 1, 1], [0, 0, side * 0.48]);
      group.add(joint);
      legs.push(joint);
    }
    if (kind === 'swift' || kind === 'swarm') {
      addMesh(group, new THREE.SphereGeometry(0.29, 8, 6), material(0xc1f3e8, { transparent: true, opacity: 0.55 }), [side * 0.4, 0.54, -0.13], [0.56, 0.14, 1.4], [0, side * 0.8, 0.24]);
    }
  }
  if (kind === 'armor' || kind === 'boss') {
    for (const side of [-1, 0, 1]) {
      addMesh(group, new THREE.ConeGeometry(0.16, 0.51, 6), shell, [side * 0.25, 0.62, -0.33], [1, 1, 1], [-0.52, 0, -side * 0.36]);
    }
  }
  group.scale.setScalar(kind === 'swarm' ? 0.77 : kind === 'armor' ? 1.22 : 1);
  group.userData = { shell, legs };
  return group;
}

export function createBossModel(color) {
  const group = createBugModel(color, 'boss');
  group.scale.setScalar(2.48);
  return group;
}

export function createBulletModel() {
  return new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.35, 3, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfaf3ad }));
}

export function createEffectModel() {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd5a1, transparent: true, opacity: 0.5 }));
}
