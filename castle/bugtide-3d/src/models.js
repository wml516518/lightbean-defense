import * as THREE from 'three';
import { cloneAsset, loadAsset } from './assets.js';
import { createEquipmentDetails, refineImported } from './surface-maps.js';

const pitchAxis = new THREE.Vector3(1, 0, 0);

function heroRig(weapon, legs, morphs = []) {
  return {
    weapon,
    legs,
    morphs,
    walkBlend: 0,
    weaponRest: weapon.position.clone(),
    legRest: legs.map(leg => leg.quaternion.clone()),
  };
}

export function updateHeroPose(hero, player, elapsed, delta = 1 / 60) {
  const { legs, legRest, weapon, weaponRest, morphs = [] } = hero.userData;
  const phase = Math.sin(elapsed * 10.8);
  hero.userData.walkBlend ??= 0;
  hero.userData.walkBlend += ((player.moving ? 1 : 0) - hero.userData.walkBlend) * Math.min(1, delta * 11);
  const blend = hero.userData.walkBlend;
  for (const [index, leg] of legs.entries()) {
    const pitch = phase * blend * 0.33 * (index ? -1 : 1);
    leg.quaternion.setFromAxisAngle(pitchAxis, pitch).multiply(legRest[index]);
  }
  for (const { mesh, indices } of morphs) {
    mesh.morphTargetInfluences[indices[0]] = Math.max(0, phase) * blend;
    mesh.morphTargetInfluences[indices[1]] = Math.max(0, -phase) * blend;
  }
  const sinceShot = elapsed - (player.lastShotAt ?? -Infinity);
  const recoil = sinceShot >= 0 ? Math.max(0, 1 - sinceShot / 0.11) ** 2 : 0;
  weapon.position.copy(weaponRest);
  weapon.position.z -= 0.075 * recoil;
}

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
  const navy = material(0x243640, { roughness: 0.8 });
  const uniform = material(0x1f6a68, { roughness: 0.84 });
  const jacket = material(0xe2b76d, { roughness: 0.7 });
  const beacon = material(0xffb862, { roughness: 0.42, emissive: 0xff9423, emissiveIntensity: 1.35 });
  const visor = material(0x134e5f, { metalness: 0.42, roughness: 0.24, emissive: 0x48c5bb, emissiveIntensity: 0.8 });
  addMesh(group, new THREE.CapsuleGeometry(0.205, 0.20, 5, 10), uniform, [0, 0.53, 0]);
  addMesh(group, new THREE.BoxGeometry(0.34, 0.3, 0.16), jacket, [0, 0.58, 0.16]);
  addMesh(group, new THREE.BoxGeometry(0.17, 0.2, 0.16), navy, [0, 0.75, 0.3]);
  addMesh(group, new THREE.SphereGeometry(0.06, 10, 7), beacon, [0, 0.83, 0.35]);
  addMesh(group, new THREE.BoxGeometry(0.04, 0.035, 0.24), beacon, [0, 0.7, 0.24]);
  addMesh(group, new THREE.BoxGeometry(0.30, 0.35, 0.17), navy, [0, 0.58, -0.22]);
  addMesh(group, new THREE.BoxGeometry(0.23, 0.14, 0.04), beacon, [0, 0.63, -0.32]);
  addMesh(group, new THREE.SphereGeometry(0.194, 12, 8), uniform, [0, 0.88, 0.01], [1, 0.96, 1.12]);
  addMesh(group, new THREE.SphereGeometry(0.159, 12, 6), visor, [0, 0.88, 0.148], [1, 0.55, 0.54]);
  const legs = [];
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.CapsuleGeometry(0.069, 0.18, 4, 8), uniform, [side * 0.24, 0.62, 0.1], [1, 1, 1], [-0.85, 0, 0]);
    addMesh(group, new THREE.SphereGeometry(0.088, 10, 7), beacon, [side * 0.225, 0.69, 0]);
    const leg = new THREE.Group();
    leg.position.set(side * 0.105, 0.37, 0);
    addMesh(leg, new THREE.CapsuleGeometry(0.076, 0.19, 4, 8), uniform, [0, -0.14, 0]);
    addMesh(leg, new THREE.BoxGeometry(0.16, 0.106, 0.21), navy, [0, -0.31, 0.027]);
    group.add(leg);
    legs.push(leg);
  }
  const weapon = new THREE.Group();
  addMesh(weapon, new THREE.BoxGeometry(0.105, 0.115, 0.43), navy, [0, 0, 0.16]);
  addMesh(weapon, new THREE.CylinderGeometry(0.04, 0.04, 0.22, 8), jacket, [0, 0, 0.42], [1, 1, 1], [Math.PI / 2, 0, 0]);
  addMesh(weapon, new THREE.SphereGeometry(0.048, 8, 6), beacon, [0, 0, 0.55]);
  weapon.position.set(0.22, 0.55, 0.12);
  group.add(weapon);
  root.userData = heroRig(weapon, legs);
  loadAsset('hero').then(gltf => {
    const model = cloneAsset(gltf?.scene, true);
    if (!model) return;
    const loadedWeapon = model.getObjectByName('Weapon');
    if (!loadedWeapon) return;
    const morphs = [];
    model.traverse(object => {
      const dictionary = object.morphTargetDictionary;
      if (!object.isMesh || !dictionary) return;
      const strideA = dictionary.HeroStrideA;
      const strideB = dictionary.HeroStrideB;
      if (strideA === undefined || strideB === undefined) return;
      morphs.push({ mesh: object, indices: [strideA, strideB] });
    });
    const details = createEquipmentDetails();
    refineImported(model, material => {
      if (material.name === 'Warden painted cloth') {
        material.emissiveMap = material.map;
        material.emissive.setHex(0xc2dfe7);
        material.emissiveIntensity = 0.13;
        return { detail: details.canvas, repeat: 5, normalScale: 0.26, keepColor: true, keepRoughness: true };
      }
      if (material.name.startsWith('Warden face and hair')) {
        material.emissiveMap = material.map;
        material.emissive.setHex(0xe5d8c7);
        material.emissiveIntensity = 0.19;
        return null;
      }
      if (material.name === 'Warden scarf canvas') {
        return { detail: details.canvas, repeat: 3, normalScale: 0.22, keepColor: true };
      }
      if (material.name === 'Warden sleeve canvas') {
        return { detail: details.canvas, repeat: 4.2, normalScale: 0.3, keepColor: true, keepRoughness: true };
      }
      if (material.name === 'Warden sleeve cuff') {
        return { detail: details.canvas, repeat: 3, normalScale: 0.18, keepColor: true };
      }
      if (/leather|rubber/i.test(material.name)) {
        return { detail: details.leather, repeat: 3.4, normalScale: 0.42, keepColor: true };
      }
      if (/brass|gunmetal/i.test(material.name)) {
        return { detail: details.metal, repeat: 3.2, normalScale: 0.24, keepColor: true };
      }
      return null;
    });
    group.visible = false;
    root.add(model);
    root.userData = heroRig(loadedWeapon, [], morphs);
  });
  return root;
}

