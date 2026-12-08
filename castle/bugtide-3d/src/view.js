import * as THREE from 'three';
import { crystalInCover, RELAYS, RELAY_RADIUS, WORLD_BOUNDS } from './rules.js';
import { createBossModel, createBugModel, createBulletModel, createEffectModel, createHeroModel, createSaltChargeModel, updateHeroPose } from './models.js';
import { createIsland } from './island.js';
import { isCachedAssetResource, mountAsset } from './assets.js';
import { updateBeetleGait } from './beetle-gait.js';
import { createSurfaceDetails, refineImported } from './surface-maps.js';

function webGLRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  return renderer;
}

function disposeObject(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (Array.isArray(object.material)) object.material.forEach(material => resources.add(material));
    else if (object.material) resources.add(object.material);
    if (object.isLight && object.shadow) resources.add(object.shadow);
    if (object.isInstancedMesh) resources.add(object);
  });
  resources.forEach(resource => {
    if (!isCachedAssetResource(resource)) resource.dispose();
  });
}

export function createThreeDView(canvas, initialState, renderer = webGLRenderer(canvas)) {
  let state = initialState;
  const surfaceDetails = createSurfaceDetails();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x142530);
  scene.fog = new THREE.Fog(0x243e49, 38, 108);
  const camera = new THREE.PerspectiveCamera(53, 1, 0.1, 175);
  const focus = new THREE.Vector3(0, 0.1, 0);
  const projected = new THREE.Vector3();

  const sun = new THREE.DirectionalLight(0xffdfb5, 1.95);
  sun.position.set(-19, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 31, bottom: -31, near: 1, far: 78 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.041;
  sun.shadow.bias = -0.0002;
  scene.add(sun, new THREE.HemisphereLight(0x89b7ca, 0x4d594b, 1.48));
  const rim = new THREE.DirectionalLight(0x74b9db, 0.82);
  rim.position.set(18, 10, 16);
  scene.add(rim);

  const terrain = createIsland();
  scene.add(terrain.island);
  const stations = RELAYS.map((relay, index) => {
    const station = new THREE.Group();
    station.name = `relay-station-${index}`;
    station.position.set(relay.x, terrain.heightAt(relay.x, relay.z), relay.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(RELAY_RADIUS - 0.16, RELAY_RADIUS, 64), new THREE.MeshBasicMaterial({ color: 0xffc17e, side: THREE.DoubleSide, transparent: true, opacity: 0.7, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.023;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.04, 0.32, 8), new THREE.MeshStandardMaterial({ color: 0x737b78, roughness: 0.75, flatShading: true }));
    plinth.position.y = 0.16;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.56, 0.23, 8), new THREE.MeshStandardMaterial({ color: 0x3e4b50 }));
    foot.position.y = 0.42;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 1.85, 8), new THREE.MeshStandardMaterial({ color: 0x77817e, roughness: 0.65, metalness: 0.25 }));
    post.position.y = 1.32;
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xffbd6c }));
    lamp.position.y = 1.7;
    lamp.scale.setScalar(0.48);
    plinth.castShadow = true;
    foot.castShadow = true;
    post.castShadow = true;
    const base = new THREE.Group();
    base.add(plinth, foot, post);
    station.add(base, ring, lamp);
    mountAsset('relay-station', station, base, {
      cloneMaterials: true,
      onReady: model => refineImported(model, material => {
        const name = material.name.toLowerCase();
        if (name.includes('stone')) {
          return {
            detail: surfaceDetails.stone,
            sharedTextures: true,
            normalScale: name.includes('wet') ? 1.12 : 0.92,
            color: name.includes('wet') ? 0x596762 : 0x738079,
            roughness: name.includes('wet') ? 0.58 : 0.74,
          };
        }
        if (name.includes('timber')) {
          return {
            detail: surfaceDetails.wood,
            sharedTextures: true,
            normalScale: 0.72,
            color: 0x76563a,
            roughness: 0.7,
          };
        }
        if (name.includes('iron')) {
          material.roughness = 0.38;
          material.metalness = 0.54;
        }
        return null;
      }),
    });
    scene.add(station);
    return { station, ring, lamp };
  });

  const actors = { player: { model: createHeroModel() }, enemies: new Map(), bullets: new Map(), effects: new Map(), charges: new Map() };
  const locator = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.71, 36), new THREE.MeshBasicMaterial({ color: 0xf9dc9a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  locator.rotation.x = -Math.PI / 2;
  scene.add(actors.player.model, locator);

  function updateActors(collection, entries, create, update) {
    const active = new Set();
    for (const entry of entries) {
      active.add(entry.id);
      let actor = collection.get(entry.id);
      if (!actor) {
        actor = { model: create(entry) };
        collection.set(entry.id, actor);
        scene.add(actor.model);
      }
      update(actor.model, entry);
    }
    for (const [id, actor] of collection) {
      if (active.has(id)) continue;
      scene.remove(actor.model);
      disposeObject(actor.model);
      collection.delete(id);
    }
  }

  function sync(delta = 1 / 60) {
    const hero = actors.player.model;
    const heroGround = terrain.heightAt(state.player.x, state.player.z);
    hero.position.set(state.player.x, heroGround, state.player.z);
    hero.rotation.y = state.player.heading;
    hero.scale.setScalar(0.58);
    locator.position.set(state.player.x, heroGround + 0.04, state.player.z);
    locator.material.color.setHex(state.player.invulnerableFor > 0 ? 0xff8a75 : state.carryingSalt || state.boostTimer > 0 ? 0x8eeeff : 0xffe4ae);
    updateHeroPose(hero, state.player, state.elapsed, delta);

    updateActors(actors.enemies, state.enemies, enemy => enemy.kind === 'boss' ? createBossModel(enemy.color) : createBugModel(enemy.color, enemy.kind), (model, enemy) => {
      const stride = state.elapsed * 14 + enemy.id;
      const ground = terrain.heightAt(enemy.x, enemy.z);
      model.position.set(enemy.x, enemy.buried > 0 ? ground - 0.62 : ground + 0.045 + Math.sin(stride * 2) * 0.022, enemy.z);
      model.rotation.y = enemy.sweepTimer > 0 ? enemy.sweepDirection * Math.PI / 2 : Math.atan2(state.player.x - enemy.x, state.player.z - enemy.z);
      if (model.userData.shield) model.userData.shield.visible = crystalInCover(enemy);
      model.userData.shell.emissiveIntensity = enemy.hitFlash > 0 ? 1.35 : 0.05;
      if (model.userData.armorMorphs) updateBeetleGait(model.userData, enemy.x, enemy.z, delta);
      for (const [index, wing] of (model.userData.wings ?? []).entries()) wing.rotation.z = Math.sin(state.elapsed * 38 + enemy.id) * 0.28 * (index ? -1 : 1);
      for (const [index, leg] of model.userData.legs.entries()) leg.rotation.y = Math.sin(stride + index * 2) * 0.32;
    });
    updateActors(actors.bullets, state.bullets, bullet => {
      const model = createBulletModel();
      if (bullet.hostile) model.material.color.setHex(0xff784c);
      return model;
    }, (model, bullet) => {
      model.position.set(bullet.x, terrain.heightAt(bullet.x, bullet.z) + 0.61, bullet.z);
      model.rotation.y = Math.atan2(bullet.vx, bullet.vz);
    });
    updateActors(actors.effects, state.effects, createEffectModel, (model, effect) => {
      const life = effect.life / effect.maxLife;
      const ground = terrain.heightAt(effect.x, effect.z);
      if (effect.warning || effect.impact || effect.arrival) {
        model.position.set(effect.x, ground + 0.07, effect.z);
        model.scale.setScalar(effect.radius * (effect.arrival ? 1.8 - life * 0.8 : 1));
        model.material.opacity = effect.warning ? 0.68 + Math.sin(state.elapsed * 22) * 0.23 : life * 0.85;
        return;
      }
      model.position.set(effect.x, ground + 0.34, effect.z);
      model.scale.setScalar(effect.radius * (1 + (1 - life) * 2));
      model.material.opacity = life * 0.4;
    });
    updateActors(actors.charges, state.saltCharges, createSaltChargeModel, (model, charge) => {
      model.position.set(charge.x, terrain.heightAt(charge.x, charge.z), charge.z);
      model.userData.crystal.rotation.y = state.elapsed * 1.7;
      model.userData.crystal.position.y = 0.75 + Math.sin(state.elapsed * 3) * 0.16;
    });

    for (const [index, { station, ring, lamp }] of stations.entries()) {
      const active = state.mode === 'campaign' && state.mission.phase === 'repair' && state.mission.repaired === index;
      const repaired = state.mode === 'campaign' && index < state.mission.repaired;
      const delivery = state.mode === 'endless' && state.carryingSalt;
      station.visible = true;
      ring.visible = active || delivery;
      ring.material.color.setHex(delivery ? 0x8eeeff : 0xffc17e);
      ring.material.opacity = 0.62 + Math.sin(state.elapsed * 3) * 0.12;
      lamp.material.color.setHex(delivery ? 0x8eeeff : repaired ? 0x83ead2 : active ? 0xffcb87 : 0x8c9b9d);
      lamp.rotation.y = state.elapsed;
    }
  }

  function updateCamera(blend) {
    if (camera.aspect < 1) {
      focus.x = THREE.MathUtils.lerp(focus.x, state.player.x, blend);
      focus.z = THREE.MathUtils.lerp(focus.z, state.player.z - 0.5, blend);
      camera.position.set(focus.x, focus.y + 18, focus.z + 31);
    } else {
      const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS;
      focus.set((minX + maxX) / 2, 0.1, (minZ + maxZ) / 2 - 0.5);
      const back = 36;
      const rise = 19;
      const baseDistance = Math.hypot(back, rise);
      const frontOffset = maxZ - focus.z;
      const frontDepth = baseDistance - (frontOffset * back - focus.y * rise) / baseDistance;
      const frontDrop = (frontOffset * rise + focus.y * back) / baseDistance;
      const halfFovSlope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const widthDepth = (maxX - minX) / 2 / (0.84 * halfFovSlope * camera.aspect);
      const heightDepth = frontDrop / (0.65 * halfFovSlope);
      const requiredDepth = Math.max(widthDepth, heightDepth);
      const scale = 1 + Math.max(0, requiredDepth - frontDepth) / baseDistance;
      camera.position.set(focus.x, focus.y + rise * scale, focus.z + back * scale);
    }
    camera.lookAt(focus);
    camera.updateMatrixWorld();
  }

  function render(delta, elapsed = state.elapsed) {
    const blend = 1 - Math.exp(-Math.max(0, delta) * 5);
    if (camera.aspect < 1) updateCamera(blend);
    scene.fog.near += ((state.event?.name === 'fog' ? 39 : 44) - scene.fog.near) * blend;
    scene.fog.far += ((state.event?.name === 'fog' ? 105 : 126) - scene.fog.far) * blend;
    terrain.animate(elapsed, state.status === 'victory');
    renderer.render(scene, camera);
  }

  function resize(width, height) {
    renderer.setSize(width, height, false);
    camera.aspect = Math.max(1, width) / Math.max(1, height);
    camera.updateProjectionMatrix();
    updateCamera(1);
  }

  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    return { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2 };
  }

  function reset(nextState) {
    for (const collection of [actors.enemies, actors.bullets, actors.effects, actors.charges]) updateActors(collection, []);
    state = nextState;
    scene.fog.near = 44;
    scene.fog.far = 126;
    updateCamera(1);
    sync();
  }

  function dispose() {
    terrain.dispose();
    disposeObject(scene);
    renderer.dispose();
  }

  resize(canvas?.clientWidth || 1280, canvas?.clientHeight || 720);
  sync();
  return { scene, camera, renderer, actors, sync, render, resize, reset, project, dispose, heightAt: terrain.heightAt };
}
