import * as THREE from 'three';
import { piece, compileSculpture, reliefTexture } from './sculpture.js';

const grain=reliefTexture();
const stone=new THREE.MeshStandardMaterial({color:0xa7a18d,roughness:.88,bumpMap:grain,bumpScale:.025});
const trim=new THREE.MeshStandardMaterial({color:0xbab49b,roughness:.8,bumpMap:grain,bumpScale:.012});
const foundation=new THREE.MeshStandardMaterial({color:0x5d655c,roughness:.95,bumpMap:grain,bumpScale:.05});
const roof=new THREE.MeshStandardMaterial({color:0x2f5358,roughness:.56,metalness:.18,bumpMap:grain,bumpScale:.018});
const iron=new THREE.MeshStandardMaterial({color:0x272f2c,roughness:.54,metalness:.65});
const basisMaterial=new THREE.MeshStandardMaterial({color:0x342a23,roughness:.62,metalness:.5,bumpMap:grain,bumpScale:.02});
const warmMetal=new THREE.MeshStandardMaterial({color:0x73553b,roughness:.42,metalness:.7,bumpMap:grain,bumpScale:.012});
const wood=new THREE.MeshStandardMaterial({color:0x47372a,roughness:.93,bumpMap:grain,bumpScale:.035});
const windowGlow=new THREE.MeshStandardMaterial({color:0xffd191,emissive:0xffa54c,emissiveIntensity:1.8,roughness:.5});
let castleTemplate;

