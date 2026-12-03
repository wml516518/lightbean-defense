import * as THREE from 'three';
import { castle, tree } from './models.js';

export const BOUNDS = { x: -7.2, z: -2.5, w: 17.5, d: 16.5 };
export const SPAWN_POINTS = [
  [18.5, -3.2], [19.2, 1.2], [17.5, 5.1],
  [14.8, 8.5], [9.6, 10.6], [4.2, 11.2],
  [-3.5, 10.4], [-6.8, 7.5],
];
export const OBSTACLES = [
  { x: 9, z: -2, r: 0.55 }, { x: 11, z: 4, r: 0.5 }, { x: 6, z: 7, r: 0.62 },
  { x: 1, z: -1, r: 0.48 }, { x: 13.8, z: 7.6, r: 0.52 }, { x: -3.2, z: 0.2, r: 0.5 },
];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.lanterns = [];
    this.seaSegments = [];
    this.createTerrain();
    this.createCastle();
    this.createFires();
    this.createObstacles();
  }

  createTerrain() {
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = grassCanvas.height = 256;
    const context = grassCanvas.getContext('2d');
    context.fillStyle = '#33463a';
    context.fillRect(0, 0, 256, 256);
    let seed = 31;
    const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let index = 0; index < 600; index++) {
      context.globalAlpha = 0.06 + random() * 0.17;
      context.fillStyle = ['#1e3027', '#536249', '#656f4d', '#233929'][index % 4];
      context.beginPath();
      context.ellipse(random() * 256, random() * 256, 2 + random() * 11, 1 + random() * 5, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    const grassTexture = new THREE.CanvasTexture(grassCanvas);
    grassTexture.wrapS = grassTexture.wrapT = THREE.RepeatWrapping;
    grassTexture.colorSpace = THREE.SRGBColorSpace;
    grassTexture.repeat.set(7, 7);
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 13.3, 2.2, 72),
      new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xd6dbbe, roughness: 0.9 }),
    );
    island.position.set(6.5, -1.12, 6);
    island.receiveShadow = true;
    this.scene.add(island);
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(13.3, 10.5, 1.8, 72),
      new THREE.MeshStandardMaterial({ color: 0x5a5347, roughness: 1 }),
    );
    cliff.position.set(6.5, -3.1, 6);
    this.scene.add(cliff);
    const sand = new THREE.Mesh(new THREE.RingGeometry(13.2, 16.1, 72), new THREE.MeshStandardMaterial({ color: 0x84795d, roughness: 0.92, side: THREE.DoubleSide }));
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(6.5, -0.11, 6);
    this.scene.add(sand);
    const seaGeometry = new THREE.PlaneGeometry(150, 150, 38, 38);
    const seaMaterial = new THREE.MeshStandardMaterial({ color: 0x184d5e, roughness: 0.14, metalness: 0.55, transparent: true, opacity: 0.94 });
    this.sea = new THREE.Mesh(seaGeometry, seaMaterial);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(6, -0.35, 6);
    this.scene.add(this.sea);
    const base = seaGeometry.attributes.position;
    for (let index = 0; index < base.count; index++) this.seaSegments.push(index);
    this.path = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 19, 1, 24),
      new THREE.MeshStandardMaterial({ color: 0x6f675a, roughness: 0.78 }),
    );
    this.path.rotation.x = -Math.PI / 2;
    this.path.position.set(9.7, 0.015, 4.5);
    this.path.receiveShadow = true;
    this.scene.add(this.path);
  }

  createCastle() {
    this.castle = castle();
    this.castle.position.set(3.3, 0.05, 3.1);
    this.castle.rotation.y = -0.52;
    this.scene.add(this.castle);
  }

  createFires() {
    for (const [x, z, scale] of [[0.2, 7.4, 1], [10.8, 0.4, .88], [-2.5, 2.6, .78]]) {
      const light = new THREE.PointLight(0xffb267, 8, 9, 2);
      light.position.set(x, 1.7, z);
      this.scene.add(light);
      this.lanterns.push({ light, base: 8, phase: x + z });
    }
  }

  createObstacles() {
    for (const obstacle of OBSTACLES) {
      const item = tree(2.7 + obstacle.r * 0.6, obstacle.x * 47 + obstacle.z);
      item.position.set(obstacle.x, 0, obstacle.z);
      item.rotation.y = obstacle.x * 2.1;
      this.scene.add(item);
    }
    for (let index = 0; index < 18; index++) {
      const angle = index / 18 * Math.PI * 2 + 0.3;
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38 + index % 3 * 0.16, 0), new THREE.MeshStandardMaterial({ color: 0x5e594e, roughness: 1, flatShading: true }));
      rock.position.set(6.5 + Math.cos(angle) * 14.3, 0.18, 6 + Math.sin(angle) * 14.1);
      rock.rotation.set(index, index * 1.7, index * 0.8);
      rock.castShadow = rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }

  update(time, weather = 'dusk') {
    const position = this.sea.geometry.attributes.position;
    for (const index of this.seaSegments) {
      const x = position.getX(index);
      const y = position.getY(index);
      position.setZ(index, Math.sin(x * 0.22 + time * 1.4) * 0.13 + Math.sin(y * 0.31 - time * 0.9) * 0.08);
    }
    position.needsUpdate = true;
    this.sea.geometry.computeVertexNormals();
    for (const lantern of this.lanterns) lantern.light.intensity = lantern.base * (0.78 + Math.sin(time * 5 + lantern.phase) * 0.13);
    const tone = {
      dusk: { fog: 0x122431, sky: 0x081420, sun: 0xa9bcf2, exposure: 1.15 },
      rain: { fog: 0x101c25, sky: 0x070f15, sun: 0x7f92b4, exposure: 1.02 },
      storm: { fog: 0x0a1218, sky: 0x04090e, sun: 0x637389, exposure: .92 },
    }[weather] || { fog: 0x122431, sky: 0x081420, sun: 0xa9bcf2, exposure: 1.15 };
    this.scene.fog.color.setHex(tone.fog);
    this.scene.background.setHex(tone.sky);
  }
}
