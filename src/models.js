import * as THREE from 'three';
import { detailedTree } from './nature.js';
export { plant, mushroom } from './botany.js';
export { castle, brazier, updateBrazier } from './landmarks.js';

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

export function bug(boss = false, variant = 0) {
  const group = new THREE.Group();
  const shell = boss ? 0x6d3948 : variant % 3 === 0 ? 0x4d5075 : 0x5e4f63;
  const shellMaterial=new THREE.MeshPhysicalMaterial({color:shell,emissive:shell,emissiveIntensity:0.08,roughness:0.28,metalness:0.22,clearcoat:0.85,clearcoatRoughness:0.22});
  const bodyMaterial=new THREE.MeshStandardMaterial({color:0x242935,roughness:0.52,metalness:0.12});
  ball(group, bodyMaterial, [0,0.43,0], [0.4,0.29,0.59]);
  ball(group, shellMaterial, [-0.195,0.57,-0.08],[0.23,0.32,0.48]);
  ball(group, shellMaterial, [0.195,0.57,-0.08],[0.23,0.32,0.48]);
  ball(group, 0x3e4351, [0,0.38,0.48],[0.31,0.26,0.28]);
  for(const side of [-1,1]) for(const offset of [-0.28,0.02,0.3]) ball(group,0x161b24,[side*0.33,0.62,offset],[0.045,0.052,0.055]);
  const legs = [];
  for (const side of [-1,1]) {
    for (let index=0; index<3; index++) {
      const leg = mesh(new THREE.CapsuleGeometry(0.045,0.47,3,5),0x2c313d,group,[side*0.43,0.25,-0.35+index*0.29]);
      leg.rotation.z = side*0.95;
      leg.rotation.x = (index-1)*0.4;
      legs.push(leg);
    }
    const eye=new THREE.MeshStandardMaterial({color:0xffd27f,emissive:0xff9f38,emissiveIntensity:1.4,roughness:0.3});
    ball(group,eye,[side*0.16,0.48,0.695],[0.072,0.09,0.045]);
    const antenna = cylinder(group,0x2c313d,0.018,0.025,0.32,[side*0.22,0.68,0.5],6);
    antenna.rotation.z = side*-0.5;
    ball(group,0xffb45b,[side*0.3,0.82,0.42],[0.035,0.035,0.035]);
  }
  if (boss) {
    group.scale.setScalar(1.9);
    for (let index=0;index<3;index++) mesh(new THREE.ConeGeometry(0.14,0.4,5),0xd2a765,group,[0,0.94,-0.3+index*0.28]);
    const hornMaterial=new THREE.MeshStandardMaterial({color:0xd6c19f,roughness:0.35,metalness:0.25});
    for(const side of [-1,1]) {
      const horn=mesh(new THREE.ConeGeometry(0.09,0.5,7),hornMaterial,group,[side*0.22,0.9,0.55]);
      horn.rotation.z=side*-0.42;horn.rotation.x=-0.25;
    }
  }
  group.userData.legs = legs;
  return group;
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
