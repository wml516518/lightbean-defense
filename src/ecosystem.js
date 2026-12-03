import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const sphereGeometry = new THREE.SphereGeometry(1, 24, 16);
const materialCache = new Map();
const coloredMaterial = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  roughness: 0.68,
  metalness: 0.02,
  clearcoat: 0.12,
  clearcoatRoughness: 0.58,
});
let sandTexture;

const PALETTES = [
  { shirt: 0xc17755, shorts: 0x3e5661, skin: 0xc98d68, hair: 0x2a201a, shoes: 0x3b3028 },
  { shirt: 0x88a18a, shorts: 0x565246, skin: 0xb97b55, hair: 0x4c382b, shoes: 0x514434 },
  { shirt: 0xd0b180, shorts: 0x344b5c, skin: 0xd2a078, hair: 0x171414, shoes: 0x4a392e },
  { shirt: 0xb55243, shorts: 0x4b4d52, skin: 0x9d694e, hair: 0x33231c, shoes: 0x3c2e27 },
];

function skin(color, roughness = 0.62, metalness = 0.05, extra = {}) {
  const key = `${color}:${roughness}:${metalness}:${JSON.stringify(extra)}`;
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...extra }));
  }
  return materialCache.get(key);
}

function part(geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  return [material, geometry, position, scale, rotation];
}

function shade(geometry, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  return [geometry, color, position, scale, rotation];
}

function mergeSurface(parts) {
  const surfaces = new Map();
  for (const [material, geometry, position, scale, rotation] of parts) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(...position);
    object.scale.set(...scale);
    object.rotation.set(...rotation);
    object.updateMatrix();
    const clone = geometry.clone().applyMatrix4(object.matrix);
    if (!surfaces.has(material)) surfaces.set(material, []);
    surfaces.get(material).push(clone.index ? clone.toNonIndexed() : clone);
  }
  const group = new THREE.Group();
  for (const [material, geometries] of surfaces) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries, false), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function mergeColored(parts) {
  const geometries = [];
  for (const [source, color, position, scale, rotation] of parts) {
    const object = new THREE.Mesh(source);
    object.position.set(...position);
    object.scale.set(...scale);
    object.rotation.set(...rotation);
    object.updateMatrix();
    const geometry = (source.index ? source.toNonIndexed() : source.clone()).applyMatrix4(object.matrix);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3) {
      colors[index] = tint.r;
      colors[index + 1] = tint.g;
      colors[index + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometries.push(geometry);
  }
  const mesh = new THREE.Mesh(mergeGeometries(geometries, false), coloredMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function lathe(profile, segments = 32) {
  return new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), segments);
}

function makeSandTexture() {
  if (sandTexture) return sandTexture;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const grain = Math.sin(x * 1.73 + y * 2.41) * 9 + Math.sin(x * 0.17 - y * 0.31) * 13;
      const speck = Math.sin(x * 7.3 + y * 3.9) > 0.93 ? 24 : 0;
      const offset = (y * size + x) * 4;
      data[offset] = 159 + grain + speck;
      data[offset + 1] = 143 + grain * 0.86 + speck;
      data[offset + 2] = 111 + grain * 0.62 + speck * 0.8;
      data[offset + 3] = 255;
    }
  }
  sandTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  sandTexture.colorSpace = THREE.SRGBColorSpace;
  sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping;
  sandTexture.repeat.set(3.2, 2.2);
  sandTexture.needsUpdate = true;
  return sandTexture;
}

function lodFrom(detailed, simple, distance = 44) {
  const lod = new THREE.LOD();
  lod.addLevel(detailed, 0);
  lod.addLevel(simple, distance);
  return lod;
}

function createDolphin() {
  const blue = skin(0x6c8d99, 0.34, 0.06, { clearcoat: 0.68, clearcoatRoughness: 0.22 });
  const pale = skin(0xd6d7cc, 0.48, 0.03, { clearcoat: 0.28 });
  const eye = skin(0x05090b, 0.14, 0.1, { clearcoat: 1 });
  const source = mergeSurface([
    part(lathe([[0, -1.2], [0.06, -1.08], [0.17, -0.78], [0.28, -0.4], [0.36, -0.04], [0.365, 0.32], [0.31, 0.63], [0.22, 0.86], [0.11, 1.01], [0.018, 1.08]], 40), blue, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(sphereGeometry, pale, [0, -0.095, 0.22], [0.275, 0.105, 0.76]),
    part(sphereGeometry, blue, [0, 0.09, 0.74], [0.2, 0.15, 0.31]),
    part(sphereGeometry, pale, [0, -0.07, 1.01], [0.12, 0.06, 0.28]),
    part(new THREE.ConeGeometry(0.18, 0.58, 10), blue, [0, 0.3, -0.13], [0.45, 1, 1], [0.18, 0, 0]),
    part(new THREE.ConeGeometry(0.13, 0.54, 7), blue, [0.31, -0.08, 0.28], [0.22, 0.8, 1], [0.1, 0, -1.02]),
    part(new THREE.ConeGeometry(0.13, 0.54, 7), blue, [-0.31, -0.08, 0.28], [0.22, 0.8, 1], [0.1, 0, 1.02]),
    part(sphereGeometry, eye, [0.255, 0.085, 0.68], [0.035, 0.041, 0.028]),
    part(sphereGeometry, eye, [-0.255, 0.085, 0.68], [0.035, 0.041, 0.028]),
  ]);
  const flukeShape = new THREE.Shape();
  flukeShape.moveTo(0, 0);
  flukeShape.lineTo(0.5, 0.2);
  flukeShape.lineTo(0.33, -0.04);
  flukeShape.lineTo(0.08, -0.16);
  flukeShape.lineTo(0, -0.23);
  flukeShape.lineTo(-0.08, -0.16);
  flukeShape.lineTo(-0.33, -0.04);
  flukeShape.lineTo(-0.5, 0.2);
  flukeShape.lineTo(0, 0);
  const flukeGeometry = new THREE.ExtrudeGeometry(flukeShape, { depth: 0.055, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.015, bevelThickness: 0.012, curveSegments: 4 });
  const fluke = mergeSurface([part(flukeGeometry, blue, [0, 0.01, -1.08], [1, 1, 1], [-Math.PI / 2, 0, 0])]);
  fluke.name = 'tail-fluke';
  source.add(fluke);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.62, 16), blue);
  beak.name = 'beak';
  beak.position.set(0, 0.005, 1.17);
  beak.scale.set(0.74, 0.62, 1);
  beak.rotation.x = Math.PI / 2;
  beak.castShadow = true;
  source.add(beak);
  source.children[0].name = 'dolphin-body';
  const simple = mergeSurface([
    part(lathe([[0, -1.08], [0.17, -0.78], [0.3, -0.35], [0.35, 0.28], [0.23, 0.78], [0.03, 1.02]], 14), blue, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.18, 0.5, 6), blue, [0, 0.29, -0.1], [0.42, 1, 1]),
  ]);
  simple.children[0].name = 'tail-fluke';
  const lod = lodFrom(source, simple);
  lod.userData = { species: 'dolphin', offsets: [6.2, 2.2, 9.4], period: 12.8, swimSpeed: 0.33, speed: 0.33, phase: 0 };
  return lod;
}

