import * as THREE from 'three';
import { createState, buildTower, upgradeTower, towerStats, waveSpec, damageEnemies, SLOTS, TOWERS } from './rules.js';
import { plant, bug } from './models.js';

export class Game {
  constructor(world,audio,onChange,onNotice) {
    this.world=world;
    this.audio=audio;
    this.onChange=onChange;
    this.onNotice=onNotice;
    this.root=new THREE.Group();
    world.scene.add(this.root);
    this.particleGeometry=new THREE.IcosahedronGeometry(1,0);
    this.particleMesh=new THREE.InstancedMesh(this.particleGeometry,new THREE.MeshBasicMaterial({color:0xffffff}),600);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled=false;
    this.particleMesh.count=0;
    world.scene.add(this.particleMesh);
    this.dummy=new THREE.Object3D();
    this.projectileGeometry=new THREE.SphereGeometry(0.14,12,8);
    this.projectileMaterials=Object.fromEntries(Object.entries(TOWERS).map(([type,config])=>[type,new THREE.MeshStandardMaterial({color:config.color,emissive:config.color,emissiveIntensity:2,roughness:0.25})]));
    const glowCanvas=document.createElement('canvas');
    glowCanvas.width=glowCanvas.height=64;
    const glowContext=glowCanvas.getContext('2d');
    const glowGradient=glowContext.createRadialGradient(32,32,1,32,32,31);
    glowGradient.addColorStop(0,'rgba(255,255,255,1)');
    glowGradient.addColorStop(0.16,'rgba(255,255,255,.85)');
    glowGradient.addColorStop(0.5,'rgba(255,255,255,.2)');
    glowGradient.addColorStop(1,'rgba(255,255,255,0)');
    glowContext.fillStyle=glowGradient;
    glowContext.fillRect(0,0,64,64);
    this.glowTexture=new THREE.CanvasTexture(glowCanvas);
    this.reset();
  }

  reset() {
    this.particles=[];
    if(this.particleMesh) this.particleMesh.count=0;
    for(const item of [...(this.projectiles??[])]) this.removeProjectile(item);
    for(const item of this.rings??[]) {this.world.scene.remove(item.mesh);item.mesh.geometry.dispose();item.mesh.material.dispose();}
    this.root.clear();
    this.state=createState();
    this.enemies=[];
    this.projectiles=[];
    this.particles=[];
    this.rings=[];
    this.towerModels=new Map();
    this.elapsed=0;
    this.energyTime=0;
    this.spawnTimer=0;
    this.spawned=0;
    this.uiTimer=0;
    for(const [slot,type] of [[0,'pea'],[5,'mortar'],[7,'frost']]) {
      const tower={slot,type,level:1,cooldown:0.2};
      this.state.towers.push(tower);
      this.addTowerModel(tower);
    }
    this.onChange?.(this);
  }

  addTowerModel(tower) {
    const model=plant(tower.type);
    const [x,z]=SLOTS[tower.slot];
    model.position.set(x,0.16,z);
    model.userData.slot=tower.slot;
    this.root.add(model);
    this.towerModels.set(tower.slot,model);
    return model;
  }

  build(slot,type) {
    const result=buildTower(this.state,slot,type);
    if(result.ok) {
      this.addTowerModel(result.tower);
      const [x,z]=SLOTS[slot];
      this.burst(new THREE.Vector3(x,0.5,z),TOWERS[type].color,24,1.5);
      this.audio.play('build');
      this.onNotice(`${TOWERS[type].name}已加入防线`);
    } else this.onNotice(result.message);
    this.onChange(this);
    return result;
  }

  upgrade(slot) {
    const result=upgradeTower(this.state,slot);
    if(result.ok) {
      const model=this.towerModels.get(slot);
      model.scale.setScalar(model.userData.baseScale*(1+(result.tower.level-1)*0.12));
      const [x,z]=SLOTS[slot];
      this.burst(new THREE.Vector3(x,1,z),0xffe9a0,30,2);
      this.audio.play('build');
      this.onNotice(`升级成功 · Lv.${result.tower.level}`);
    } else this.onNotice(result.message);
    this.onChange(this);
  }

