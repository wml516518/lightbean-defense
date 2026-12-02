import * as THREE from 'three';
import { detailedTree } from './nature.js';
export { plant, mushroom } from './botany.js';
export { castle, brazier, updateBrazier } from './landmarks.js';
export { bug } from './creatures.js';

const materials = new Map();
export function material(color, roughness = 0.72, metalness = 0) {
  const key = `${color}:${roughness}:${metalness}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
}

export function mesh(geometry, color, parent, position = [0,0,0], scale = [1,1,1]) {
  const object = new THREE.Mesh(geometry, typeof color === 'number' ? material(color) : color);
  object.position.set(...position);
  object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

const sphereGeometry = new THREE.SphereGeometry(1, 24, 16);
export function ball(parent, color, position, scale) { return mesh(sphereGeometry, color, parent, position, scale); }
export function cylinder(parent, color, top, bottom, height, position, segments = 24) {
  return mesh(new THREE.CylinderGeometry(top, bottom, height, segments), color, parent, position);
}

export function tree(height = 3,seed=1) { return detailedTree(height,seed); }

export function stoneLantern() {
  const group=new THREE.Group();
  cylinder(group,0x45463f,0.42,0.55,0.22,[0,0.11,0],6);
  cylinder(group,0x5b5b50,0.18,0.28,0.62,[0,0.48,0],6);
  const cage=new THREE.MeshStandardMaterial({color:0x2e322e,roughness:0.8,metalness:0.1});
  const glow=new THREE.MeshStandardMaterial({color:0xffd58d,emissive:0xffad5e,emissiveIntensity:1.25,roughness:0.32});
  cylinder(group,cage,0.38,0.34,0.15,[0,0.84,0],6);
  cylinder(group,glow,0.25,0.27,0.42,[0,1.1,0],6);
  for(let index=0;index<4;index++) {
    const angle=index/4*Math.PI*2;
    mesh(new THREE.BoxGeometry(0.055,0.48,0.055),cage,group,[Math.cos(angle)*0.28,1.1,Math.sin(angle)*0.28]);
  }
  cylinder(group,cage,0.42,0.32,0.16,[0,1.4,0],6);
  mesh(new THREE.ConeGeometry(0.5,0.32,6),cage,group,[0,1.62,0]);
  ball(group,0xffcb76,[0,1.87,0],[0.07,0.1,0.07]);
  group.userData.flame=null;
  return group;
}

export function ruinPillar(height=2.5,broken=false) {
  const group=new THREE.Group();
  const stone=new THREE.MeshStandardMaterial({color:0x55544a,roughness:0.96});
  cylinder(group,stone,0.34,0.46,0.3,[0,0.15,0],8);
  cylinder(group,stone,0.27,0.32,height,[0,0.3+height/2,0],8);
  if(broken) {
    const chunk=mesh(new THREE.DodecahedronGeometry(0.36,0),stone,group,[0.08,height+0.26,0],[1.2,0.45,0.9]);
    chunk.rotation.z=0.4;
  } else {
    cylinder(group,stone,0.46,0.34,0.25,[0,height+0.42,0],8);
  }
  return group;
}
