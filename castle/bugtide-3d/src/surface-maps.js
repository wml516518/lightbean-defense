import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

const SURFACES = {
  stone: { size: 512, repeat: 1.5, relief: 2.55, make: stone },
  ground: { size: 512, repeat: 15, relief: 1.35, make: ground },
  wood: { size: 256, repeat: 2.4, relief: 1.8, make: wood },
  dirt: { size: 256, repeat: 1.2, relief: 1.55, make: dirt },
};

let cached;
let equipment;

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (start, end, amount) => start + (end - start) * amount;

function smoothstep(low, high, value) {
  const fraction = clamp((value - low) / (high - low));
  return fraction * fraction * (3 - 2 * fraction);
}

function hash(x, y, seed) {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y, period, seed) {
  const px = x * period;
  const py = y * period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = value => ((value % period) + period) % period;
  const x0 = wrap(ix);
  const x1 = wrap(ix + 1);
  const y0 = wrap(iy);
  const y1 = wrap(iy + 1);
  return mix(
    mix(hash(x0, y0, seed), hash(x1, y0, seed), sx),
    mix(hash(x0, y1, seed), hash(x1, y1, seed), sx),
    sy,
  );
}

function fractal(x, y, baseFrequency, octaves, seed) {
  let sum = 0;
  let weight = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const amplitude = 0.5 ** octave;
    sum += valueNoise(x, y, baseFrequency * 2 ** octave, seed + octave * 37) * amplitude;
    weight += amplitude;
  }
  return sum / weight;
}

function stone(x, y) {
  const warp = fractal(x, y, 2, 3, 11) - 0.5;
  const warpedX = x + warp * 0.075;
  const warpedY = y - warp * 0.052;
  const broad = fractal(warpedX, warpedY, 3, 4, 71);
  const ridges = 1 - Math.abs(2 * fractal(x, y, 7, 3, 131) - 1);
  const fine = fractal(x, y, 37, 3, 251);
  const grit = fractal(x, y, 83, 2, 431);
  const cracks = smoothstep(0.925, 0.992, ridges) * smoothstep(0.34, 0.58, broad);
  const chipped = smoothstep(0.53, 0.76, fine) * smoothstep(0.38, 0.68, broad);
  const salt = smoothstep(0.72, 0.9, grit) * smoothstep(0.48, 0.68, broad);
  const pits = (1 - smoothstep(0.0, 0.052, Math.abs(fine - 0.62))) * (1 - cracks);
  let shade = 0.42 + broad * 0.32 + fine * 0.12 + grit * 0.045;
  shade -= cracks * 0.16 + pits * 0.16 + chipped * 0.035;
  shade = mix(shade, 0.83, salt * 0.58);
  const relief = broad * 0.16 + fine * 0.47 + grit * 0.18 - cracks * 0.3 - pits * 0.23 - chipped * 0.05;
  return {
    color: [shade, shade * 0.995, shade * 0.965],
    roughness: clamp(0.55 + (1 - broad) * 0.16 + salt * 0.19 + cracks * 0.05, 0.5, 0.93),
    height: relief,
  };
}

function ground(x, y) {
  const clumps = fractal(x, y, 5, 3, 41);
  const broad = fractal(x, y, 2, 3, 9);
  const blades = fractal(x, y, 64, 2, 181);
  const stones = smoothstep(0.75, 0.91, fractal(x, y, 29, 2, 311));
  const shade = 0.61 + broad * 0.18 + clumps * 0.1 + blades * 0.055 + stones * 0.13;
  return {
    color: [shade, shade * 0.985, shade * 0.88],
    roughness: clamp(0.82 + (1 - clumps) * 0.09 + stones * 0.035, 0.78, 0.96),
    height: clumps * 0.32 + blades * 0.49 + broad * 0.16 + stones * 0.15,
  };
}