  startWave() {
    if(this.state.status!=='ready') return;
    this.state.wave++;
    this.state.status='playing';
    this.state.paused=false;
    this.spawned=0;
    this.spawnTimer=0.5;
    this.spec=waveSpec(this.state.wave);
    this.audio.play('wave');
    this.onNotice(this.spec.briefing);
    this.onChange(this);
  }

  spawnEnemy() {
    const boss=this.spec.boss && this.spawned===this.spec.count-1;
    const kind=boss?'beetle':this.spec.variants[this.spawned%this.spec.variants.length];
    const flying=kind==='flyer';
    const model=bug(boss,this.spawned,kind);
    const health=this.spec.health*(boss?10:kind==='armored'?1.85:kind==='runner'?.78:flying?.88:1);
    const speed=this.spec.speed*(boss?.62:kind==='armored'?.8:kind==='runner'?1.5:flying?1.3:1);
    const altitude=flying?2.05:.15;
    const point=this.world.path.getPointAt(0);
    model.position.set(point.x,altitude,point.z);
    const enemy={model,hp:health,maxHp:health,progress:0,speed,boss,kind,flying,altitude,y:altitude+(boss?.95:.5),slow:0,phase:Math.random()*6,lane:(Math.random()-.5)*(flying?1.2:.5),x:point.x,z:point.z,flash:0};
    const healthBar=new THREE.Group();
    const back=new THREE.Mesh(new THREE.PlaneGeometry(0.85,0.075),new THREE.MeshBasicMaterial({color:0x344844,transparent:true,opacity:0.7,depthTest:false}));
    const front=new THREE.Mesh(new THREE.PlaneGeometry(0.8,0.045),new THREE.MeshBasicMaterial({color:0xc7df85,depthTest:false}));
    healthBar.add(back,front);
    front.position.z=0.005;
    healthBar.position.y=boss?1.4:1.05;
    model.add(healthBar);
    enemy.bar=healthBar;
    enemy.barFill=front;
    healthBar.visible=false;
    this.enemies.push(enemy);
    this.root.add(model);
    this.spawned++;
    this.burst(new THREE.Vector3(point.x,altitude+.3,point.z),flying?0x89d6c6:0xb6acc2,10,1);
  }