stone.onBeforeCompile=shader=>{
  const declarations='varying vec3 masonryPosition;varying vec3 masonryNormal;\n';
  shader.vertexShader=declarations+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmasonryPosition=position;masonryNormal=normal;');
  shader.fragmentShader=declarations+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 axis=abs(normalize(masonryNormal));
    vec2 masonryUv=axis.y>.7?masonryPosition.xz:(axis.x>axis.z?masonryPosition.zy:masonryPosition.xy);
    vec2 grid=masonryUv/vec2(.38,.19);
    float row=floor(grid.y);
    grid.x+=mod(row,2.0)*.5;
    vec2 cell=fract(grid);
    vec2 edge=min(cell,1.0-cell);
    vec2 feather=max(fwidth(grid)*.7,vec2(.015));
    float joint=smoothstep(.025,.025+feather.x,edge.x)*smoothstep(.045,.045+feather.y,edge.y);
    float variation=fract(sin(dot(floor(grid),vec2(127.1,311.7)))*43758.5453);
    diffuseColor.rgb*=mix(.49,.87+variation*.23,joint);
  `);
};
stone.customProgramCacheKey=()=> 'castle-masonry-v1';

function box(parent,surface,size,position,rotation=[0,0,0]) {
  return piece(parent,new THREE.BoxGeometry(...size),surface,position,[1,1,1],rotation);
}

function round(parent,surface,top,bottom,height,position,segments=32) {
  return piece(parent,new THREE.CylinderGeometry(top,bottom,height,segments),surface,position);
}

function archedShape(width,spring) {
  const shape=new THREE.Shape();
  const radius=width/2;
  shape.moveTo(-radius,0);
  shape.lineTo(radius,0);
  shape.lineTo(radius,spring);
  shape.absarc(0,spring,radius,0,Math.PI,false);
  shape.lineTo(-radius,0);
  return shape;
}

function archStones(parent,width,spring,position,rotation=0,surface=trim) {
  for(let index=0;index<11;index++) {
    const start=index/11*Math.PI+.015,end=(index+1)/11*Math.PI-.015;
    const shape=new THREE.Shape();
    const inner=width/2,outer=inner+.13;
    shape.absarc(0,0,outer,start,end,false);
    shape.absarc(0,0,inner,end,start,true);
    shape.closePath();
    const group=new THREE.Group();
    group.position.set(...position);
    group.rotation.y=rotation;
    parent.add(group);
    piece(group,new THREE.ExtrudeGeometry(shape,{depth:.09,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,steps:1,curveSegments:3}),surface,[0,spring,0]);
  }
}

function windowBay(parent,x,y,z,rotation=0) {
  const group=new THREE.Group();
  group.position.set(x,y,z);
  group.rotation.y=rotation;
  parent.add(group);
  piece(group,new THREE.ShapeGeometry(archedShape(.27,.43),16),iron,[0,0,0]);
  piece(group,new THREE.ShapeGeometry(archedShape(.19,.4),12),windowGlow,[0,.035,.006]);
  archStones(group,.27,.43,[0,0,.014]);
  box(group,trim,[.08,.44,.1],[-.18,.21,.045]);
  box(group,trim,[.08,.44,.1],[.18,.21,.045]);
  box(group,trim,[.49,.09,.2],[0,0,.03]);
  box(group,iron,[.025,.51,.025],[0,.29,.03]);
  box(group,iron,[.22,.025,.025],[0,.29,.03]);
}

function tower(parent,x,z,height) {
  round(parent,foundation,.69,.78,.32,[x,.16,z]);
  round(parent,stone,.57,.66,height,[x,.32+height/2,z]);
  for(const level of [.5,1.65,height+.24]) round(parent,trim,.65,.65,.12,[x,level,z]);
  round(parent,trim,.75,.63,.24,[x,height+.43,z]);
  round(parent,stone,.74,.74,.18,[x,height+.62,z]);
  for(let index=0;index<10;index++) {
    const angle=index/10*Math.PI*2;
    box(parent,trim,[.27,.33,.23],[x+Math.cos(angle)*.65,height+.83,z+Math.sin(angle)*.65],[0,-angle,0]);
  }
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]) {
    windowBay(parent,x+Math.sin(angle)*.602,height-1.0,z+Math.cos(angle)*.602,angle);
  }
}

function makeCastle() {
  const source=new THREE.Group();
  box(source,foundation,[4.35,.3,2.85],[0,.07,.05]);
  for(let index=0;index<3;index++) box(source,trim,[1.25+index*.17,.11,1.05-index*.19],[0,.06+index*.095,1.12+index*.06]);
  box(source,stone,[2.18,3.05,1.76],[0,1.69,-.48]);
  box(source,trim,[2.4,.15,1.96],[0,3.23,-.48]);
  piece(source,new THREE.CylinderGeometry(.14,1,1.28,4),roof,[0,3.95,-.48],[1.77,1,1.5],[0,Math.PI/4,0]);
  for(let level=0;level<8;level++) {
    const radius=1-.86*level/8;
    piece(source,new THREE.CylinderGeometry(radius,radius+.018,.022,4,1,true),roof,[0,3.31+level*.16,-.48],[1.77,1,1.5],[0,Math.PI/4,0]);
  }
  box(source,roof,[.44,.18,.4],[0,4.65,-.48]);
  round(source,trim,.045,.07,.63,[0,4.99,-.48],8);
  const flag=new THREE.Shape();
  flag.moveTo(0,0);flag.lineTo(.58,-.035);flag.lineTo(.42,-.17);flag.lineTo(.55,-.3);flag.lineTo(0,-.27);flag.closePath();
  const flagSurface=new THREE.MeshStandardMaterial({color:0xb98d4a,roughness:.8,side:THREE.DoubleSide});
  piece(source,new THREE.ShapeGeometry(flag),flagSurface,[0,5.27,-.48]);
  for(const side of [-1,1]) {
    box(source,stone,[.35,1.8,2.2],[side*1.72,1.1,0]);
    box(source,trim,[.48,.14,2.3],[side*1.72,2.04,0]);
    for(let index=0;index<6;index++) box(source,trim,[.48,.27,.23],[side*1.72,2.23,-.95+index*.38]);
    tower(source,side*1.57,.73,2.55);
    box(source,stone,[.25,3.15,.3],[side*1.12,1.64,-1.28]);
    box(source,trim,[.35,.12,.4],[side*1.12,3.18,-1.28]);
    windowBay(source,side*.58,2.13,.415);
    windowBay(source,side*1.102,1.12,-.53,side*Math.PI/2);
    windowBay(source,side*.58,1.12,-1.365,Math.PI);
  }
  const front=new THREE.Shape();
  front.moveTo(-1.45,0);front.lineTo(-.48,0);front.lineTo(-.48,1.04);
  front.absarc(0,1.04,.48,Math.PI,0,true);
  front.lineTo(.48,0);front.lineTo(1.45,0);front.lineTo(1.45,1.95);front.lineTo(-1.45,1.95);front.closePath();
  piece(source,new THREE.ExtrudeGeometry(front,{depth:.3,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:1}),stone,[0,.19,.97]);
  archStones(source,.98,1.04,[0,.19,1.3]);
  for(const side of [-1,1]) box(source,trim,[.14,1.04,.16],[side*.56,.71,1.33]);
  box(source,trim,[2.85,.16,.46],[0,2.15,1.12]);
  for(let index=0;index<7;index++) box(source,trim,[.23,.29,.44],[-1.2+index*.4,2.36,1.12]);
  piece(source,new THREE.ShapeGeometry(archedShape(.9,1.04)),wood,[0,.21,.92]);
  for(let index=0;index<7;index++) box(source,iron,[.022,1.13,.022],[-.36+index*.12,.78,1.005]);
  for(const height of [.47,1.05]) box(source,iron,[.88,.047,.04],[0,height,1.02]);
  round(source,iron,.055,.055,.08,[.13,.77,1.07],12).rotation.x=Math.PI/2;
  piece(source,new THREE.TorusGeometry(.065,.012,6,16),trim,[.13,.73,1.13]);
  windowBay(source,0,1.62,.42);
  return compileSculpture(source);
}

export function castle() {
  if(!castleTemplate) castleTemplate=makeCastle();
  const group=castleTemplate.clone();
  group.name='island-castle';
  const gate=new THREE.Object3D();
  gate.position.set(0,.2,1.45);
  group.add(gate);
  group.userData.gate=gate;
  return group;
}

const flameVertex=`
  uniform float fireTime;
  uniform float fireWind;
  varying vec2 flameUv;
  void main() {
    flameUv=uv;
    vec3 point=position;
    float height=uv.y;
    point.x+=height*height*(sin(fireTime*3.4+height*5.0)*.07+fireWind*.085);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.0);
  }
