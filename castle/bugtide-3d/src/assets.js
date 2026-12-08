import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createAssetScheduler } from './asset-scheduler.js';

const sources = {
  hero: 'hero',
  worker: 'worker',
  swift: 'swift',
  armor: 'armor',
  swarm: 'swarm',
  tunneler: 'tunneler',
  racer: 'racer',
  crystal: 'crystal',
  mite: 'mite',
  weaver: 'weaver',
  boss: 'boss',
  lighthouse: 'lighthouse',
  'keeper-cottage': 'keeper-cottage',
  'relay-station': 'relay-station',
  'dock-terrace': 'dock-terrace',
  'evacuation-vessel': 'evacuation-vessel',
  shipwreck: 'shipwreck',
  rocks: 'rocks',
};

const cache = new Map();
const cachedResources = new WeakSet();
const scheduler = createAssetScheduler();
const scenery = new Set(['lighthouse', 'keeper-cottage', 'relay-station', 'dock-terrace', 'evacuation-vessel', 'shipwreck', 'rocks']);
let loader;

export function isCachedAssetResource(resource) {
  return cachedResources.has(resource);
}

export function loadAsset(name) {
  if (typeof window === 'undefined' || !sources[name]) return Promise.resolve(null);
  if (!cache.has(name)) {
    if (!loader) {
      const draco = new DRACOLoader();
      draco.setDecoderPath(new URL('../models/draco/', window.location.href).href);
      draco.setWorkerLimit(1);
      loader = new GLTFLoader().setDRACOLoader(draco);
    }
    const url = new URL(`../models/${sources[name]}.glb`, window.location.href);
    url.searchParams.set('v', typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'development');
    cache.set(name, scheduler.enqueue(scenery.has(name) ? 'background' : 'critical', () => loader.loadAsync(url.href)).catch(error => {
      console.warn(`Could not load Blender asset: ${name}`, error);
      return null;
    }));
  }
  return cache.get(name);
}

export function cloneAsset(source, cloneMaterials = false) {
  if (!source) return null;
  const scene = source.clone(true);
  scene.traverse(object => {
    if (!object.isMesh) return;
    cachedResources.add(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(material => cachedResources.add(material));
    object.castShadow = true;
    object.receiveShadow = true;
    if (!cloneMaterials) return;
    object.material = Array.isArray(object.material)
      ? object.material.map(material => material.clone())
      : object.material.clone();
  });
  return scene;
}

export function mountAsset(name, parent, fallback, options = {}) {
  loadAsset(name).then(gltf => {
    const model = cloneAsset(gltf?.scene, options.cloneMaterials);
    if (!model) return;
    if (options.scale) model.scale.setScalar(options.scale);
    if (options.position) model.position.set(...options.position);
    if (options.rotation) model.rotation.set(...options.rotation);
    parent.add(model);
    if (fallback) fallback.visible = false;
    options.onReady?.(model);
  });
}
