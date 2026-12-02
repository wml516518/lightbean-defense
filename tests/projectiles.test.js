import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../src/game.js';
import { plant } from '../src/models.js';
import { waveSpec } from '../src/rules.js';

function makeGame() {
  const scene=new THREE.Group();
  const game=Object.create(Game.prototype);
  game.world={scene,camera:new THREE.PerspectiveCamera()};
  game.world.path=new THREE.CatmullRomCurve3([[12,0,-5],[8,0,-5],[0,0,3],[-9,0,4]].map(point=>new THREE.Vector3(...point)));
  game.world.pathLength=game.world.path.getLength();
  game.audio={play:()=>{}};
  game.onNotice=()=>{};
  game.onChange=()=>{};
  game.root=new THREE.Group();
  scene.add(game.root);
  game.particleGeometry=new THREE.IcosahedronGeometry(1,0);
  game.particleMesh=new THREE.InstancedMesh(game.particleGeometry,new THREE.MeshBasicMaterial(),600);
  game.particleMesh.count=0;
  scene.add(game.particleMesh);
  game.dummy=new THREE.Object3D();
  game.projectileGeometry=new THREE.SphereGeometry(.1,8,6);
  game.projectileMaterials={pea:new THREE.MeshBasicMaterial(),mortar:new THREE.MeshBasicMaterial()};
  game.glowTexture=new THREE.Texture();
  game.state={status:'playing',paused:false,speed:1,energy:100,lives:1,kills:0,wave:1,towers:[]};
  game.enemies=[];game.projectiles=[];game.particles=[];game.rings=[];
  game.spec=waveSpec(1);
  game.towerModels=new Map();
  game.elapsed=0;game.spawned=0;game.uiTimer=0;game.energyTime=0;
  const model=plant('pea');
  model.position.set(8,.16,-2);
  game.root.add(model);
  game.towerModels.set(0,model);
  return game;
}

test('remaining shots resolve instead of hanging after the final enemy dies',()=>{
  const game=makeGame();
  const enemy={x:12,z:-5,hp:1,maxHp:1,progress:.4,model:new THREE.Group(),bar:{children:[]},boss:false,escaped:false};
  game.enemies.push(enemy);
  const tower={slot:0,type:'pea',level:1,cooldown:0};
  game.shoot(tower,game.towerModels.get(0),enemy);
  enemy.hp=0;
  game.update(.25);
  assert.equal(game.projectiles.length,1);
  game.update(.25);
  assert.equal(game.projectiles.length,0);
  assert.equal(game.root.children.some(child=>child.isMesh && !game.towerModels.has(child.userData?.slot)),false,'no frozen shell or trail should remain');
  assert.equal(game.rings.length,0,'finish effects must expire when battle time stops');
});

test('the last impact can finish a wave but never becomes a reward delay',()=>{
  const game=makeGame();
  game.spawned=game.spec.count;
  const enemy={x:12,z:-5,hp:1,maxHp:1,progress:.4,model:new THREE.Group(),bar:{children:[]},boss:false,escaped:false};
  game.enemies.push(enemy);
  const tower={slot:0,type:'pea',level:1,cooldown:0};
  game.shoot(tower,game.towerModels.get(0),enemy);
  enemy.hp=0;
  game.update(.2);
  assert.equal(game.projectiles.length,1);
  game.update(.2);
  assert.equal(game.projectiles.length,0);
  assert.equal(game.state.status,'ready');
  assert.equal(game.rings.length,0);
});

for(const status of ['won','lost']) for(const paused of [false,true]) test(`${status} shots settle on the result screen (paused=${paused})`,()=>{
  const game=makeGame();
  const target={x:12,z:-5,hp:100,boss:false};
  game.enemies.push(target);
  game.shoot({slot:0,type:'mortar',level:1},game.towerModels.get(0),target);
  const projectile=game.projectiles[0];
  game.updateProjectiles(.1);
  game.fireball(new THREE.Vector3());
  game.ring(new THREE.Vector3(),0xffaa00,2);
  game.state.status=status;
  game.state.paused=paused;
  const before={...game.state};
  for(let frame=0;frame<180;frame++) game.update(1/60);
  assert.equal(game.projectiles.length,0,'terminal shots must drain');
  assert.equal(projectile.object.parent,null);
  assert.equal(projectile.trail.parent,null);
  assert.equal(game.particles.length,0);
  assert.equal(game.particleMesh.count,0);
  assert.equal(game.rings.length,0);
  assert.equal(target.hp,100,'settling visuals must not damage frozen enemies');
  assert.deepEqual(game.state,before,'settlement cannot grant rewards or change the result');
});

