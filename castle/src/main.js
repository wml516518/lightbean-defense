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
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x081420);
scene.fog = new THREE.FogExp2(0x122431, 0.016);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 180);
camera.position.set(8, 27, 27);
camera.lookAt(8, 0, 5);

const sun = new THREE.DirectionalLight(0xa9bcf2, 2.4);
sun.position.set(-12, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 18, top: 16, bottom: -14, near: 1, far: 70 });
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, new THREE.HemisphereLight(0x86a4d6, 0x28342b, 1.1));
const warm = new THREE.PointLight(0xffb465, 9, 13, 2);
warm.position.set(3.4, 1.7, 3.2);
scene.add(warm);

const game = new GuardGame(scene, camera);
const hud = bindHud(game);
if (import.meta.env.DEV) window.__castleGame = game;

function resize() {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  if (camera.aspect < .75) camera.position.set(8, 44, 43);
  else if (camera.aspect < 1) camera.position.set(8, 35, 34);
  else camera.position.set(8, 27, 27);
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
