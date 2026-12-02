import * as THREE from 'three';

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

export function plant(type = 'pea', miniature = false) {
  const group = new THREE.Group();
  const head = new THREE.Group();
  const green = type === 'frost' ? 0x3f756e : 0x456b35;
  const bright = type === 'mortar' ? 0xe3a44f : type === 'frost' ? 0x78cbd8 : 0xa8c95f;
  cylinder(group, green, 0.095, 0.15, 1.05, [0,0.72,0]);
  cylinder(group, 0x2d4e30, 0.19, 0.24, 0.07, [0,0.14,0]);
  for (let index = 0; index < 4; index++) {
    const angle = index * Math.PI / 2 + 0.4;
    const leaf = ball(group, index % 2 ? 0x6c8b3f : green, [Math.cos(angle)*0.36,0.24,Math.sin(angle)*0.36], [0.57,0.11,0.25]);
    leaf.rotation.y = -angle;
    leaf.rotation.z = Math.cos(angle)*0.23;
    const vein = mesh(new THREE.BoxGeometry(0.035,0.012,0.74), 0x9eb768, group, [Math.cos(angle)*0.51,0.29,Math.sin(angle)*0.51]);
    vein.rotation.y = -angle;
    vein.rotation.z = Math.cos(angle)*0.23;
  }
  group.add(head);
  head.position.y = 1.38;
  const skin=new THREE.MeshStandardMaterial({color:bright,emissive:bright,emissiveIntensity:0.045,roughness:0.42,metalness:0.05});
  ball(head, skin, [0,0,0], type === 'mortar' ? [0.63,0.55,0.64] : [0.59,0.49,0.57]);
  const cheekMaterial=new THREE.MeshStandardMaterial({color:bright,roughness:0.32,metalness:0.04});
  ball(head, cheekMaterial, [-0.32,-0.12,0.33], [0.17,0.12,0.12]);
  ball(head, cheekMaterial, [0.32,-0.12,0.33], [0.17,0.12,0.12]);
  const muzzle = cylinder(head, bright, 0.28, 0.34, 0.55, [0,0.02,0.56]);
  muzzle.rotation.x = Math.PI / 2;
  const mouth = cylinder(head, 0x294c37, 0.21, 0.21, 0.018, [0,0.02,0.845]);
  mouth.rotation.x = Math.PI / 2;
  const lip = mesh(new THREE.TorusGeometry(0.235,0.055,10,30), bright, head, [0,0.02,0.85]);
  const coreGlow=new THREE.Mesh(new THREE.SphereGeometry(0.075,12,8),new THREE.MeshBasicMaterial({color:type==='frost'?0x9ceaf3:0xffe6a3}));
  coreGlow.position.set(0,0.02,0.835);
  coreGlow.scale.z=0.25;
  head.add(coreGlow);
  if (type === 'mortar') {
    muzzle.rotation.x = 1.02;
    mouth.position.set(0,0.15,0.79);
    mouth.rotation.x = 1.02;
    lip.position.copy(mouth.position);
    lip.rotation.x = -0.55;
    for (let index=0; index<7; index++) {
      const angle = index / 7 * Math.PI * 2;
      const petal = ball(head, index%2 ? 0xc96e37 : 0xe8b660, [Math.cos(angle)*0.53,Math.sin(angle)*0.43,-0.17],[0.3,0.34,0.16]);
      petal.rotation.z = angle;
    }
    const emberMaterial=new THREE.MeshStandardMaterial({color:0x5a2b1b,emissive:0xff8e39,emissiveIntensity:1.4,roughness:0.5});
    for(let index=0;index<5;index++) {
      const angle=index/5*Math.PI*2;
      mesh(new THREE.SphereGeometry(0.035,8,6),emberMaterial,head,[Math.cos(angle)*0.4,Math.sin(angle)*0.32,0.37]);
    }
  }
  for (const side of [-1,1]) {
    ball(head, 0x13251f, [side*0.43,0.16,0.31], [0.075,0.11,0.065]);
    ball(head, 0xffffff, [side*0.425,0.196,0.36], [0.023,0.032,0.018]);
    ball(head, type==='frost' ? 0x65bccc : 0xdba969, [side*0.48,-0.015,0.31],[0.09,0.045,0.035]);
  }
  const sprout = ball(head, green, [0,0.56,-0.08], [0.14,0.26,0.09]);
  sprout.rotation.z = -0.4;
  const sproutVein=mesh(new THREE.BoxGeometry(0.025,0.2,0.015),0x9eb768,head,[-0.02,0.62,-0.14]);
  sproutVein.rotation.z=-0.4;
  if (type === 'frost') {
    const crystalMaterial=new THREE.MeshStandardMaterial({color:0xbdeef0,emissive:0x54cfde,emissiveIntensity:1.1,roughness:0.2,metalness:0.15});
    const crystal = mesh(new THREE.OctahedronGeometry(0.24), crystalMaterial, head, [0,0.65,0]);
    crystal.scale.y = 1.6;
    for(const side of [-1,1]) {
      const shard=mesh(new THREE.OctahedronGeometry(0.11),crystalMaterial,head,[side*0.44,0.48,-0.18]);
      shard.scale.y=1.7;shard.rotation.z=side*0.3;
    }
    for(let index=0;index<6;index++) {
      const angle=index/6*Math.PI*2;
      const frost=mesh(new THREE.TetrahedronGeometry(0.075),crystalMaterial,head,[Math.cos(angle)*0.55,Math.sin(angle)*0.32,0.05]);
      frost.rotation.set(angle,angle*2,0);
    }
  }
  group.userData.head = head;
  group.userData.core=coreGlow;
  group.userData.phase = Math.random()*Math.PI*2;
  if (miniature) group.scale.setScalar(0.8);
  return group;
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

export function tree(height = 3) {
  const group = new THREE.Group();
  const bark=new THREE.MeshStandardMaterial({color:0x594536,roughness:0.96});
  const foliageA=new THREE.MeshStandardMaterial({color:0x26402f,roughness:0.9});
  const foliageB=new THREE.MeshStandardMaterial({color:0x35523a,roughness:0.86});
  const foliageC=new THREE.MeshStandardMaterial({color:0x4b6842,roughness:0.82});
  cylinder(group,bark,0.12,0.22,height*0.62,[0,height*0.31,0],8);
  const branch=cylinder(group,bark,0.05,0.09,height*0.32,[0.14,height*0.55,0],6);
  branch.rotation.z=-0.7;
  ball(group,foliageA,[-0.28,height*0.71,0.05],[height*0.35,height*0.31,height*0.33]);
  ball(group,foliageB,[0.27,height*0.9,-0.08],[height*0.29,height*0.34,height*0.28]);
  ball(group,foliageC,[-0.18,height*1.05,0],[height*0.23,height*0.24,height*0.22]);
  ball(group,foliageA,[0.1,height*0.68,0.22],[height*0.2,height*0.16,height*0.17]);
  return group;
}

export function lighthouse() {
  const group = new THREE.Group();
  cylinder(group,0x403e38,0.65,1,0.28,[0,0.14,0]);
  cylinder(group,0xb7aa8e,0.42,0.64,2.6,[0,1.55,0]);
  cylinder(group,0x5d5e4d,0.48,0.52,0.36,[0,2,0]);
  cylinder(group,0x2d3d37,0.7,0.7,0.16,[0,2.94,0]);
  cylinder(group,new THREE.MeshStandardMaterial({color:0xffdf8d,emissive:0xffaa45,emissiveIntensity:1.7}),0.4,0.4,0.6,[0,3.31,0]);
  for(let index=0;index<8;index++) {
    const angle=index/8*Math.PI*2;
    const rock=mesh(new THREE.DodecahedronGeometry(0.16),0x4e5046,group,[Math.cos(angle)*0.55,0.22,Math.sin(angle)*0.55],[1,0.6,1]);
    rock.rotation.y=angle;
  }
  for(let index=0;index<6;index++) {
    const angle=index/6*Math.PI*2;
    cylinder(group,0x2d3d37,0.035,0.035,0.65,[Math.cos(angle)*0.43,3.3,Math.sin(angle)*0.43],6);
  }
  mesh(new THREE.ConeGeometry(0.78,0.55,12),0x263b34,group,[0,3.85,0]);
  ball(group,0xf6c269,[0,4.16,0],[0.1,0.15,0.1]);
  mesh(new THREE.BoxGeometry(0.3,0.58,0.06),0x343c35,group,[0,0.6,0.6]);
  return group;
}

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

export function brazier() {
  const group=new THREE.Group();
  const stone=new THREE.MeshStandardMaterial({color:0x4a4941,roughness:0.92});
  cylinder(group,stone,0.55,0.75,0.25,[0,0.13,0],8);
  cylinder(group,stone,0.2,0.37,0.7,[0,0.56,0],8);
  const bowl=mesh(new THREE.TorusGeometry(0.52,0.16,10,24),stone,group,[0,1,0]);
  bowl.rotation.x=-Math.PI/2;
  const flame=new THREE.Group();
  const outer=new THREE.Mesh(new THREE.ConeGeometry(0.36,1.1,9),new THREE.MeshBasicMaterial({color:0xff7a2e,transparent:true,opacity:0.6,blending:THREE.AdditiveBlending,depthWrite:false}));
  outer.position.y=1.42;
  const inner=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.68,8),new THREE.MeshBasicMaterial({color:0xffedaf,transparent:true,opacity:0.9,blending:THREE.AdditiveBlending,depthWrite:false}));
  inner.position.y=1.3;
  flame.add(outer,inner);
  group.add(flame);
  group.userData.flame=flame;
  group.userData.outer=outer;
  group.userData.inner=inner;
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

export function mushroom(scale=1) {
  const group=new THREE.Group();
  const stem=new THREE.MeshStandardMaterial({color:0xdad0b0,roughness:0.8});
  const cap=new THREE.MeshStandardMaterial({color:0xd88a3e,emissive:0x8f3e15,emissiveIntensity:0.65,roughness:0.55});
  cylinder(group,stem,0.035,0.06,0.28,[0,0.14,0],7);
  ball(group,cap,[0,0.3,0],[0.18,0.08,0.18]);
  group.scale.setScalar(scale);
  return group;
}
