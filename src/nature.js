import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const textures={
  barkColor:new URL('./assets/nature/bark-color.webp',import.meta.url).href,
  barkNormal:new URL('./assets/nature/bark-normal.webp',import.meta.url).href,
  barkRoughness:new URL('./assets/nature/bark-roughness.webp',import.meta.url).href,
  leaves:new URL('./assets/nature/oak-leaves.webp',import.meta.url).href,
  rockColor:new URL('./assets/nature/rock-color.webp',import.meta.url).href,
  rockNormal:new URL('./assets/nature/rock-normal.webp',import.meta.url).href,
  rockRoughness:new URL('./assets/nature/rock-roughness.webp',import.meta.url).href,
};
const uniforms={time:{value:0},wind:{value:0.45}};
const rockGeometries=new Map();
let surfaces;

function randomSource(seed) {
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}

function loadSurface(material,channel,url,color=false,repeat=[1,1]) {
  if(typeof document==='undefined') return;
  new THREE.TextureLoader().load(url,texture=>{
    texture.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
    texture.anisotropy=4;
    material[channel]=texture;
    material.needsUpdate=true;
  },undefined,()=>console.warn(`Surface texture unavailable: ${url}`));
}

function addWind(material,leaves=false) {
  material.customProgramCacheKey=()=>leaves?'island-leaf-wind-v1':'island-branch-wind-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.natureTime=uniforms.time;
    shader.uniforms.natureWind=uniforms.wind;
    shader.vertexShader=`uniform float natureTime;uniform float natureWind;${leaves?'attribute vec3 leafRoot;attribute float leafPhase;':''}\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float swayHeight=max(position.y-0.12,0.0);
      float sway=sin(natureTime*1.3+modelMatrix[3].x*.6+modelMatrix[3].z*.4)*natureWind;
      transformed.x+=sway*swayHeight*swayHeight*.007;
      transformed.z+=cos(natureTime*.94+modelMatrix[3].z)*natureWind*swayHeight*swayHeight*.003;
      ${leaves?`vec3 leafOffset=position-leafRoot;
      float flutter=sin(natureTime*3.4+leafPhase)*.065*natureWind;
      float leafHinge=sin(natureTime*1.7+leafPhase)*.09*natureWind;
      transformed.x+=leafOffset.y*leafHinge;
      transformed.z+=leafOffset.y*flutter;`:''}`);
  };
}

function projectStoneSurface(material) {
  material.customProgramCacheKey=()=> 'island-stone-triplanar-v1';
  material.onBeforeCompile=shader=>{
    const declarations='varying vec3 stonePosition;varying vec3 stoneNormal;';
    shader.vertexShader=`${declarations}\n${shader.vertexShader}`;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstonePosition=position;stoneNormal=normal;');
    shader.fragmentShader=`${declarations}\n${shader.fragmentShader}`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 stoneWeights=pow(abs(normalize(stoneNormal)),vec3(4.0));
      stoneWeights/=max(dot(stoneWeights,vec3(1.0)),0.001);
      vec2 stoneUvX=stonePosition.zy*.72;
      vec2 stoneUvY=stonePosition.xz*.72;
      vec2 stoneUvZ=stonePosition.xy*.72;
      #ifdef USE_MAP
        diffuseColor*=texture2D(map,stoneUvX)*stoneWeights.x+texture2D(map,stoneUvY)*stoneWeights.y+texture2D(map,stoneUvZ)*stoneWeights.z;
      #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=roughness;
      #ifdef USE_ROUGHNESSMAP
        roughnessFactor*=texture2D(roughnessMap,stoneUvX).g*stoneWeights.x+texture2D(roughnessMap,stoneUvY).g*stoneWeights.y+texture2D(roughnessMap,stoneUvZ).g*stoneWeights.z;
      #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 stoneNormalX=texture2D(normalMap,stoneUvX).xyz*2.0-1.0;
        vec3 stoneNormalY=texture2D(normalMap,stoneUvY).xyz*2.0-1.0;
        vec3 stoneNormalZ=texture2D(normalMap,stoneUvZ).xyz*2.0-1.0;
        stoneNormalX.xy*=normalScale;
        stoneNormalY.xy*=normalScale;
        stoneNormalZ.xy*=normalScale;
        vec3 stoneViewNormalX=getTangentFrame(-vViewPosition,normal,stoneUvX)*stoneNormalX;
        vec3 stoneViewNormalY=getTangentFrame(-vViewPosition,normal,stoneUvY)*stoneNormalY;
        vec3 stoneViewNormalZ=getTangentFrame(-vViewPosition,normal,stoneUvZ)*stoneNormalZ;
        normal=normalize(stoneViewNormalX*stoneWeights.x+stoneViewNormalY*stoneWeights.y+stoneViewNormalZ*stoneWeights.z);
      #endif`);
  };
}