function createShark() {
  const slate = skin(0x52656d, 0.42, 0.08, { clearcoat: 0.32 });
  const belly = skin(0xb7beb4, 0.6, 0.03);
  const eye = skin(0x0c1114, 0.18, 0.1);
  const dark = skin(0x26343a, 0.58, 0.04);
  const source = mergeSurface([
    part(lathe([[0, -1.5], [0.06, -1.32], [0.21, -0.92], [0.35, -0.34], [0.39, 0.15], [0.32, 0.58], [0.17, 0.9], [0.035, 1.06]], 36), slate, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(sphereGeometry, belly, [0, -0.11, 0.18], [0.27, 0.11, 0.72]),
    part(new THREE.ConeGeometry(0.2, 0.5, 8), slate, [0.37, -0.045, 0.22], [0.44, 0.24, 1], [0, 0, -0.38]),
    part(new THREE.ConeGeometry(0.2, 0.5, 8), slate, [-0.37, -0.045, 0.22], [0.44, 0.24, 1], [0, 0, 0.38]),
    part(sphereGeometry, eye, [0.305, 0.13, 0.62], [0.037, 0.031, 0.027]),
    part(sphereGeometry, eye, [-0.305, 0.13, 0.62], [0.037, 0.031, 0.027]),
  ]);
  const tail = mergeSurface([
    part(new THREE.ConeGeometry(0.22, 0.92, 5), slate, [0, 0.2, -1.22], [0.32, 0.85, 1], [0.16, 0, 0.6]),
    part(new THREE.ConeGeometry(0.18, 0.7, 5), slate, [0, -0.15, -1.22], [0.28, 0.7, 1], [-0.22, 0, -0.48]),
  ]);
  tail.name = 'shark-tail';
  source.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 4), slate);
  fin.name = 'dorsal-fin';
  fin.position.set(0, 0.5, -0.08);
  fin.scale.set(0.5, 1, 1);
  fin.rotation.x = 0.22;
  fin.castShadow = true;
  source.add(fin);
  const gills = mergeSurface([
    part(new THREE.BoxGeometry(0.012, 0.16, 0.014), dark, [0.34, 0.06, 0.38], [1, 1, 1], [0.1, 0.08, -0.18]),
    part(new THREE.BoxGeometry(0.012, 0.17, 0.014), dark, [0.35, 0.055, 0.45], [1, 1, 1], [0.1, 0.08, -0.18]),
    part(new THREE.BoxGeometry(0.012, 0.16, 0.014), dark, [0.355, 0.05, 0.52], [1, 1, 1], [0.1, 0.08, -0.18]),
    part(new THREE.BoxGeometry(0.012, 0.16, 0.014), dark, [-0.34, 0.06, 0.38], [1, 1, 1], [0.1, -0.08, 0.18]),
    part(new THREE.BoxGeometry(0.012, 0.17, 0.014), dark, [-0.35, 0.055, 0.45], [1, 1, 1], [0.1, -0.08, 0.18]),
    part(new THREE.BoxGeometry(0.012, 0.16, 0.014), dark, [-0.355, 0.05, 0.52], [1, 1, 1], [0.1, -0.08, 0.18]),
  ]);
  gills.name = 'gills';
  source.add(gills);
  source.children[0].name = 'shark-body';
  const simple = mergeSurface([
    part(lathe([[0, -1.4], [0.25, -0.64], [0.37, 0.24], [0.03, 1.06]], 12), slate, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.3, 0.7, 4), slate, [0, 0.45, -0.1], [0.48, 1, 1], [0.24, 0, 0]),
  ]);
  simple.children[0].name = 'shark-tail';
  const lod = lodFrom(source, simple, 48);
  lod.userData = { species: 'shark', swimSpeed: 0.17, speed: 0.17, phase: 0 };
  return lod;
}

function createWhale() {
  const blue = skin(0x698993, 0.58, 0.03, { clearcoat: 0.14, clearcoatRoughness: 0.6 });
  const pale = skin(0xc0c4ba, 0.68, 0.02);
  const dark = skin(0x22343c, 0.52, 0.07);
  const eye = skin(0x070c0e, 0.16, 0.08);
  const source = mergeSurface([
    part(lathe([[0, -2.72], [0.14, -2.35], [0.5, -1.72], [0.92, -0.67], [1.08, 0.44], [0.95, 1.46], [0.74, 2.2], [0.62, 2.48], [0.38, 2.62], [0.12, 2.65]], 44), blue, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(sphereGeometry, pale, [0, -0.29, 0.2], [0.91, 0.25, 1.88]),
    part(sphereGeometry, pale, [0, -0.22, 1.36], [0.6, 0.22, 1.12]),
    part(new THREE.ConeGeometry(0.3, 1.55, 8), blue, [0.63, -0.16, 0.54], [0.25, 1, 1.4], [0, 0, -Math.PI / 2]),
    part(new THREE.ConeGeometry(0.3, 1.55, 8), blue, [-0.63, -0.16, 0.54], [0.25, 1, 1.4], [0, 0, Math.PI / 2]),
    part(new THREE.ConeGeometry(0.24, 0.65, 5), dark, [0, 0.86, -0.72], [0.55, 0.7, 1], [0.36, 0, 0]),
    part(sphereGeometry, dark, [0.22, 1.07, 1.62], [0.085, 0.026, 0.13]),
    part(sphereGeometry, dark, [-0.22, 1.07, 1.62], [0.085, 0.026, 0.13]),
    part(sphereGeometry, dark, [0.2, 0.61, 2.22], [0.075, 0.045, 0.075]),
    part(sphereGeometry, dark, [-0.2, 0.61, 2.22], [0.075, 0.045, 0.075]),
    part(sphereGeometry, dark, [0.44, 0.48, 2.1], [0.06, 0.04, 0.06]),
    part(sphereGeometry, dark, [-0.44, 0.48, 2.1], [0.06, 0.04, 0.06]),
    part(sphereGeometry, eye, [0.84, 0.18, 0.62], [0.055, 0.043, 0.034]),
    part(sphereGeometry, eye, [-0.84, 0.18, 0.62], [0.055, 0.043, 0.034]),
    part(new THREE.CapsuleGeometry(0.012, 0.72, 3, 6), dark, [0.78, -0.14, 1.34], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.CapsuleGeometry(0.012, 0.72, 3, 6), dark, [-0.78, -0.14, 1.34], [1, 1, 1], [Math.PI / 2, 0, 0]),
  ]);
  source.children[0].name = 'whale-body';
  const baleen = new THREE.Mesh(sphereGeometry, dark);
  baleen.name = 'baleen-line';
  baleen.position.set(0, 0.08, 1.76);
  baleen.scale.set(0.44, 0.11, 0.2);
  baleen.castShadow = true;
  source.add(baleen);
  const flukeShape = new THREE.Shape();
  flukeShape.moveTo(0, 0);
  flukeShape.lineTo(1.08, 0.42);
  flukeShape.lineTo(0.62, -0.02);
  flukeShape.lineTo(0.12, -0.2);
  flukeShape.lineTo(0, -0.29);
  flukeShape.lineTo(-0.12, -0.2);
  flukeShape.lineTo(-0.62, -0.02);
  flukeShape.lineTo(-1.08, 0.42);
  flukeShape.lineTo(0, 0);
  const flukeGeometry = new THREE.ExtrudeGeometry(flukeShape, { depth: 0.085, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.02, bevelThickness: 0.016, curveSegments: 4 });
  const fluke = mergeSurface([part(flukeGeometry, dark, [0, 0.01, -2.33], [1, 1, 1], [-Math.PI / 2, 0, 0])]);
  fluke.name = 'whale-fluke';
  source.add(fluke);
  const pleats = mergeSurface([
    part(new THREE.CapsuleGeometry(0.015, 1.05, 3, 6), pale, [0, -0.08, 1.1], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.CapsuleGeometry(0.013, 0.86, 3, 6), pale, [0.12, -0.07, 1.12], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.CapsuleGeometry(0.013, 0.86, 3, 6), pale, [-0.12, -0.07, 1.12], [1, 1, 1], [Math.PI / 2, 0, 0]),
  ]);
  pleats.name = 'throat-pleats';
  source.add(pleats);
  source.scale.set(1.15, 1.15, 1.65);
  const simple = mergeSurface([
    part(lathe([[0, -2.5], [0.5, -1.6], [1.07, 0.4], [0.38, 2.2], [0.08, 2.55]], 14), blue, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.32, 1.5, 5), blue, [0, 0.02, -2.35], [0.45, 0.3, 1], [0, 0, 0.7]),
  ]);
  simple.children[0].name = 'whale-fluke';
  simple.scale.set(1.15, 1.15, 1.65);
  const lod = lodFrom(source, simple, 75);
  lod.userData = { species: 'whale', swimSpeed: 0.085, speed: 0.085, phase: 0 };
  return lod;
}

