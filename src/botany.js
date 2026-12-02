import * as THREE from 'three';
import { piece, compileSculpture, reliefTexture } from './sculpture.js';

const sphere=new THREE.SphereGeometry(1,20,14);
const spotGeometry=new THREE.SphereGeometry(1,8,4);
const relief=reliefTexture();
const plants=new Map();
const mushrooms=new Map();
const mushroomSurfaces=new Map();

function skin(color) {
  return new THREE.MeshPhysicalMaterial({color,roughness:.43,clearcoat:.18,clearcoatRoughness:.5,bumpMap:relief,bumpScale:.012});
}

function tube(parent,points,radius,surface) {
  return piece(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point))),radius<.01?5:12,radius,radius<.01?3:5,false),surface);
}

function leafGeometry(length,width,curl) {
  const positions=[],colors=[],indices=[];
  const rows=14,columns=8;
  for(let row=0;row<=rows;row++) {
    const progress=row/rows;
    const breadth=Math.pow(Math.sin(progress*Math.PI),.8)*width;
    for(let column=0;column<=columns;column++) {
      const cross=column/columns*2-1;
      const ridge=(1-Math.abs(cross))*.065*Math.sin(progress*Math.PI);
      positions.push(progress*length,Math.sin(progress*Math.PI)*.13+curl*progress*progress+ridge+Math.abs(cross)**2*.07,cross*breadth);
      const shade=.72+(1-Math.abs(cross))*.2+progress*.08;
      colors.push(shade*.92,shade,shade*.85);
      if(row<rows && column<columns) {
        const offset=row*(columns+1)+column;
        indices.push(offset,offset+1,offset+columns+1,offset+1,offset+columns+2,offset+columns+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function leaf(parent,surface,vein,position,angle,length=.82,width=.23,curl=.04) {
  const branch=new THREE.Group();
  branch.position.set(...position);
  branch.rotation.y=angle;
  parent.add(branch);
  piece(branch,leafGeometry(length,width,curl),surface);
  const height=(progress,cross=0)=>Math.sin(progress*Math.PI)*(.13+(1-Math.abs(cross))*.065)+curl*progress*progress+cross*cross*.07+.006;
  tube(branch,[[0,.012,0],[length*.3,height(.3),0],[length*.65,height(.65),0],[length*.97,height(.97),0]],.012,vein);
  for(let index=1;index<=4;index++) {
    const progress=index/6;
    for(const side of [-1,1]) {
      tube(branch,[[length*progress,height(progress),0],[length*(progress+.1),height(progress+.1,.48),side*width*Math.sin((progress+.1)*Math.PI)*.48],[length*(progress+.2),height(progress+.2,.86),side*width*Math.sin((progress+.2)*Math.PI)*.86]],.003,vein);
    }
  }
}

function plantParts(type) {
  if(plants.has(type)) return plants.get(type);
  const frost=type==='frost',mortar=type==='mortar';
  const green=skin(frost?0x426e65:0x426b2c);
  const leafSurface=new THREE.MeshStandardMaterial({color:frost?0x69a79b:0x739f3d,roughness:.6,vertexColors:true,side:THREE.DoubleSide});
  leafSurface.forceSinglePass=true;
  const vein=new THREE.MeshStandardMaterial({color:frost?0xa0ccc2:0xb1c276,roughness:.68});
  const bright=skin(mortar?0xdba449:frost?0x7cc8d3:0xa4c762);
  const dark=skin(frost?0x244e55:0x29452a);
  const eye=new THREE.MeshPhysicalMaterial({color:0x101c13,roughness:.2,clearcoat:1});
  const white=new THREE.MeshBasicMaterial({color:0xfff3cf});
  const body=new THREE.Group();
  tube(body,[[0,.08,0],[-.055,.4,-.04],[.05,.83,-.035],[0,1.36,0]],.105,green);
  for(let index=0;index<3;index++) {
    const ring=piece(body,new THREE.TorusGeometry(.106,.015,5,18),green,[0,.3+index*.3,-.02]);
    ring.rotation.x=Math.PI/2;
  }
  for(let index=0;index<5;index++) leaf(body,leafSurface,vein,[0,.11,0],index/5*Math.PI*2+.28,.78+(index%2)*.13,.22,.025+(index%2)*.08);
  leaf(body,leafSurface,vein,[.02,.73,-.015],-1.3,.48,.12,.18);
  const head=new THREE.Group();
  piece(head,sphere,bright,[0,0,0],mortar?[.55,.5,.56]:[.51,.45,.49]);
  for(const side of [-1,1]) {
    piece(head,sphere,bright,[side*.31,-.09,.29],[.15,.13,.17]);
    piece(head,sphere,eye,[side*.373,.145,.3],[.071,.107,.055],[0,side*.36,side*.1]);
    piece(head,sphere,white,[side*.369,.183,.344],[.019,.025,.008]);
    tube(head,[[side*.28,.295,.3],[side*.36,.31,.32],[side*.43,.28,.27]],.018,green);
    for(let freckle=0;freckle<3;freckle++) piece(head,sphere,green,[side*(.39+freckle*.024),-.035-(freckle%2)*.027,.31-freckle*.023],[.012,.009,.008]);
  }
  const barrel=new THREE.Group();
  barrel.rotation.x=mortar?-.32:0;
  head.add(barrel);
  const profile=[[.26,.26],[.21,.4],[.19,.58],[.225,.76],[.27,.86],[.27,.9],[.215,.91],[.175,.82],[.15,.65],[.14,.5]].map(([radius,height])=>new THREE.Vector2(radius,height));
  piece(barrel,new THREE.LatheGeometry(profile,40),bright,[0,.02,0],[1,1,1],[Math.PI/2,0,0]);
  piece(barrel,new THREE.CircleGeometry(.148,32),dark,[0,.02,.505]);
  const lip=piece(barrel,new THREE.TorusGeometry(.242,.026,8,40),green,[0,.02,.895]);
  lip.scale.y=.99;
  leaf(head,leafSurface,vein,[0,.4,-.12],Math.PI*.9,.41,.12,.22);
  if(mortar) {
    const petalSurface=skin(0xd27331);
    for(let index=0;index<8;index++) {
      const angle=index/8*Math.PI*2;
      piece(head,sphere,petalSurface,[Math.cos(angle)*.49,Math.sin(angle)*.43,-.22],[.22,.28,.13],[0,0,angle-Math.PI/2]);
      tube(head,[[Math.cos(angle)*.32,Math.sin(angle)*.25,-.09],[Math.cos(angle)*.5,Math.sin(angle)*.44,-.09],[Math.cos(angle)*.62,Math.sin(angle)*.57,-.14]],.009,bright);
    }
  }
  if(frost) {
    const crystal=new THREE.MeshPhysicalMaterial({color:0xa5e1e9,roughness:.19,metalness:.15,emissive:0x397d8a,emissiveIntensity:.4,clearcoat:1});
    for(const [offset,height,size] of [[0,.58,.2],[-.34,.4,.11],[.34,.4,.11]]) piece(head,new THREE.OctahedronGeometry(size),crystal,[offset,height,-.15],[1,1.8,1],[0,.2,-offset]);
  }
  const parts={body:compileSculpture(body),head:compileSculpture(head),muzzle:new THREE.Vector3(0,.02,.94).applyAxisAngle(new THREE.Vector3(1,0,0),mortar?-.32:0)};
  plants.set(type,parts);
  return parts;
}

export function plant(type='pea',miniature=false) {
  const parts=plantParts(type);
  const group=new THREE.Group();
  group.add(parts.body.clone());
  const head=parts.head.clone();
  head.rotation.order='YXZ';
  head.position.y=1.38;
  group.add(head);
  const muzzle=new THREE.Object3D();
  muzzle.position.copy(parts.muzzle);
  head.add(muzzle);
  const core=piece(head,new THREE.SphereGeometry(.055,12,8),new THREE.MeshBasicMaterial({color:type==='frost'?0xa3e7ec:0xffd690}),parts.muzzle.clone().multiplyScalar(.74).toArray(),[1,1,.3]);
  core.castShadow=core.receiveShadow=false;
  group.userData={head,muzzle,core,phase:Math.random()*Math.PI*2,baseScale:.72*(miniature?.8:1)};
  group.scale.setScalar(group.userData.baseScale);
  return group;
}

function getMushroomSurfaces(variant) {
  if(mushroomSurfaces.has(variant)) return mushroomSurfaces.get(variant);
  const capSurface=skin([0xb96c31,0xa44827,0xc18e4b][variant]);
  capSurface.roughness=.72;
  capSurface.clearcoat=.04;
  capSurface.bumpScale=.007;
  const stemSurface=new THREE.MeshStandardMaterial({color:0xd7c3a0,roughness:.86,bumpMap:relief,bumpScale:.018});
  const gillSurface=new THREE.MeshStandardMaterial({color:0x796b59,roughness:.95,side:THREE.DoubleSide});
  gillSurface.name='gills';
  const spotSurface=new THREE.MeshStandardMaterial({color:0xe8d6ac,roughness:.9});
  const surfaces={capSurface,stemSurface,gillSurface,spotSurface};
  mushroomSurfaces.set(variant,surfaces);
  return surfaces;
}

function mushroomParts(variant,detailed=true) {
  const key=variant%3;
  const cacheKey=`${key}:${detailed?'near':'far'}`;
  if(mushrooms.has(cacheKey)) return mushrooms.get(cacheKey);
  const source=new THREE.Group();
  const {capSurface,stemSurface,gillSurface,spotSurface}=getMushroomSurfaces(key);
  const topProfile=[[0,.59],[.055,.59],[.125,.575],[.2,.54],[.26,.48],[.29,.415],[.285,.395]];
  const profile=topProfile.map(([radius,height])=>new THREE.Vector2(radius,height));
  const cap=new THREE.LatheGeometry(profile,detailed?40:14);
  const attribute=cap.attributes.position;
  for(let index=0;index<attribute.count;index++) {
    const angle=Math.atan2(attribute.getZ(index),attribute.getX(index));
    const radius=Math.hypot(attribute.getX(index),attribute.getZ(index));
    attribute.setY(index,attribute.getY(index)+Math.sin(angle*5+key)*.009*radius/.29);
  }
  cap.computeVertexNormals();
  piece(source,cap,capSurface);
  if(detailed) {
    piece(source,new THREE.LatheGeometry([[.285,.395],[.26,.4],[.19,.425],[.09,.44],[.045,.445]].map(point=>new THREE.Vector2(...point)),40),stemSurface);
    tube(source,[[.025,0,-.01],[.01,.13,.01],[-.018,.3,0],[0,.46,0]],.05,stemSurface);
    piece(source,new THREE.LatheGeometry([[.047,.22],[.085,.245],[.076,.263],[.045,.275]].map(point=>new THREE.Vector2(...point)),24),stemSurface);
    for(let index=0;index<28;index++) {
      const angle=index/28*Math.PI*2;
      const ridge=new THREE.BufferGeometry();
      const radial=(radius,height)=>[Math.cos(angle)*radius,height,Math.sin(angle)*radius];
      ridge.setAttribute('position',new THREE.Float32BufferAttribute([...radial(.052,.437),...radial(.27,.392),...radial(.14,.389)],3));
      ridge.setIndex([0,1,2]);
      ridge.computeVertexNormals();
      piece(source,ridge,gillSurface);
    }
  } else {
    piece(source,new THREE.CylinderGeometry(.035,.052,.46,12),stemSurface,[0,.23,0]);
    piece(source,new THREE.CylinderGeometry(.08,.08,.025,12),stemSurface,[0,.258,0]);
  }
  const spotCount=detailed?17:7;
  for(let index=0;index<spotCount;index++) {
    const angle=index*2.399+key;
    const radius=.04+Math.sqrt(index/spotCount)*.217;
    const segment=topProfile.findIndex(point=>point[0]>=radius);
    const lower=topProfile[segment-1],upper=topProfile[segment];
    const fraction=(radius-lower[0])/(upper[0]-lower[0]);
    const height=THREE.MathUtils.lerp(lower[1],upper[1],fraction)+Math.sin(angle*5+key)*.009*radius/.29+.002;
    const slope=Math.atan2(upper[1]-lower[1],upper[0]-lower[0]);
    const geometry=detailed?spotGeometry:new THREE.SphereGeometry(1,6,3);
    piece(source,geometry,spotSurface,[Math.cos(angle)*radius,height,Math.sin(angle)*radius],[.014+(index%3)*.006,.004,.012+(index%2)*.009],[0,-angle,slope]);
  }
  const result=compileSculpture(source);
  mushrooms.set(cacheKey,result);
  return result;
}

export function mushroom(scale=1,variant=0) {
  const group=new THREE.LOD();
  group.addLevel(mushroomParts(variant,true).clone(),0);
  group.addLevel(mushroomParts(variant,false).clone(),7);
  group.scale.setScalar(scale);
  group.rotation.y=variant*2.399;
  return group;
}