  shoot(tower,model,target) {
    const config=towerStats(tower);
    const head=model.userData.head;
    const source=model.userData.muzzle.getWorldPosition(new THREE.Vector3());
    const object=new THREE.Mesh(this.projectileGeometry,this.projectileMaterials[tower.type]);
    object.position.copy(source);
    if(tower.type==='mortar') object.scale.setScalar(1.7);
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glowTexture,color:config.color,transparent:true,opacity:0.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    glow.scale.setScalar(tower.type==='mortar'?1.2:0.82);
    object.add(glow);
    this.root.add(object);
    const trailPositions=new Float32Array(12*2*3);
    const trailIndices=[];
    for(let index=0;index<11;index++) {const offset=index*2;trailIndices.push(offset,offset+1,offset+2,offset+1,offset+3,offset+2);}
    const trailGeometry=new THREE.BufferGeometry();
    trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));
    trailGeometry.setIndex(trailIndices);
    trailGeometry.setDrawRange(0,0);
    const trail=new THREE.Mesh(trailGeometry,new THREE.MeshBasicMaterial({color:config.color,transparent:true,opacity:0.72,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    trail.frustumCulled=false;
    this.root.add(trail);
    const destination=new THREE.Vector3(target.x,target.y??(target.boss?1.1:.65),target.z);
    this.projectiles.push({object,trail,history:[],source,destination,target,type:tower.type,config,age:0,duration:source.distanceTo(destination)/config.speed});
    this.burst(source,config.color,3,0.5);
    head.userData.recoil=0.16;
    this.audio.play(tower.type);
  }

  removeProjectile(projectile) {
    this.root.remove(projectile.object,projectile.trail);
    projectile.trail.geometry.dispose();
    projectile.trail.material.dispose();
    projectile.object.children.find(child=>child.isSprite)?.material.dispose();
  }

  impact(projectile) {
    const {target,config,type}=projectile;
    const center=projectile.object.position.clone();
    const combatActive=!['lost','won'].includes(this.state.status);
    if(config.splash) {
      if(combatActive) damageEnemies(this.enemies.filter(enemy=>!enemy.flying),{x:center.x,z:center.z},config.splash,config.damage);
      this.burst(center,0xffb45c,48,4.3);
      this.ring(center,0xffd286,config.splash);
      this.fireball(center);
      this.audio.play('mortar');
    } else if(target.hp>0) {
      if(combatActive) {
        target.hp=Math.max(0,target.hp-config.damage);
        if(config.slow) target.slow=2.3;
        target.flash=0.13;
      }
      if(config.slow) this.ring(center,0x93eafa,0.9);
      this.burst(center,config.color,10,1.6);
    }
    if(combatActive && type==='mortar') for(const enemy of this.enemies) if(!enemy.flying && Math.hypot(enemy.x-center.x,enemy.z-center.z)<config.splash) enemy.flash=0.13;
  }

  burst(position,color,count,force) {
    for(let index=0;index<count && this.particles.length<600;index++) {
      const life=0.3+Math.random()*0.55;
      this.particles.push({position:position.clone(),velocity:new THREE.Vector3((Math.random()-.5)*force,Math.random()*force+0.6,(Math.random()-.5)*force),life,maxLife:life,size:0.035+Math.random()*0.07,color:new THREE.Color(color)});
    }
  }

  ring(position,color,radius) {
    const object=new THREE.Mesh(new THREE.RingGeometry(0.86,1,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.7,side:THREE.DoubleSide,depthWrite:false}));
    object.position.set(position.x,0.25,position.z);
    object.rotation.x=-Math.PI/2;
    this.world.scene.add(object);
    this.rings.push({mesh:object,life:0.55,max:0.55,radius});
  }

  fireball(position) {
    const object=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),new THREE.MeshBasicMaterial({color:0xffc171,transparent:true,opacity:0.78,blending:THREE.AdditiveBlending,depthWrite:false}));
    object.position.set(position.x,Math.max(0.4,position.y),position.z);
    this.world.scene.add(object);
    this.rings.push({mesh:object,life:0.34,max:0.34,radius:1.8,fireball:true});
  }

  update(delta) {
    const state=this.state;
    const terminal=['lost','won'].includes(state.status);
    const dt=state.paused?0:delta*state.speed;
    this.elapsed+=dt;
    if(!terminal && !state.paused) {
      this.energyTime+=dt;
      if(this.energyTime>=1) {state.energy+=4;this.energyTime-=1;}
      if(state.status==='playing') {
        this.spawnTimer-=dt;
        if(this.spawnTimer<=0 && this.spawned<this.spec.count) {this.spawnEnemy();this.spawnTimer=this.spec.interval;}
      }
      this.updateEnemies(dt);
      this.updateTowers(dt);
      this.updateProjectiles(dt);
      this.cleanEnemies();
      if(state.lives<=0) {state.lives=0;state.status='lost';this.onChange(this);}
      else if(state.status==='playing' && this.spawned===this.spec.count && this.enemies.length===0) {
        state.energy+=this.spec.reward;
        state.status=state.wave===6?'won':'ready';
        this.onNotice(state.status==='won'?'城堡安然无恙。小岛守住了！':`第 ${state.wave} 波已守住 · +${this.spec.reward} 能量`);
        this.onChange(this);
      }
    }
    if(terminal) this.updateProjectiles(delta);
    this.updateEffects(terminal?delta:dt);
    this.uiTimer+=delta;
    if(this.uiTimer>0.12) {this.onChange(this);this.uiTimer=0;}
  }

  updateEnemies(dt) {
    for(const enemy of this.enemies) {
      if(enemy.hp<=0) continue;
      enemy.slow=Math.max(0,enemy.slow-dt);
      enemy.flash=Math.max(0,enemy.flash-dt);
      enemy.progress+=enemy.speed*(enemy.slow>0?0.45:1)*dt/this.world.pathLength;
      if(enemy.progress>=1) {enemy.escaped=true;enemy.hp=0;this.state.lives-=enemy.boss?5:1;this.burst(enemy.model.position,0xf4a66c,14,2);continue;}
      const point=this.world.path.getPointAt(enemy.progress);
      const tangent=this.world.path.getTangentAt(enemy.progress);
      enemy.x=point.x+tangent.z*enemy.lane;
      enemy.z=point.z-tangent.x*enemy.lane;
      const bob=Math.sin(this.elapsed*(enemy.flying?4:12)+enemy.phase)*(enemy.flying?.15:.025);
      const height=(enemy.altitude??.15)+bob;
      enemy.y=height+(enemy.boss?.95:.5);
      enemy.model.position.set(enemy.x,height,enemy.z);
      enemy.model.rotation.y=Math.atan2(tangent.x,tangent.z);
      enemy.model.rotation.z=enemy.flying?Math.sin(this.elapsed*3+enemy.phase)*.075:0;
      enemy.model.userData.legs.forEach((leg,index)=>{
        const stride=this.elapsed*(enemy.kind==='runner'?23:14)+index*Math.PI+enemy.phase;
        leg.rotation.x=enemy.flying?-.35:Math.sin(stride)*.36;
        leg.rotation.z=enemy.flying?leg.userData.side*-.25:Math.cos(stride)*.12;
      });
      enemy.model.userData.wings?.forEach(wing=>{wing.rotation.z=wing.userData.side*(.18+Math.sin(this.elapsed*48+enemy.phase)*.55);});
      enemy.bar.visible=enemy.hp<enemy.maxHp;
      enemy.bar.quaternion.copy(this.world.camera.quaternion).premultiply(enemy.model.quaternion.clone().invert());
      enemy.barFill.scale.x=Math.max(0.01,enemy.hp/enemy.maxHp);
      const scale=(enemy.model.userData.baseScale??(enemy.boss?1.9:1))*(enemy.flash>0?1.08:1);
      enemy.model.scale.setScalar(scale);
    }
  }

  updateTowers(dt) {
    for(const tower of this.state.towers) {
      const model=this.towerModels.get(tower.slot);
      const config=towerStats(tower);
      const head=model.userData.head;
      const [x,z]=SLOTS[tower.slot];
      const targets=this.enemies.filter(enemy=>enemy.hp>0 && (!enemy.flying || config.targetsAir) && Math.hypot(enemy.x-x,enemy.z-z,(enemy.y??.65)-1.15)<config.range);
      targets.sort((first,second)=>second.progress-first.progress);
      const target=targets[0];
      if(target) {
        const angle=Math.atan2(target.x-x,target.z-z);
        const diff=Math.atan2(Math.sin(angle-head.rotation.y),Math.cos(angle-head.rotation.y));
        head.rotation.y+=diff*Math.min(1,dt*10);
      }
      const elevation=target && tower.type!=='mortar'?-Math.atan2((target.y??.65)-1.15,Math.max(.5,Math.hypot(target.x-x,target.z-z))):0;
      head.rotation.x+=(elevation-head.rotation.x)*Math.min(1,dt*8);
      tower.cooldown-=dt;
      if(target && tower.cooldown<=0) {this.shoot(tower,model,target);tower.cooldown=config.interval;}
      head.userData.recoil=Math.max(0,(head.userData.recoil??0)-dt*1.5);
      head.position.y=1.38+Math.sin(this.elapsed*2+model.userData.phase)*0.045;
      head.scale.set(1+head.userData.recoil*0.6,1+head.userData.recoil*0.4,1-head.userData.recoil);
    }
  }

  updateProjectiles(dt) {
    for(let index=this.projectiles.length-1;index>=0;index--) {
      const projectile=this.projectiles[index];
      projectile.age+=dt;
      const progress=Math.min(1,projectile.age/Math.max(0.1,projectile.duration));
      if(projectile.target.hp>0 && projectile.type!=='mortar') projectile.destination.set(projectile.target.x,projectile.target.y??(projectile.target.boss?1.1:.65),projectile.target.z);
      projectile.object.position.lerpVectors(projectile.source,projectile.destination,progress);
      if(projectile.type==='mortar') projectile.object.position.y+=Math.sin(progress*Math.PI)*3.6;
      if(dt>0) projectile.history.unshift(projectile.object.position.clone());
      projectile.history.length=Math.min(projectile.history.length,12);
      const attribute=projectile.trail.geometry.attributes.position;
      const cameraPosition=this.world.camera.position;
      for(let trailIndex=0;trailIndex<projectile.history.length;trailIndex++) {
        const point=projectile.history[trailIndex];
        const next=projectile.history[Math.min(trailIndex+1,projectile.history.length-1)];
        const tangent=point.clone().sub(next);
        if(tangent.lengthSq()<0.000001) tangent.set(0,1,0);
        const view=point.clone().sub(cameraPosition).normalize();
        const side=tangent.cross(view).normalize().multiplyScalar(projectile.type==='mortar'?0.09:0.055);
        attribute.setXYZ(trailIndex*2,point.x-side.x,point.y-side.y,point.z-side.z);
        attribute.setXYZ(trailIndex*2+1,point.x+side.x,point.y+side.y,point.z+side.z);
      }
      attribute.needsUpdate=true;
      projectile.trail.geometry.setDrawRange(0,Math.max(0,(projectile.history.length-1)*6));
      if(progress>=1) {this.impact(projectile);this.removeProjectile(projectile);this.projectiles.splice(index,1);}
    }
  }

  cleanEnemies() {
    for(let index=this.enemies.length-1;index>=0;index--) {
      const enemy=this.enemies[index];
      if(enemy.hp>0) continue;
      if(!enemy.escaped) {
        this.state.kills++;
        this.state.energy+=enemy.boss?90:enemy.kind==='armored'?18:enemy.flying?15:12;
        this.burst(enemy.model.position,enemy.boss?0xf3b982:0xb6bf8c,enemy.boss?50:16,enemy.boss?4:2);
      }
      this.root.remove(enemy.model);
      for(const item of enemy.bar.children) {item.geometry.dispose();item.material.dispose();}
      this.enemies.splice(index,1);
    }
  }

  updateEffects(dt) {
    for(let index=this.particles.length-1;index>=0;index--) {
      const particle=this.particles[index];
      particle.life-=dt;
      if(particle.life<=0) {this.particles.splice(index,1);continue;}
      particle.velocity.y-=dt*3.5;
      particle.position.addScaledVector(particle.velocity,dt);
      this.dummy.position.copy(particle.position);
      this.dummy.scale.setScalar(particle.size*Math.min(1,particle.life*4));
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(index,this.dummy.matrix);
      this.particleMesh.setColorAt(index,particle.color);
    }
    this.particleMesh.count=this.particles.length;
    this.particleMesh.instanceMatrix.needsUpdate=true;
    if(this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate=true;
    for(let index=this.rings.length-1;index>=0;index--) {
      const ring=this.rings[index];
      ring.life-=dt;
      if(ring.life<=0) {this.world.scene.remove(ring.mesh);ring.mesh.geometry.dispose();ring.mesh.material.dispose();this.rings.splice(index,1);continue;}
      const progress=1-ring.life/ring.max;
      ring.mesh.scale.setScalar(ring.fireball?0.35+progress*ring.radius:progress*ring.radius);
      ring.mesh.material.opacity=ring.life/ring.max*(ring.fireball?0.78:0.7);
    }
  }
}