function createAnimal(species, phase, traits) {
  const lod = { dolphin: createDolphin, shark: createShark, whale: createWhale }[species]();
  Object.assign(lod.userData, traits, { phase });
  return lod;
}

export function createOcean(lightweight = false) {
  const widthSegments = lightweight ? 96 : 176;
  const geometry = new THREE.PlaneGeometry(360, 360, widthSegments, lightweight ? 96 : 176);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      tint: { value: new THREE.Color(0x1b4853) },
      deep: { value: new THREE.Color(0x051b27) },
      shallow: { value: new THREE.Color(0x3f7c79) },
      sky: { value: new THREE.Color(0x536572) },
      sunDirection: { value: new THREE.Vector3(0.45, 0.74, -0.2).normalize() },
      wind: { value: 0.45 },
      foam: { value: 0.38 },
    },
    vertexShader: `
      uniform float time;
      uniform float wind;
      varying vec3 world;
      varying float shore;
      varying float crest;
      float wave(vec2 point, float direction, float frequency, float phase) {
        return sin(dot(point, vec2(cos(direction), sin(direction))) * frequency + time * (0.62 + wind * 0.3) + phase);
      }
      void main() {
        vec3 displaced = position;
        vec2 surfacePoint = displaced.xy;
        float islandRadius = length(surfacePoint / vec2(14.65, 10.95));
        float calmer = mix(0.42, 1.0, smoothstep(1.0, 1.42, islandRadius));
        float layers = wave(surfacePoint, 0.65, 0.31, 0.0) * 0.3;
        layers += wave(surfacePoint, -1.3, 0.58, 2.1) * 0.13;
        layers += wave(surfacePoint, 2.8, 1.17, 4.4) * 0.06;
        layers += wave(surfacePoint, 0.1, 3.4, 1.1) * 0.025 * wind;
        displaced.z = layers * calmer;
        crest = smoothstep(0.18, 0.52, layers) * smoothstep(1.04, 1.48, islandRadius);
        shore = islandRadius;
        vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
        world = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec3 tint;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 sky;
      uniform vec3 sunDirection;
      uniform float wind;
      uniform float foam;
      varying vec3 world;
      varying float shore;
      varying float crest;
      float hash21(vec2 point) {
        return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 point) {
        vec2 cell = floor(point);
        vec2 local = fract(point);
        local = local * local * (3.0 - 2.0 * local);
        return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), local.x),
          mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), local.x), local.y);
      }
      float waterHeight(vec2 point) {
        float t = time * (0.62 + wind * 0.3);
        float broad = sin(point.x * 0.72 + point.y * 0.34 + t * 0.8) * 0.42;
        broad += sin(point.x * -0.43 + point.y * 0.82 + t * 0.57) * 0.27;
        broad += sin(point.x * 1.64 + point.y * 1.21 - t * 1.15) * 0.12;
        return broad + noise(point * 0.64 + vec2(t * 0.06, -t * 0.035)) * 0.075;
      }
      void main() {
        vec2 point = world.xz;
        float epsilon = 0.075;
        float dx = waterHeight(point + vec2(epsilon, 0.0)) - waterHeight(point - vec2(epsilon, 0.0));
        float dz = waterHeight(point + vec2(0.0, epsilon)) - waterHeight(point - vec2(0.0, epsilon));
        vec3 normal = normalize(vec3(-dx * 2.5, 1.0, -dz * 2.5));
        vec3 view = normalize(cameraPosition - world);
        float fresnel = pow(1.0 - max(dot(view, normal), 0.0), 2.0);
        vec3 light = normalize(sunDirection);
        vec3 reflected = reflect(-light, normal);
        float specular = pow(max(dot(reflected, view), 0.0), 64.0) * (0.11 + wind * 0.045);
        float horizon = smoothstep(0.34, 1.7, shore);
        vec3 color = mix(shallow * 0.68, deep, horizon * 0.68);
        color = mix(color, tint, 0.18 + 0.18 * smoothstep(0.9, 2.4, shore));
        color = mix(color, sky * 0.31, clamp(fresnel * 0.42, 0.0, 0.36));
        float ripple = waterHeight(point) * 0.07;
        color *= 0.9 + ripple;
        float streakNoise = noise(point * vec2(0.18, 1.4) + vec2(time * 0.035, -time * 0.08));
        float glint = pow(max(0.0, sin(point.x * 2.3 + streakNoise * 3.1 + time * 0.8) * normal.y), 18.0);
        glint *= smoothstep(0.48, 0.88, noise(point * 1.7 + time * 0.08));
        color += glint * (0.018 + specular * 1.6) * vec3(0.78, 0.66, 0.42);
        float sunBand = pow(max(dot(reflect(-view, normal), light), 0.0), 5.0);
        color += sunBand * (0.026 + wind * 0.012) * vec3(0.58, 0.44, 0.22);
        float laceNoise = noise(point * 2.8 + vec2(time * 0.1, -time * 0.13));
        float shoreline = smoothstep(0.972, 1.004, shore) * (1.0 - smoothstep(1.035, 1.095, shore));
        float lace = smoothstep(0.46, 0.68, laceNoise + shoreline * 0.2);
        float breakers = 0.58 + 0.42 * sin(point.x * 2.7 + sin(point.y * 1.9) + time * 1.2);
        color = mix(color, vec3(0.52, 0.66, 0.62), shoreline * lace * breakers * foam * 0.2);
        color = mix(color, vec3(0.66, 0.76, 0.7), crest * (0.008 + foam * 0.016));
        float shallowGlow = (1.0 - smoothstep(0.88, 1.22, shore)) * 0.075;
        color += shallowGlow * vec3(0.16, 0.24, 0.2);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const sea = new THREE.Mesh(geometry, material);
  sea.name = 'sea';
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -1.58;
  sea.castShadow = false;
  const foamGroup = new THREE.Group();
  foamGroup.name = 'shore-foam';
  const foam = [];
  const group = new THREE.Group();
  group.name = 'ocean';
  group.add(sea, foamGroup);
  group.geometry = geometry;
  group.material = material;
  group.foam = foam;
  group.foamGroup = foamGroup;
  return group;
}

function createWake(length, color, opacity) {
  const wake = new THREE.Group();
  wake.name = 'surface-wake';
  const decalMaterial = new THREE.ShaderMaterial({
    uniforms: {
      opacity: { value: opacity },
      time: { value: 0 },
      strength: { value: 1 },
      tint: { value: new THREE.Color(color) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 surface;
      void main() {
        surface = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float opacity;
      uniform float time;
      uniform float strength;
      uniform vec3 tint;
      varying vec2 surface;
      float hash21(vec2 point) {
        return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
      }
      float foamNoise(vec2 point) {
        vec2 cell = floor(point);
        vec2 local = fract(point);
        local = local * local * (3.0 - 2.0 * local);
        return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), local.x),
          mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), local.x), local.y);
      }
      void main() {
        float forward = 1.0 - surface.y;
        float center = 1.0 - abs(surface.x - 0.5) * 2.0;
        float wakeFoam = smoothstep(0.18, 0.84, center * (0.72 + forward * 0.28));
        float streak = foamNoise(vec2(surface.x * 4.2, surface.y * 5.5 - time * 0.45));
        float breakers = foamNoise(vec2(surface.x * 8.5, surface.y * 12.0 - time * 0.7));
        float foamPattern = smoothstep(0.34, 0.82, streak * 0.68 + breakers * 0.32 + forward * 0.18);
        float chevron = pow(max(0.0, 1.0 - abs(surface.x - 0.5) * 3.2 - forward * 0.2), 2.2);
        float trailFade = smoothstep(0.0, 0.22, forward) * pow(1.0 - forward, 1.6);
        float alpha = wakeFoam * foamPattern * trailFade * (0.14 + chevron * 0.22) * opacity * strength;
        vec3 color = tint * (0.86 + foamPattern * 0.24);
        gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.58));
      }`,
  });
  const geometry = new THREE.PlaneGeometry(1, length, 16, 42);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -length / 2);
  const decal = new THREE.Mesh(geometry, decalMaterial);
  decal.name = 'wake-decal';
  decal.renderOrder = 2;
  decal.frustumCulled = false;
  wake.add(decal);
  wake.userData = { length, opacity, decal, material: decalMaterial };
  wake.visible = false;
  return wake;
}

