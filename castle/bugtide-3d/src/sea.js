import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const SEA_LEVEL = -3.45;

const WAVES = [
  { amplitude: 0.19, length: 15.8, direction: [0.91, 0.415], phase: 0.3 },
  { amplitude: 0.105, length: 8.7, direction: [-0.34, 0.94], phase: 1.8 },
  { amplitude: 0.052, length: 4.1, direction: [0.77, -0.638], phase: 2.9 },
  { amplitude: 0.024, length: 1.95, direction: [0.21, 0.978], phase: 4.1 },
];
const SHORE_SPAN = 96;

export function sampleSeaHeight(across, along, elapsed) {
  return SEA_LEVEL + WAVES.reduce((height, wave) => {
    const frequency = Math.PI * 2 / wave.length;
    const phase = frequency * (across * wave.direction[0] + along * wave.direction[1])
      - Math.sqrt(9.81 * frequency) * elapsed * 0.72 + wave.phase;
    return height + Math.sin(phase) * wave.amplitude;
  }, 0);
}

function shoreTexture(heightAt, rocks) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const submerged = rocks.filter(rock => rock.y - rock.sy <= SEA_LEVEL + 0.4).map(rock => ({
    ...rock, cosine: Math.cos(rock.ry || 0), sine: Math.sin(rock.ry || 0),
  }));
  for (let row = 0; row < size; row += 1) {
    const along = ((row + 0.5) / size - 0.5) * SHORE_SPAN;
    for (let column = 0; column < size; column += 1) {
      const across = ((column + 0.5) / size - 0.5) * SHORE_SPAN;
      const radius = (Math.abs(across / 26) ** 4 + Math.abs(along / (along < 0 ? 26 : 23.5)) ** 4) ** 0.25;
      const shelf = SEA_LEVEL - Math.max(0.5, (radius - 1.1) * 22);
      let floor = Math.min(heightAt(across, along), radius > 1.15 ? shelf : 6);
      for (const rock of submerged) {
        const offsetX = across - rock.x;
        const offsetZ = along - rock.z;
        const localX = (rock.cosine * offsetX - rock.sine * offsetZ) / rock.sx;
        const localZ = (rock.sine * offsetX + rock.cosine * offsetZ) / rock.sz;
        const distance = localX * localX + localZ * localZ;
        if (distance < 1) floor = Math.max(floor, rock.y + Math.sqrt(1 - distance) * rock.sy);
      }
      const offset = (row * size + column) * 4;
      pixels[offset] = Math.round(THREE.MathUtils.clamp((floor - SEA_LEVEL + 12) / 18, 0, 1) * 255);
      pixels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const waveShader = `
  uniform float tideTime;
  vec3 tideWaves(vec2 point) {
    vec3 wave = vec3(0.0);
    ${WAVES.map(({ amplitude, length, direction, phase }) => {
      const frequency = Math.PI * 2 / length;
      return `{
        vec2 direction = vec2(${direction.join(', ')});
        float phase = dot(direction, point) * ${frequency} - tideTime * ${Math.sqrt(9.81 * frequency) * 0.72} + ${phase};
        wave.x += sin(phase) * ${amplitude};
        wave.yz += cos(phase) * ${amplitude * frequency} * direction;
      }`;
    }).join('\n')}
    return wave;
  }
`;

const vertexShader = `
  uniform mat4 textureMatrix;
  varying vec3 seaPosition;
  varying vec4 reflectionPosition;
  #include <common>
  #include <fog_pars_vertex>
  ${waveShader}
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec3 swell = tideWaves(world.xz);
    vec3 displaced = position;
    displaced.z += swell.x;
    seaPosition = (modelMatrix * vec4(displaced, 1.0)).xyz;
    reflectionPosition = textureMatrix * vec4(displaced, 1.0);
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = `
  uniform sampler2D tDiffuse;
  uniform sampler2D shoreDepth;
  uniform vec3 horizonColor;
  uniform vec2 vesselPosition;
  uniform float vesselHeading;
  varying vec3 seaPosition;
  varying vec4 reflectionPosition;
  #include <common>
  #include <fog_pars_fragment>
  ${waveShader}

  float tideHash(vec2 point) {
    return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
  }

  float tideNoise(vec2 point) {
    vec2 cell = floor(point);
    vec2 local = fract(point);
    local = local * local * (3.0 - 2.0 * local);
    return mix(mix(tideHash(cell), tideHash(cell + vec2(1, 0)), local.x),
      mix(tideHash(cell + vec2(0, 1)), tideHash(cell + 1.0), local.x), local.y);
  }

  float tideFractal(vec2 point) {
    return tideNoise(point) * 0.57 + tideNoise(point * 2.03 + 7.2) * 0.28
      + tideNoise(point * 4.17 - 3.8) * 0.15;
  }

  vec3 skyReflection(vec3 direction) {
    float elevation = smoothstep(-0.08, 0.65, direction.y);
    float cloud = tideFractal(direction.xz / max(0.18, direction.y + 0.45) * 2.1 + vec2(tideTime * 0.004, 0.0));
    return mix(vec3(0.17, 0.23, 0.25), vec3(0.042, 0.083, 0.115), elevation)
      * (0.72 + cloud * 0.62);
  }

  void main() {
    vec2 point = seaPosition.xz;
    vec3 swell = tideWaves(point);
    vec2 drift = vec2(-0.19, 0.12) * tideTime;
    vec2 microPoint = point * vec2(0.85, 1.6) + drift;
    float micro = tideFractal(microPoint);
    vec2 microSlope = vec2(tideFractal(microPoint + vec2(0.035, 0.0)) - micro,
      tideFractal(microPoint + vec2(0.0, 0.035)) - micro) * 1.65;
    vec3 normal = normalize(vec3(-swell.y - microSlope.x, 1.0, -swell.z - microSlope.y));
    vec3 viewDirection = normalize(cameraPosition - seaPosition);
    float facing = max(0.0, dot(normal, viewDirection));
    float fresnel = 0.025 + 0.975 * pow(1.0 - facing, 5.0);
    vec3 reflectedDirection = reflect(-viewDirection, normal);
    vec3 sky = skyReflection(reflectedDirection);
    vec2 reflectionUv = reflectionPosition.xy / reflectionPosition.w;
    reflectionUv += normal.xz * (0.011 + 0.006 * (1.0 - facing));
    reflectionUv = clamp(reflectionUv, vec2(0.002), vec2(0.998));
    vec3 reflectedScene = texture2D(tDiffuse, reflectionUv).rgb * 0.5
      + texture2D(tDiffuse, reflectionUv + vec2(0.0013, 0.0009)).rgb * 0.25
      + texture2D(tDiffuse, reflectionUv - vec2(0.0013, 0.0009)).rgb * 0.25;
    float reflectedObject = smoothstep(0.016, 0.09, length(reflectedScene - vec3(0.007, 0.019, 0.03)));
    vec3 reflection = mix(sky, reflectedScene, reflectedObject * 0.78);

    vec2 shoreUv = point / ${SHORE_SPAN.toFixed(1)} + 0.5;
    float inShore = step(0.0, shoreUv.x) * step(shoreUv.x, 1.0) * step(0.0, shoreUv.y) * step(shoreUv.y, 1.0);
    float floorHeight = texture2D(shoreDepth, clamp(shoreUv, 0.002, 0.998)).r * 18.0 - 12.0;
    float signedDepth = swell.x - floorHeight;
    float depth = mix(12.0, max(0.0, signedDepth), inShore);
    float shallows = exp(-depth * 0.43);
    vec3 waterColor = mix(vec3(0.006, 0.027, 0.039), vec3(0.028, 0.105, 0.104), shallows);
    waterColor *= 0.85 + micro * 0.23 + max(0.0, swell.x) * 0.2;
    vec3 sunDirection = normalize(vec3(-0.48, 0.78, 0.31));
    vec3 halfDirection = normalize(sunDirection + viewDirection);
    float roughness = 0.19;
    float alpha = roughness * roughness;
    float normalHalf = max(0.0, dot(normal, halfDirection));
    float distribution = alpha * alpha / (PI * pow(normalHalf * normalHalf * (alpha * alpha - 1.0) + 1.0, 2.0));
    float sun = min(1.8, distribution * 0.012) * max(0.0, dot(normal, sunDirection));
    vec3 surface = waterColor * (1.0 - fresnel) + reflection * (0.16 + fresnel * 0.65);
    surface += vec3(0.92, 0.82, 0.66) * sun;

    float turbulence = tideFractal(point * 0.71 + drift * 0.55);
    float foamGrain = tideFractal(point * vec2(2.3, 3.8) - drift * 0.8);
    float breaker = sin(depth * 3.9 - tideTime * 1.7 + turbulence * 5.5);
    float broken = smoothstep(0.39, 0.77, turbulence + foamGrain * 0.24);
    float surge = smoothstep(0.15, 0.84, breaker) * exp(-depth * 1.3);
    float contact = (1.0 - smoothstep(0.02, 0.46, depth)) * (0.28 + foamGrain * 0.46);
    float shoreFoam = (surge * 0.62 + contact * 0.68) * broken * inShore
      * smoothstep(-0.36, 0.04, signedDepth) * (0.27 + smoothstep(0.34, 0.68, foamGrain) * 0.73);
    float whitecap = smoothstep(0.23, 0.35, swell.x) * smoothstep(0.72, 0.9, foamGrain) * 0.19;

    vec2 vesselOffset = point - vesselPosition;
    float cosine = cos(vesselHeading);
    float sine = sin(vesselHeading);
    vec2 vesselLocal = vec2(cosine * vesselOffset.x - sine * vesselOffset.y,
      sine * vesselOffset.x + cosine * vesselOffset.y);
    float hullDistance = (length(vesselLocal / vec2(7.2, 2.23)) - 1.0) * 2.23;
    float hullWash = exp(-pow((hullDistance - 0.16) * 4.3, 2.0)) * broken * (0.11 + max(0.0, swell.x) * 0.4);
    float foam = clamp(shoreFoam + whitecap + hullWash, 0.0, 0.85);
    surface = mix(surface, vec3(0.46, 0.59, 0.58) * (0.80 + foamGrain * 0.2), foam);
    gl_FragColor = vec4(surface, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    float horizon = smoothstep(58.0, 120.0, length(point - cameraPosition.xz));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(horizonColor, 1.0)).rgb, horizon);
  }
`;

export function createSea({ heightAt = () => -12, rocks = [] } = {}) {
  const depth = shoreTexture(heightAt, rocks);
  const geometry = new THREE.PlaneGeometry(600, 600, 192, 160);
  const positions = geometry.attributes.position;
  const concentrated = (value, span) => Math.sign(value) * (Math.abs(value) < 0.8
    ? Math.abs(value) / 0.8 * 43 : 43 + (Math.abs(value) - 0.8) / 0.2 * (span - 43));
  for (let index = 0; index < positions.count; index += 1) {
    const across = positions.getX(index) / 300;
    const along = positions.getY(index) / 300;
    positions.setXY(index, concentrated(across, 300), concentrated(along, 300));
  }
  positions.needsUpdate = true;
  const water = new Reflector(geometry, {
    textureWidth: 768,
    textureHeight: 512,
    multisample: 0,
    clipBias: 0.003,
    shader: {
      name: 'Storm sea with swells and planar reflection',
      vertexShader,
      fragmentShader,
      uniforms: {
        ...THREE.UniformsLib.fog,
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        shoreDepth: { value: null },
        horizonColor: { value: new THREE.Color(0x142530) },
        tideTime: { value: 0 },
        vesselPosition: { value: new THREE.Vector2(-38, -31) },
        vesselHeading: { value: 0.32 },
      },
    },
  });
  water.material.uniforms.shoreDepth.value = depth;
  water.material.fog = true;
  water.name = 'storm sea';
  water.position.set(0, SEA_LEVEL, -12);
  water.rotation.x = -Math.PI / 2;
  water.geometry.computeBoundingBox();
  water.geometry.boundingBox.expandByScalar(0.5);
  water.geometry.computeBoundingSphere();
  water.geometry.boundingSphere.radius += 0.5;
  return {
    water,
    animateSea(elapsed, vessel) {
      water.material.uniforms.tideTime.value = elapsed;
      if (vessel) {
        water.material.uniforms.vesselPosition.value.set(vessel.position.x, vessel.position.z);
        water.material.uniforms.vesselHeading.value = vessel.rotation.y;
      }
    },
    dispose() {
      depth.dispose();
      water.dispose();
    },
  };
}
