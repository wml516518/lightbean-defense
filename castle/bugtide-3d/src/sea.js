import * as THREE from 'three';

export const SEA_LEVEL = -3.45;

export function createSea() {
  const clock = { value: 0 };
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  material.onBeforeCompile = shader => {
    shader.uniforms.tideTime = clock;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      varying vec2 tidePosition;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      tidePosition = (modelMatrix * vec4(position, 1.0)).xz;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec2 tidePosition;
      uniform float tideTime;

      float tideHash(vec2 cell) {
        return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      }

      float tideNoise(vec2 point) {
        vec2 cell = floor(point);
        vec2 uv = fract(point);
        uv = uv * uv * (3.0 - 2.0 * uv);
        return mix(mix(tideHash(cell), tideHash(cell + vec2(1, 0)), uv.x),
          mix(tideHash(cell + vec2(0, 1)), tideHash(cell + 1.0), uv.x), uv.y);
      }

      float tideLace(vec2 point) {
        vec2 cell = floor(point);
        vec2 local = fract(point);
        float nearest = 8.0;
        float next = 8.0;
        for (int row = -1; row <= 1; row++) {
          for (int column = -1; column <= 1; column++) {
            vec2 offset = vec2(float(column), float(row));
            vec2 sampleCell = cell + offset;
            vec2 jitter = vec2(tideHash(sampleCell), tideHash(sampleCell + 23.71));
            vec2 delta = offset + vec2(0.15) + jitter * 0.7 - local;
            float distanceSquared = dot(delta, delta);
            next = min(next, max(nearest, distanceSquared));
            nearest = min(nearest, distanceSquared);
          }
        }
        return 1.0 - smoothstep(0.022, 0.075, next - nearest);
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 point = tidePosition;
      vec2 coast = vec2(point.x / 26.0, point.y / (point.y < 0.0 ? 26.0 : 23.5));
      float angle = atan(coast.y, coast.x);
      float radius = pow(pow(abs(coast.x), 4.0) + pow(abs(coast.y), 4.0), 0.25);
      radius -= sin(angle * 7.0) * 0.024 + cos(angle * 13.0) * 0.016 + sin(angle * 19.0) * 0.01;
      float swell = tideNoise(point * 0.16 + vec2(-0.08, 0.12) * tideTime);
      float chop = tideNoise(point * vec2(0.54, 0.92) + tideTime * vec2(0.13, -0.24));
      float surface = sin(point.y * 2.7 + point.x * 0.43 + swell * 8.5 + chop * 1.6 + tideTime * 1.45);
      float crest = smoothstep(0.63, 1.0, surface) * smoothstep(0.36, 0.78, swell * 0.6 + chop * 0.4);
      float coastal = exp(-pow((radius - 1.09) * 13.0, 2.0));
      vec3 water = mix(vec3(0.007, 0.028, 0.045), vec3(0.011, 0.082, 0.103), swell * 0.7 + chop * 0.3);
      water = mix(water, vec3(0.018, 0.15, 0.156), coastal * (0.38 + swell * 0.3));
      water += crest * vec3(0.031, 0.077, 0.096);
      if (coastal > 0.04) {
        vec2 scum = point * vec2(0.89, 1.12) + vec2(chop, swell) * 0.87 + tideTime * vec2(0.085, -0.11);
        float breakup = tideNoise(point * 0.53 + vec2(tideTime * 0.11));
        float wash = sin((radius - 1.038) * 141.0 - tideTime * 2.0 + swell * 5.7 + chop * 2.45);
        float foam = coastal * (smoothstep(0.48, 0.87, wash) * smoothstep(0.18, 0.7, breakup) * 0.48
          + tideLace(scum) * smoothstep(0.30, 0.7, breakup) * (0.35 + 0.45 * smoothstep(-0.6, 0.55, wash)));
        water = mix(water, vec3(0.51, 0.69, 0.72), clamp(foam, 0.0, 0.79));
      }
      diffuseColor.rgb = water;
    `);
  };

  const water = new THREE.Mesh(new THREE.PlaneGeometry(220, 180), material);
  water.name = 'storm sea';
  water.position.set(0, SEA_LEVEL, -12);
  water.rotation.x = -Math.PI / 2;
  return { water, animateSea: elapsed => { clock.value = elapsed; } };
}