export function createMarineLife(lightweight = false) {
  const marine = new THREE.Group();
  marine.name = 'marine-life';
  const wakes = [];
  const dolphins = [6.2, 2.2, 9.4].map((offset, index) => createAnimal('dolphin', offset, {
    offsets: offset,
    period: 12.8,
    radiusX: [20.8, 22.2, 23.3][index],
    radiusZ: [15.6, 16.2, 16.8][index],
    altitude: -1.72,
    length: 2.7,
  }));
  for (const dolphin of dolphins) marine.add(dolphin);
  for (const [index, phase] of [0.8, 3.4].entries()) {
    marine.add(createAnimal('shark', phase, { swimRadius: 18.4 + index * 1.8, speed: 0.17, altitude: -1.8, length: 3.2 }));
  }
  marine.add(createAnimal('whale', 2.1, { length: 9.4 }));
  if (lightweight) {
    for (const animal of [...marine.children]) {
      if (!animal.isLOD) continue;
      animal.levels[1].distance = animal.userData.species === 'whale' ? 38 : 20;
    }
  }
  for (const animal of [...marine.children]) {
    const wake = createWake(animal.userData.species === 'whale' ? 5.4 : animal.userData.species === 'shark' ? 3.2 : 1.9, 0xb7d2cd, animal.userData.species === 'whale' ? 0.18 : 0.25);
    marine.add(wake);
    animal.userData.wake = wake;
    wakes.push(wake);
  }
  const spout = new THREE.Group();
  spout.name = 'whale-spout';
  spout.visible = false;
  const dropletGeometry = new THREE.BufferGeometry();
  const count = lightweight ? 16 : 28;
  const seeds = [];
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const spread = 0.12 + Math.random() * 0.38;
    seeds.push({ x: Math.cos(angle) * spread, z: Math.sin(angle) * spread, speed: 0.45 + Math.random() * 0.5, delay: Math.random() * 0.34 });
  }
  dropletGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const droplets = new THREE.Points(dropletGeometry, new THREE.PointsMaterial({ color: 0xd5edf0, size: 0.13, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending }));
  droplets.name = 'whale-spray';
  droplets.frustumCulled = false;
  spout.add(droplets);
  spout.userData = { seeds, droplets };
  marine.add(spout);
  marine.userData = { wakes, spout };
  return marine;
}

function birdGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0,
    0.12, 0.02, -0.15,
    0.62, 0.035, -0.23,
    1.06, 0.02, -0.1,
    0.9, 0.01, 0.13,
    0.48, 0.012, 0.24,
    0.12, 0.01, 0.18,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6]);
  geometry.computeVertexNormals();
  return geometry;
}

