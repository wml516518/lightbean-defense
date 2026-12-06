import * as THREE from 'three';

function mesh(geometry, material, parent, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position);
  item.scale.set(...scale);
  item.rotation.set(...rotation);
  item.castShadow = item.receiveShadow = true;
  parent.add(item);
  return item;
}

function box(parent, material, size, position, rotation) {
  return mesh(new THREE.BoxGeometry(...size), material, parent, position, [1, 1, 1], rotation);
}

function cylinder(parent, radius, height, material, position) {
  return mesh(new THREE.CylinderGeometry(radius, radius * 1.05, height, 18), material, parent, position);
}

const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x59676e, roughness: 0.82, metalness: 0.04 });
const stoneLight = new THREE.MeshStandardMaterial({ color: 0x788287, roughness: 0.76, metalness: 0.03 });
const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x1c3442, roughness: 0.5, metalness: 0.16 });
const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x4d3024, roughness: 0.9 });
const windowMaterial = new THREE.MeshStandardMaterial({ color: 0xffc477, emissive: 0xff9f43, emissiveIntensity: 2.4, roughness: 0.24 });
const bannerMaterial = new THREE.MeshStandardMaterial({ color: 0x7b2f2d, roughness: 0.86, side: THREE.DoubleSide });
const goldMaterial = new THREE.MeshStandardMaterial({ color: 0xcba66b, roughness: 0.38, metalness: 0.6 });

