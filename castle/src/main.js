import * as THREE from 'three';
import { GuardGame } from './game.js';
import { bindHud } from './ui.js';

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x081420);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07131d);
scene.fog = new THREE.FogExp2(0x0c202b, 0.0135);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 180);
camera.position.set(8.2, 22.5, 25.5);
camera.lookAt(7.7, 0.2, 4.8);

const sun = new THREE.DirectionalLight(0xb9c8ff, 3);
sun.position.set(-12, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 18, top: 16, bottom: -14, near: 1, far: 70 });
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, new THREE.HemisphereLight(0x86a4d6, 0x28342b, 1.1));
const moonRim = new THREE.DirectionalLight(0x5f9bc8, 1.6);
moonRim.position.set(16, 10, -20);
scene.add(moonRim);
const warm = new THREE.PointLight(0xffb465, 9, 13, 2);
warm.position.set(3.4, 1.7, 3.2);
scene.add(warm);

const moonCanvas = document.createElement('canvas');
moonCanvas.width = moonCanvas.height = 256;
const moonContext = moonCanvas.getContext('2d');
const moonGlow = moonContext.createRadialGradient(128, 128, 20, 128, 128, 126);
moonGlow.addColorStop(0, 'rgba(246,240,215,.98)');
moonGlow.addColorStop(.42, 'rgba(216,226,225,.94)');
moonGlow.addColorStop(.6, 'rgba(167,194,210,.34)');
moonGlow.addColorStop(1, 'rgba(92,140,170,0)');
moonContext.fillStyle = moonGlow;
moonContext.fillRect(0, 0, 256, 256);
const moonTexture = new THREE.CanvasTexture(moonCanvas);
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture, transparent: true, opacity: .8, depthWrite: false, fog: false }));
moon.position.set(18, 17, -30);
moon.scale.set(11, 11, 1);
scene.add(moon);

const starPositions = new Float32Array(240 * 3);
for (let index = 0; index < 240; index++) {
  starPositions[index * 3] = -45 + Math.random() * 110;
  starPositions[index * 3 + 1] = 10 + Math.random() * 34;
  starPositions[index * 3 + 2] = -50
    + Math.random() * 20;
}
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xbcd8e4, size: .16, transparent: true, opacity: .58, fog: false })));

const game = new GuardGame(scene, camera);
const hud = bindHud(game);
window.__castleGame = game;

function resize() {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  if (camera.aspect < .75) camera.position.set(8, 38, 41);
  else if (camera.aspect < 1) camera.position.set(8, 30.5, 34);
  else camera.position.set(8.2, 22.5, 25.5);
  camera.lookAt(8, 0, 5);
  camera.updateProjectionMatrix();
}

let previous = performance.now();
function frame(now) {
  const delta = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  game.update(delta, now / 1000);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