function wood(x, y) {
  const warp = fractal(x, y, 2, 3, 19) - 0.5;
  const rings = Math.abs(Math.sin(Math.PI * 2 * (x * 7 + warp * 0.62)));
  const fiber = fractal(x, y, 58, 2, 113);
  const weather = fractal(x, y, 11, 3, 281);
  const split = 1 - smoothstep(0.012, 0.055, Math.abs(Math.sin(Math.PI * 2 * (x * 3 + y * 0.35 + warp))));
  const shade = 0.59 + rings * 0.105 + fiber * 0.06 - split * 0.16 + weather * 0.03;
  return {
    color: [shade, shade * 0.965, shade * 0.91],
    roughness: clamp(0.62 + weather * 0.17 + fiber * 0.06, 0.56, 0.9),
    height: rings * 0.24 + fiber * 0.58 + weather * 0.1 - split * 0.38,
  };
}

function dirt(x, y) {
  const grains = fractal(x, y, 41, 3, 53);
  const broad = fractal(x, y, 4, 3, 157);
  const stones = smoothstep(0.73, 0.92, fractal(x, y, 19, 2, 347));
  const shade = 0.57 + broad * 0.14 + grains * 0.12 + stones * 0.17;
  return {
    color: [shade, shade * 0.91, shade * 0.78],
    roughness: 0.88 + stones * 0.06,
    height: broad * 0.22 + grains * 0.48 + stones * 0.26,
  };
}

function canvas(x, y) {
  const warp = Math.cos(x * Math.PI * 2 * 45);
  const weft = Math.cos(y * Math.PI * 2 * 53);
  const weave = (warp + weft) * 0.25 + warp * weft * 0.5;
  const wear = fractal(x, y, 5, 4, 773);
  const salt = smoothstep(0.65, 0.86, wear);
  const shade = 0.87 + 0.09 * wear + 0.011 * weave;
  return { color: [shade + salt * 0.025, shade, shade - salt * 0.02], roughness: 0.9 + wear * 0.09, height: 0.08 * weave + 0.25 * wear };
}

function leather(x, y) {
  const grain = fractal(x, y, 23, 3, 913);
  const oil = fractal(x, y, 5, 3, 1223);
  const pores = smoothstep(0.61, 0.82, grain);
  const shade = 0.8 + oil * 0.19 - pores * 0.12;
  return { color: [shade, shade * 0.98, shade * 0.95], roughness: 0.84 + oil * 0.14, height: grain * 0.43 - pores * 0.35 };
}

function metal(x, y) {
  const brushed = fractal(x, y, 78, 2, 1601);
  const scratches = 1 - smoothstep(0.012, 0.05, Math.abs(Math.sin(Math.PI * 2 * (y * 36 + x * 0.35 + fractal(x, y, 4, 2, 1607) * 1.4))));
  const pits = smoothstep(0.77, 0.93, fractal(x, y, 24, 3, 1613));
  const shade = 0.73 + brushed * 0.13 - scratches * 0.16 - pits * 0.08;
  return {
    color: [shade, shade * 0.985, shade * 0.93],
    roughness: clamp(0.31 + brushed * 0.18 + scratches * 0.21 + pits * 0.16, 0.28, 0.72),
    height: brushed * 0.22 - scratches * 0.42 - pits * 0.3,
  };
}

function micro(x, y) {
  const pores = fractal(x, y, 76, 2, 1721);
  const grain = fractal(x, y, 165, 2, 1723);
  const pits = smoothstep(0.77, 0.93, pores);
  return {
    color: [0.7, 0.7, 0.7],
    roughness: 0.68 + pores * 0.15,
    height: grain * 0.36 - pits * 0.32,
  };
}

function texture(data, size, colorSpace) {
  const result = new DataTexture(data, size, size, RGBAFormat);
  result.wrapS = RepeatWrapping;
  result.wrapT = RepeatWrapping;
  result.colorSpace = colorSpace;
  result.magFilter = LinearFilter;
  result.minFilter = LinearMipmapLinearFilter;
  result.generateMipmaps = true;
  result.anisotropy = 4;
  result.needsUpdate = true;
  return result;
}