function materials() {
  if(surfaces) return surfaces;
  const bark=new THREE.MeshStandardMaterial({color:0xb4a58a,roughness:0.93,normalScale:new THREE.Vector2(.8,.8)});
  const barkDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  const leaves=new THREE.MeshStandardMaterial({color:0xd2e5b4,roughness:0.78,side:THREE.DoubleSide,alphaTest:.42,vertexColors:true});
  leaves.forceSinglePass=true;
  const leafDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide,alphaTest:.42});
  const rock=new THREE.MeshStandardMaterial({color:0xb5b8ad,roughness:.95,vertexColors:true,normalScale:new THREE.Vector2(.65,.65)});
  loadSurface(bark,'map',textures.barkColor,true,[1,1]);
  loadSurface(bark,'normalMap',textures.barkNormal);
  loadSurface(bark,'roughnessMap',textures.barkRoughness);
  loadSurface(leaves,'map',textures.leaves,true);
  loadSurface(leafDepth,'map',textures.leaves,true);
  loadSurface(rock,'map',textures.rockColor,true);
  loadSurface(rock,'normalMap',textures.rockNormal);
  loadSurface(rock,'roughnessMap',textures.rockRoughness);
  addWind(bark);
  addWind(barkDepth);
  addWind(leaves,true);
  addWind(leafDepth,true);
  projectStoneSurface(rock);
  surfaces={bark,barkDepth,leaves,leafDepth,rock};
  return surfaces;
}

function treeSkeleton(height,seed) {
  const random=randomSource(seed);
  const branches=[];
  const foliage=[];
  const trunk=[];
  const phase=random()*Math.PI*2;
  for(let section=0;section<=10;section++) {
    const progress=section/10;
    trunk.push(new THREE.Vector3(Math.sin(progress*2.8+phase)*height*.05*progress,progress*height*.92,Math.cos(progress*2.2+phase)*height*.045*progress));
  }
  branches.push({points:trunk,radius:height*.065,tip:height*.009});
  for(let root=0;root<6;root++) {
    const angle=root/6*Math.PI*2+phase;
    const direction=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
    branches.push({points:[new THREE.Vector3(0,height*.09,0),direction.clone().multiplyScalar(height*.13).setY(height*.015),direction.clone().multiplyScalar(height*(.2+random()*.06)).setY(-.02)],radius:height*.042,tip:height*.003});
  }
  const grow=(origin,direction,length,radius,level)=>{
    const points=[origin.clone()];
    let heading=direction.clone().normalize();
    for(let section=1;section<=5;section++) {
      heading.add(new THREE.Vector3((random()-.5)*.15,.05,(random()-.5)*.15)).normalize();
      points.push(points[points.length-1].clone().addScaledVector(heading,length/5));
    }
    branches.push({points,radius,tip:radius*.14});
    if(level<3) {
      const children=level===1?4:2;
      for(let child=0;child<children;child++) {
        const progress=.38+child/(children-1)*.58;
        const parentPoint=new THREE.CatmullRomCurve3(points).getPoint(progress);
        const angle=phase+child*2.399+origin.y*8+random()*.7;
        const spread=new THREE.Vector3(Math.cos(angle),.25+random()*.45,Math.sin(angle));
        const childDirection=heading.clone().multiplyScalar(.55).add(spread.multiplyScalar(.7)).normalize();
        grow(parentPoint,childDirection,length*(.43+random()*.18),radius*.46,level+1);
      }
    }
    if(level>=2) {
      for(let leaf=0;leaf<(level===3?5:3);leaf++) {
        const progress=.28+leaf/(level===3?4:2)*.72;
        const root=new THREE.CatmullRomCurve3(points).getPoint(progress);
        const angle=random()*Math.PI*2;
        const facing=new THREE.Vector3(Math.cos(angle),.2+random()*.6,Math.sin(angle)).normalize();
        const orientation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),facing);
        orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),random()*Math.PI*2));
        foliage.push({root,orientation,size:height*(.16+random()*.11),shade:.72+random()*.28,phase:random()*Math.PI*2});
      }
    }
  };
  for(let limb=0;limb<10;limb++) {
    const progress=.37+limb/10*.43;
    const origin=new THREE.CatmullRomCurve3(trunk).getPoint(progress);
    const angle=limb*2.399+phase;
    grow(origin,new THREE.Vector3(Math.cos(angle)*.85,.55+random()*.35,Math.sin(angle)*.85),height*(.36+(1-progress)*.18),height*.032*(1-progress*.5),1);
  }
  return {branches,foliage};
}