export function createBirdFlock(lightweight = false) {
  const count = lightweight ? 7 : 15;
  const flock = new THREE.Group();
  flock.name = 'bird-flock';
  const birds = [];
  for (let index = 0; index < count; index += 1) {
    const bird = new THREE.Group();
    const bodyColor = [0x536063, 0x8c9790, 0x697878][index % 3];
    const wingColor = index % 2 ? 0xa9b2a9 : 0xc1c4b8;
    const birdBody = new THREE.SphereGeometry(1, 12, 8);
    const birdHead = new THREE.SphereGeometry(1, 10, 7);
    const body = mergeSurface([
      part(birdBody, skin(bodyColor, 0.68, 0.02), [0, 0, 0], [0.17, 0.13, 0.48]),
      part(birdHead, skin(bodyColor, 0.68, 0.02), [0, 0.055, 0.34], [0.13, 0.12, 0.16]),
      part(new THREE.ConeGeometry(0.07, 0.2, 7), skin(0xc9b27d, 0.66, 0.02), [0, 0.035, 0.53], [1, 1, 1], [Math.PI / 2, 0, 0]),
      part(new THREE.ConeGeometry(0.12, 0.29, 5), skin(bodyColor, 0.7, 0.02), [0, 0.01, -0.43], [1, 0.22, 1], [Math.PI / 2, 0, 0]),
    ]);
    body.children.forEach(child => { child.castShadow = true; });
    bird.add(body);
    const wings = [];
    for (const side of [-1, 1]) {
      const geometry = birdGeometry();
      const mesh = new THREE.Mesh(geometry, skin(wingColor, 0.7, 0.01, { side: THREE.DoubleSide }));
      mesh.scale.x = side;
      mesh.position.set(side * 0.08, 0.02, 0.02);
      mesh.castShadow = true;
      mesh.userData.side = side;
      bird.add(mesh);
      wings.push(mesh);
    }
    bird.userData = { bird: true, wings, index };
    bird.scale.setScalar(0.46 + (index % 3) * 0.04);
    flock.add(bird);
    birds.push(bird);
  }
  let time = 0;
  flock.userData = {
    birds,
    time,
    update(step, clock = null) {
      time = clock === null ? time + step : clock;
      const angle = time * 0.115 + 0.7;
      const tanX = -Math.sin(angle) * 27;
      const tanZ = Math.cos(angle) * 19;
      const heading = Math.atan2(tanX, tanZ);
      birds.forEach((bird, index) => {
        const pair = Math.ceil(index / 2);
        const side = index === 0 ? 0 : index % 2 ? 1 : -1;
        const trailing = index === 0 ? 0 : -pair * 0.88;
        const lateral = side * pair * 0.58;
        bird.position.set(
          Math.cos(angle) * 27 + tanX / 27 * trailing + Math.cos(angle) * lateral,
          9.7 + pair * 0.11 + Math.sin(time * 1.3 + index * 0.55) * 0.38,
          Math.sin(angle) * 19 + tanZ / 19 * trailing + Math.sin(angle) * lateral,
        );
        bird.rotation.set(Math.sin(time * 0.7 + index) * 0.04, heading, Math.sin(time * 0.8 + index) * 0.11);
        const flap = Math.sin(time * 8.4 + index * 0.73);
        bird.userData.wings.forEach(wing => { wing.rotation.z = wing.userData.side * (0.08 + flap * 0.55); });
      });
      flock.userData.time = time;
    },
  };
  flock.userData.update(0);
  return flock;
}

function createPerson(index, home) {
  const palette = PALETTES[index];
  const model = new THREE.Group();
  const seated = index === 2;
  const pointing = index === 3;
  const child = index === 1;
  const scale = child ? 0.79 : 1;
  const hipY = seated ? 0.58 : 0.78;
  const torsoY = seated ? 0.8 : 1.02;
  const headY = seated ? 1.16 : 1.38;
  const parts = [
    shade(new THREE.CylinderGeometry(0.16, 0.22, 0.43, 16), palette.shirt, [0, torsoY, 0], [1, 1, 0.76], seated ? [0.08, 0, 0] : [0, 0, 0]),
    shade(new THREE.CylinderGeometry(0.07, 0.075, 0.11, 10), palette.skin, [0, torsoY - 0.26, 0], [1, 1, 1]),
    shade(new THREE.SphereGeometry(0.17, 18, 12), palette.skin, [0, headY, 0.012], [1, 1.06, 0.94]),
    shade(new THREE.SphereGeometry(0.171, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), palette.hair, [0, headY + 0.045, -0.008], [1.03, 0.92, 1.02]),
    shade(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 6), palette.skin, [0.095, hipY - 0.01, 0], [1, 1, 1], [0, 0, 0.16]),
    shade(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 6), palette.skin, [-0.095, hipY - 0.01, 0], [1, 1, 1], [0, 0, -0.16]),
  ];
  const body = mergeColored(parts);
  body.name = 'clothing';
  model.add(body);
  const faceMesh = mergeColored([
    shade(new THREE.SphereGeometry(0.026, 8, 6), 0xf2e4d1, [0.057, headY + 0.005, 0.149], [1, 0.7, 0.42]),
    shade(new THREE.SphereGeometry(0.026, 8, 6), 0xf2e4d1, [-0.057, headY + 0.005, 0.149], [1, 0.7, 0.42]),
    shade(new THREE.SphereGeometry(0.012, 8, 6), 0x201714, [0.057, headY + 0.005, 0.161], [1, 1, 0.55]),
    shade(new THREE.SphereGeometry(0.012, 8, 6), 0x201714, [-0.057, headY + 0.005, 0.161], [1, 1, 0.55]),
    shade(new THREE.ConeGeometry(0.017, 0.06, 6), palette.skin, [0, headY - 0.025, 0.172], [1, 1, 1], [Math.PI / 2, 0, 0]),
    shade(new THREE.CapsuleGeometry(0.008, 0.06, 2, 6), 0x793e31, [0, headY - 0.078, 0.151], [1, 1, 1], [Math.PI / 2, 0, Math.PI / 2]),
  ]);
  const face = new THREE.Group();
  face.name = 'face';
  face.add(faceMesh);
  model.add(face);
  const hairDetail = mergeColored([
    shade(new THREE.SphereGeometry(0.06, 10, 8), palette.hair, [0, headY + 0.09, -0.13], [1.2, 0.7, 0.8]),
    shade(new THREE.CapsuleGeometry(0.022, 0.12, 3, 6), palette.hair, [0.12, headY + 0.02, -0.06], [1, 1, 1], [0.2, 0, -0.5]),
  ]);
  hairDetail.name = 'hair-detail';
  model.add(hairDetail);
  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.205, torsoY + 0.12, 0);
    arm.rotation.z = side * 0.12;
    const sleeve = mergeColored([
      shade(new THREE.CapsuleGeometry(0.059, 0.18, 3, 8), palette.shirt, [0, -0.1, 0], [1, 1, 0.9]),
      shade(new THREE.CapsuleGeometry(0.042, 0.24, 3, 8), palette.skin, [0, -0.34, 0], [1, 1, 1]),
      shade(new THREE.SphereGeometry(0.056, 10, 8), palette.skin, [0, -0.51, 0.012], [1, 0.8, 0.8]),
    ]);
    arm.add(sleeve);
    limbs.push(arm);
    model.add(arm);
  }
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.095, hipY, 0);
    leg.rotation.x = seated ? -1.08 : 0;
    const trouser = mergeColored([
      shade(new THREE.CapsuleGeometry(0.078, 0.19, 3, 8), palette.shorts, [0, -0.15, 0], [1, 1, 1]),
      shade(new THREE.CapsuleGeometry(0.053, 0.22, 3, 8), palette.skin, [0, -0.42, 0], [1, 1, 1]),
      shade(new THREE.BoxGeometry(0.12, 0.075, 0.21), palette.shoes, [0, -0.59, 0.055], [1, 1, 1]),
    ]);
    leg.add(trouser);
    limbs.push(leg);
    model.add(leg);
  }
  model.scale.setScalar(scale);
  model.userData = {
    person: true,
    limbs,
    walk: index === 0,
    pose: seated ? 'sit' : pointing ? 'point' : 'walk',
    index,
    home,
    phase: index * 2.35,
  };
  return model;
}