`;
const flameFragment=`
  uniform float fireTime;
  varying vec2 flameUv;
  float hash(vec2 point){return fract(sin(dot(point,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 point){
    vec2 cell=floor(point),fraction=fract(point);
    fraction=fraction*fraction*(3.0-2.0*fraction);
    return mix(mix(hash(cell),hash(cell+vec2(1.0,0.0)),fraction.x),mix(hash(cell+vec2(0.0,1.0)),hash(cell+vec2(1.0)),fraction.x),fraction.y);
  }
  void main(){
    float height=flameUv.y;
    vec2 flow=vec2(flameUv.x*5.0,height*4.0-fireTime*2.7);
    float turbulence=noise(flow)*.6+noise(flow*2.1)*.28+noise(flow*4.3)*.12;
    float centre=.5+sin(height*8.0-fireTime*4.0)*.04*height;
    float width=(1.0-height)*.37+.015;
    float silhouette=1.0-abs(flameUv.x-centre)/width;
    float density=silhouette-(turbulence-.35)*(.45+height*.7);
    float alpha=smoothstep(.02,.28,density)*smoothstep(0.0,.065,height)*(1.0-smoothstep(.78,1.0,height));
    if(alpha<.015) discard;
    float heat=clamp(density*.85+(1.0-height)*.42,0.0,1.0);
    vec3 color=mix(vec3(1.1,.08,.004),vec3(1.55,.43,.018),smoothstep(.12,.65,heat));
    color=mix(color,vec3(1.8,1.1,.33),smoothstep(.7,1.0,heat));
    gl_FragColor=vec4(color,alpha*.88);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

let brazierTemplate;
const emberGeometry=new THREE.SphereGeometry(1,6,4);
const emberSurface=new THREE.MeshBasicMaterial({color:0xffa543,transparent:true,opacity:.8});

function makeBrazier() {
  const source=new THREE.Group();
  round(source,foundation,.53,.68,.22,[0,.11,0],8);
  round(source,stone,.19,.32,.6,[0,.5,0],8);
  round(source,iron,.44,.24,.24,[0,.88,0]);
  const bowlProfile=[[.23,.73],[.43,.88],[.51,1.02],[.5,1.07],[.45,1.07],[.4,.92],[.2,.81]].map(point=>new THREE.Vector2(...point));
  piece(source,new THREE.LatheGeometry(bowlProfile,32),basisMaterial);
  piece(source,new THREE.TorusGeometry(.485,.035,8,32),warmMetal,[0,1.055,0],[1,1,1],[Math.PI/2,0,0]);
  for(let index=0;index<6;index++) {
    const angle=index/6*Math.PI*2;
    box(source,iron,[.06,.26,.06],[Math.cos(angle)*.42,1.1,Math.sin(angle)*.42],[0,-angle,.1]);
  }
  const char=new THREE.MeshStandardMaterial({color:0x231e19,emissive:0xa92e0d,emissiveIntensity:.42,roughness:1,bumpMap:grain,bumpScale:.035});
  for(let index=0;index<4;index++) {
    const log=round(source,char,.065,.085,.62,[(index%2-.5)*.15,.98+(index%2)*.07,(Math.floor(index/2)-.5)*.13],9);
    log.rotation.set(Math.PI/2,0,index*.85);
  }
  return compileSculpture(source);
}

export function brazier() {
  if(!brazierTemplate) brazierTemplate=makeBrazier();
  const group=brazierTemplate.clone();
  const fireMaterial=new THREE.ShaderMaterial({uniforms:{fireTime:{value:0},fireWind:{value:.45}},vertexShader:flameVertex,fragmentShader:flameFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  fireMaterial.forceSinglePass=true;
  const flame=new THREE.Group();
  for(let index=0;index<3;index++) {
    const sheet=piece(flame,new THREE.PlaneGeometry(.98,1.25,1,12),fireMaterial,[0,1.57,0],[1,1,1],[0,index/3*Math.PI,0]);
    sheet.castShadow=sheet.receiveShadow=false;
  }
  group.add(flame);
  const sparks=new THREE.Group();
  for(let index=0;index<9;index++) {
    const ember=piece(sparks,emberGeometry,emberSurface);
    ember.castShadow=ember.receiveShadow=false;
  }
  group.add(sparks);
  group.userData={flame,sparks,fireMaterial};
  return group;
}

export function updateBrazier(group,time,wind) {
  group.userData.fireMaterial.uniforms.fireTime.value=time;
  group.userData.fireMaterial.uniforms.fireWind.value=wind;
  group.userData.sparks.children.forEach((ember,index)=>{
    const age=(time*(.31+index*.013)+index*.137)%1;
    const angle=index*2.399+time*.6;
    ember.position.set(Math.cos(angle)*(.1+age*.25)+age*age*wind*.18,1.02+age*1.65,Math.sin(angle)*(.1+age*.16));
    const size=.017*Math.sin(age*Math.PI);
    ember.scale.set(size,size*(1.6+age),size);
  });
}