export function createBugModel(color, kind) {
  const group = new THREE.Group();
  const shell = material(color, { metalness: 0.24, roughness: 0.40, flatShading: true, emissive: color, emissiveIntensity: 0.05 });
  const dark = material(0x1e222c, { roughness: 0.68 });
  const edge = material(0xc9885a, { roughness: 0.42, metalness: 0.42 });
  const eyes = material(0xffc96d, { emissive: 0xff8a25, emissiveIntensity: 2.2 });
  const legs = [];
  const body = addMesh(group, new THREE.SphereGeometry(0.4, 12, 8), shell, [0, 0.38, -0.1], [1, 0.84, 1.35]);
  body.receiveShadow = false;
  addMesh(group, new THREE.SphereGeometry(0.235, 10, 7), dark, [0, 0.29, 0.35], [0.95, 0.8, 1]);
  addMesh(group, new THREE.CapsuleGeometry(0.041, 0.46, 4, 7), kind === 'armor' ? edge : dark, [0, 0.658, -0.12], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.SphereGeometry(0.083, 8, 6), eyes, [side * 0.146, 0.39, 0.49], [0.9, 0.72, 0.92]);
    addMesh(group, new THREE.ConeGeometry(0.073, 0.29, 7), kind === 'worker' ? edge : shell, [side * 0.12, 0.22, 0.66], [1, 1, 1], [Math.PI / 2, 0, -side * 0.24]);
    for (let leg = 0; leg < 3; leg += 1) {
      const joint = new THREE.Group();
      joint.position.set(side * 0.24, 0.28, -0.3 + leg * 0.24);
      addMesh(joint, new THREE.CapsuleGeometry(0.052, 0.26, 3, 6), shell, [side * 0.16, 0.025, 0], [1, 1, 1], [0, 0, side * 1.34]);
      addMesh(joint, new THREE.CapsuleGeometry(0.039, 0.24, 3, 6), dark, [side * 0.32, -0.10, 0], [1, 1, 1], [0, 0, side * 0.48]);
      group.add(joint);
      legs.push(joint);
    }
    if (['swift', 'swarm', 'racer'].includes(kind)) {
      addMesh(group, new THREE.SphereGeometry(0.29, 9, 6), material(0xdff7ea, { transparent: true, opacity: 0.55, roughness: 0.18, metalness: 0.08 }), [side * 0.42, 0.58, -0.16], [0.5, 0.11, 1.62], [0.12, side * 0.82, side * 0.29]);
    }
    if (kind === 'tunneler') {
      addMesh(group, new THREE.ConeGeometry(0.15, 0.49, 5), edge, [side * 0.17, 0.29, 0.61], [1, 1, 1], [Math.PI / 2, 0, side * 0.22]);
    }
    if (kind === 'crystal') {
      addMesh(group, new THREE.OctahedronGeometry(0.29), shell, [side * 0.23, 0.64, -0.13], [0.77, 1.55, 0.88], [0.18, 0, side * -0.38]);
    }
    if (kind === 'weaver') {
      addMesh(group, new THREE.SphereGeometry(0.19, 8, 6), eyes, [side * 0.27, 0.45, -0.38], [0.75, 1.28, 1.25]);
    }
  }
  if (kind === 'armor' || kind === 'boss') {
    const plate = kind === 'armor' ? material(0x43345d, { roughness: 0.54, metalness: 0.26 }) : shell;
    for (const side of [-1, 0, 1]) {
      addMesh(group, new THREE.ConeGeometry(0.18, kind === 'armor' ? 0.54 : 0.62, 6), plate, [side * 0.25, 0.65, -0.36], [1, 1, 1], [-0.55, 0, -side * 0.36]);
    }
  }
  if (kind === 'swarm' || kind === 'mite') {
    for (const side of [-1, 1]) {
      addMesh(group, new THREE.SphereGeometry(0.075, 8, 6), material(0xffd37a, { emissive: 0xffa238, emissiveIntensity: 2.8 }), [side * 0.2, 0.49, 0.05], [1, 1.25, 1]);
    }
  }
  if (kind === 'crystal') {
    const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.89, 1), new THREE.MeshBasicMaterial({ color: 0x9eeaff, transparent: true, opacity: 0.44, wireframe: true }));
    shield.position.y = 0.3;
    group.add(shield);
    group.userData.shield = shield;
  }
  const scales = { swarm: 0.77, armor: 1.22, mite: 0.64, weaver: 1.25 };
  if (kind === 'racer') group.scale.set(0.78, 0.83, 1.32);
  else group.scale.setScalar(scales[kind] ?? 1);
  Object.assign(group.userData, { shell, legs });
  const importedScales = { worker: 0.62, swift: 0.58, armor: 0.72, swarm: 0.48, tunneler: 0.68, racer: 0.60, crystal: 0.72, mite: 0.40, weaver: 0.77, boss: 1.58 };
  if (importedScales[kind]) {
    loadAsset(kind).then(gltf => {
      const model = cloneAsset(gltf?.scene, true);
      if (!model) return;
      group.children.forEach(child => { if (child !== group.userData.shield) child.visible = false; });
      group.scale.setScalar(importedScales[kind]);
      if (group.userData.shield) group.userData.shield.scale.setScalar(1 / importedScales[kind]);
      group.add(model);
      const loadedLegs = [];
      const armorMorphs = [];
      let loadedShell = null;
      model.traverse(object => {
        if (/^Leg(L|R)\d$/.test(object.name)) loadedLegs.push(object);
        if (!object.isMesh) return;
        if (object.morphTargetDictionary && object.morphTargetInfluences) {
          const indices = ['StrideForward', 'StrideBack', 'LiftTripodA', 'LiftTripodB'].map(name => object.morphTargetDictionary[name]);
          if (indices.every(index => Number.isInteger(index))) armorMorphs.push({
            indices,
            weights: object.morphTargetInfluences,
          });
        }
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const shellMaterial of materials) {
          if (/shell/i.test(shellMaterial.name)) loadedShell = shellMaterial;
        }
      });
      group.userData.legs = loadedLegs;
      group.userData.armorMorphs = armorMorphs;
      group.userData.gaitStrideLength = { worker: 1, swift: 0.75, armor: 1.35, swarm: 0.6, tunneler: 1.1, racer: 0.8, crystal: 1.2, mite: 0.5, weaver: 1.4, boss: 2.3 }[kind];
      if (loadedShell) {
        loadedShell.emissive.copy(shell.emissive);
        loadedShell.emissiveIntensity = shell.emissiveIntensity;
      }
      group.userData.shell = loadedShell ?? shell;
      group.userData.wings = ['WingL', 'WingR'].map(name => model.getObjectByName(name)).filter(Boolean);
      group.userData.assetKind = kind;
    });
  }
  return group;
}