function createCove() {
  const shape = new THREE.Shape();
  for (let index = 0; index <= 48; index += 1) {
    const angle = index / 48 * Math.PI * 2;
    const wobble = 1 + Math.sin(angle * 3.2) * 0.09 + Math.cos(angle * 5.4) * 0.05;
    const x = Math.cos(angle) * 2.8 * wobble;
    const z = Math.sin(angle) * 1.95 * wobble;
    if (index === 0) shape.moveTo(x, z); else shape.lineTo(x, z);
  }
  const sand = new THREE.Mesh(new THREE.ShapeGeometry(shape, 48), new THREE.MeshStandardMaterial({ map: makeSandTexture(), color: 0xd8cfb5, roughness: 0.96, metalness: 0.01 }));
  sand.name = 'beach-cove';
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(8.8, 0.14, 5.92);
  sand.receiveShadow = true;
  const detail = mergeColored([
    shade(new THREE.SphereGeometry(0.09, 8, 5), 0x786a54, [0.9, 0.04, 1.25], [1.5, 0.45, 0.9]),
    shade(new THREE.SphereGeometry(0.07, 8, 5), 0xbeb3a0, [1.45, 0.03, 0.2], [1.1, 0.35, 0.75]),
    shade(new THREE.SphereGeometry(0.06, 8, 5), 0x6b5d49, [-1.2, 0.03, -0.62], [1.3, 0.4, 0.8]),
    shade(new THREE.CylinderGeometry(0.04, 0.07, 0.06, 8), 0xe2d2b5, [0.25, 0.045, -0.92], [1, 1, 0.7]),
  ]);
  detail.name = 'cove-pebbles';
  detail.position.copy(sand.position);
  return { sand, detail };
}

function createPicnic() {
  const group = new THREE.Group();
  group.name = 'picnic';
  const blanketParts = [
    shade(new THREE.PlaneGeometry(2.35, 1.48), 0xa84739, [0, 0, 0], [1, 1, 1], [-Math.PI / 2, 0, 0.08]),
    shade(new THREE.PlaneGeometry(0.33, 1.48), 0xe3c69a, [0.48, 0.002, 0], [1, 1, 1], [-Math.PI / 2, 0, 0.08]),
    shade(new THREE.PlaneGeometry(0.33, 1.48), 0xe3c69a, [-0.48, 0.002, 0], [1, 1, 1], [-Math.PI / 2, 0, 0.08]),
  ];
  const blanket = mergeColored(blanketParts);
  blanket.name = 'picnic-blanket';
  blanket.receiveShadow = true;
  group.add(blanket);
  const propsMesh = mergeColored([
    shade(new THREE.CylinderGeometry(0.21, 0.16, 0.27, 12), 0x73502f, [0, 0.21, 0.13], [1, 1, 1]),
    shade(new THREE.TorusGeometry(0.12, 0.018, 4, 12, Math.PI), 0x3f2c1d, [0, 0.35, 0.13], [1, 1, 0.8], [0, 0, 0]),
    shade(new THREE.SphereGeometry(0.1, 10, 7), 0xb64f39, [-0.55, 0.12, -0.25], [1, 0.9, 1]),
    shade(new THREE.SphereGeometry(0.09, 10, 7), 0xd6a448, [-0.32, 0.1, -0.37], [1, 0.9, 1]),
    shade(new THREE.SphereGeometry(0.08, 10, 7), 0x7e9c52, [0.35, 0.1, -0.32], [1, 0.9, 1]),
    shade(new THREE.CylinderGeometry(0.05, 0.045, 0.12, 8), 0xe7ded0, [-0.65, 0.18, 0.23], [1, 1, 1]),
    shade(new THREE.CylinderGeometry(0.05, 0.045, 0.12, 8), 0xe7ded0, [-0.42, 0.18, 0.12], [1, 1, 1]),
  ]);
  propsMesh.name = 'picnic-props';
  group.add(propsMesh);
  group.position.set(8.55, 0.17, 5.55);
  return group;
}

