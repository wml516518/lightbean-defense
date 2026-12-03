import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createBirdFlock, createEcosystem, createMarineLife, createOcean, createShoreVisitors, updateEcosystem } from '../src/ecosystem.js';

function visibleTriangles(object) {
  let count=0;
  object.traverseVisible(child=>{if(child.isMesh) count+=(child.geometry.index?.count??child.geometry.attributes.position.count)/3;});
  return count;
}

function visibleMeshes(object) {
  const meshes=[];
  object.traverseVisible(child=>{if(child.isMesh)meshes.push(child);});
  return meshes.length;
}

test('ocean has lit waves, shoreline foam and bounded geometry',()=>{
  const detailed=createOcean(false);
  const lightweight=createOcean(true);
  assert.ok(detailed.geometry.parameters.widthSegments>=150);
  assert.ok(lightweight.geometry.parameters.widthSegments<=120);
  for(const uniform of ['time','tint','deep','sky','sunDirection','wind','foam']) assert.ok(detailed.material.uniforms[uniform]);
  for(const token of ['shore','fresnel','specular','foam','noise','glint']) assert.match(detailed.material.fragmentShader,new RegExp(token,'i'));
  assert.ok(detailed.foam.every(ring=>ring.isMesh && ring.geometry.type==='TubeGeometry'));
  assert.ok(visibleTriangles(detailed.foamGroup)<9000);
});

test('marine life has detailed dolphins, patrolling sharks and a rare whale',()=>{
  const marine=createMarineLife(false);
  assert.equal(marine.children.filter(child=>child.userData.species==='dolphin').length,3);
  assert.equal(marine.children.filter(child=>child.userData.species==='shark').length,2);
  const whale=marine.children.find(child=>child.userData.species==='whale');
  assert.ok(whale.isLOD);
  whale.updateMatrixWorld(true);
  assert.ok(new THREE.Box3().setFromObject(whale).getSize(new THREE.Vector3()).z>7);
  for(const animal of marine.children.filter(child=>child.userData.species)) {
    assert.ok(visibleTriangles(animal)<26000,'each sea animal must stay within its close-view budget');
    assert.ok(visibleMeshes(animal)<=18,'sea animals need merged surfaces');
    assert.ok((animal.userData.swimSpeed??0)>0);
  }
  assert.ok(marine.children.some(child=>child.userData.species==='shark' && child.getObjectByName('dorsal-fin')));
  assert.ok(marine.children.some(child=>child.userData.species==='dolphin' && child.getObjectByName('beak')));
  assert.ok(marine.children.some(child=>child.userData.species==='dolphin' && child.getObjectByName('tail-fluke')));
  assert.ok(marine.children.some(child=>child.userData.species==='shark' && child.getObjectByName('gills')));
  assert.ok(whale.getObjectByName('baleen-line'));
  assert.ok(whale.getObjectByName('whale-fluke'));
});

test('seabirds fly as a flock with articulated wings',()=>{
  const flock=createBirdFlock(false);
  const birds=flock.children.filter(child=>child.userData.bird);
  assert.ok(birds.length>=12 && birds.length<=18);
  assert.ok(birds.every(bird=>bird.userData.wings.length===2));
  assert.ok(visibleTriangles(flock)<8000,'the whole flock needs a tiny render budget');
  flock.userData.update(.12);
  assert.notEqual(birds[0].userData.wings[0].rotation.z,0);
});

test('surface wakes are soft animated shader decals instead of hard fins',()=>{
  const ecosystem=createEcosystem();
  assert.ok(ecosystem.wakes.length>=5);
  for(const wake of ecosystem.wakes) {
    assert.equal(wake.children.length,1);
    const decal=wake.getObjectByName('wake-decal');
    assert.ok(decal.isMesh && decal.geometry.type==='PlaneGeometry');
    assert.ok(decal.material.isShaderMaterial);
    assert.ok(decal.material.transparent && !decal.material.depthWrite);
    for(const token of ['wakeFoam','trailFade','foamNoise']) assert.match(decal.material.fragmentShader,new RegExp(token,'i'));
  }
});

test('shore visitors have playable poses, limbs and picnic details',()=>{
  const shore=createShoreVisitors(false);
  const people=shore.children.filter(child=>child.userData.person);
  assert.equal(people.length,4);
  assert.ok(people.every(person=>person.userData.limbs.length>=4));
  assert.ok(people.every(person=>person.getObjectByName('face')));
  assert.ok(people.some(person=>person.getObjectByName('hair-detail')));
  assert.ok(shore.getObjectByName('picnic-blanket'));
  assert.ok(shore.getObjectByName('beach-ball'));
  assert.ok(shore.getObjectByName('dog'));
  assert.ok(shore.getObjectByName('beach-cove'));
  assert.ok(shore.getObjectByName('kite'));
  assert.ok(visibleTriangles(shore)<24000,'island visitors must leave room for combat models');
  const visible=[];
  shore.traverseVisible(child=>{if(child.isMesh)visible.push(child);});
  assert.ok(visible.length<=56,'small props and people must be merged or shared');
});

test('ecosystem updates repeatable wildlife shows and visitor movement',()=>{
  const ecosystem=createEcosystem();
  const camera=new THREE.PerspectiveCamera();
  ecosystem.marine.children.filter(child=>child.userData.species).forEach(child=>child.update(camera));
  updateEcosystem(ecosystem,1/60,7.45,.8,camera);
  const dolphin=ecosystem.marine.children.find(child=>child.userData.species==='dolphin');
  assert.ok(dolphin.visible);
  assert.ok(dolphin.position.y>1.4,'a dolphin must leap above the sea');
  assert.ok(ecosystem.splashes.some(splash=>splash.mesh.visible));
  assert.ok(ecosystem.splashes.some(splash=>splash.mesh.getObjectByName('splash-droplets')));
  assert.ok(ecosystem.wakes.some(wake=>wake.visible));
  const shark=ecosystem.marine.children.find(child=>child.userData.species==='shark');
  assert.ok(shark.visible && shark.position.length()>15);
  assert.equal(ecosystem.marine.children.find(child=>child.userData.species==='whale').visible,false);
  updateEcosystem(ecosystem,1/60,18,.8,camera);
  assert.ok(ecosystem.marine.children.find(child=>child.userData.species==='whale').visible);
  assert.ok(ecosystem.spout.visible,'the passing whale must breach with a spray');
  const bird=ecosystem.flock.children.find(child=>child.userData.bird);
  assert.ok(bird.position.length()>12);
  const walker=ecosystem.shore.children.find(child=>child.userData.walk);
  const before=walker.position.clone();
  updateEcosystem(ecosystem,.5,20,.8,camera);
  assert.ok(walker.position.distanceTo(before)>.1);
  assert.notEqual(ecosystem.shore.userData.kite.rotation.z,0);
});