function synthesize({ size, relief, make }) {
  const heights = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const pixel = row * size + column;
      const sample = make((column + 0.5) / size, (row + 0.5) / size);
      heights[pixel] = sample.height;
      color[pixel * 4] = clamp(sample.color[0]) * 255;
      color[pixel * 4 + 1] = clamp(sample.color[1]) * 255;
      color[pixel * 4 + 2] = clamp(sample.color[2]) * 255;
      color[pixel * 4 + 3] = 255;
      const value = clamp(sample.roughness) * 255;
      roughness[pixel * 4] = value;
      roughness[pixel * 4 + 1] = value;
      roughness[pixel * 4 + 2] = value;
      roughness[pixel * 4 + 3] = 255;
    }
  }
  const normals = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    const up = ((row - 1 + size) % size) * size;
    const down = ((row + 1) % size) * size;
    for (let column = 0; column < size; column += 1) {
      const left = heights[row * size + (column - 1 + size) % size];
      const right = heights[row * size + (column + 1) % size];
      const nx = (left - right) * relief;
      const ny = (heights[up + column] - heights[down + column]) * relief;
      const length = Math.hypot(nx, ny, 1);
      const pixel = (row * size + column) * 4;
      normals[pixel] = (nx / length * 0.5 + 0.5) * 255;
      normals[pixel + 1] = (ny / length * 0.5 + 0.5) * 255;
      normals[pixel + 2] = (1 / length * 0.5 + 0.5) * 255;
      normals[pixel + 3] = 255;
    }
  }
  return {
    map: texture(color, size, SRGBColorSpace),
    normalMap: texture(normals, size, NoColorSpace),
    roughnessMap: texture(roughness, size, NoColorSpace),
  };
}

export function createSurfaceDetails({ fresh = false } = {}) {
  if (!fresh && cached) return cached;
  const result = Object.fromEntries(Object.entries(SURFACES).map(([name, surface]) => [name, synthesize(surface)]));
  if (!fresh) cached = result;
  return result;
}

export function createEquipmentDetails() {
  equipment ??= {
    canvas: synthesize({ size: 256, relief: 1.25, make: canvas }),
    leather: synthesize({ size: 128, relief: 1.8, make: leather }),
    metal: synthesize({ size: 256, relief: 1.7, make: metal }),
    micro: synthesize({ size: 256, relief: 1.2, make: micro }),
  };
  return equipment;
}

export function repeated(texture, x, y = x) {
  const result = texture.clone();
  result.wrapS = RepeatWrapping;
  result.wrapT = RepeatWrapping;
  result.repeat.set(x, y);
  result.needsUpdate = true;
  return result;
}

export function surfaced(material, detail, options = {}) {
  const result = material.clone();
  const repeat = options.repeat ?? 2;
  if (!options.keepColor) result.map = options.sharedTextures ? detail.map : repeated(detail.map, repeat);
  result.normalMap = options.sharedTextures ? detail.normalMap : repeated(detail.normalMap, repeat);
  if (!options.keepRoughness) result.roughnessMap = options.sharedTextures ? detail.roughnessMap : repeated(detail.roughnessMap, repeat);
  result.normalScale.set(options.normalScale ?? 1, options.normalScale ?? 1);
  if (options.color !== undefined) result.color.setHex(options.color);
  if (options.roughness !== undefined) result.roughness = options.roughness;
  if (options.metalness !== undefined) result.metalness = options.metalness;
  result.needsUpdate = true;
  return result;
}

export function refineImported(root, resolve) {
  const assignments = new Map();
  root.traverse(object => {
    if (!object.isMesh) return;
    const update = material => {
      if (!material || assignments.has(material)) return assignments.get(material) ?? material;
      const config = resolve(material);
      const result = config ? surfaced(material, config.detail, config) : material;
      assignments.set(material, result);
      return result;
    };
    object.material = Array.isArray(object.material) ? object.material.map(update) : update(object.material);
  });
}
