import * as THREE from 'three';
import { guard, monster } from './models.js';
import { World, BOUNDS, SPAWN_POINTS, OBSTACLES } from './world.js';
import { LEVELS, ENEMIES, formationFor } from './rules.js';

const GATE = new THREE.Vector2(4.6, 4.9);
const PROJECTILE_BOUNDS = { minX: -9, maxX: 24, minZ: -7, maxZ: 19 };

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / lengthSq, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export class GuardGame {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.world = new World(scene);
    this.state = 'briefing';
    this.levelIndex = 0;
    this.roundIndex = 0;
    this.elapsed = 0;
    this.kills = 0;
    this.hp = 100;
    this.castleHp = 100;
    this.dash = { cooldown: 0, time: 0 };
    this.keys = new Set();
    this.pointer = new THREE.Vector2(10, 2);
    this.pointerWorld = new THREE.Vector2(9, 4);
    this.aimPoint = new THREE.Vector2(9, 4);
    this.pointerActive = false;
    this.coarsePointer = matchMedia('(pointer: coarse)').matches
      || matchMedia('(hover: none)').matches
      || 'ontouchstart' in window
      || navigator.maxTouchPoints > 0;
    this.autoAim = this.coarsePointer;
    this.firing = false;
    this.moveInput = new THREE.Vector2();
    this.enemies = [];
    this.bullets = [];
    this.bulletPool = [];
    this.acid = [];
    this.acidPool = [];
    this.effects = [];
    this.effectPool = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.shootCooldown = 0;
    this.invulnerable = 0;
    this.remaining = 0;
    this.roundDelay = 0;
    this.hudTimer = 0;
    this.boss = null;
    this.createPlayer();
    this.createAimMarker();
    this.bindInput();
    this.onTick = () => {};
    this.onStatus = () => {};
    this.onStatus({ state: this.state, level: 1, levelName: LEVELS[0].name, hp: this.hp, castleHp: this.castleHp, kills: 0, enemies: 0, brief: LEVELS[0] });
  }

  createPlayer() {
    this.player = guard();
    this.player.position.set(7.2, 0, 5.7);
    this.scene.add(this.player);
    this.playerLight = new THREE.PointLight(0x9de5ff, 5, 5.2, 2);
    this.playerLight.position.set(0, 1.2, .2);
    this.player.add(this.playerLight);
  }

  createAimMarker() {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(.42, .54, 28),
      new THREE.MeshBasicMaterial({ color: 0x82f5df, transparent: true, opacity: .72, side: THREE.DoubleSide, depthWrite: false }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = .055;
    marker.visible = false;
    this.scene.add(marker);
    this.aimMarker = marker;
  }

  bindInput() {
    const canvas = document.querySelector('#scene');
    addEventListener('keydown', event => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'Space'].includes(event.code)) event.preventDefault();
      this.keys.add(event.code);
      if (event.code === 'Space') this.start();
    });
    addEventListener('keyup', event => this.keys.delete(event.code));
    canvas.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      this.pointer.set(event.clientX, event.clientY);
      this.pointerWorld.copy(this.projectPointer(this.pointer));
      this.pointerActive = true;
      this.autoAim = false;
    });
    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') return;
      this.pointer.set(event.clientX, event.clientY);
      this.pointerWorld.copy(this.projectPointer(this.pointer));
      this.pointerActive = true;
      this.autoAim = false;
      this.firing = true;
    });
    addEventListener('pointerup', () => { this.firing = false; });
    addEventListener('pointercancel', () => { this.firing = false; });
    addEventListener('blur', () => {
      this.keys.clear();
      this.firing = false;
      this.moveInput.set(0, 0);
    });
    this.bindTouch();
  }

  bindTouch() {
    const moveZone = document.querySelector('#move-zone');
    const stick = document.querySelector('#stick');
    const fireZone = document.querySelector('#fire-zone');
    let moveId = null;
    let center = new THREE.Vector2();
    const moveStart = event => {
      if (moveId !== null) return;
      moveId = event.pointerId;
      const rect = moveZone.getBoundingClientRect();
      center.set(rect.left + rect.width / 2, rect.top + rect.height / 2);
      try {
        moveZone.setPointerCapture(event.pointerId);
      } catch {
        moveId = event.pointerId;
      }
    };
    const moveChange = event => {
      if (event.pointerId !== moveId) return;
      const delta = new THREE.Vector2(event.clientX - center.x, event.clientY - center.y);
      const max = 52;
      delta.clampLength(0, max);
      stick.style.transform = `translate(${delta.x}px, ${delta.y}px)`;
      this.moveInput.set(delta.x / max, delta.y / max);
    };
    const moveEnd = event => {
      if (event.pointerId !== moveId) return;
      moveId = null;
      this.moveInput.set(0, 0);
      stick.style.transform = '';
    };
    moveZone.addEventListener('pointerdown', moveStart);
    moveZone.addEventListener('pointermove', moveChange);
    moveZone.addEventListener('pointerup', moveEnd);
    moveZone.addEventListener('pointercancel', moveEnd);
    fireZone.addEventListener('pointerdown', event => {
      this.firing = true;
      this.autoAim = true;
      event.preventDefault();
    });
    fireZone.addEventListener('pointerup', () => { this.firing = false; });
    fireZone.addEventListener('pointercancel', () => { this.firing = false; });
  }

  projectPointer(screen) {
    const ndc = new THREE.Vector2((screen.x / innerWidth) * 2 - 1, -(screen.y / innerHeight) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    if (Math.abs(raycaster.ray.direction.y) < 0.0002) return this.pointerWorld.clone();
    const distance = Math.max(0, -raycaster.ray.origin.y / raycaster.ray.direction.y);
    const hit = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, distance);
    return new THREE.Vector2(hit.x, hit.z);
  }

  start() {
    if (['playing', 'clearing'].includes(this.state)) return;
    if (this.state === 'finished') return this.reset(0);
    this.loadLevel(this.levelIndex);
  }

  loadLevel(index) {
    this.levelIndex = index;
    this.roundIndex = 0;
    this.clearActors();
    this.hp = 100;
    this.castleHp = 100;
    this.kills = 0;
    this.elapsed = 0;
    this.roundDelay = 0;
    this.shootCooldown = 0;
    this.invulnerable = 0;
    this.firing = false;
    this.moveInput.set(0, 0);
    this.dash.cooldown = 0;
    this.dash.time = 0;
    this.player.position.set(7.2, 0, 5.7);
    this.state = 'briefing';
    this.onStatus({ state: this.state, level: index + 1, levelName: LEVELS[index].name, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: 0, brief: LEVELS[index] });
  }

  beginRound() {
    this.state = 'playing';
    const formation = formationFor(this.levelIndex, this.roundIndex);
    this.remaining = formation.list.length;
    this.spawnQueue = formation.list.map((kind, index) => ({ kind, at: index * Math.max(.85, 1.45 - this.levelIndex * .08) }));
    this.spawnTimer = 0;
    this.elapsed = 0;
    this.onStatus({ state: this.state, level: this.levelIndex + 1, levelName: LEVELS[this.levelIndex].name, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: 0, round: this.roundIndex + 1 });
  }

  clearActors() {
    for (const enemy of this.enemies) this.scene.remove(enemy.model);
    for (const bullet of [...this.bullets]) this.removeBullet(bullet);
    for (const shot of [...this.acid]) this.removeAcid(shot);
    for (const effect of [...this.effects]) this.removeEffect(effect);
    this.enemies = [];
    this.bullets = [];
    this.acid = [];
    this.effects = [];
    this.spawnQueue = [];
    if (this.boss) { this.scene.remove(this.boss.model); this.boss = null; }
  }

  spawnEnemy(kind, position) {
    const config = ENEMIES[kind];
    const model = monster(kind);
    model.position.set(position.x, config.flying ? config.height : config.height * .4, position.y);
    this.scene.add(model);
    const enemy = { kind, config, hp: config.hp, model, x: position.x, z: position.y, cooldown: Math.random() * .7, flying: Boolean(config.flying), hitFlash: 0, material: model.userData.shellMaterial };
    this.enemies.push(enemy);
    return enemy;
  }

  spawnBoss() {
    const config = ENEMIES.boss;
    const model = monster('boss');
    model.position.set(16, config.height * .3, 3);
    this.scene.add(model);
    this.boss = { kind: 'boss', config, hp: config.hp, maxHp: config.hp, model, x: 16, z: 3, cooldown: 1.5, flying: false, hitFlash: 0, summon: 5, material: model.userData.shellMaterial };
  }

  nearestThreat() {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const enemy of [...this.enemies, ...(this.boss ? [this.boss] : [])]) {
      if (enemy.hp <= 0) continue;
      const distance = Math.hypot(enemy.x - this.player.position.x, enemy.z - this.player.position.z);
      if (distance < nearestDistance) {
        nearest = enemy;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  aimAtThreat() {
    const target = this.nearestThreat();
    const useAutoAim = target && (this.autoAim || !this.pointerActive || !this.firing);
    if (!useAutoAim) {
      this.aimPoint.copy(this.pointerWorld);
      this.aimMarker.visible = false;
      return null;
    }
    const travel = Math.hypot(target.x - this.player.position.x, target.z - this.player.position.z) / 20;
    this.aimPoint.set(target.x + (target.vx || 0) * travel, target.z + (target.vz || 0) * travel);
    this.aimMarker.visible = true;
    this.aimMarker.position.set(this.aimPoint.x, .055, this.aimPoint.y);
    return target;
  }

  shoot() {
    const target = this.aimAtThreat();
    const angle = Math.atan2(this.aimPoint.y - this.player.position.z, this.aimPoint.x - this.player.position.x);
    this.player.rotation.y = -angle;
    const muzzle = this.player.position.clone().add(new THREE.Vector3(Math.cos(angle) * .75, 1, Math.sin(angle) * .75));
    const pooled = this.bulletPool.pop() || this.createProjectile();
    const model = pooled.model;
    model.position.copy(muzzle);
    model.visible = true;
    this.bullets.push({ ...pooled, x: muzzle.x, z: muzzle.z, vx: Math.cos(angle) * 20, vz: Math.sin(angle) * 20, life: 1.35, target, homing: target ? 4.2 : 0 });
  }

  createProjectile() {
    const model = new THREE.Mesh(
      new THREE.SphereGeometry(.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xa8f7e8 }),
    );
    model.visible = false;
    this.scene.add(model);
    return { model };
  }

  spawnAcid(enemy) {
    const pooled = this.acidPool.pop() || this.createAcidShot();
    const model = pooled.model;
    model.position.set(enemy.x, .75, enemy.z);
    const angle = Math.atan2(this.player.position.z - enemy.z, this.player.position.x - enemy.x);
    model.visible = true;
    this.acid.push({ ...pooled, x: enemy.x, z: enemy.z, vx: Math.cos(angle) * 8, vz: Math.sin(angle) * 8, life: 1.5 });
  }

  createAcidShot() {
    const model = new THREE.Mesh(
      new THREE.SphereGeometry(.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x8bd77f }),
    );
    model.visible = false;
    this.scene.add(model);
    return { model };
  }

  damageEnemy(enemy, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = .16;
    enemy.model.position.x += (Math.random() - .5) * .06;
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  killEnemy(enemy) {
    this.kills += enemy.config.score;
    this.remaining = Math.max(0, this.remaining - 1);
    this.scene.remove(enemy.model);
    this.enemies = this.enemies.filter(item => item !== enemy);
    if (enemy === this.boss) this.boss = null;
    this.spawnEffect(enemy.model.position, enemy.config.radius);
  }

  spawnEffect(position, radius) {
    const pooled = this.effectPool.pop() || this.createImpact();
    pooled.radius = radius;
    pooled.model.position.copy(position);
    pooled.model.scale.setScalar(radius);
    pooled.model.visible = true;
    pooled.life = .3;
    this.effects.push(pooled);
  }

  createImpact() {
    const model = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd5a1, transparent: true, opacity: .5 }),
    );
    model.visible = false;
    this.scene.add(model);
    return { model };
  }

  damagePlayer(amount) {
    this.hp = Math.max(0, this.hp - amount);
    this.checkFailure();
  }

  damageCastle(amount) {
    this.castleHp = Math.max(0, this.castleHp - amount);
    this.checkFailure();
  }

  checkFailure() {
    if (this.hp <= 0 || this.castleHp <= 0) {
      this.state = 'failed';
      this.firing = false;
      this.onStatus({ state: this.state, level: this.levelIndex + 1, levelName: LEVELS[this.levelIndex].name, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: this.enemies.length });
    }
  }

  finishLevel() {
    if (this.levelIndex >= LEVELS.length - 1) {
      this.state = 'finished';
      this.onStatus({ state: this.state, level: this.levelIndex + 1, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: 0 });
    } else {
      this.state = 'cleared';
      this.onStatus({ state: this.state, level: this.levelIndex + 1, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: 0 });
    }
  }

  reset(index = 0) {
    this.loadLevel(index);
  }

  updateEffects(delta) {
    for (const effect of [...this.effects]) {
      effect.life -= delta;
      effect.model.scale.setScalar(effect.radius * (1 + (1 - Math.max(0, effect.life) / .3) * 1.8));
      effect.model.material.opacity = Math.max(0, effect.life / .3 * .5);
      if (effect.life <= 0) {
        this.removeEffect(effect);
        this.effects = this.effects.filter(item => item !== effect);
      }
    }
  }

  updateBullets(delta) {
    for (const bullet of [...this.bullets]) {
      const previousX = bullet.x;
      const previousZ = bullet.z;
      if (bullet.target && bullet.target.hp > 0 && (bullet.target === this.boss || this.enemies.includes(bullet.target))) {
        const desiredAngle = Math.atan2(bullet.target.z - bullet.z, bullet.target.x - bullet.x);
        const currentAngle = Math.atan2(bullet.vz, bullet.vx);
        const turn = Math.atan2(Math.sin(desiredAngle - currentAngle), Math.cos(desiredAngle - currentAngle));
        const nextAngle = currentAngle + clamp(turn, -bullet.homing * delta, bullet.homing * delta);
        bullet.vx = Math.cos(nextAngle) * 20;
        bullet.vz = Math.sin(nextAngle) * 20;
      }
      bullet.x += bullet.vx * delta;
      bullet.z += bullet.vz * delta;
      bullet.life -= delta;
      bullet.model.position.set(bullet.x, 1, bullet.z);
      let hit = null;
      for (const enemy of [...this.enemies, ...(this.boss ? [this.boss] : [])]) {
        if (segmentDistance(enemy.x, enemy.z, previousX, previousZ, bullet.x, bullet.z) < enemy.config.radius + .2) { hit = enemy; break; }
      }
      if (hit) { this.damageEnemy(hit, 17); this.removeBullet(bullet); continue; }
      if (bullet.life <= 0 || bullet.x < PROJECTILE_BOUNDS.minX || bullet.x > PROJECTILE_BOUNDS.maxX || bullet.z < PROJECTILE_BOUNDS.minZ || bullet.z > PROJECTILE_BOUNDS.maxZ) this.removeBullet(bullet);
    }
  }

  removeBullet(bullet) {
    bullet.model.visible = false;
    this.bulletPool.push({ model: bullet.model });
    this.bullets = this.bullets.filter(item => item !== bullet);
  }

  updateAcid(delta) {
    for (const shot of [...this.acid]) {
      shot.x += shot.vx * delta;
      shot.z += shot.vz * delta;
      shot.life -= delta;
      shot.model.position.set(shot.x, .8, shot.z);
      if (shot.model.position.distanceTo(this.player.position.clone().setY(.8)) < .55) {
        this.damagePlayer(ENEMIES.spitter.damage);
        this.removeAcid(shot);
        continue;
      }
      if (shot.life <= 0) this.removeAcid(shot);
    }
  }

  removeAcid(shot) {
    shot.model.visible = false;
    this.acidPool.push({ model: shot.model });
    this.acid = this.acid.filter(item => item !== shot);
  }

  removeEffect(effect) {
    effect.model.visible = false;
    this.effectPool.push(effect);
  }

  movePlayer(delta) {
    const input = new THREE.Vector2();
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) input.x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) input.x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) input.y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) input.y += 1;
    input.add(this.moveInput);
    if (input.lengthSq() > 1) input.normalize();
    let speed = 6.8;
    this.dash.cooldown = Math.max(0, this.dash.cooldown - delta);
    if ((this.keys.has('ShiftLeft') || this.keys.has('Space')) && this.dash.cooldown <= 0 && input.lengthSq() > .05) {
      speed = 13;
      this.dash.cooldown = 1.2;
      this.dash.time = .16;
    }
    this.player.position.x = clamp(this.player.position.x + input.x * speed * delta, BOUNDS.x + .5, BOUNDS.x + BOUNDS.w - .5);
    this.player.position.z = clamp(this.player.position.z + input.y * speed * delta, BOUNDS.z + .5, BOUNDS.z + BOUNDS.d - .5);
    for (const obstacle of OBSTACLES) {
      const delta2 = new THREE.Vector2(this.player.position.x - obstacle.x, this.player.position.z - obstacle.z);
      const min = obstacle.r + .42;
      if (delta2.length() < min) delta2.setLength(min), this.player.position.set(obstacle.x + delta2.x, this.player.position.y, obstacle.z + delta2.y);
    }
    const castleDelta = new THREE.Vector2(this.player.position.x - GATE.x, this.player.position.z - GATE.y);
    if (castleDelta.length() < 1.6) castleDelta.setLength(1.6), this.player.position.set(GATE.x + castleDelta.x, this.player.position.y, GATE.y + castleDelta.y);
    const faceAngle = input.lengthSq() > .01 ? Math.atan2(input.y, input.x) + Math.PI : this.player.rotation.y;
    if (this.firing) this.player.rotation.y = -Math.atan2(this.aimPoint.y - this.player.position.z, this.aimPoint.x - this.player.position.x);
    else this.player.rotation.y = -faceAngle;
    this.playerLight.intensity = this.dash.time > 0 ? 9 : 5;
    this.dash.time = Math.max(0, this.dash.time - delta);
  }

  updateEnemies(delta) {
    for (const enemy of [...this.enemies, ...(this.boss ? [this.boss] : [])]) {
      const config = enemy.config;
      const toPlayer = new THREE.Vector2(this.player.position.x - enemy.x, this.player.position.z - enemy.z);
      const distance = toPlayer.length();
      enemy.hitFlash = Math.max(0, enemy.hitFlash - delta);
      let desired = toPlayer.clone().normalize();
      if (enemy.kind === 'runner' && distance < 4) desired.set(-toPlayer.y, toPlayer.x).normalize();
      if (config.ranged && distance < config.ranged * .7) desired.multiplyScalar(-.7);
      enemy.x += desired.x * config.speed * delta;
      enemy.z += desired.y * config.speed * delta;
      enemy.vx = desired.x * config.speed;
      enemy.vz = desired.y * config.speed;
      enemy.cooldown -= delta;
      if (config.ranged) {
        if (distance < config.ranged && enemy.cooldown <= 0) { this.spawnAcid(enemy); enemy.cooldown = config.attack; }
      } else if (distance < config.radius + .55 && enemy.cooldown <= 0) {
        if (this.invulnerable <= 0) {
          this.damagePlayer(config.damage);
          this.invulnerable = 1;
        }
        enemy.cooldown = config.attack;
      }
      if (enemy.flying) enemy.model.position.set(enemy.x, 1.7 + Math.sin(this.elapsed * 3 + enemy.x) * .18, enemy.z);
      else enemy.model.position.set(enemy.x, config.height * .4, enemy.z);
      enemy.model.rotation.y = Math.atan2(desired.x, desired.y) + Math.PI;
      enemy.material.emissive.setScalar(enemy.hitFlash > 0 ? .5 : 0);
      if (!config.ranged && Math.hypot(enemy.x - GATE.x, enemy.z - GATE.y) < config.radius + 1.2) {
        this.damageCastle(config.damage);
        this.killEnemy(enemy);
        continue;
      }
    }
    if (this.boss) {
      this.boss.summon -= delta;
      if (this.boss.summon <= 0) {
        this.boss.summon = 8;
        const kinds = ['beetle', 'runner', 'flyer'];
        for (let index = 0; index < 3; index++) {
          const angle = Math.random() * Math.PI * 2;
          this.spawnEnemy(kinds[index], { x: this.boss.x + Math.cos(angle) * 2.2, y: this.boss.z + Math.sin(angle) * 2.2 });
          this.remaining++;
        }
      }
    }
  }

  updateSpawn(delta) {
    this.spawnTimer += delta;
    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.spawnTimer) {
      const item = this.spawnQueue.shift();
      const point = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
      this.spawnEnemy(item.kind, { x: point[0] + Math.random() * 1.3 - .65, y: point[1] + Math.random() * 1.3 - .65 });
    }
  }

  update(delta, time) {
    this.world.update(time, LEVELS[this.levelIndex].weather);
    if (['playing', 'clearing'].includes(this.state)) {
      this.elapsed += delta;
      this.invulnerable = Math.max(0, this.invulnerable - delta);
      this.movePlayer(delta);
      this.shootCooldown -= delta;
      if ((this.firing || this.enemies.length > 0 || this.boss) && this.shootCooldown <= 0) { this.shoot(); this.shootCooldown = .17; }
      if (this.state === 'playing') {
        this.updateSpawn(delta);
        this.updateEnemies(delta);
        let active = this.enemies.length + (this.boss ? 1 : 0);
        if (this.state === 'playing' && this.levelIndex === LEVELS.length - 1 && this.roundIndex === 0 && active === 0 && this.spawnQueue.length === 0 && !this.boss) {
          this.spawnBoss();
          this.remaining++;
          active = 1;
          this.state = 'clearing';
          this.roundDelay = 1.8;
        }
        if (this.state === 'playing' && active === 0 && this.spawnQueue.length === 0) {
          if (this.roundIndex < LEVELS[this.levelIndex].rounds.length - 1) {
            this.state = 'clearing';
            this.roundDelay = 1.8;
          } else this.finishLevel();
        }
      }
      if (this.state === 'clearing') {
        this.updateEnemies(delta);
        if (this.state === 'clearing') {
          this.roundDelay -= delta;
          if (this.roundDelay <= 0) { this.roundIndex++; this.beginRound(); }
        }
      }
      this.updateBullets(delta);
      this.updateAcid(delta);
    }
    this.updateEffects(delta);
    if (!this.nearestThreat()) this.aimMarker.visible = false;
    this.hudTimer -= delta;
    if (this.hudTimer <= 0) {
      this.hudTimer = .08;
      this.onTick({ state: this.state, level: this.levelIndex + 1, levelName: LEVELS[this.levelIndex].name, hp: this.hp, castleHp: this.castleHp, kills: this.kills, enemies: this.enemies.length + (this.boss ? 1 : 0) });
    }
    this.player.userData.crossbow.rotation.z = Math.sin(time * 8) * .05;
  }
}