function createBall() {
  const ball = new THREE.Group();
  ball.name = 'beach-ball';
  const mesh = mergeColored([
    shade(new THREE.SphereGeometry(0.19, 18, 12), 0xe7d8b7),
    shade(new THREE.TorusGeometry(0.191, 0.018, 5, 22), 0xb8493e, [0, 0, 0], [1, 1, 1], [0, 0, 0]),
    shade(new THREE.TorusGeometry(0.191, 0.018, 5, 22), 0xb8493e, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    shade(new THREE.TorusGeometry(0.191, 0.018, 5, 22), 0x4f8291, [0, 0, 0], [1, 1, 1], [0, Math.PI / 2, 0]),
  ]);
  ball.add(mesh);
  ball.position.set(9.55, 0.31, 6.65);
  return ball;
}

function createDog() {
  const dog = new THREE.Group();
  dog.name = 'dog';
  const fur = 0x9d6e45;
  const cream = 0xd4bc8e;
  const body = mergeColored([
    shade(new THREE.CapsuleGeometry(0.16, 0.25, 4, 10), fur, [0, 0.35, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    shade(new THREE.SphereGeometry(0.17, 14, 10), fur, [0, 0.44, 0.28], [1.08, 1, 1.02]),
    shade(new THREE.SphereGeometry(0.082, 10, 7), cream, [0, 0.39, 0.42], [1, 0.72, 0.9]),
    shade(new THREE.SphereGeometry(0.027, 7, 5), 0x17120e, [0.075, 0.48, 0.37], [1, 1, 1]),
    shade(new THREE.SphereGeometry(0.027, 7, 5), 0x17120e, [-0.075, 0.48, 0.37], [1, 1, 1]),
    shade(new THREE.SphereGeometry(0.068, 9, 7), 0x684226, [0.13, 0.53, 0.23], [0.45, 1.15, 0.75], [0, 0, -0.45]),
    shade(new THREE.SphereGeometry(0.068, 9, 7), 0x684226, [-0.13, 0.53, 0.23], [0.45, 1.15, 0.75], [0, 0, 0.45]),
    shade(new THREE.TorusGeometry(0.125, 0.022, 4, 14), 0xa34436, [0, 0.41, 0.3], [1, 1, 0.72], [Math.PI / 2, 0, 0]),
    shade(new THREE.CapsuleGeometry(0.04, 0.12, 3, 7), fur, [0.12, 0.15, 0.14], [1, 1, 1]),
    shade(new THREE.CapsuleGeometry(0.04, 0.12, 3, 7), fur, [-0.12, 0.15, 0.14], [1, 1, 1]),
    shade(new THREE.CapsuleGeometry(0.04, 0.12, 3, 7), fur, [0.12, 0.15, -0.14], [1, 1, 1]),
    shade(new THREE.CapsuleGeometry(0.04, 0.12, 3, 7), fur, [-0.12, 0.15, -0.14], [1, 1, 1]),
  ]);
  dog.add(body);
  const tail = mergeColored([shade(new THREE.CapsuleGeometry(0.028, 0.27, 3, 6), fur, [0, 0.1, 0], [1, 1, 1], [-0.6, 0, 0])]);
  tail.name = 'dog-tail';
  tail.position.set(0, 0.44, -0.24);
  dog.add(tail);
  dog.userData.tail = tail;
  dog.position.set(10.25, 0.16, 6.35);
  dog.rotation.y = -0.8;
  return dog;
}

function createKite(anchor) {
  const kite = new THREE.Group();
  kite.name = 'kite';
  const face = mergeColored([
    shade(new THREE.OctahedronGeometry(0.46, 0), 0xc6533d, [0, 0, 0], [1, 1.35, 0.14]),
    shade(new THREE.OctahedronGeometry(0.2, 0), 0xe7c76d, [0, 0.12, 0.015], [1, 1.25, 0.18]),
  ]);
  kite.add(face);
  const tail = mergeColored([
    shade(new THREE.CapsuleGeometry(0.018, 0.65, 3, 6), 0xe2b64f, [0, -0.65, 0], [1, 1, 1], [0, 0, 0.1]),
    shade(new THREE.BoxGeometry(0.16, 0.08, 0.018), 0xd4513f, [0.06, -0.58, 0], [1, 1, 1], [0, 0, 0.45]),
    shade(new THREE.BoxGeometry(0.14, 0.07, 0.018), 0xe2b64f, [-0.05, -0.92, 0], [1, 1, 1], [0, 0, -0.4]),
  ]);
  kite.add(tail);
  kite.position.set(7.2, 7.4, 9.2);
  const lineGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({ color: 0xd7cdb6, transparent: true, opacity: 0.34 }));
  line.name = 'kite-line';
  return { kite, line, anchor };
}

export function createShoreVisitors(lightweight = false) {
  const shore = new THREE.Group();
  shore.name = 'shore-visitors';
  const cove = createCove();
  shore.add(cove.sand, cove.detail);
  const homes = [[7.55, 6.85], [9.15, 6.9], [8.3, 5.58], [9.55, 5.35]];
  const people = homes.map((home, index) => {
    const person = createPerson(index, home);
    person.position.set(home[0], index === 2 ? 0.2 : 0.15, home[1]);
    person.rotation.y = index === 3 ? 0.15 : index === 2 ? -2.5 : Math.sin(index) * 0.5;
    shore.add(person);
    return person;
  });
  const picnic = createPicnic();
  shore.add(picnic);
  const dog = createDog();
  shore.add(dog);
  const ball = createBall();
  shore.add(ball);
  const { kite, line } = createKite(people[3]);
  shore.add(kite, line);
  shore.userData = { people, dog, ball, kite, kiteLine: line, kiteAnchor: people[3], cove };
  return shore;
}

function createSplash() {
  const group = new THREE.Group();
  group.name = 'splash';
  const material = new THREE.MeshBasicMaterial({ color: 0xc3e1dc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 1, 44), material);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);
  const foamMaterial = material.clone();
  foamMaterial.opacity = 0.18;
  const foam = new THREE.Mesh(new THREE.CircleGeometry(0.72, 32), foamMaterial);
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.006;
  group.add(foam);
  const count = 22;
  const seeds = [];
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.08 + Math.random() * 0.46;
    seeds.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, height: 0.3 + Math.random() * 1.05, speed: 0.6 + Math.random() * 0.7 });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const droplets = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xd3ece7, size: 0.075, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  droplets.name = 'splash-droplets';
  droplets.frustumCulled = false;
  group.add(droplets);
  group.userData = { ring, foam, droplets, seeds };
  group.visible = false;
  return { mesh: group, age: 0, max: 1.35, ring, foam, droplets, seeds };
}

export function createEcosystem(lightweight = false) {
  const marine = createMarineLife(lightweight);
  const splashes = Array.from({ length: 4 }, () => {
    const splash = createSplash();
    marine.add(splash.mesh);
    return splash;
  });
  const flock = createBirdFlock(lightweight);
  const shore = createShoreVisitors(lightweight);
  return {
    marine,
    flock,
    shore,
    splashes,
    wakes: marine.userData.wakes,
    spout: marine.userData.spout,
  };
}

function emitSplash(ecosystem, x, z) {
  const splash = ecosystem.splashes.find(item => !item.mesh.visible) ?? ecosystem.splashes[0];
  splash.mesh.position.set(x, -1.54, z);
  splash.mesh.visible = true;
  splash.age = 0;
  splash.ring.scale.setScalar(0.4);
  splash.foam.scale.setScalar(0.6);
  splash.droplets.material.opacity = 0.85;
}

function updateSplash(splash, delta) {
  splash.age += delta;
  if (splash.age > splash.max) {
    splash.mesh.visible = false;
    return;
  }
  const progress = splash.age / splash.max;
  splash.mesh.visible = true;
  splash.ring.scale.setScalar(0.45 + progress * 2.7);
  splash.ring.material.opacity = (1 - progress) * 0.54;
  splash.foam.scale.setScalar(0.8 + progress * 1.7);
  splash.foam.material.opacity = (1 - progress) * 0.18;
  splash.droplets.material.opacity = (1 - progress) * 0.85;
  const positions = splash.droplets.geometry.attributes.position;
  splash.seeds.forEach((seed, index) => {
    const rise = Math.sin(Math.min(1, progress * 1.35) * Math.PI) * seed.height;
    positions.setXYZ(index, seed.x * (0.4 + progress * 1.8), rise, seed.z * (0.4 + progress * 1.8));
  });
  positions.needsUpdate = true;
}

function updateWake(wake, animal, scale = 1, clock = 0) {
  const visible = animal.visible && (animal.userData.species !== 'dolphin' || animal.position.y < 0.4);
  wake.visible = visible;
  if (!visible) return;
  wake.position.set(animal.position.x, -1.55, animal.position.z);
  wake.rotation.y = animal.rotation.y;
  wake.scale.set(1.25 + scale * 0.45, 1, 1.45 + scale * 0.7);
  wake.userData.material.uniforms.time.value = clock;
  wake.userData.material.uniforms.strength.value = 0.8 + Math.sin(clock * 1.1) * 0.08;
}