function branchGeometry(branches,detail) {
  const geometries=branches.map(branch=>{
    const segments=detail===0?(branch.radius<.035?4:8):detail===1?4:3;
    const sections=detail===0?(branch.radius<.035?4:8):detail===1?3:2;
    const curve=new THREE.CatmullRomCurve3(branch.points);
    const geometry=new THREE.TubeGeometry(curve,sections,1,segments,false);
    const positions=geometry.attributes.position;
    const normals=geometry.attributes.normal;
    const uvs=geometry.attributes.uv;
    for(let section=0;section<=sections;section++) {
      const progress=section/sections;
      const center=curve.getPointAt(progress);
      const radius=THREE.MathUtils.lerp(branch.radius,branch.tip,progress);
      for(let side=0;side<=segments;side++) {
        const index=section*(segments+1)+side;
        positions.setXYZ(index,center.x+normals.getX(index)*radius,center.y+normals.getY(index)*radius,center.z+normals.getZ(index)*radius);
        uvs.setXY(index,side/segments,progress*curve.getLength()/Math.max(branch.radius*7,.15));
      }
    }
    geometry.computeVertexNormals();
    return geometry;
  });
  const merged=mergeGeometries(geometries);
  geometries.forEach(geometry=>geometry.dispose());
  merged.computeBoundingSphere();
  return merged;
}

