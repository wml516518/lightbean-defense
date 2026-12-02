import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function piece(parent,geometry,surface,position=[0,0,0],scale=[1,1,1],rotation=[0,0,0]) {
  const object=new THREE.Mesh(geometry,surface);
  object.position.set(...position);
  object.scale.set(...scale);
  object.rotation.set(...rotation);
  object.castShadow=object.receiveShadow=true;
  parent.add(object);
  return object;
}

export function compileSculpture(source) {
  const slots=new Map();
  source.updateMatrixWorld(true);
  source.traverse(object=>{
    if(!object.isMesh) return;
    const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
    if(!slots.has(object.material)) slots.set(object.material,[]);
    slots.get(object.material).push(geometry);
  });
  const result=new THREE.Group();
  for(const [surface,geometries] of slots) {
    const mixedIndices=geometries.some(geometry=>!geometry.index);
    const compatible=geometries.map(geometry=>mixedIndices && geometry.index?geometry.toNonIndexed():geometry);
    const merged=mergeGeometries(compatible);
    const object=piece(result,merged,surface);
    object.name=surface.name;
    for(const geometry of geometries) geometry.dispose();
    for(const geometry of compatible) if(!geometries.includes(geometry)) geometry.dispose();
  }
  return result;
}

export function reliefTexture(size=128) {
  const data=new Uint8Array(size*size);
  for(let row=0;row<size;row++) for(let column=0;column<size;column++) {
    const grain=Math.sin(column*127.1+row*311.7)*43758.5453;
    data[row*size+column]=128+Math.sin(column*.62+Math.sin(row*.09)*2)*22+(grain-Math.floor(grain))*42;
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.needsUpdate=true;
  return texture;
}