test('battle pause still freezes shots and their effects',()=>{
  const game=makeGame();
  game.shoot({slot:0,type:'pea',level:1},game.towerModels.get(0),{x:12,z:-5,hp:100});
  game.state.paused=true;
  const position=game.projectiles[0].object.position.clone();
  const life=game.particles[0].life;
  game.update(1);
  assert.deepEqual(game.projectiles[0].object.position,position);
  assert.equal(game.particles[0].life,life);
});

test('harder waves keep a six-wave finale and introduce specialised attackers',()=>{
  assert.equal(waveSpec(6).boss,true);
  assert.equal(waveSpec(5).boss,false);
  assert.ok(waveSpec(6).count>25);
  assert.ok(waveSpec(6).health>120);
  assert.ok(waveSpec(6).variants.includes('flyer'));
  assert.ok(waveSpec(4).variants.includes('runner'));
});

test('flying enemies move above the road and homing shots track their height',()=>{
  const game=makeGame();
  game.spec=waveSpec(3);
  for(let index=0;index<game.spec.variants.length;index++) game.spawnEnemy();
  const flyer=game.enemies.find(enemy=>enemy.flying);
  assert.ok(flyer,'mixed waves must actually spawn an airborne enemy');
  game.elapsed=.25;
  game.updateEnemies(.25);
  assert.ok(flyer.model.position.y>1.8);
  assert.ok(flyer.progress>0);
  game.shoot({slot:0,type:'pea',level:1},game.towerModels.get(0),flyer);
  flyer.y+=.2;
  game.updateProjectiles(.01);
  assert.equal(game.projectiles[0].destination.y,flyer.y);
  assert.notEqual(flyer.model.userData.wings[0].rotation.z,0);
});

test('mortars leave aerial targets to direct-fire plants',()=>{
  const game=makeGame();
  game.spec=waveSpec(3);
  for(let index=0;index<game.spec.variants.length;index++) game.spawnEnemy();
  game.enemies=game.enemies.filter(enemy=>enemy.flying);
  game.enemies[0].x=8;
  game.enemies[0].z=-2;
  game.state.towers=[{slot:0,type:'mortar',level:1,cooldown:0}];
  game.updateTowers(.1);
  assert.equal(game.projectiles.length,0);
  game.state.towers[0].type='pea';
  game.updateTowers(.1);
  assert.equal(game.projectiles.length,1);
});

test('aerial aiming raises the muzzle even after turning sideways',()=>{
  const game=makeGame();
  const model=game.towerModels.get(0);
  game.state.towers=[{slot:0,type:'pea',level:1,cooldown:10}];
  game.enemies=[{x:12,y:3,z:-2,hp:100,progress:.2,flying:true}];
  game.updateTowers(.2);
  const muzzle=model.userData.muzzle.getWorldPosition(new THREE.Vector3());
  const head=model.userData.head.getWorldPosition(new THREE.Vector3());
  assert.ok(muzzle.y>head.y+.15,'a tower turned ninety degrees must still aim upward');
});

test('ground explosions cannot damage airborne enemies above the same point',()=>{
  const game=makeGame();
  const ground={x:12,z:-5,hp:100};
  const flyer={x:12,z:-5,y:2.5,hp:100,flying:true};
  game.enemies=[ground,flyer];
  game.shoot({slot:0,type:'mortar',level:1},game.towerModels.get(0),ground);
  game.updateProjectiles(2);
  assert.equal(ground.hp,70);
  assert.equal(flyer.hp,100);
});