function updateWhaleSpout(spout, whale, clock) {
  const cycle = (clock + 26) % 44;
  const active = whale.visible && cycle < 12;
  spout.visible = active;
  if (!active) return;
  spout.position.set(whale.position.x, whale.position.y + 2.7, whale.position.z - 0.8);
  const progress = (clock * 0.36) % 1;
  const positions = spout.userData.droplets.geometry.attributes.position;
  spout.userData.seeds.forEach((seed, index) => {
    const local = Math.max(0, progress - seed.delay);
    positions.setXYZ(index, seed.x * (0.5 + local * 1.6), local * seed.speed * 2.9, seed.z * (0.5 + local * 1.6));
  });
  positions.needsUpdate = true;
  spout.userData.droplets.material.opacity = 0.55 * (1 - progress);
  spout.userData.droplets.scale.setScalar(0.9 + progress * 0.45);
}

export function updateEcosystem(ecosystem, delta, clock, wind, camera) {
  for (const animal of ecosystem.marine.children) {
    if (!animal.userData.species) continue;
    const data = animal.userData;
    if (data.species === 'dolphin') {
      const angle = data.phase + clock * 0.052;
      const phase = (clock + data.offsets) % data.period;
      const jump = Math.sin(Math.PI * Math.min(1, phase / 2.6));
      const arc = Math.PI * Math.min(1, phase / 2.6);
      const heading = Math.atan2(-Math.sin(angle) * data.radiusX, Math.cos(angle) * data.radiusZ);
      animal.visible = phase < 2.35;
      animal.position.set(Math.cos(angle) * data.radiusX, -1.72 + jump * 4.35, Math.sin(angle) * data.radiusZ);
      animal.rotation.set(-Math.cos(arc) * 0.58, heading, Math.sin(clock * 0.8 + data.phase) * 0.1);
      const cycle = Math.floor((clock + data.offsets) / data.period);
      if (animal.visible && phase < 2.15 && data.splashCycle !== cycle) {
        data.splashCycle = cycle;
        emitSplash(ecosystem, animal.position.x, animal.position.z);
      }
    } else if (data.species === 'shark') {
      const phase = clock * data.speed + data.phase;
      const radius = data.swimRadius + (Math.sin(phase * 0.32) * 0.5 + 0.5) * 2.1;
      animal.visible = true;
      animal.position.set(Math.cos(phase) * radius, -1.82, Math.sin(phase) * radius * 0.76);
      animal.rotation.set(0, -phase, Math.sin(phase * 2.2) * 0.06);
    } else {
      const cycle = (clock + 26) % 44;
      const active = cycle < 18;
      animal.visible = active;
      const progress = active ? cycle / 18 : 0.5;
      animal.position.set(-34 + progress * 68, -2.0 + Math.sin(clock * 0.5) * 0.08, 16.2 + Math.sin(clock * 0.12) * 3.8);
      animal.rotation.set(0, Math.PI / 2, Math.sin(clock * 0.25) * 0.035);
    }
    if (animal.isLOD && animal.visible) animal.update(camera);
    if (data.wake) updateWake(data.wake, animal, data.species === 'whale' ? 1.4 : 1, clock);
  }
  for (const splash of ecosystem.splashes) updateSplash(splash, delta);
  updateWhaleSpout(ecosystem.spout, ecosystem.marine.children.find(child => child.userData.species === 'whale'), clock);
  ecosystem.flock.userData.update(delta, clock);
  const shore = ecosystem.shore;
  shore.userData.people.forEach((item, index) => {
    if (item.userData.walk) {
      const phase = clock * 0.2 + item.userData.phase;
      const [homeX, homeZ] = item.userData.home;
      item.position.set(homeX + Math.cos(phase) * 0.78, 0.15, homeZ + Math.sin(phase) * 0.48);
      item.rotation.y = -phase + Math.PI / 2;
      item.userData.limbs[2].rotation.x = Math.sin(clock * 4.5 + index) * 0.48;
      item.userData.limbs[3].rotation.x = -Math.sin(clock * 4.5 + index) * 0.48;
      item.userData.limbs[0].rotation.x = -Math.sin(clock * 4.5 + index) * 0.25;
      item.userData.limbs[1].rotation.x = Math.sin(clock * 4.5 + index) * 0.25;
    } else if (item.userData.pose === 'point') {
      item.position.y = 0.15 + Math.abs(Math.sin(clock * 2.2)) * 0.025;
      item.userData.limbs[1].rotation.z = -2.02 + Math.sin(clock * 1.5) * 0.035;
      item.rotation.y = 0.15 + Math.sin(clock * 0.5) * 0.06;
    } else if (item.userData.pose === 'sit') {
      item.position.y = 0.2 + Math.sin(clock * 1.4) * 0.012;
    }
  });
  const ball = shore.userData.ball;
  ball.position.y = 0.3 + Math.abs(Math.sin(clock * 2.7)) * 0.24;
  ball.position.x = 9.35 + Math.cos(clock * 0.9) * 0.7;
  ball.position.z = 6.65 + Math.sin(clock * 0.9) * 0.42;
  ball.rotation.x += delta * 1.4;
  ball.rotation.z += delta * 0.8;
  const dog = shore.userData.dog;
  dog.position.set(ball.position.x - 0.72, 0.16 + Math.abs(Math.sin(clock * 5.2)) * 0.035, ball.position.z + 0.35);
  dog.rotation.y = -0.8 + Math.sin(clock * 0.8) * 0.12;
  dog.userData.tail.rotation.z = Math.sin(clock * 9) * 0.45;
  const kite = shore.userData.kite;
  kite.position.x = 7.2 + Math.sin(clock * 0.42) * 0.42;
  kite.position.y = 7.4 + Math.sin(clock * 0.68) * 0.28;
  kite.rotation.z = Math.sin(clock * 0.55) * 0.2;
  kite.rotation.x = Math.sin(clock * 0.34) * 0.1;
  const anchor = shore.userData.kiteAnchor;
  const line = shore.userData.kiteLine;
  const linePositions = line.geometry.attributes.position;
  linePositions.setXYZ(0, anchor.position.x, 1.43, anchor.position.z);
  linePositions.setXYZ(1, kite.position.x, kite.position.y - 0.34, kite.position.z);
  linePositions.needsUpdate = true;
}

export function updateOcean(ocean, clock, wind, weather) {
  ocean.material.uniforms.time.value = clock;
  ocean.material.uniforms.wind.value = wind;
  ocean.material.uniforms.foam.value = weather === 'storm' ? 0.9 : weather === 'rain' ? 0.54 : 0.38;
  ocean.foam.forEach((ring, index) => {
    ring.scale.setScalar(1 + (weather === 'storm' ? 0.025 : 0.01) * Math.sin(clock * 0.9 - index));
    ring.material.opacity = (0.055 + index * 0.018) * (weather === 'storm' ? 1.8 : weather === 'rain' ? 1.25 : 1);
  });
}
