import * as THREE from 'three';
import { piece, compileSculpture, reliefTexture } from './sculpture.js';

const sphere=new THREE.SphereGeometry(1,20,12);
const joint=new THREE.SphereGeometry(1,10,6);
const facet=new THREE.IcosahedronGeometry(1,0);
const relief=reliefTexture(64);
const specimens=new Map();

function tendon(parent,points,radius,surface) {
  return piece(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point))),8,radius,5,false),surface);
}

function segment(parent,start,end,base,tip,surface) {
  const from=new THREE.Vector3(...start),to=new THREE.Vector3(...end);
  const object=piece(parent,new THREE.CylinderGeometry(tip,base,from.distanceTo(to),7),surface,from.clone().add(to).multiplyScalar(.5).toArray());
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.sub(from).normalize());
}

function wingGeometry() {
  const positions=[0,0,0],indices=[];
  for(let index=0;index<=20;index++) {
    const angle=index/20*Math.PI*2;
    positions.push(.5+Math.cos(angle)*.53,Math.sin(angle)*.04,.06+Math.sin(angle)*.27);
    if(index>0) indices.push(0,index,index+1);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function specimen(boss,variant,kind) {
  const key=`${boss}:${variant%3}:${kind}`;
  if(specimens.has(key)) return specimens.get(key);
  const flying=kind==='flyer',armored=kind==='armored',runner=kind==='runner';
  const shellColor=boss?0x85413f:armored?0x526b76:flying?0x296c68:runner?0x9e653c:[0x52677b,0x74526a,0x59765b][variant%3];
  const shell=new THREE.MeshPhysicalMaterial({color:shellColor,roughness:.32,metalness:.28,clearcoat:.8,clearcoatRoughness:.24,bumpMap:relief,bumpScale:.008});
  const under=new THREE.MeshStandardMaterial({color:0x202b33,roughness:.59,metalness:.16});
  const trim=new THREE.MeshStandardMaterial({color:boss?0xc5a276:0x9f9476,roughness:.44,metalness:.38});
  const eye=new THREE.MeshPhysicalMaterial({color:flying?0x7bbcaf:0xbc8c4d,emissive:flying?0x245e53:0x824719,emissiveIntensity:.3,roughness:.26,clearcoat:1});
  const gleam=new THREE.MeshBasicMaterial({color:0xf9edd3});
  const body=new THREE.Group();
  piece(body,sphere,under,[0,.37,-.06],[.32,.25,.56]);
  for(let index=0;index<5;index++) {
    const stripe=piece(body,new THREE.TorusGeometry(.25,.017,4,16),trim,[0,.34,-.38+index*.15],[1,.69,1]);
    stripe.rotation.y=Math.PI/2;
  }
  for(const side of [-1,1]) {
    piece(body,sphere,shell,[side*.17,.53,-.16],[.205,.28,.46],[0,0,side*-.07]);
    tendon(body,[[side*.035,.67,.25],[side*.04,.8,-.12],[side*.027,.65,-.56]],.012,trim);
    for(let ridge=0;ridge<3;ridge++) {
      const offset=side*(.095+ridge*.08);
      tendon(body,[[offset,.67,.17],[offset*1.12,.79-Math.abs(offset)*.18,-.12],[offset*.8,.61,-.5]],.007,under);
    }
    for(let index=0;index<4;index++) piece(body,joint,trim,[side*(.27+(index%2)*.025),.61,-.4+index*.15],[.018,.016,.024]);
    piece(body,sphere,shell,[side*.115,.46,.35],[.19,.22,.25],[0,side*.15,0]);
    piece(body,sphere,under,[side*.16,.5,.53],[.105,.125,.08]);
    for(let row=0;row<4;row++) for(let column=0;column<(row===0 || row===3?3:4);column++) {
      const cells=row===0 || row===3?3:4;
      const offset=(column-(cells-1)/2)*.031;
      const depth=.642-Math.abs(offset)*.32-Math.abs(row-1.5)*.007;
      piece(body,facet,eye,[side*.16+offset,.455+row*.031,depth],[.021,.021,.013]);
    }
    piece(body,joint,gleam,[side*.155,.545,.648],[.016,.012,.005]);
    tendon(body,[[side*.14,.59,.43],[side*.27,.78,.57],[side*.32,.81,.76]],.016,under);
    for(let index=0;index<3;index++) piece(body,joint,trim,[side*(.3+index*.014),.8,.68+index*.04],[.025,.019,.024]);
    tendon(body,[[side*.13,.3,.51],[side*.19,.25,.7],[side*.06,.27,.76]],.036,trim);
  }
  if(armored || boss) for(let index=0;index<3;index++) {
    const depth=-.4+index*.22;
    piece(body,sphere,shell,[0,.81,depth],[.17,.07,.1]);
    segment(body,[0,.83,depth],[0,1.06,depth-.1],.065,.003,trim);
  }
  if(boss) for(const side of [-1,1]) {
    tendon(body,[[side*.22,.58,.48],[side*.33,.84,.63],[side*.26,1.13,.7]],.065,trim);
    segment(body,[side*.26,1.13,.7],[side*.16,1.24,.77],.065,.002,trim);
  }
  const legs=[];
  for(const side of [-1,1]) for(let index=0;index<3;index++) {
    const source=new THREE.Group();
    const reach=runner?.51:.43;
    const sweep=(index-1)*.22;
    piece(source,joint,trim,[0,0,0],[.09,.075,.09]);
    segment(source,[0,0,0],[side*.24,-.055,sweep],.056,.04,under);
    piece(source,joint,trim,[side*.24,-.055,sweep],[.059,.05,.057]);
    segment(source,[side*.24,-.055,sweep],[side*reach,-.31,sweep+.07],.04,.015,under);
    for(const claw of [-1,1]) segment(source,[side*reach,-.31,sweep+.07],[side*(reach+.045),-.33,sweep+.12+claw*.045],.016,.003,under);
    const leg=compileSculpture(source);
    leg.position.set(side*.27,.35,-.39+index*.3);
    leg.userData={side,index};
    legs.push(leg);
  }
  const wings=[];
  if(flying) {
    const membrane=new THREE.MeshPhysicalMaterial({color:0xb5dcd4,transparent:true,opacity:.62,roughness:.26,metalness:.18,clearcoat:.6,side:THREE.DoubleSide,depthWrite:false});
    membrane.name='wing-membrane';
    membrane.forceSinglePass=true;
    const vein=new THREE.MeshStandardMaterial({color:0x53877f,roughness:.5,side:THREE.DoubleSide});
    for(const side of [-1,1]) {
      const source=new THREE.Group();
      piece(source,wingGeometry(),membrane);
      for(let index=0;index<4;index++) tendon(source,[[0,.01,0],[.4,.04,(index-1.5)*.09],[.86,.02,(index-1.5)*.1]],.006,vein);
      const wing=compileSculpture(source);
      wing.position.set(side*.2,.61,-.12);
      wing.scale.x=side;
      wing.userData.side=side;
      wings.push(wing);
    }
  }
  const parts={body:compileSculpture(body),legs,wings};
  specimens.set(key,parts);
  return parts;
}

export function bug(boss=false,variant=0,kind='beetle') {
  const parts=specimen(boss,variant,kind);
  const group=new THREE.Group();
  group.add(parts.body.clone());
  const legs=parts.legs.map(leg=>leg.clone());
  const wings=parts.wings.map(wing=>wing.clone());
  group.add(...legs,...wings);
  const baseScale=boss?1.9:kind==='runner'?.86:kind==='armored'?1.12:1;
  group.scale.setScalar(baseScale);
  group.userData={legs,wings,baseScale,kind};
  return group;
}