function leafGeometry(foliage,detail) {
  const stride=detail===0?1:detail===1?2:4;
  const scale=detail===0?1:detail===1?1.23:1.65;
  const positions=[];
  const normals=[];
  const uvs=[];
  const colors=[];
  const roots=[];
  const phases=[];
  const indices=[];
  const columns=detail===0?2:1;
  const rows=detail===0?3:1;
  for(let leafIndex=0;leafIndex<foliage.length;leafIndex+=stride) {
    const leaf=foliage[leafIndex];
    const base=positions.length/3;
    for(let row=0;row<=rows;row++) for(let column=0;column<=columns;column++) {
      const across=column/columns;
      const along=row/rows;
      const local=new THREE.Vector3((across-.5)*leaf.size*scale,along*leaf.size*scale,Math.sin(across*Math.PI)*Math.sin(along*Math.PI)*leaf.size*.1);
      local.applyQuaternion(leaf.orientation).add(leaf.root);
      positions.push(local.x,local.y,local.z);
      const normal=new THREE.Vector3((across-.5)*.5,.25,1).normalize().applyQuaternion(leaf.orientation);
      normals.push(normal.x,normal.y,normal.z);
      uvs.push(across,along);
      colors.push(leaf.shade*.92,leaf.shade,leaf.shade*.84);
      roots.push(leaf.root.x,leaf.root.y,leaf.root.z);
      phases.push(leaf.phase);
    }
    for(let row=0;row<rows;row++) for(let column=0;column<columns;column++) {
      const first=base+row*(columns+1)+column;
      indices.push(first,first+1,first+columns+2,first,first+columns+2,first+columns+1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('leafRoot',new THREE.Float32BufferAttribute(roots,3));
  geometry.setAttribute('leafPhase',new THREE.Float32BufferAttribute(phases,1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.4;
  return geometry;
}

export function detailedTree(height=3,seed=1) {
  const model=new THREE.LOD();
  model.name='island-oak';
  const shape=treeSkeleton(height,seed);
  const surface=materials();
  for(let detail=0;detail<3;detail++) {
    const group=new THREE.Group();
    const branches=new THREE.Mesh(branchGeometry(shape.branches,detail),surface.bark);
    const leaves=new THREE.Mesh(leafGeometry(shape.foliage,detail),surface.leaves);
    branches.castShadow=branches.receiveShadow=true;
    branches.customDepthMaterial=surface.barkDepth;
    leaves.castShadow=leaves.receiveShadow=true;
    leaves.customDepthMaterial=surface.leafDepth;
    group.add(branches,leaves);
    model.addLevel(group,[0,19,43][detail],.12);
  }
  return model;
}

export function rockGeometry(seed=1,detail=4) {
  const key=`${seed}:${detail}`;
  if(rockGeometries.has(key)) return rockGeometries.get(key);
  const geometry=new THREE.IcosahedronGeometry(1,detail);
  const positions=geometry.attributes.position;
  const random=randomSource(seed);
  const phase=random()*10;
  const point=new THREE.Vector3();
  for(let index=0;index<positions.count;index++) {
    point.fromBufferAttribute(positions,index);
    const broad=Math.sin(point.x*3.7+phase)*Math.cos(point.z*3.1-phase)*.14+Math.sin(point.y*5.2+point.x*2.1+phase)*.07;
    const ridge=Math.sin(point.x*9+point.z*6+phase)*Math.sin(point.y*7-phase)*.025;
    point.multiplyScalar(1+broad+ridge);
    point.x+=point.y*.12;
    point.y=Math.max(-.64,point.y*.8);
    positions.setXYZ(index,point.x,point.y,point.z);
  }
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const welded=mergeVertices(geometry);
  welded.computeVertexNormals();
  const weldedPositions=welded.attributes.position;
  const weldedNormals=welded.attributes.normal;
  const colors=[];
  const uvs=[];
  for(let index=0;index<weldedPositions.count;index++) {
    point.fromBufferAttribute(weldedPositions,index);
    const upward=Math.max(0,weldedNormals.getY(index));
    const patch=.5+.5*Math.sin(point.x*8+phase)*Math.cos(point.z*7+phase);
    const moss=THREE.MathUtils.smoothstep(upward*patch,.18,.65)*.65;
    const stone=new THREE.Color(0xffffff).lerp(new THREE.Color(0x697646),moss);
    colors.push(stone.r,stone.g,stone.b);
    uvs.push(Math.atan2(point.z,point.x)/(Math.PI*2)+.5,Math.acos(THREE.MathUtils.clamp(point.y/point.length(),-1,1))/Math.PI);
  }
  welded.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  welded.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  welded.computeBoundingSphere();
  geometry.dispose();
  rockGeometries.set(key,welded);
  return welded;
}

export function detailedRock(radius=.7,seed=1) {
  const model=new THREE.LOD();
  model.name='shore-rock';
  const surface=materials().rock;
  for(const [detail,distance] of [[5,0],[2,18],[1,40]]) {
    const rock=new THREE.Mesh(rockGeometry(seed%9+1,detail),surface);
    rock.scale.setScalar(radius);
    rock.castShadow=rock.receiveShadow=true;
    model.addLevel(rock,distance,.15);
  }
  return model;
}

export function updateNature(time,wind,wetness) {
  uniforms.time.value=time;
  uniforms.wind.value=wind;
  if(!surfaces) return;
  const wet=THREE.MathUtils.clamp(wetness,0,1);
  surfaces.rock.roughness=THREE.MathUtils.lerp(.96,.48,wet);
  surfaces.rock.color.set(0xb5b8ad).multiplyScalar(1-wet*.24);
  surfaces.bark.roughness=THREE.MathUtils.lerp(.93,.65,wet);
  surfaces.bark.color.set(0xb4a58a).multiplyScalar(1-wet*.15);
}