export function castle() {
  const group = new THREE.Group();
  const masonry = document.createElement('canvas');
  masonry.width = 512;
  masonry.height = 256;
  const painter = masonry.getContext('2d');
  painter.fillStyle = '#44505b';
  painter.fillRect(0, 0, masonry.width, masonry.height);
  for (let row = 0; row < 6; row++) {
    for (let column = -1; column < 9; column++) {
      const left = column * 64 + (row % 2) * 32;
      const top = row * 43;
      const shade = 109 + (Math.abs(column * 19 + row * 31) % 29);
      painter.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 13})`;
      painter.fillRect(left + 2, top + 2, 60, 39);
      painter.fillStyle = '#ffffff13';
      painter.fillRect(left + 3, top + 3, 58, 3);
      painter.fillStyle = '#101a2529';
      painter.fillRect(left + 3, top + 37, 58, 3);
    }
  }
  const texture = new THREE.CanvasTexture(masonry);
  texture.colorSpace = THREE.SRGBColorSpace;
  const baseMaterial = stoneMaterial.clone();
  baseMaterial.color.setHex(0xd5dfe3);
  baseMaterial.map = texture;
  box(group, baseMaterial, [7.6, 2.9, 4.7], [0, 1.45, 0]);
  box(group, stoneLight, [7.9, .45, 5], [0, 2.95, 0]);
  box(group, baseMaterial, [2.75, 1.75, 2.2], [.15, 3.8, -.9]);
  box(group, stoneLight, [3.05, .3, 2.5], [.15, 4.78, -.9]);
  for (const x of [-1.05, .15, 1.35]) {
    box(group, stoneLight, [.43, .48, .38], [x, 5.1, .16]);
    box(group, stoneLight, [.43, .48, .38], [x, 5.1, -1.96]);
  }
  box(group, baseMaterial, [2.1, 3.7, 2.1], [-3.1, 1.85, -.8]);
  cylinder(group, 1.12, 3.15, stoneLight, [-2.8, 1.55, 1.35]);
  mesh(new THREE.ConeGeometry(1.42, 1.8, 24), roofMaterial, group, [-2.8, 3.92, 1.35]);
  cylinder(group, 1.1, 3.3, baseMaterial, [2.9, 1.65, -.7]);
  mesh(new THREE.CylinderGeometry(1.5, 1.5, .38, 24), roofMaterial, group, [2.9, 3.55, -.7]);
  mesh(new THREE.ConeGeometry(1.35, 1.6, 24), roofMaterial, group, [2.9, 4.5, -.7]);
  const arch = new THREE.Shape();
  arch.moveTo(-.66, 0);
  arch.lineTo(.66, 0);
  arch.lineTo(.66, 1.1);
  arch.absarc(0, 1.1, .66, 0, Math.PI, false);
  arch.closePath();
  mesh(new THREE.ShapeGeometry(arch), woodMaterial, group, [0, .06, 2.41]);
  for (const x of [-.42, -.14, .14, .42]) box(group, goldMaterial, [.035, 1.04, .035], [x, .6, 2.45]);
  for (let index = 0; index <= 8; index++) {
    const angle = index * Math.PI / 8;
    box(group, stoneLight, [.29, .3, .22], [Math.cos(angle) * .81, 1.16 + Math.sin(angle) * .81, 2.45], [0, 0, angle - Math.PI / 2]);
  }
  for (let index = -2; index <= 2; index++) box(group, baseMaterial, [.5, .52, .38], [index * 1.32, 3.2, 2.28]);
  for (const [x, y] of [[-2, 1.7], [1.8, 1.65], [-3.1, 2.6], [2.9, 1.8], [-2.8, 2.35]]) {
    const glow = mesh(new THREE.PlaneGeometry(.48, .66), windowMaterial, group, [x, y, 2.37]);
    glow.castShadow = false;
  }
  for (const x of [-1.55, 1.35]) {
    const banner = mesh(new THREE.PlaneGeometry(.72, 1.5), bannerMaterial, group, [x, 2.05, 2.405]);
    banner.castShadow = false;
    mesh(new THREE.CircleGeometry(.16, 16), goldMaterial, group, [x, 2.12, 2.42]);
  }
  for (const x of [-3.45, -2.15]) {
    const pole = mesh(new THREE.CylinderGeometry(.035, .035, 1.5, 8), goldMaterial, group, [x, 3.75, 1.95]);
    pole.rotation.z = .08;
    mesh(new THREE.PlaneGeometry(.62, .38), bannerMaterial, group, [x + .34, 4.16, 1.95]);
  }
  const torchMaterial = new THREE.MeshStandardMaterial({ color: 0xffb45d, emissive: 0xff8426, emissiveIntensity: 3.2 });
  for (const x of [-1.35, 1.35]) {
    mesh(new THREE.SphereGeometry(.12, 12, 8), torchMaterial, group, [x, 1.45, 2.5]);
    const light = new THREE.PointLight(0xff9545, 2.6, 4.5, 2);
    light.position.set(x, 1.5, 2.8);
    group.add(light);
  }
  for (let index = 0; index < 5; index++) {
    const brick = mesh(new THREE.BoxGeometry(.36, .3, .36), baseMaterial, group, [-2.7 + index * 1.35, 3.2, -2.3]);
    brick.rotation.y = index * .2;
  }
  group.traverse(item => { if (item.isMesh) item.castShadow = true; });
  return group;
}

export function lighthouse() {
  const group = new THREE.Group();
  const rock = new THREE.MeshStandardMaterial({ color: 0x313c42, roughness: 1, flatShading: true });
  const stripe = new THREE.MeshStandardMaterial({ color: 0x7a554a, roughness: .84 });
  const beam = new THREE.MeshBasicMaterial({ color: 0xffcf86, transparent: true, opacity: .13, depthWrite: false, blending: THREE.AdditiveBlending });
  mesh(new THREE.CylinderGeometry(2.2, 2.8, 1.8, 9), rock, group, [0, -1.35, 0]);
  for (let index = 0; index < 4; index++) {
    const radius = .95 - index * .12;
    cylinder(group, radius, 1.8, index % 2 ? stripe : stoneLight, [0, .4 + index * 1.8, 0]);
  }
  mesh(new THREE.CylinderGeometry(1.15, 1.15, .24, 18), stoneLight, group, [0, 7.5, 0]);
  mesh(new THREE.CylinderGeometry(.66, .66, .9, 18), windowMaterial, group, [0, 8.05, 0]);
  mesh(new THREE.ConeGeometry(1.02, 1.1, 18), roofMaterial, group, [0, 9.1, 0]);
  const lamp = new THREE.PointLight(0xffc277, 18, 32, 1.7);
  lamp.position.set(0, 8, 0);
  group.add(lamp);
  const cone = mesh(new THREE.ConeGeometry(2.6, 30, 24, 1, true), beam, group, [4.2, 7.9, 0]);
  cone.rotation.z = -Math.PI / 2;
  cone.castShadow = cone.receiveShadow = false;
  group.userData.lamp = lamp;
  return group;
}

export function tree(height, seed = 1) {
  const group = new THREE.Group();
  seed = Math.abs(Math.floor(seed)) || 1;
  const bark = new THREE.MeshStandardMaterial({ color: 0x4c5344, roughness: .95 });
  const leaf = new THREE.MeshStandardMaterial({ color: [0x395c3b, 0x316248, 0x466038][seed % 3], roughness: .72, flatShading: true });
  cylinder(group, .16 + (seed % 4) * .015, height * .52, bark, [0, height * .26, 0]);
  let top = height * .5;
  let radius = .95 + (seed % 5) * .07;
  for (let layer = 0; layer < 3; layer++) {
    mesh(new THREE.IcosahedronGeometry(radius, 0), leaf, group, [Math.sin(seed + layer) * .12, top, Math.cos(seed * 1.7 + layer) * .1], [1, .8, 1]);
    top += height * .17;
    radius *= .73;
  }
  return group;
}

export function guard() {
  const group = new THREE.Group();
  const armor = new THREE.MeshStandardMaterial({ color: 0x3c6f7f, roughness: .38, metalness: .35 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x28414d, roughness: .75 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8b392, roughness: .55 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd5b677, roughness: .3, metalness: .7 });
  mesh(new THREE.CapsuleGeometry(.28, .56, 8, 18), armor, group, [0, .85, 0]);
  mesh(new THREE.SphereGeometry(.21, 20, 14), skin, group, [0, 1.4, .02]);
  mesh(new THREE.CylinderGeometry(.26, .3, .18, 16), gold, group, [0, 1.5, 0]);
  for (const side of [-1, 1]) {
    mesh(new THREE.CapsuleGeometry(.085, .5, 6, 12), cloth, group, [side * .19, .35, 0]);
    mesh(new THREE.CapsuleGeometry(.075, .36, 6, 12), armor, group, [side * .38, 1.02, 0]);
  }
  const crossbow = new THREE.Group();
  crossbow.position.set(.42, 1.05, .08);
  mesh(new THREE.BoxGeometry(.07, .07, .7), woodMaterial, crossbow, [0, 0, .16]);
  mesh(new THREE.BoxGeometry(.45, .045, .045), gold, crossbow, [0, .04, .4]);
  mesh(new THREE.SphereGeometry(.055, 10, 8), windowMaterial, crossbow, [0, .02, .47]);
  group.add(crossbow);
  group.userData.crossbow = crossbow;
  group.traverse(item => { if (item.isMesh) item.castShadow = true; });
  group.scale.setScalar(1.16);
  return group;
}

export function monster(kind) {
  const config = { beetle: [0x8b9db3, .84, 0], runner: [0xd39847, .74, .1], spitter: [0x70ab5b, .94, -.05], flyer: [0x44ae99, .8, 0], boss: [0xb35251, 2.1, .1] }[kind];
  const group = new THREE.Group();
  const shellColor = config[0];
  const shell = new THREE.MeshPhysicalMaterial({ color: shellColor, roughness: .28, metalness: .24, clearcoat: .65 });
  const under = new THREE.MeshStandardMaterial({ color: 0x202b33, roughness: .58 });
  const eye = new THREE.MeshStandardMaterial({ color: 0xffb865, emissive: 0xa14b0e, emissiveIntensity: 1.2 });
  const scale = config[1];
  const body = mesh(new THREE.SphereGeometry(.46, 20, 14), shell, group, [0, .5, -.08], [1, .8, 1.35]);
  body.castShadow = true;
  mesh(new THREE.SphereGeometry(.33, 16, 12), under, group, [0, .45, .34], [.9, .7, 1]);
  for (const side of [-1, 1]) {
    mesh(new THREE.SphereGeometry(.14, 12, 10), eye, group, [side * .15, .55, .45], [.9, .9, .8]);
    for (let leg = 0; leg < 3; leg++) {
      const limb = mesh(new THREE.CapsuleGeometry(.055, .35, 5, 8), under, group, [side * .43, .2 + leg * .12, -.32 + leg * .3]);
      limb.rotation.z = side * .5;
      limb.rotation.x = (leg - 1) * .2;
    }
    if (kind === 'flyer') {
      const wing = mesh(new THREE.CircleGeometry(.55, 16), new THREE.MeshStandardMaterial({ color: 0xa5d4cb, transparent: true, opacity: .55, side: THREE.DoubleSide }), group, [side * .48, .62, 0], [1, .5, 1]);
      wing.rotation.z = side * .9;
      wing.name = side < 0 ? 'wing-l' : 'wing-r';
    }
  }
  if (kind === 'spitter') mesh(new THREE.ConeGeometry(.12, .38, 12), shell, group, [0, .45, .68], [1, 1, 1], [Math.PI / 2, 0, 0]);
  if (kind === 'boss') {
    for (let index = 0; index < 4; index++) mesh(new THREE.ConeGeometry(.12, .58, 10), shell, group, [Math.sin(index * 1.6) * .5, .85, -.2 + index * .25], [1, 1, 1], [.3, index, .2]);
  }
  group.scale.setScalar(scale * (kind === 'boss' ? 1 : 1));
  group.userData.height = kind === 'boss' ? 1.2 : kind === 'flyer' ? 1.7 : .45;
  group.userData.shellMaterial = shell;
  group.traverse(item => { if (item.isMesh) item.castShadow = true; });
  return group;
}