export function createBossModel(color) {
  const group = createBugModel(color, 'boss');
  const horn = material(0x572d2d, { roughness: 0.6, metalness: 0.18 });
  for (const [x, z, size, height] of [[-0.45, -0.28, 0.22, 0.85], [-0.2, -0.42, 0.25, 1.05], [0, -0.5, 0.27, 1.22], [0.2, -0.42, 0.25, 1.05], [0.45, -0.28, 0.22, 0.85]]) {
    addMesh(group, new THREE.ConeGeometry(size, height, 6), horn, [x, 0.65, z], [1, 1, 1], [-0.38, 0, 0]);
  }
  for (const [x, z] of [[-0.31, -0.04], [0.31, -0.04], [0, -0.62]]) {
    addMesh(group, new THREE.SphereGeometry(0.17, 10, 8), material(0xffb765, { emissive: 0xff9027, emissiveIntensity: 2.1 }), [x, 0.38, z], [1.25, 0.8, 1.25]);
  }
  group.scale.setScalar(2.58);
  return group;
}

export function createBulletModel() {
  return new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.35, 3, 7).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08d }));
}

export function createEffectModel(effect) {
  if (effect.warning || effect.arrival || effect.impact) {
    const color = effect.warning ? 0xff5545 : effect.impact ? 0xff9560 : 0xfac487;
    const ring = new THREE.RingGeometry(effect.impact ? 0.26 : 0.89, 1, 40).rotateX(-Math.PI / 2);
    return new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }));
  }
  return new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd5a1, transparent: true, opacity: 0.5 }));
}

export function createSaltChargeModel() {
  const group = new THREE.Group();
  const crystal = addMesh(group, new THREE.OctahedronGeometry(0.42), material(0x64bedf, { emissive: 0x38d8ff, emissiveIntensity: 1.6, flatShading: true }), [0, 0.75, 0], [0.7, 1.45, 0.7]);
  addMesh(group, new THREE.RingGeometry(0.9, 1.02, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9af1ff, side: THREE.DoubleSide }), [0, 0.045, 0]);
  group.userData.crystal = crystal;
  return group;
}
