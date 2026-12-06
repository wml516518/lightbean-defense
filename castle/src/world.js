import * as THREE from 'three';
import { castle, lighthouse, tree } from './models.js';

export const BOUNDS = { x: -7.2, z: -7.5, w: 27.0, d: 27.0 };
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
    this.createBackdrop();
    this.createFires();
    this.createObstacles();
  }

  createTerrain() {
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = grassCanvas.height = 256;
    const context = grassCanvas.getContext('2d');
    context.fillStyle = '#3b5140';
    context.fillRect(0, 0, 256, 256);
    let seed = 31;
    const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let index = 0; index < 600; index++) {
      context.globalAlpha = 0.06 + random() * 0.17;
      context.fillStyle = ['#23382a', '#617850', '#7d7f55', '#2c4835'][index % 4];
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
      new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xb8c59d, roughness: 0.9 }),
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
    const sand = new THREE.Mesh(new THREE.RingGeometry(13.2, 16.1, 72), new THREE.MeshStandardMaterial({ color: 0xa38a61, roughness: 0.92, side: THREE.DoubleSide }));
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(6.5, -0.11, 6);
    this.scene.add(sand);
    const seaGeometry = new THREE.PlaneGeometry(150, 150, 38, 38);
    const seaMaterial = new THREE.MeshStandardMaterial({ color: 0x246274, roughness: 0.6, metalness: 0.1, emissive: 0x12323e, emissiveIntensity: .45 });
    this.sea = new THREE.Mesh(seaGeometry, seaMaterial);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(6, -0.35, 6);
    this.scene.add(this.sea);
    this.foamRings = [];
    for (let index = 0; index < 4; index++) {
      const radius = 15.8 + index * 1.2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + .09 + index * .035, 100), new THREE.MeshBasicMaterial({ color: 0x87c9c7, transparent: true, opacity: .24 - index * .045, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(6.5, -.09, 6);
      this.scene.add(ring);
      this.foamRings.push(ring);
    }
    const base = seaGeometry.attributes.position;
    for (let index = 0; index < base.count; index++) this.seaSegments.push(index);
    const stoneCanvas = document.createElement('canvas');
    stoneCanvas.width = stoneCanvas.height = 128;
    const stone = stoneCanvas.getContext('2d');
    stone.fillStyle = '#655b4d';
    stone.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const x = col * 44 + (row % 2 ? -14 : 4);
        const shade = 78 + ((row * 7 + col * 11) % 24);
        stone.fillStyle = `rgb(${shade + 24}, ${shade + 17}, ${shade + 5})`;
        stone.strokeStyle = '#373a33';
        stone.lineWidth = 3;
        stone.fillRect(x + 2, row * 33 + 2, 38, 28);
        stone.strokeRect(x + 2, row * 33 + 2, 38, 28);
      }
    }
    const pathTexture = new THREE.CanvasTexture(stoneCanvas);
    pathTexture.wrapS = pathTexture.wrapT = THREE.RepeatWrapping;
    pathTexture.colorSpace = THREE.SRGBColorSpace;
    pathTexture.repeat.set(2, 7);
    this.path = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 19, 1, 24),
      new THREE.MeshStandardMaterial({ map: pathTexture, color: 0xc2b39a, roughness: 0.8 }),
    );
    this.path.rotation.x = -Math.PI / 2;
    this.path.position.set(9.7, 0.015, 4.5);
    this.path.receiveShadow = true;
    this.scene.add(this.path);
    const curb = new THREE.MeshStandardMaterial({ color: 0x6d6a5e, roughness: .92 });
    for (let z = -4.1; z < 13.8; z += 1.35) {
      for (const x of [8.12, 11.28]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(.17 + ((z * 13) % .1), 0), curb);
        rock.position.set(x, .06, z);
        rock.rotation.set(z, z * 2, 0);
        rock.castShadow = rock.receiveShadow = true;
        this.scene.add(rock);
      }
    }
  }

  createCastle() {
    this.castle = castle();
    this.castle.position.set(3.3, 0.05, 3.1);
    this.castle.rotation.y = -0.52;
    this.scene.add(this.castle);
    const ward = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.43, 48), new THREE.MeshBasicMaterial({ color: 0xffcf83, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false }));
    ward.rotation.x = -Math.PI / 2;
    ward.position.set(2.1, .04, 5.2);
    this.scene.add(ward);
  }

  createBackdrop() {
    this.lighthouse = lighthouse();
    this.lighthouse.position.set(-4.2, -1.15, -5.8);
    this.lighthouse.rotation.y = -.12;
    this.lighthouse.scale.setScalar(.92);
    this.scene.add(this.lighthouse);
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x28363b, roughness: 1, flatShading: true });
    for (let index = 0; index < 9; index++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + index % 3 * .55, 0), rockMaterial);
      rock.position.set(-12 + index * 4.5, -1.1 - (index % 2) * .6, -12 - (index % 3) * 2.4);
      rock.rotation.set(index * .4, index, index * .2);
      this.scene.add(rock);
    }
  }

  createFires() {
    for (const [x, z, scale] of [[0.2, 7.4, 1], [10.8, 0.4, .88], [-2.5, 2.6, .78]]) {
      const post = new THREE.Group();
      const iron = new THREE.MeshStandardMaterial({ color: 0x27323a, roughness: .65, metalness: .35 });
      const flame = new THREE.MeshStandardMaterial({ color: 0xffbd6a, emissive: 0xff7b22, emissiveIntensity: 3 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.045, .07, 2.2, 8), iron);
      pole.position.y = 1.1;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.28, .34, 4), iron);
      cap.position.y = 2.27;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), flame);
      glow.position.y = 2.08;
      post.add(pole, cap, glow);
      post.position.set(x, 0, z);
      post.scale.setScalar(scale);
      this.scene.add(post);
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
    this.foamRings.forEach((ring, index) => {
      ring.scale.setScalar(1 + Math.sin(time * .8 - index * .65) * .012);
      ring.material.opacity = .18 - index * .03 + Math.sin(time * .9 - index) * .05;
    });
    for (const lantern of this.lanterns) lantern.light.intensity = lantern.base * (0.78 + Math.sin(time * 5 + lantern.phase) * 0.13);
    if (this.lighthouse) this.lighthouse.userData.lamp.intensity = 16 + Math.sin(time * 1.5) * 2;
    const tone = {
      dusk: { fog: 0x0c202b, sky: 0x07131d },
      rain: { fog: 0x0a1a23, sky: 0x050f16 },
      storm: { fog: 0x07121a, sky: 0x03090e },
    }[weather] || { fog: 0x0c202b, sky: 0x07131d };
    this.scene.fog.color.setHex(tone.fog);
    this.scene.background.setHex(tone.sky);
  }
}
