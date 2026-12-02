import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import * as models from '../src/models.js';
import { Game } from '../src/game.js';

const {plant,mushroom,brazier}=models;

test('insects have articulated feet and wing membranes within a shared mesh budget',()=>{
  for(const kind of ['beetle','runner','armored','flyer']) {
    const first=models.bug(false,0,kind);
    const second=models.bug(false,0,kind);
    assert.equal(first.userData.legs.length,6);
    assert.ok(first.userData.legs.every(leg=>leg.isGroup),'legs need knee and claw geometry around a movable hip');
    assert.ok(triangles(first)<14000,'swarming insects must keep a bounded triangle budget');
    const meshes=[];
    first.traverseVisible(child=>{if(child.isMesh)meshes.push(child);});
    assert.ok(meshes.length<=22,'small surface details must be merged');
    assert.equal(meshes[0].geometry,second.getObjectByProperty('type','Mesh').geometry,'repeated insects share sculpted geometry');
    if(kind==='flyer') {
      assert.equal(first.userData.wings.length,2);
      assert.ok(first.getObjectByName('wing-membrane'));
      assert.ok(new THREE.Box3().setFromObject(first).getSize(new THREE.Vector3()).x>1.4,'spread wings must read from the overview');
    }
  }
  assert.ok(triangles(models.bug(true,0))>triangles(models.bug(false,0)),'boss needs its own horns and armour silhouette');
});

function triangles(model) {
  let count=0;
  model.traverseVisible(child=>{if(child.isMesh)count+=(child.geometry.index?.count??child.geometry.attributes.position.count)/3;});
  return count;
}

test('compact plants preserve scale through upgrades and emit from the animated muzzle',()=>{
  for(const type of ['pea','mortar','frost']) {
    const model=plant(type);
    const size=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    assert.ok(size.y<1.9,'plants should leave more room around the island');
    assert.ok(triangles(model)<20000,'plant details must stay within the close-view budget');
    assert.ok(model.userData.muzzle?.isObject3D,'projectiles need a real muzzle anchor');
    const game=Object.create(Game.prototype);
    game.state={energy:10000,towers:[{slot:0,type,level:1,cooldown:0}]};
    game.towerModels=new Map([[0,model]]);
    game.burst=()=>{};
    game.audio={play:()=>{}};
    game.onNotice=()=>{};
    game.onChange=()=>{};
    game.upgrade(0);
    assert.ok(model.scale.x<.9,'upgrading must retain the smaller base proportion');
    model.position.set(8,.16,-2);
    model.userData.head.rotation.y=.9;
    model.userData.head.scale.set(1.04,1.03,.92);
    game.root=new THREE.Group();
    game.root.add(model);
    game.projectileGeometry=new THREE.SphereGeometry(.1,8,6);
    game.projectileMaterials={[type]:new THREE.MeshBasicMaterial()};
    game.glowTexture=new THREE.Texture();
    game.projectiles=[];
    const expected=model.userData.muzzle.getWorldPosition(new THREE.Vector3());
    game.shoot(game.state.towers[0],model,{x:10,z:0,hp:100});
    assert.ok(game.projectiles[0].source.distanceTo(expected)<1e-6,'shot must start at the rotated, scaled muzzle');
  }
});

test('castle gate connects to the final path point without enclosing build slots',()=>{
  assert.equal(typeof models.castle,'function','castle model is required');
  const home=models.castle();
  assert.ok(home.userData.gate?.isObject3D);
  const bounds=new THREE.Box3().setFromObject(home);
  const size=bounds.getSize(new THREE.Vector3());
  assert.ok(size.x>4 && size.y>4.3,'castle should be larger than the former lighthouse');
  assert.ok(size.x<5.5 && size.z<4.5,'castle must fit the island headland');
  assert.ok(triangles(home)<30000,'architectural details must share a bounded geometry budget');
  home.position.set(-9.3,.2,5.6);
  home.rotation.y=Math.PI;
  const gate=home.userData.gate.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.hypot(gate.x+9.3,gate.z-4.15)<.15);
  assert.ok(new THREE.Box3().setFromObject(home).max.x<-6.8,'keep clear of the neighbouring build slot');
});

test('mushrooms share detailed geometry instead of allocating meshes for every gill',()=>{
  const first=mushroom(1,2);
  const second=mushroom(.7,2);
  assert.ok(triangles(first)<2500,'repeated mushrooms must not multiply high-detail sphere geometry');
  assert.ok(first.isLOD,'island mushrooms need distance-tiered geometry');
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(0,.4,1);
  camera.updateMatrixWorld(true);
  first.updateMatrixWorld(true);
  first.update(camera);
  const meshes=[];
  first.traverseVisible(child=>{if(child.isMesh)meshes.push(child);});
  assert.ok(meshes.length<=4,'clustered mushrooms need a small draw-call budget');
  assert.ok(meshes.some(child=>child.name==='gills'),'underside should have modelled gills');
  assert.ok(triangles(first)<2500,'a close mushroom must stay within its detail budget');
  camera.position.set(0,.4,40);
  camera.updateMatrixWorld(true);
  first.update(camera);
  assert.ok(triangles(first)<900,'distant mushrooms should submit a simplified cap and stem');
  const firstMesh=first.levels[0].object.getObjectByProperty('type','Mesh');
  const secondMesh=second.levels[0].object.getObjectByProperty('type','Mesh');
  assert.equal(firstMesh.geometry,secondMesh.geometry,'cache detail geometry across clones');
});

test('fire animation reuses resources and responds to wind without cone geometry',()=>{
  const fire=brazier();
  const geometries=[];
  fire.traverse(child=>{if(child.isMesh){geometries.push(child.geometry);assert.notEqual(child.geometry.type,'ConeGeometry');}});
  assert.equal(typeof models.updateBrazier,'function','fire needs a reusable animation driver');
  models.updateBrazier(fire,2,.45);
  const calm=fire.userData.fireMaterial.uniforms.fireWind.value;
  models.updateBrazier(fire,3,2.8);
  assert.ok(fire.userData.fireMaterial.uniforms.fireWind.value>calm);
  assert.equal(fire.userData.fireMaterial.uniforms.fireTime.value,3);
  const after=[];
  fire.traverse(child=>{if(child.isMesh)after.push(child.geometry);});
  assert.deepEqual(after,geometries);
});
