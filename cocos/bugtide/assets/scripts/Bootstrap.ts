import {
  _decorator,
  Camera,
  Color,
  Component,
  DirectionalLight,
  EffectAsset,
  EventKeyboard,
  EventMouse,
  Input,
  KeyCode,
  Material,
  MeshRenderer,
  Node,
  PointLight,
  Prefab,
  Texture2D,
  Vec3,
  Vec4,
  director,
  game,
  input,
  instantiate,
  math,
  primitives,
  resources,
  screen,
  sys,
  tween,
  utils,
} from 'cc';

const { ccclass } = _decorator;

type EnemyKind = 'worker' | 'swift' | 'armor' | 'boss';
type Phase = 'loading' | 'intro' | 'playing' | 'upgrade' | 'result';

interface EnemyStats {
  hp: number;
  speed: number;
  damage: number;
  coreDamage: number;
  radius: number;
  scale: number;
  score: number;
  attackInterval: number;
}

interface Enemy {
  kind: EnemyKind;
  node: Node;
  hp: number;
  maxHp: number;
  stats: EnemyStats;
  attackTimer: number;
  hitPulse: number;
  phase: number;
  baseScale: number;
}

interface Bullet {
  node: Node;
  velocity: Vec3;
  damage: number;
  life: number;
}

interface Particle {
  node: Node;
  velocity: Vec3;
  life: number;
  maxLife: number;
}

interface Upgrade {
  id: string;
  title: string;
  description: string;
  apply: () => void;
}

interface WaveUnit {
  kind: EnemyKind;
  count: number;
}

interface Wave {
  title: string;
  subtitle: string;
  units: WaveUnit[];
  interval: number;
  upgrade: boolean;
}

const TAU = Math.PI * 2;
const WORLD_RX = 24;
const WORLD_RZ = 20;
const HERO_MAX_HP = 100;
const CORE_MAX_HP = 100;
const HERO_SPEED = 6.4;
const HERO_RADIUS = 0.58;
const CORE_RADIUS = 2.35;
const CORE_STOP_DISTANCE = 2.75;
const DECK_POSITION = new Vec3(-16.2, 0.16, 8.8);
const HERO_START = new Vec3(-10.2, 0, 5.6);
const LIGHTHOUSE_POSITION = new Vec3(10, 0, -8);
const PATH_POINTS = [
  new Vec3(-15.2, 0, 8.6),
  new Vec3(-10.2, 0, 5.6),
  new Vec3(-4.8, 0, 3.4),
  new Vec3(0.5, 0, 0.2),
  new Vec3(5.8, 0, -2.8),
  new Vec3(9.2, 0, -5.9),
  new Vec3(10, 0, -8),
];

const WAVES: Wave[] = [
  {
    title: '第一波 · 潮汐虫群',
    subtitle: '它们从礁石缝里爬上来，先守住灯塔。',
    units: [{ kind: 'worker', count: 9 }],
    interval: 0.72,
    upgrade: true,
  },
  {
    title: '第二波 · 疾行潮',
    subtitle: '海雾里有东西在加速，别让它们靠近核心。',
    units: [
      { kind: 'swift', count: 10 },
      { kind: 'worker', count: 5 },
    ],
    interval: 0.54,
    upgrade: true,
  },
  {
    title: '第三波 · 铁甲虫王',
    subtitle: '最后一波。灯塔亮着，船就能找到回家的方向。',
    units: [
      { kind: 'armor', count: 6 },
      { kind: 'swift', count: 6 },
      { kind: 'boss', count: 1 },
    ],
    interval: 0.82,
    upgrade: false,
  },
];

const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  worker: {
    hp: 26,
    speed: 2.1,
    damage: 9,
    coreDamage: 3,
    radius: 0.72,
    scale: 1.58,
    score: 10,
    attackInterval: 1.35,
  },
  swift: {
    hp: 18,
    speed: 3.8,
    damage: 7,
    coreDamage: 3,
    radius: 0.56,
    scale: 1.42,
    score: 14,
    attackInterval: 1.15,
  },
  armor: {
    hp: 72,
    speed: 1.45,
    damage: 14,
    coreDamage: 5,
    radius: 0.92,
    scale: 1.9,
    score: 26,
    attackInterval: 1.55,
  },
  boss: {
    hp: 420,
    speed: 1.12,
    damage: 20,
    coreDamage: 8,
    radius: 1.55,
    scale: 3.05,
    score: 180,
    attackInterval: 1.85,
  },
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function coastShape(angle: number): number {
  const cosine = Math.abs(Math.cos(angle));
  const sine = Math.abs(Math.sin(angle));
  const rectangle = 1 / Math.pow(Math.pow(cosine, 4) + Math.pow(sine / 0.9, 4), 0.25);
  return rectangle * (1 + 0.032 * Math.sin(angle * 7) + 0.018 * Math.cos(angle * 13));
}

function islandT(x: number, z: number): number {
  const nx = x / WORLD_RX;
  const nz = z / WORLD_RZ;
  const angle = Math.atan2(nz, nx);
  return Math.sqrt(nx * nx + nz * nz) / coastShape(angle);
}

function heightAt(x: number, z: number): number {
  const t = islandT(x, z);
  if (t > 1.04) {
    return -1.5;
  }

  let height = 0.28;
  height += 2.45 * (1 - smoothstep(0.3, 0.53, t));
  height += 1.55 * (1 - smoothstep(0.54, 0.73, t));
  height += 0.95 * (1 - smoothstep(0.76, 0.94, t));
  height += 2.25 * Math.exp(-((x - 11) ** 2 + (z + 8) ** 2) / 42);
  height += 1.15 * Math.exp(-((x + 8) ** 2 + (z + 14) ** 2) / 74);
  height += 0.38 * Math.exp(-((x + 13) ** 2 + (z - 8) ** 2) / 24);
  height += 0.15 * Math.sin(x * 0.52 + z * 0.28) * Math.sin(z * 0.61) * smoothstep(0.12, 0.9, t);
  const beach = smoothstep(0.86, 0.985, t);
  return lerp(height, 0.22, beach);
}

function terrainNormal(x: number, z: number): Vec3 {
  const step = 0.18;
  const left = heightAt(x - step, z);
  const right = heightAt(x + step, z);
  const back = heightAt(x, z - step);
  const front = heightAt(x, z + step);
  return new Vec3(-(right - left) / (2 * step), 1, -(front - back) / (2 * step)).normalize();
}

function edgePoint(angle: number, scale = 1): Vec3 {
  const shape = coastShape(angle) * scale;
  return new Vec3(Math.cos(angle) * WORLD_RX * shape, 0, Math.sin(angle) * WORLD_RZ * shape);
}

function pathAt(t: number): Vec3 {
  const scaled = t * (PATH_POINTS.length - 1);
  const index = Math.min(PATH_POINTS.length - 2, Math.floor(scaled));
  const local = scaled - index;
  const p0 = PATH_POINTS[Math.max(0, index - 1)];
  const p1 = PATH_POINTS[index];
  const p2 = PATH_POINTS[index + 1];
  const p3 = PATH_POINTS[Math.min(PATH_POINTS.length - 1, index + 2)];
  const t2 = local * local;
  const t3 = t2 * local;
  return new Vec3(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * local + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0,
    0.5 * ((2 * p1.z) + (-p0.z + p2.z) * local + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
}

function distanceToPath(x: number, z: number, samples: Vec3[]): number {
  let best = Infinity;
  for (const point of samples) {
    best = Math.min(best, Math.hypot(x - point.x, z - point.z));
  }
  return best;
}

interface TreeBranch {
  points: Vec3[];
  radius: number;
  tip: number;
}

interface TreeLeaf {
  position: Vec3;
  size: number;
  yaw: number;
  lean: number;
  shade: number;
}

function treeSkeleton(height: number, seed: number): { branches: TreeBranch[]; foliage: TreeLeaf[] } {
  const random = seededRandom(seed);
  const branches: TreeBranch[] = [];
  const foliage: TreeLeaf[] = [];
  const phase = random() * TAU;
  const trunk: Vec3[] = [];

  for (let section = 0; section <= 10; section += 1) {
    const progress = section / 10;
    trunk.push(new Vec3(
      Math.sin(progress * 2.7 + phase) * height * 0.042 * progress,
      progress * height * 0.82,
      Math.cos(progress * 2.1 + phase) * height * 0.035 * progress,
    ));
  }
  branches.push({ points: trunk, radius: height * 0.053, tip: height * 0.009 });

  for (let root = 0; root < 5; root += 1) {
    const angle = root / 5 * TAU + phase;
    const reach = height * (0.11 + random() * 0.04);
    branches.push({
      points: [
        new Vec3(0, height * 0.08, 0),
        new Vec3(Math.cos(angle) * reach * 0.65, height * 0.025, Math.sin(angle) * reach * 0.65),
        new Vec3(Math.cos(angle) * reach, -height * 0.015, Math.sin(angle) * reach),
      ],
      radius: height * 0.034,
      tip: height * 0.005,
    });
  }

  const addFoliage = (root: Vec3, size: number): void => {
    foliage.push({
      position: root,
      size,
      yaw: random() * TAU,
      lean: (random() - 0.5) * 0.5,
      shade: 0.72 + random() * 0.28,
    });
  };

  const grow = (origin: Vec3, direction: Vec3, length: number, radius: number, level: number): void => {
    const points = [origin.clone()];
    const heading = direction.clone().normalize();
    for (let section = 1; section <= 4; section += 1) {
      heading.x += (random() - 0.5) * 0.16;
      heading.y += 0.028 + (random() - 0.5) * 0.11;
      heading.z += (random() - 0.5) * 0.16;
      heading.normalize();
      const last = points[points.length - 1];
      const step = length / 4;
      points.push(new Vec3(
        last.x + heading.x * step,
        last.y + heading.y * step,
        last.z + heading.z * step,
      ));
    }
    branches.push({ points, radius, tip: Math.max(height * 0.003, radius * 0.13) });

    if (level === 1) {
      const childCount = 2 + (random() > 0.58 ? 1 : 0);
      for (let child = 0; child < childCount; child += 1) {
        const progress = 0.46 + child / Math.max(1, childCount - 1) * 0.44;
        const section = Math.min(points.length - 1, Math.floor(progress * (points.length - 1)));
        const originPoint = points[section];
        const angle = phase + child * 2.399 + random() * 0.7;
        const childDirection = new Vec3(
          heading.x * 0.45 + Math.cos(angle) * 0.9,
          0.42 + random() * 0.48,
          heading.z * 0.45 + Math.sin(angle) * 0.9,
        ).normalize();
        grow(originPoint, childDirection, length * (0.46 + random() * 0.16), radius * 0.47, 2);
      }
    }

    if (level >= 2) {
      for (let leaf = 0; leaf < 3; leaf += 1) {
        const progress = 0.34 + leaf * 0.31;
        const section = Math.min(points.length - 1, Math.floor(progress * (points.length - 1)));
        addFoliage(points[section], height * (0.2 + random() * 0.095));
      }
      const crown = points[points.length - 1];
      addFoliage(crown, height * (0.22 + random() * 0.08));
    }
  };

  for (let limb = 0; limb < 9; limb += 1) {
    const progress = 0.37 + limb / 9 * 0.42;
    const origin = trunk[Math.min(trunk.length - 1, Math.round(progress * 10))];
    const angle = limb * 2.399 + phase;
    grow(
      origin,
      new Vec3(Math.cos(angle) * 0.92, 0.52 + random() * 0.32, Math.sin(angle) * 0.92),
      height * (0.27 + random() * 0.08),
      height * 0.027 * (1 - progress * 0.32),
      1,
    );
  }

  return { branches, foliage };
}

@ccclass('Bootstrap')
export class Bootstrap extends Component {
  private world: Node;
  private actors: Node;
  private effects: Node;
  private heroRoot: Node;
  private heroVisual: Node;
  private cameraNode: Node;
  private camera: Camera;
  private lightNode: Node;
  private light: DirectionalLight;
  private coreNode: Node;
  private coreOrb: Node;
  private coreRing: Node;
  private coreLight: PointLight;
  private boss: Enemy | null = null;
  private phase: Phase = 'loading';
  private ready = false;
  private waveIndex = 0;
  private waveSpawnQueue: EnemyKind[] = [];
  private waveSpawnTimer = 0;
  private waveClearTimer = 0;
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private keys = new Set<KeyCode>();
  private keyOverdrive = false;
  private hudTimer = 0;
  private elapsed = 0;
  private introAngle = 0.4;
  private cameraPosition = new Vec3(0, 22, 28);
  private cameraLook = new Vec3(0, 3, 0);
  private targetLook = new Vec3(0, 3, 0);
  private heroPosition = new Vec3();
  private heroAim = new Vec3(0, 0, -1);
  private heroHp = HERO_MAX_HP;
  private coreHp = CORE_MAX_HP;
  private kills = 0;
  private score = 0;
  private fireTimer = 0;
  private fireInterval = 0.26;
  private bulletDamage = 13;
  private bulletCount = 1;
  private heroSpeed = HERO_SPEED;
  private heroInvulnerable = 0;
  private overdrive = 0;
  private overdriveCooldown = 0;
  private trauma = 0;
  private upgradeTimer = 0;
  private upgradeChoices: Upgrade[] = [];
  private models = new Map<string, Prefab>();
  private pathSamples: Vec3[] = [];
  private propRoot: Node;
  private spawnedProps = new Set<string>();
  private grassMaterial: Material;
  private waterMaterial: Material;
  private waterTiling = new Vec4(64, 64, 0, 0);
  private materials = new Map<string, Material>();
  private surfaceTextures = new Map<string, Texture2D>();

  start(): void {
    this.showLoading('正在点亮灯塔', 0);
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    await this.loadShaderEffects();
    await this.loadSurfaceTextures();
    this.buildScene();
    this.bindInput();
    await this.loadAssets();
  }

  private loadSurfaceTextures(): Promise<void> {
    const entries: Array<[string, string]> = [
      ['grass', 'textures/terrain-grass/texture'],
      ['path', 'textures/terrain-path/texture'],
      ['bark', 'textures/bark/texture'],
      ['leaves', 'textures/oak-leaves/texture'],
      ['water', 'textures/water-detail/texture'],
      ['water-normal', 'textures/water-normal/texture'],
    ];
    return Promise.all(entries.map(([key, path], index) => new Promise<void>((resolve) => {
      this.showLoading('正在铺开海岸', index / entries.length);
      resources.load(path, Texture2D, (error, texture) => {
        if (error || !texture) {
          console.error(`[Bug Tide] Failed to load ${path}`, error);
          resolve();
          return;
        }
        texture.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
        texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
        this.surfaceTextures.set(key, texture);
        resolve();
      });
    }))).then(() => undefined);
  }

  private loadShaderEffects(): Promise<void> {
    return new Promise((resolve) => {
      resources.load('effects/builtin-standard', EffectAsset, (error, asset) => {
        if (error || !asset) {
          console.error('[Bug Tide] Failed to load builtin-standard effect', error);
        } else {
          asset.name = 'builtin-standard';
          EffectAsset.register(asset);
        }
        resolve();
      });
    });
  }

  onDestroy(): void {
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    input.off(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
    input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
  }

  private hud(): any {
    return typeof window === 'undefined' ? null : (window as any).BugTideHud;
  }

  private controls(): any {
    if (typeof window === 'undefined') {
      return { moveX: 0, moveY: 0, overdriveHeld: false, started: false, upgradeChoice: -1, restart: false };
    }
    if (!(window as any).BugTideInput) {
      (window as any).BugTideInput = {
        moveX: 0,
        moveY: 0,
        overdriveHeld: false,
        started: false,
        upgradeChoice: -1,
        restart: false,
      };
    }
    return (window as any).BugTideInput;
  }

  private showLoading(label: string, progress: number): void {
    this.hud()?.setLoading?.(label, progress);
  }

  private buildScene(): void {
    this.configureScene();

    this.world = new Node('World');
    this.node.addChild(this.world);
    this.actors = new Node('Actors');
    this.world.addChild(this.actors);
    this.effects = new Node('Effects');
    this.world.addChild(this.effects);
    this.propRoot = new Node('IslandProps');
    this.world.addChild(this.propRoot);

    this.buildSkyDome();
    this.buildTerrain();
    this.buildOcean();
    this.buildPath();
    this.buildGrass();
    this.buildTrees();
    this.buildCore();
    this.buildHeroRoot();
  }

  private configureScene(): void {
    const globalCc = (globalThis as any).cc;
    globalCc?.profiler?.hideStats?.();
    const scene = director.getScene();
    if (scene) {
      const globals = scene.globals;
      globals.ambient.skyColor = new Color(89, 134, 166, 255);
      globals.ambient.skyIllum = 19500;
      globals.ambient.groundAlbedo = new Color(54, 52, 42, 255);
      globals.shadows.enabled = true;
      globals.shadows.shadowColor = new Color(0, 0, 0, 110);
      globals.fog.enabled = true;
      globals.fog.fogColor = new Color(28, 86, 104, 255);
      globals.fog.fogStart = 80;
      globals.fog.fogEnd = 260;
      globals.skybox.enabled = false;
    }

    this.cameraNode = this.node.scene.getChildByName('Main Camera') as Node;
    this.camera = this.cameraNode.getComponent(Camera);
    this.camera.clearColor = new Color(119, 168, 193, 255);
    this.camera.fov = 54;
    this.camera.near = 0.3;
    this.camera.far = 900;
    this.cameraNode.setPosition(this.cameraPosition);
    this.cameraNode.lookAt(this.cameraLook);

    this.lightNode = this.node.scene.getChildByName('Main Light') as Node;
    this.light = this.lightNode.getComponent(DirectionalLight);
    this.light.color = new Color(255, 224, 186, 255);
    this.light.illuminance = 62000;
    this.light.shadowEnabled = true;
    this.light.shadowDistance = 34;
    this.light.shadowPcf = 2;
  }

  private material(
    effectName: string,
    color: Color,
    options: {
      transparent?: boolean;
      vertexColor?: boolean;
      roughness?: number;
      metallic?: number;
      specular?: number;
      emissive?: Color;
      texture?: Texture2D;
      normalMap?: Texture2D;
      tiling?: [number, number];
      alphaTest?: number;
    } = {},
  ): Material {
    const material = new Material();
    const defines: Record<string, boolean> = {};
    if (options.texture) {
      defines.USE_TEXTURE = true;
      defines.USE_ALBEDO_MAP = true;
    }
    if (options.vertexColor) {
      defines.USE_VERTEX_COLOR = true;
    }
    if (options.normalMap) {
      defines.USE_NORMAL_MAP = true;
    }
    if (options.alphaTest !== undefined) {
      defines.USE_ALPHA_TEST = true;
    }
    material.initialize({
      effectName,
      technique: options.transparent ? 1 : 0,
      defines,
    });
    material.setProperty('mainColor', color);
    if (options.texture) {
      material.setProperty('mainTexture', options.texture);
    }
    if (options.normalMap) {
      material.setProperty('normalMap', options.normalMap);
    }
    if (options.tiling) {
      material.setProperty('tilingOffset', new Vec4(options.tiling[0], options.tiling[1], 0, 0));
    }
    if (options.alphaTest !== undefined) {
      material.setProperty('alphaThreshold', options.alphaTest);
    }
    if (options.roughness !== undefined) {
      material.setProperty('roughness', options.roughness);
    }
    if (options.metallic !== undefined) {
      material.setProperty('metallic', options.metallic);
    }
    if (options.specular !== undefined) {
      material.setProperty('specularIntensity', options.specular);
    }
    if (options.emissive) {
      material.setProperty('emissive', options.emissive);
    }
    return material;
  }

  private cachedMaterial(key: string, factory: () => Material): Material {
    const existing = this.materials.get(key);
    if (existing) {
      return existing;
    }
    const created = factory();
    this.materials.set(key, created);
    return created;
  }

  private addMesh(
    name: string,
    geometry: any,
    material: Material,
    parent: Node = this.world,
    castShadow = true,
  ): Node {
    const node = new Node(name);
    parent.addChild(node);
    const renderer = node.addComponent(MeshRenderer);
    renderer.mesh = utils.createMesh(geometry);
    renderer.material = material;
    renderer.receiveShadow = true;
    renderer.shadowCastingMode = castShadow
      ? MeshRenderer.ShadowCastingMode.ON
      : MeshRenderer.ShadowCastingMode.OFF;
    return node;
  }

  private buildSkyDome(): void {
    const segments = 40;
    const rings = 16;
    const radius = 160;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const zenith = [23, 64, 101];
    const horizon = [164, 201, 211];

    for (let ring = 0; ring <= rings; ring += 1) {
      const phi = ring / rings * Math.PI;
      const y = Math.cos(phi);
      const ringRadius = Math.sin(phi);
      const height = clamp01((y + 0.08) / 1.08);
      const blend = Math.pow(height, 0.62);
      for (let segment = 0; segment <= segments; segment += 1) {
        const angle = segment / segments * TAU;
        const x = Math.cos(angle) * ringRadius;
        const z = Math.sin(angle) * ringRadius;
        positions.push(x * radius, y * radius, z * radius);
        normals.push(-x, -y, -z);
        uvs.push(segment / segments, ring / rings);
        colors.push(
          lerp(horizon[0], zenith[0], blend) / 255,
          lerp(horizon[1], zenith[1], blend) / 255,
          lerp(horizon[2], zenith[2], blend) / 255,
          1,
        );
      }
    }
    for (let ring = 0; ring < rings; ring += 1) {
      for (let segment = 0; segment < segments; segment += 1) {
        const a = ring * (segments + 1) + segment;
        const b = a + 1;
        const c = a + segments + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
        indices.push(a, b, c, b, d, c);
      }
    }
    const material = this.material('builtin-unlit', new Color(255, 255, 255, 255), {
      vertexColor: true,
    });
    // Follow the eye so the gradient horizon cannot cut across the sea at an angle.
    const sky = this.addMesh('SkyDome', { positions, normals, uvs, colors, indices }, material, this.cameraNode, false);
    sky.setPosition(0, 0, 0);
  }

  private buildTerrain(): void {
    const rings = 62;
    const segments = 152;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const center = new Vec3(0, heightAt(0, 0), 0);
    positions.push(center.x, center.y, center.z);
    normals.push(0, 1, 0);
    uvs.push(0.5, 0.5);
    colors.push(0.36, 0.48, 0.28, 1);

    for (let ring = 1; ring <= rings; ring += 1) {
      const t = ring / rings;
      for (let segment = 0; segment < segments; segment += 1) {
        const angle = (segment / segments) * TAU;
        const edge = edgePoint(angle, t);
        const x = edge.x;
        const z = edge.z;
        const y = heightAt(x, z);
        const normal = terrainNormal(x, z);
        positions.push(x, y, z);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(segment / segments, t);
        const slope = 1 - clamp01(normal.y);
        const broad = smoothstep(-0.9, 0.9, Math.sin(x * 0.23 + z * 0.16) * Math.cos(z * 0.3 - x * 0.11));
        const shade = 0.82 + 0.18 * broad + 0.09 * Math.sin(x * 0.75 + z * 0.42) * Math.sin(z * 0.61 - x * 0.2);
        const sand = smoothstep(0.9, 0.985, t);
        const rock = smoothstep(0.32, 0.58, slope);
        let r = lerp(0.23, 0.38, broad) * shade;
        let g = lerp(0.38, 0.49, broad) * shade;
        let b = lerp(0.17, 0.27, broad) * shade;
        r = lerp(r, 0.53, rock);
        g = lerp(g, 0.49, rock);
        b = lerp(b, 0.4, rock);
        r = lerp(r, 0.78, sand);
        g = lerp(g, 0.64, sand);
        b = lerp(b, 0.43, sand);
        colors.push(r, g, b, 1);
      }
    }

    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      indices.push(0, 1 + next, 1 + segment);
    }
    for (let ring = 1; ring < rings; ring += 1) {
      const current = 1 + (ring - 1) * segments;
      const nextRing = 1 + ring * segments;
      for (let segment = 0; segment < segments; segment += 1) {
        const next = (segment + 1) % segments;
        const a = current + segment;
        const b = current + next;
        const c = nextRing + segment;
        const d = nextRing + next;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const terrainMaterial = this.cachedMaterial('terrain', () => this.material(
      'builtin-standard',
      new Color(255, 255, 255, 255),
      {
        vertexColor: true,
        roughness: 0.96,
        texture: this.surfaceTextures.get('grass'),
        tiling: [18, 12],
      },
    ));
    this.addMesh('Island', { positions, normals, uvs, colors, indices }, terrainMaterial);

    this.buildCliff(segments);
    this.buildFoam(segments);
  }

  private buildCliff(segments: number): void {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const bottom = -1.8;

    for (let segment = 0; segment < segments; segment += 1) {
      const angle = (segment / segments) * TAU;
      const point = edgePoint(angle, 1);
      const topY = heightAt(point.x, point.z) - 0.04;
      const outward = new Vec3(Math.cos(angle), 0, Math.sin(angle)).normalize();
      positions.push(point.x, topY, point.z);
      normals.push(outward.x, 0.15, outward.z);
      uvs.push(segment / segments, 1);
      colors.push(0.43, 0.39, 0.31, 1);
      positions.push(point.x, bottom, point.z);
      normals.push(outward.x, 0.05, outward.z);
      uvs.push(segment / segments, 0);
      colors.push(0.25, 0.29, 0.28, 1);
    }
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const a = segment * 2;
      const b = next * 2;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
    const material = this.cachedMaterial('cliff', () => this.material(
      'builtin-standard',
      new Color(255, 255, 255, 255),
      { vertexColor: true, roughness: 1 },
    ));
    this.addMesh('Cliff', { positions, normals, uvs, colors, indices }, material);
  }

  private buildFoam(segments: number): void {
    const createRing = (inner: number, outer: number, y: number, alpha: number, tint: Color): void => {
      const positions: number[] = [];
      const indices: number[] = [];
      const uvs: number[] = [];
      const normals: number[] = [];
      const colors: number[] = [];
      for (let segment = 0; segment < segments; segment += 1) {
        const angle = (segment / segments) * TAU;
        const edge = edgePoint(angle, 1);
        const innerPoint = edge.clone().multiplyScalar(inner);
        const outerPoint = edge.clone().multiplyScalar(outer);
        positions.push(innerPoint.x, y, innerPoint.z, outerPoint.x, y, outerPoint.z);
        normals.push(0, 1, 0, 0, 1, 0);
        uvs.push(segment / segments, 0, segment / segments, 1);
        colors.push(1, 1, 1, alpha, 1, 1, 1, 0);
      }
      for (let segment = 0; segment < segments; segment += 1) {
        const next = (segment + 1) % segments;
        const a = segment * 2;
        const b = next * 2;
        indices.push(a, b, a + 1);
        indices.push(b, b + 1, a + 1);
      }
      const material = this.material('builtin-unlit', new Color(tint.r, tint.g, tint.b, 255), {
        transparent: true,
        vertexColor: true,
      });
      const ring = this.addMesh('Foam', { positions, normals, uvs, colors, indices }, material, this.world, false);
      ring.name = 'Surf';
    };
    createRing(1, 1.19, -0.97, 0.18, new Color(57, 137, 145, 255));
    createRing(0.995, 1.034, -0.82, 0.45, new Color(220, 247, 244, 255));
    createRing(1.065, 1.085, -0.87, 0.22, new Color(220, 247, 244, 255));
  }

  private buildClouds(): void {
    const cloudMaterial = this.cachedMaterial('cloud', () => this.material(
      'builtin-unlit',
      new Color(242, 248, 245, 220),
      { transparent: true },
    ));
    const cloudPositions = [
      new Vec3(-30, 19, -24),
      new Vec3(26, 22, -32),
      new Vec3(34, 17, 18),
      new Vec3(-34, 20, 25),
    ];
    cloudPositions.forEach((position, index) => {
      const cloud = new Node(`Cloud-${index}`);
      this.world.addChild(cloud);
      cloud.setPosition(position);
      for (let piece = 0; piece < 4; piece += 1) {
        const puff = this.addMesh(
          'Puff',
          primitives.sphere(1, { segments: 10 }),
          cloudMaterial,
          cloud,
          false,
        );
        puff.setScale(3.2 + piece * 0.6, 0.72, 1.4 + piece * 0.3);
        puff.setPosition((piece - 1.5) * 2.8, Math.sin(piece * 1.7) * 0.4, Math.cos(piece) * 1.2);
      }
    });
  }

  private buildOcean(): void {
    this.waterMaterial = this.cachedMaterial('water', () => this.material(
      'builtin-unlit',
      new Color(24, 76, 94, 255),
      {
        texture: this.surfaceTextures.get('water'),
        tiling: [44, 44],
      },
    ));
    const water = this.addMesh(
      'Sea',
      primitives.plane({ width: 800, length: 800, widthSegments: 1, lengthSegments: 1 }),
      this.waterMaterial,
      this.world,
      false,
    );
    water.setPosition(0, -1.08, 0);
  }

  private buildPath(): void {
    this.pathSamples = [];
    for (let index = 0; index <= 52; index += 1) {
      const point = pathAt(index / 52);
      point.y = heightAt(point.x, point.z) + 0.025;
      this.pathSamples.push(point);
    }

    const createRibbon = (width: number, yOffset: number, color: Color): void => {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      for (let index = 0; index < this.pathSamples.length; index += 1) {
        const point = this.pathSamples[index];
        const previous = this.pathSamples[Math.max(0, index - 1)];
        const next = this.pathSamples[Math.min(this.pathSamples.length - 1, index + 1)];
        const tangent = new Vec3(next.x - previous.x, 0, next.z - previous.z).normalize();
        const normal = new Vec3(-tangent.z, 0, tangent.x).normalize();
        const left = new Vec3(point.x + normal.x * width, point.y + yOffset, point.z + normal.z * width);
        const right = new Vec3(point.x - normal.x * width, point.y + yOffset, point.z - normal.z * width);
        positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
        normals.push(0, 1, 0, 0, 1, 0);
        uvs.push(0, index / this.pathSamples.length, 1, index / this.pathSamples.length);
        if (index > 0) {
          const a = (index - 1) * 2;
          const b = index * 2;
          indices.push(a, b, a + 1);
          indices.push(b, b + 1, a + 1);
        }
      }
      const material = this.cachedMaterial(`path-${width}`, () => this.material(
        'builtin-standard',
        color,
        {
          roughness: 1,
          texture: this.surfaceTextures.get('path'),
          tiling: [1.2, 24],
        },
      ));
      this.addMesh('Path', { positions, normals, uvs, indices }, material, this.world, false);
    };

    createRibbon(1.22, 0.04, new Color(91, 78, 57, 255));
    createRibbon(0.9, 0.072, new Color(169, 130, 83, 255));
  }

  private buildGrass(): void {
    const random = seededRandom(4117);
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    let vertex = 0;

    for (let tuft = 0; tuft < 760; tuft += 1) {
      const angle = random() * TAU;
      const t = 0.2 + random() * 0.74;
      const edge = edgePoint(angle, t);
      const x = edge.x + (random() - 0.5) * 2;
      const z = edge.z + (random() - 0.5) * 2;
      if (islandT(x, z) > 0.95 || distanceToPath(x, z, this.pathSamples) < 1.25) {
        continue;
      }
      if (Math.hypot(x - LIGHTHOUSE_POSITION.x, z - LIGHTHOUSE_POSITION.z) < 3.7) {
        continue;
      }
      const y = heightAt(x, z) + 0.035;
      const height = 0.28 + random() * 0.42;
      const green = 0.35 + random() * 0.18;
      for (let blade = 0; blade < 3; blade += 1) {
        const offsetAngle = random() * TAU;
        const dx = Math.cos(offsetAngle) * 0.08;
        const dz = Math.sin(offsetAngle) * 0.08;
        const tipOffset = (random() - 0.5) * 0.22;
        positions.push(x - dx, y, z - dz);
        positions.push(x + dx, y, z + dz);
        positions.push(x + tipOffset, y + height, z + tipOffset * 0.4);
        for (let n = 0; n < 3; n += 1) {
          normals.push(0, 1, 0);
          colors.push(0.29, green, 0.24, 1);
        }
        indices.push(vertex, vertex + 1, vertex + 2);
        vertex += 3;
      }
    }

    this.grassMaterial = this.material('builtin-unlit', new Color(255, 255, 255, 255), {
      vertexColor: true,
    });
    this.addMesh('Grass', { positions, normals, colors, indices }, this.grassMaterial, this.world, false);
  }

  private buildTrees(): void {
    const trunkMaterial = this.cachedMaterial('trunk', () => this.material(
      'builtin-standard',
      new Color(166, 124, 86, 255),
      {
        roughness: 0.97,
        texture: this.surfaceTextures.get('bark'),
        tiling: [1.2, 2.4],
      },
    ));
    const leafMaterials = [
      this.cachedMaterial('leaf-canopy-a', () => this.material(
        'builtin-standard',
        new Color(112, 166, 91, 255),
        {
          transparent: true,
          vertexColor: true,
          roughness: 0.9,
          texture: this.surfaceTextures.get('leaves'),
          alphaTest: 0.38,
        },
      )),
      this.cachedMaterial('leaf-canopy-b', () => this.material(
        'builtin-standard',
        new Color(94, 143, 75, 255),
        {
          transparent: true,
          vertexColor: true,
          roughness: 0.92,
          texture: this.surfaceTextures.get('leaves'),
          alphaTest: 0.38,
        },
      )),
      this.cachedMaterial('leaf-canopy-c', () => this.material(
        'builtin-standard',
        new Color(126, 174, 99, 255),
        {
          transparent: true,
          vertexColor: true,
          roughness: 0.9,
          texture: this.surfaceTextures.get('leaves'),
          alphaTest: 0.38,
        },
      )),
    ];
    const treePositions: Array<[number, number, number]> = [
      [-19.1, -1.9, 1.06],
      [-17.7, 7.6, 0.92],
      [-16.6, 13.4, 1.12],
      [-12.3, -12.7, 1.03],
      [-8.4, 16.1, 0.86],
      [-4.3, -15.1, 1.16],
      [-0.4, -10.8, 0.9],
      [5.1, -15.2, 1.02],
      [2.7, 11.2, 0.94],
      [8.7, 8.1, 0.86],
      [13.8, 12.1, 1.08],
      [16.8, 4.1, 0.97],
      [19.2, -5.6, 0.94],
      [14.3, -15.6, 1.09],
      [-1.6, 17.2, 0.88],
    ];
    const random = seededRandom(44103);
    treePositions.forEach(([seedX, seedZ, scale], index) => {
      const x = seedX + (random() - 0.5) * 0.7;
      const z = seedZ + (random() - 0.5) * 0.7;
      const baseY = heightAt(x, z);
      const tree = new Node(`Tree-${index}`);
      this.propRoot.addChild(tree);
      tree.setPosition(x, baseY, z);
      const shape = treeSkeleton(4.3, 7400 + index * 137);
      const branchMesh = this.buildBranchMesh(shape.branches);
      const branches = this.addMesh('Branches', branchMesh, trunkMaterial, tree);
      branches.name = 'TreeBranches';
      const leafMesh = this.buildLeafMesh(shape.foliage);
      const leaves = this.addMesh('Leaves', leafMesh, leafMaterials[index % leafMaterials.length], tree);
      leaves.name = 'TreeLeaves';
      tree.setScale(scale, scale, scale);
      tree.setRotationFromEuler(0, random() * TAU, 0);
    });

    this.buildBushes(leafMaterials[1]);
    this.buildGroundPebbles();
  }

  private buildBranchMesh(branches: TreeBranch[]): any {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const sides = 6;

    for (const branch of branches) {
      if (branch.points.length < 2) {
        continue;
      }
      let distance = 0;
      const ringStart = positions.length / 3;
      for (let pointIndex = 0; pointIndex < branch.points.length; pointIndex += 1) {
        const point = branch.points[pointIndex];
        const previous = branch.points[Math.max(0, pointIndex - 1)];
        const next = branch.points[Math.min(branch.points.length - 1, pointIndex + 1)];
        const tangent = new Vec3(next.x - previous.x, next.y - previous.y, next.z - previous.z);
        if (tangent.lengthSqr() < 0.0001) {
          tangent.set(0, 1, 0);
        } else {
          tangent.normalize();
        }
        if (pointIndex > 0) {
          distance += Vec3.distance(point, branch.points[pointIndex - 1]);
        }
        const helper = Math.abs(tangent.y) > 0.9 ? new Vec3(0, 0, 1) : new Vec3(0, 1, 0);
        const side = new Vec3(
          tangent.y * helper.z - tangent.z * helper.y,
          tangent.z * helper.x - tangent.x * helper.z,
          tangent.x * helper.y - tangent.y * helper.x,
        ).normalize();
        const up = new Vec3(
          side.y * tangent.z - side.z * tangent.y,
          side.z * tangent.x - side.x * tangent.z,
          side.x * tangent.y - side.y * tangent.x,
        ).normalize();
        const progress = pointIndex / Math.max(1, branch.points.length - 1);
        const radius = lerp(branch.radius, branch.tip, progress);
        for (let sideIndex = 0; sideIndex < sides; sideIndex += 1) {
          const angle = sideIndex / sides * TAU;
          const radial = new Vec3(
            side.x * Math.cos(angle) + up.x * Math.sin(angle),
            side.y * Math.cos(angle) + up.y * Math.sin(angle),
            side.z * Math.cos(angle) + up.z * Math.sin(angle),
          );
          positions.push(
            point.x + radial.x * radius,
            point.y + radial.y * radius,
            point.z + radial.z * radius,
          );
          normals.push(radial.x, radial.y, radial.z);
          uvs.push(sideIndex / sides, distance / Math.max(0.12, branch.radius * 8));
        }
      }
      for (let pointIndex = 0; pointIndex < branch.points.length - 1; pointIndex += 1) {
        const current = ringStart + pointIndex * sides;
        const following = current + sides;
        for (let sideIndex = 0; sideIndex < sides; sideIndex += 1) {
          const nextSide = (sideIndex + 1) % sides;
          indices.push(current + sideIndex, following + sideIndex, current + nextSide);
          indices.push(current + nextSide, following + sideIndex, following + nextSide);
        }
      }
    }
    return { positions, normals, uvs, indices };
  }

  private appendLeafCard(
    positions: number[],
    normals: number[],
    uvs: number[],
    colors: number[],
    indices: number[],
    center: Vec3,
    right: Vec3,
    up: Vec3,
    width: number,
    height: number,
    shade: number,
  ): void {
    const halfRight = right.clone().multiplyScalar(width * 0.5);
    const halfUp = up.clone().multiplyScalar(height * 0.5);
    const corners = [
      center.clone().subtract(halfRight).subtract(halfUp),
      center.clone().add(halfRight).subtract(halfUp),
      center.clone().add(halfRight).add(halfUp),
      center.clone().subtract(halfRight).add(halfUp),
    ];
    const cardNormal = new Vec3(
      right.y * up.z - right.z * up.y,
      right.z * up.x - right.x * up.z,
      right.x * up.y - right.y * up.x,
    ).normalize();
    const front = positions.length / 3;
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let corner = 0; corner < 4; corner += 1) {
      positions.push(corners[corner].x, corners[corner].y, corners[corner].z);
      normals.push(cardNormal.x, cardNormal.y, cardNormal.z);
      uvs.push(uv[corner][0], uv[corner][1]);
      colors.push(shade, shade, shade * 0.9, 1);
    }
    indices.push(front, front + 1, front + 2, front, front + 2, front + 3);
    const back = positions.length / 3;
    for (let corner = 0; corner < 4; corner += 1) {
      positions.push(corners[corner].x, corners[corner].y, corners[corner].z);
      normals.push(-cardNormal.x, -cardNormal.y, -cardNormal.z);
      uvs.push(uv[corner][0], uv[corner][1]);
      colors.push(shade * 0.88, shade * 0.92, shade * 0.82, 1);
    }
    indices.push(back, back + 2, back + 1, back, back + 3, back + 2);
  }

  private buildLeafMesh(foliage: TreeLeaf[]): any {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (const leaf of foliage) {
      const yaw = leaf.yaw;
      const right = new Vec3(Math.cos(yaw), 0, Math.sin(yaw));
      const forward = new Vec3(-Math.sin(yaw), 0, Math.cos(yaw));
      const crownCenter = leaf.position.clone().add(new Vec3(0, leaf.size * 0.34, 0));
      this.appendLeafCard(
        positions,
        normals,
        uvs,
        colors,
        indices,
        crownCenter,
        right,
        forward,
        leaf.size * 1.34,
        leaf.size * 1.2,
        leaf.shade,
      );
      const tiltedUp = new Vec3(forward.x * leaf.lean * 0.22, 1, forward.z * leaf.lean * 0.22).normalize();
      const verticalCenter = leaf.position.clone().add(new Vec3(0, leaf.size * 0.64, 0));
      this.appendLeafCard(
        positions,
        normals,
        uvs,
        colors,
        indices,
        verticalCenter,
        right,
        tiltedUp,
        leaf.size * 1.02,
        leaf.size * 1.5,
        leaf.shade * 0.96,
      );
      this.appendLeafCard(
        positions,
        normals,
        uvs,
        colors,
        indices,
        verticalCenter.clone(),
        forward,
        tiltedUp,
        leaf.size * 0.96,
        leaf.size * 1.42,
        leaf.shade * 0.92,
      );
    }
    return { positions, normals, uvs, colors, indices };
  }

  private buildBushes(leafMaterial: Material): void {
    const random = seededRandom(55201);
    const foliage: TreeLeaf[] = [];
    for (let index = 0; index < 46; index += 1) {
      const angle = random() * TAU;
      const edge = edgePoint(angle, 0.54 + random() * 0.35);
      const x = edge.x + (random() - 0.5) * 2.4;
      const z = edge.z + (random() - 0.5) * 2.4;
      if (islandT(x, z) > 0.9 || distanceToPath(x, z, this.pathSamples) < 1.6) {
        continue;
      }
      if (Math.hypot(x - LIGHTHOUSE_POSITION.x, z - LIGHTHOUSE_POSITION.z) < 4.2) {
        continue;
      }
      const base = new Vec3(x, heightAt(x, z) + 0.03, z);
      for (let cluster = 0; cluster < 3; cluster += 1) {
        foliage.push({
          position: base.clone().add(new Vec3((random() - 0.5) * 0.48, 0.02, (random() - 0.5) * 0.48)),
          size: 0.38 + random() * 0.24,
          yaw: random() * TAU,
          lean: (random() - 0.5) * 0.5,
          shade: 0.66 + random() * 0.25,
        });
      }
    }
    if (foliage.length > 0) {
      this.addMesh('Shrubs', this.buildLeafMesh(foliage), leafMaterial, this.propRoot);
    }
  }

  private buildGroundPebbles(): void {
    const random = seededRandom(61771);
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const baseVertices = [
      new Vec3(0, 1, 0),
      new Vec3(0.78, 0.08, 0.4),
      new Vec3(-0.34, 0.12, 0.74),
      new Vec3(-0.74, 0.02, -0.18),
      new Vec3(0.18, 0.06, -0.82),
      new Vec3(0.06, -0.45, 0.08),
    ];
    const faces = [
      [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
      [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
    ];
    for (let pebble = 0; pebble < 190; pebble += 1) {
      const angle = random() * TAU;
      const edge = edgePoint(angle, 0.18 + random() * 0.74);
      const x = edge.x + (random() - 0.5) * 2.2;
      const z = edge.z + (random() - 0.5) * 2.2;
      if (islandT(x, z) > 0.93 || distanceToPath(x, z, this.pathSamples) < 1.36) {
        continue;
      }
      const y = heightAt(x, z) + 0.025;
      const size = 0.055 + random() * 0.12;
      const yaw = random() * TAU;
      const start = positions.length / 3;
      const tint = 0.42 + random() * 0.18;
      for (const vertex of baseVertices) {
        const rx = vertex.x * Math.cos(yaw) - vertex.z * Math.sin(yaw);
        const rz = vertex.x * Math.sin(yaw) + vertex.z * Math.cos(yaw);
        positions.push(x + rx * size * 1.35, y + vertex.y * size, z + rz * size);
        normals.push(vertex.x, vertex.y, vertex.z);
        colors.push(tint, tint * 0.96, tint * 0.82, 1);
      }
      for (const face of faces) {
        indices.push(start + face[0], start + face[1], start + face[2]);
      }
    }
    const material = this.cachedMaterial('pebbles', () => this.material(
      'builtin-standard',
      new Color(255, 255, 255, 255),
      { vertexColor: true, roughness: 0.98 },
    ));
    this.addMesh('Pebbles', { positions, normals, colors, indices }, material, this.world, false);
  }

  private buildCore(): void {
    const y = heightAt(LIGHTHOUSE_POSITION.x, LIGHTHOUSE_POSITION.z);
    this.coreNode = new Node('LighthouseCore');
    this.world.addChild(this.coreNode);
    this.coreNode.setPosition(LIGHTHOUSE_POSITION.x, y, LIGHTHOUSE_POSITION.z);

    const orbMaterial = this.material('builtin-standard', new Color(94, 236, 215, 255), {
      roughness: 0.18,
      metallic: 0.05,
      emissive: new Color(48, 185, 171, 255),
    });
    this.coreOrb = this.addMesh('CoreOrb', primitives.sphere(1, { segments: 14 }), orbMaterial, this.coreNode, false);
    this.coreOrb.setScale(0.72, 0.9, 0.72);
    this.coreOrb.setPosition(0, 1.75, 0);

    const ringMaterial = this.material('builtin-unlit', new Color(111, 238, 214, 230), {
      transparent: true,
    });
    this.coreRing = this.addMesh(
      'CoreRing',
      primitives.torus(2.15, 0.055, { radialSegments: 40, tubularSegments: 8 }),
      ringMaterial,
      this.coreNode,
      false,
    );
    this.coreRing.setPosition(0, 0.12, 0);
    this.coreRing.setRotationFromEuler(0, 0, 0);

    const lightNode = new Node('CoreLight');
    this.coreNode.addChild(lightNode);
    lightNode.setPosition(0, 2.1, 0);
    this.coreLight = lightNode.addComponent(PointLight);
    this.coreLight.color = new Color(95, 238, 213, 255);
    this.coreLight.range = 10;
    this.coreLight.illuminance = 920;
  }

  private buildHeroRoot(): void {
    this.heroRoot = new Node('HeroRoot');
    this.heroRoot.setPosition(HERO_START.x, heightAt(HERO_START.x, HERO_START.z), HERO_START.z);
    this.world.addChild(this.heroRoot);
    this.heroPosition.set(this.heroRoot.position);
    this.addGroundDisc(this.heroRoot, 0.82, new Color(8, 15, 14, 88));
    this.addSelectionRing(this.heroRoot);
  }

  private addGroundDisc(parent: Node, radius: number, color: Color): Node {
    const material = this.material('builtin-unlit', color, { transparent: true });
    const disc = this.addMesh(
      'ShadowDisc',
      primitives.cylinder(radius, radius, 0.018, { radialSegments: 24 }),
      material,
      parent,
      false,
    );
    disc.setPosition(0, 0.025, 0);
    return disc;
  }

  private addSelectionRing(parent: Node): Node {
    const material = this.material('builtin-unlit', new Color(91, 235, 212, 130), { transparent: true });
    const ring = this.addMesh(
      'SelectionRing',
      primitives.torus(0.86, 0.025, { radialSegments: 36, tubularSegments: 6 }),
      material,
      parent,
      false,
    );
    ring.setPosition(0, 0.045, 0);
    return ring;
  }

  private addDangerRing(parent: Node, radius: number): Node {
    const segments = 28;
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const inner = radius * 0.79;
    const outer = radius;
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = segment / segments * TAU;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      positions.push(cos * inner, 0, sin * inner, cos * outer, 0, sin * outer);
      normals.push(0, 1, 0, 0, 1, 0);
      colors.push(1, 0.72, 0.4, 0.18, 1, 0.36, 0.18, 0.8);
      if (segment > 0) {
        const base = (segment - 1) * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    const closing = (segments - 1) * 2;
    indices.push(closing, 0, closing + 1, closing + 1, 0, 1);
    const material = this.cachedMaterial('danger-ring', () => this.material(
      'builtin-unlit',
      new Color(255, 255, 255, 255),
      { transparent: true, vertexColor: true },
    ));
    const ring = this.addMesh('DangerRing', { positions, normals, colors, indices }, material, parent, false);
    ring.setPosition(0, 0.055, 0);
    return ring;
  }

  private async loadAssets(): Promise<void> {
    const entries: Array<[string, string, string]> = [
      ['hero', 'models/hero/hero', '英雄'],
      ['worker', 'models/worker/worker', '潮汐虫'],
      ['swift', 'models/swift/swift', '疾行虫'],
      ['armor', 'models/armor/armor', '铁甲虫'],
      ['boss', 'models/boss/boss', '虫王'],
      ['lighthouse', 'models/lighthouse/lighthouse', '灯塔'],
      ['dock', 'models/dock-terrace/dock-terrace', '码头'],
      ['relay', 'models/relay-station/relay-station', '中继站'],
      ['rocks', 'models/rocks/rocks', '礁石'],
      ['shipwreck', 'models/shipwreck/shipwreck', '沉船'],
    ];
    const initial = entries.filter(([key]) => key === 'hero' || key === 'worker' || key === 'lighthouse');
    const deferred = entries.filter(([key]) => !initial.some(([initialKey]) => initialKey === key));
    await this.loadModelEntries(initial, 3);

    this.showLoading('正在校准潮汐', 1);
    this.spawnHero();
    this.spawnProps();
    this.ready = true;
    this.phase = 'intro';
    this.showLoading('', -1);
    this.hud()?.showStart?.();
    this.updateCamera(0.016, true);
    this.pushHud(true);
    window.setTimeout(() => { void this.loadModelEntries(deferred, 2, false); }, 900);
  }

  private async loadModelEntries(
    entries: Array<[string, string, string]>,
    concurrency: number,
    reportProgress = true,
  ): Promise<void> {
    let cursor = 0;
    let completed = 0;
    const worker = async (): Promise<void> => {
      while (cursor < entries.length) {
        const [key, path, label] = entries[cursor];
        cursor += 1;
        if (reportProgress) {
          this.showLoading(`正在装载${label}`, completed / entries.length);
        }
        try {
          const prefab = await this.loadPrefab(path);
          if (prefab) {
            this.models.set(key, prefab);
            if (this.ready) {
              this.spawnProps();
            }
          }
        } catch (error) {
          console.error(`[Bug Tide] Failed to load ${path}`, error);
        }
        completed += 1;
      }
    };
    const workers = Math.max(1, Math.min(concurrency, entries.length));
    await Promise.all(Array.from({ length: workers }, () => worker()));
  }

  private loadPrefab(path: string): Promise<Prefab | null> {
    return new Promise((resolve) => {
      resources.load(path, Prefab, (error, asset) => {
        if (error) {
          resolve(null);
          return;
        }
        resolve(asset as Prefab);
      });
    });
  }

  private spawnHero(): void {
    const prefab = this.models.get('hero');
    if (prefab) {
      this.heroVisual = instantiate(prefab);
      this.heroVisual.name = 'HeroModel';
      this.heroRoot.addChild(this.heroVisual);
      this.heroVisual.setScale(1.5, 1.5, 1.5);
      this.setupModelShadows(this.heroVisual);
    } else {
      this.heroVisual = new Node('HeroFallback');
      this.heroRoot.addChild(this.heroVisual);
      const body = this.addMesh(
        'Body',
        primitives.capsule(0.4, 1.5, { radialSegments: 12 }),
        this.material('builtin-standard', new Color(207, 209, 194, 255), { roughness: 0.7 }),
        this.heroVisual,
      );
      body.setPosition(0, 1, 0);
    }
    this.heroVisual.setPosition(0, 0, 0);
    this.heroPosition.set(this.heroRoot.position);
  }

  private setupModelShadows(root: Node): void {
    for (const renderer of root.getComponentsInChildren(MeshRenderer)) {
      renderer.shadowCastingMode = MeshRenderer.ShadowCastingMode.ON;
      renderer.receiveShadow = true;
    }
  }

  private addProp(key: string, position: Vec3, scale: number, rotationY = 0): Node | null {
    const prefab = this.models.get(key);
    if (!prefab) {
      return null;
    }
    const node = instantiate(prefab);
    node.name = `${key}-prop`;
    this.propRoot.addChild(node);
    node.setPosition(position);
    node.setScale(scale, scale, scale);
    node.setRotationFromEuler(0, rotationY, 0);
    this.setupModelShadows(node);
    return node;
  }

  private spawnProps(): void {
    const coreY = heightAt(LIGHTHOUSE_POSITION.x, LIGHTHOUSE_POSITION.z);
    if (!this.spawnedProps.has('lighthouse')) {
      const lighthouse = this.addProp('lighthouse', new Vec3(LIGHTHOUSE_POSITION.x, coreY, LIGHTHOUSE_POSITION.z), 1.32, -28);
      if (lighthouse) this.spawnedProps.add('lighthouse');
    }
    if (!this.spawnedProps.has('dock')) {
      const dock = this.addProp('dock', new Vec3(DECK_POSITION.x, DECK_POSITION.y, DECK_POSITION.z), 1.55, 16);
      if (dock) this.spawnedProps.add('dock');
    }
    if (!this.spawnedProps.has('relay')) {
      const relay = this.addProp('relay', new Vec3(0.6, heightAt(0.6, 0.2), 0.2), 0.82, 18);
      if (relay) this.spawnedProps.add('relay');
    }
    if (!this.spawnedProps.has('shipwreck')) {
      const shipwreck = this.addProp('shipwreck', new Vec3(-28, -0.42, -16.5), 2.4, 24);
      if (shipwreck) this.spawnedProps.add('shipwreck');
    }

    const rockPositions: Array<[number, number, number]> = [
      [-14.2, 0.1, 1.15],
      [7.2, 4.2, 0.88],
      [14.8, -13.4, 1.35],
      [-3.8, -8.6, 0.7],
      [17.1, 2.2, 0.94],
      [4.4, 11.6, 0.82],
    ];
    if (!this.spawnedProps.has('rocks') && this.models.has('rocks')) {
      rockPositions.forEach(([x, z, scale], index) => {
        this.addProp('rocks', new Vec3(x, heightAt(x, z) - 0.08, z), scale, index * 31);
      });
      this.spawnedProps.add('rocks');
    }

    if (!this.spawnedProps.has('dock-details')) {
      this.addDockDetails();
      this.spawnedProps.add('dock-details');
    }
  }

  private addDockDetails(): void {
    const wood = this.cachedMaterial('wood', () => this.material(
      'builtin-standard',
      new Color(99, 73, 48, 255),
      { roughness: 0.92 },
    ));
    const light = this.cachedMaterial('dock-light', () => this.material(
      'builtin-unlit',
      new Color(255, 189, 101, 255),
      {},
    ));
    for (let index = 0; index < 3; index += 1) {
      const x = DECK_POSITION.x - 2.2 + index * 2.1;
      const z = DECK_POSITION.z - 1.8;
      const y = heightAt(x, z) + 0.14;
      const post = this.addMesh('DockPost', primitives.cylinder(0.09, 0.12, 1.9, { radialSegments: 6 }), wood, this.propRoot);
      post.setPosition(x, y + 0.95, z);
      const lamp = this.addMesh('DockLamp', primitives.sphere(0.15, { segments: 8 }), light, this.propRoot, false);
      lamp.setPosition(x, y + 2.02, z);
    }
  }

  private bindInput(): void {
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
    input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
    input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
  }

  private onKeyDown(event: EventKeyboard): void {
    this.keys.add(event.keyCode);
    if (event.keyCode === KeyCode.SPACE) {
      this.keyOverdrive = true;
    }
  }

  private onKeyUp(event: EventKeyboard): void {
    this.keys.delete(event.keyCode);
    if (event.keyCode === KeyCode.SPACE) {
      this.keyOverdrive = false;
    }
  }

  private onMouseDown(event: EventMouse): void {
    if (event.getButton() === EventMouse.BUTTON_LEFT) {
      this.keyOverdrive = true;
    }
  }

  private onMouseUp(event: EventMouse): void {
    if (event.getButton() === EventMouse.BUTTON_LEFT) {
      this.keyOverdrive = false;
    }
  }

  private startRun(): void {
    if (this.phase !== 'intro') {
      return;
    }
    this.phase = 'playing';
    this.hud()?.hideStart?.();
    this.hud()?.setPhase?.('playing');
    this.startWave(0);
    (window as any).BugTideSfx?.play?.('wave');
  }

  private startWave(index: number): void {
    this.waveIndex = index;
    const wave = WAVES[index];
    this.waveSpawnQueue = [];
    for (const unit of wave.units) {
      for (let count = 0; count < unit.count; count += 1) {
        this.waveSpawnQueue.push(unit.kind);
      }
    }
    this.waveSpawnTimer = 1.15;
    this.waveClearTimer = 0;
    this.boss = null;
    this.phase = 'playing';
    this.hud()?.banner?.(wave.title, wave.subtitle, 2200);
    this.pushHud(true);
  }

  private update(dt: number): void {
    const delta = Math.min(0.05, dt);
    this.elapsed += delta;
    this.animateWorld(delta);
    this.updateParticles(delta);

    if (!this.ready) {
      return;
    }

    this.updateCamera(delta);
    this.updateHud(delta);

    if (this.phase === 'intro') {
      if (this.controls().started) {
        this.startRun();
      }
      this.idleHero(delta);
      return;
    }

    if (this.phase === 'upgrade') {
      this.updateUpgrade(delta);
      return;
    }

    if (this.phase === 'result') {
      if (this.controls().restart) {
        this.restartRun();
      }
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    this.updateHero(delta);
    this.updateBullets(delta);
    this.updateEnemies(delta);
    this.updateWave(delta);
    this.updateOverdrive(delta);
  }

  private animateWorld(dt: number): void {
    if (this.waterMaterial) {
      this.waterTiling.z = Math.sin(this.elapsed * 0.035) * 0.012;
      this.waterTiling.w = (this.waterTiling.w + dt * 0.0018) % 1;
      this.waterMaterial.setProperty('tilingOffset', this.waterTiling);
    }
    if (this.coreOrb) {
      const pulse = 1 + Math.sin(this.elapsed * 2.4) * 0.06;
      this.coreOrb.setScale(0.72 * pulse, 0.9 * pulse, 0.72 * pulse);
      this.coreOrb.setPosition(0, 1.75 + Math.sin(this.elapsed * 1.7) * 0.08, 0);
    }
    if (this.coreRing) {
      this.coreRing.setRotationFromEuler(0, this.elapsed * 18, 0);
    }
    if (this.coreLight) {
      this.coreLight.illuminance = 2300 + Math.sin(this.elapsed * 2.2) * 300;
    }
  }

  private idleHero(dt: number): void {
    if (!this.heroVisual) {
      return;
    }
    this.heroVisual.setPosition(0, Math.sin(this.elapsed * 2) * 0.018, 0);
  }

  private updateOverdrive(dt: number): void {
    this.overdriveCooldown = Math.max(0, this.overdriveCooldown - dt);
    this.overdrive = Math.max(0, this.overdrive - dt);
    const wantsOverdrive = this.keyOverdrive || this.controls().overdriveHeld;
    if (wantsOverdrive && this.overdriveCooldown <= 0 && this.overdrive <= 0) {
      this.overdrive = 2.8;
      this.overdriveCooldown = 8.5;
      this.trauma = Math.max(this.trauma, 0.2);
      (window as any).BugTideSfx?.play?.('overdrive');
    }
  }

  private updateHero(dt: number): void {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has(KeyCode.KEY_A) || this.keys.has(KeyCode.ARROW_LEFT)) moveX -= 1;
    if (this.keys.has(KeyCode.KEY_D) || this.keys.has(KeyCode.ARROW_RIGHT)) moveX += 1;
    if (this.keys.has(KeyCode.KEY_W) || this.keys.has(KeyCode.ARROW_UP)) moveZ -= 1;
    if (this.keys.has(KeyCode.KEY_S) || this.keys.has(KeyCode.ARROW_DOWN)) moveZ += 1;
    const controls = this.controls();
    moveX += Number(controls.moveX) || 0;
    moveZ += Number(controls.moveY) || 0;
    const movement = new Vec3(moveX, 0, moveZ);
    if (movement.lengthSqr() > 1) {
      movement.normalize();
    }

    if (movement.lengthSqr() > 0.0001) {
      const nextX = this.heroPosition.x + movement.x * this.heroSpeed * dt;
      const nextZ = this.heroPosition.z + movement.z * this.heroSpeed * dt;
      const t = islandT(nextX, nextZ);
      if (t < 0.91) {
        this.heroPosition.x = nextX;
        this.heroPosition.z = nextZ;
      }
    }
    const targetY = heightAt(this.heroPosition.x, this.heroPosition.z) + 0.035;
    this.heroPosition.y = lerp(this.heroPosition.y, targetY, 1 - Math.exp(-dt * 14));
    this.heroRoot.setPosition(this.heroPosition);

    const target = this.nearestEnemy();
    if (target) {
      this.heroAim.set(target.node.position.x - this.heroPosition.x, 0, target.node.position.z - this.heroPosition.z);
    } else if (movement.lengthSqr() > 0.001) {
      this.heroAim.set(movement.x, 0, movement.z);
    }
    if (this.heroAim.lengthSqr() > 0.001) {
      this.heroAim.normalize();
      const yaw = toDegrees(Math.atan2(this.heroAim.x, this.heroAim.z));
      this.heroRoot.setRotationFromEuler(0, yaw, 0);
    }

    const moving = movement.lengthSqr() > 0.001;
    const bob = moving ? Math.sin(this.elapsed * 13) * 0.035 : Math.sin(this.elapsed * 2) * 0.018;
    this.heroVisual.setPosition(0, bob, 0);
    this.heroVisual.setRotationFromEuler(0, 0, moving ? Math.sin(this.elapsed * 9) * 2.2 : 0);

    this.fireTimer -= dt;
    if (target && flatDistance(this.heroPosition, target.node.position) < 18 && this.fireTimer <= 0) {
      this.fireAt(target);
    }
    this.heroInvulnerable = Math.max(0, this.heroInvulnerable - dt);
  }

  private fireAt(target: Enemy): void {
    const targetDirection = new Vec3(
      LIGHTHOUSE_POSITION.x - target.node.position.x,
      0,
      LIGHTHOUSE_POSITION.z - target.node.position.z,
    ).normalize();
    const travelTime = flatDistance(this.heroPosition, target.node.position) / 27;
    const aimX = target.node.position.x + targetDirection.x * target.stats.speed * travelTime;
    const aimZ = target.node.position.z + targetDirection.z * target.stats.speed * travelTime;
    const baseYaw = Math.atan2(
      aimX - this.heroPosition.x,
      aimZ - this.heroPosition.z,
    );
    const spreadStep = 0.105;
    const start = -(this.bulletCount - 1) * 0.5;
    let muzzle = new Vec3();
    for (let index = 0; index < this.bulletCount; index += 1) {
      const yaw = baseYaw + (start + index) * spreadStep;
      const direction = new Vec3(Math.sin(yaw), 0, Math.cos(yaw));
      muzzle = new Vec3(
        this.heroPosition.x + direction.x * 0.82,
        this.heroPosition.y + 1.36,
        this.heroPosition.z + direction.z * 0.82,
      );
      const bulletNode = new Node('Bullet');
      this.effects.addChild(bulletNode);
      bulletNode.setPosition(muzzle);
      const core = this.addMesh(
        'BulletCore',
        primitives.sphere(0.105, { segments: 7 }),
        this.cachedMaterial('bullet-core', () => this.material(
          'builtin-unlit',
          new Color(255, 218, 128, 255),
          {},
        )),
        bulletNode,
        false,
      );
      const glow = this.addMesh(
        'BulletGlow',
        primitives.sphere(0.3, { segments: 7 }),
        this.cachedMaterial('bullet-glow', () => this.material(
          'builtin-unlit',
          new Color(255, 171, 70, 90),
          { transparent: true },
        )),
        bulletNode,
        false,
      );
      glow.setScale(1, 1, 1.8);
      core.setPosition(0, 0, 0);
      this.bullets.push({
        node: bulletNode,
        velocity: direction.multiplyScalar(this.overdrive > 0 ? 32 : 27),
        damage: this.bulletDamage,
        life: 1.1,
      });
    }
    this.fireTimer = (this.overdrive > 0 ? this.fireInterval * 0.5 : this.fireInterval);
    (window as any).BugTideSfx?.play?.('shot');
    this.spawnMuzzle(muzzle);
  }

  private spawnMuzzle(position: Vec3): void {
    const node = new Node('Muzzle');
    this.effects.addChild(node);
    node.setPosition(position);
    this.addMesh(
      'Flash',
      primitives.sphere(0.2, { segments: 6 }),
      this.cachedMaterial('muzzle', () => this.material('builtin-unlit', new Color(255, 205, 116, 220), { transparent: true })),
      node,
      false,
    );
    this.particles.push({ node, velocity: new Vec3(), life: 0.075, maxLife: 0.075 });
  }

  private nearestEnemy(): Enemy | null {
    let best: Enemy | null = null;
    let bestDistance = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const distance = flatDistance(this.heroPosition, enemy.node.position);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = enemy;
      }
    }
    return best;
  }

  private updateBullets(dt: number): void {
    for (let index = this.bullets.length - 1; index >= 0; index -= 1) {
      const bullet = this.bullets[index];
      bullet.life -= dt;
      bullet.node.setPosition(
        bullet.node.position.x + bullet.velocity.x * dt,
        bullet.node.position.y,
        bullet.node.position.z + bullet.velocity.z * dt,
      );
      let hit = false;
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0) continue;
        if (flatDistance(bullet.node.position, enemy.node.position) < enemy.stats.radius + 0.3) {
          this.damageEnemy(enemy, bullet.damage);
          hit = true;
          break;
        }
      }
      if (hit || bullet.life <= 0) {
        bullet.node.destroy();
        this.bullets.splice(index, 1);
      }
    }
  }

  private damageEnemy(enemy: Enemy, damage: number): void {
    enemy.hp -= damage;
    enemy.hitPulse = 0.14;
    this.spawnBurst(enemy.node.position.clone().add(new Vec3(0, 0.55, 0)), new Color(255, 181, 85, 255), 3, 0.28);
    (window as any).BugTideSfx?.play?.('hit');
    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private killEnemy(enemy: Enemy): void {
    const index = this.enemies.indexOf(enemy);
    if (index < 0) {
      return;
    }
    this.enemies.splice(index, 1);
    this.score += enemy.stats.score;
    this.kills += 1;
    this.spawnBurst(enemy.node.position.clone().add(new Vec3(0, 0.5, 0)), new Color(255, 126, 82, 255), 9, 0.5);
    this.spawnRing(enemy.node.position, new Color(255, 154, 102, 190), 0.6, 2.2);
    enemy.node.destroy();
    if (this.boss === enemy) {
      this.boss = null;
      this.trauma = 0.75;
    }
    (window as any).BugTideSfx?.play?.('kill');
  }

  private spawnBurst(position: Vec3, color: Color, count: number, scale: number): void {
    for (let index = 0; index < count; index += 1) {
      const node = new Node('Spark');
      this.effects.addChild(node);
      node.setPosition(position);
      const spark = this.addMesh(
        'SparkMesh',
        primitives.sphere(0.09, { segments: 5 }),
        this.cachedMaterial(`spark-${color.r}`, () => this.material('builtin-unlit', color, { transparent: true })),
        node,
        false,
      );
      spark.setScale(scale, scale, scale);
      const angle = Math.random() * TAU;
      const speed = 1.4 + Math.random() * 3.2;
      this.particles.push({
        node,
        velocity: new Vec3(Math.cos(angle) * speed, 1.2 + Math.random() * 2.1, Math.sin(angle) * speed),
        life: 0.3 + Math.random() * 0.3,
        maxLife: 0.6,
      });
    }
  }

  private spawnRing(position: Vec3, color: Color, startScale: number, endScale: number): void {
    const node = new Node('Shockwave');
    this.effects.addChild(node);
    node.setPosition(position.x, position.y + 0.08, position.z);
    const material = this.material('builtin-unlit', color, { transparent: true });
    const ring = this.addMesh(
      'Ring',
      primitives.torus(1, 0.035, { radialSegments: 30, tubularSegments: 5 }),
      material,
      node,
      false,
    );
    ring.setScale(startScale, 1, startScale);
    tween(node)
      .to(0.45, { scale: new Vec3(endScale, 1, endScale) }, { easing: 'quadOut' })
      .call(() => node.destroy())
      .start();
  }

  private updateParticles(dt: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.node.destroy();
        this.particles.splice(index, 1);
        continue;
      }
      particle.velocity.y -= 8.5 * dt;
      particle.node.setPosition(
        particle.node.position.x + particle.velocity.x * dt,
        particle.node.position.y + particle.velocity.y * dt,
        particle.node.position.z + particle.velocity.z * dt,
      );
      const scale = Math.max(0.01, particle.life / particle.maxLife);
      particle.node.setScale(scale, scale, scale);
    }
  }

  private updateEnemies(dt: number): void {
    const corePosition = new Vec3(LIGHTHOUSE_POSITION.x, heightAt(LIGHTHOUSE_POSITION.x, LIGHTHOUSE_POSITION.z), LIGHTHOUSE_POSITION.z);
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const position = enemy.node.position;
      const direction = new Vec3(corePosition.x - position.x, 0, corePosition.z - position.z);
      const distance = direction.length();
      if (distance > 0.001) {
        direction.normalize();
      }
      const wander = new Vec3(-direction.z, 0, direction.x).multiplyScalar(
        Math.sin(this.elapsed * 1.8 + enemy.phase) * 0.16,
      );
      if (distance > CORE_STOP_DISTANCE) {
        const nextX = position.x + (direction.x + wander.x) * enemy.stats.speed * dt;
        const nextZ = position.z + (direction.z + wander.z) * enemy.stats.speed * dt;
        enemy.node.setPosition(nextX, Math.max(-0.42, heightAt(nextX, nextZ)) + 0.03, nextZ);
      }
      const yaw = toDegrees(Math.atan2(direction.x, direction.z));
      enemy.node.setRotationFromEuler(0, yaw, 0);

      enemy.attackTimer -= dt;
      if (distance <= CORE_STOP_DISTANCE + 0.5 && enemy.attackTimer <= 0) {
        enemy.attackTimer = enemy.stats.attackInterval;
        this.damageCore(enemy.stats.coreDamage);
        this.spawnRing(corePosition, new Color(255, 102, 87, 180), 0.6, 2.4);
      }
      if (flatDistance(position, this.heroPosition) < 1.15 + enemy.stats.radius) {
        if (enemy.attackTimer <= 0) {
          enemy.attackTimer = enemy.stats.attackInterval;
          this.damageHero(enemy.stats.damage);
        }
      }

      enemy.hitPulse = Math.max(0, enemy.hitPulse - dt);
      const punch = enemy.hitPulse > 0 ? 1 + enemy.hitPulse * 0.55 : 1;
      enemy.node.setScale(enemy.baseScale * punch, enemy.baseScale * punch, enemy.baseScale * punch);
    }
  }

  private updateWave(dt: number): void {
    if (this.waveSpawnQueue.length > 0) {
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0) {
        const kind = this.waveSpawnQueue.shift();
        if (kind) {
          this.spawnEnemy(kind);
        }
        this.waveSpawnTimer = WAVES[this.waveIndex].interval;
      }
      return;
    }
    if (this.enemies.length === 0) {
      this.waveClearTimer += dt;
      if (this.waveClearTimer > 1.3) {
        this.finishWave();
      }
    }
  }

  private spawnEnemy(kind: EnemyKind): void {
    const stats = ENEMY_STATS[kind];
    const angle = Math.random() * TAU;
    const edge = edgePoint(angle, 0.965);
    const position = new Vec3(edge.x, heightAt(edge.x, edge.z) + 0.04, edge.z);
    const node = new Node(`Enemy-${kind}`);
    this.actors.addChild(node);
    node.setPosition(position);
    node.setScale(stats.scale, stats.scale, stats.scale);
    const prefab = this.models.get(kind);
    if (prefab) {
      const visual = instantiate(prefab);
      visual.name = 'EnemyModel';
      node.addChild(visual);
      this.setupModelShadows(visual);
    } else {
      const fallback = this.addMesh(
        'Fallback',
        primitives.sphere(0.65, { segments: 8 }),
        this.material('builtin-standard', new Color(153, 78, 68, 255), { roughness: 0.7 }),
        node,
      );
      fallback.setPosition(0, 0.5, 0);
    }
    this.addGroundDisc(node, stats.radius * 0.9, new Color(23, 23, 20, 75));
    this.addDangerRing(node, stats.radius * 1.18);
    const enemy: Enemy = {
      kind,
      node,
      hp: stats.hp,
      maxHp: stats.hp,
      stats,
      attackTimer: 0.5 + Math.random() * 0.4,
      hitPulse: 0,
      phase: Math.random() * TAU,
      baseScale: stats.scale,
    };
    this.enemies.push(enemy);
    if (kind === 'boss') {
      this.boss = enemy;
      this.hud()?.banner?.('虫王上岸', '它的甲壳能挡住普通弹药，集中火力。', 2000);
      this.trauma = 0.5;
    }
    this.spawnRing(position, new Color(255, 127, 86, 190), 0.5, 1.8);
  }

  private finishWave(): void {
    if (WAVES[this.waveIndex].upgrade) {
      this.showUpgrade();
      return;
    }
    this.endRun(true);
  }

  private showUpgrade(): void {
    this.phase = 'upgrade';
    this.upgradeTimer = 0;
    const choices: Upgrade[] = [
      {
        id: 'damage',
        title: '过载弹芯',
        description: '子弹伤害 +35%',
        apply: () => { this.bulletDamage *= 1.35; },
      },
      {
        id: 'rate',
        title: '快循环机匣',
        description: '射击速度 +25%',
        apply: () => { this.fireInterval = Math.max(0.11, this.fireInterval * 0.75); },
      },
      {
        id: 'multishot',
        title: '分流弹匣',
        description: '额外发射一枚偏向弹',
        apply: () => { this.bulletCount += 1; },
      },
      {
        id: 'speed',
        title: '轻量护靴',
        description: '移动速度 +12%',
        apply: () => { this.heroSpeed *= 1.12; },
      },
      {
        id: 'heal',
        title: '应急补给',
        description: '回复 35 点生命',
        apply: () => { this.heroHp = Math.min(HERO_MAX_HP, this.heroHp + 35); },
      },
      {
        id: 'core',
        title: '灯塔护盾',
        description: '核心回复 25 点耐久',
        apply: () => { this.coreHp = Math.min(CORE_MAX_HP, this.coreHp + 25); },
      },
    ];
    this.upgradeChoices = [...choices].sort(() => Math.random() - 0.5).slice(0, 3);
    this.controls().upgradeChoice = -1;
    this.hud()?.showUpgrade?.(this.upgradeChoices.map(({ id, title, description }) => ({ id, title, description })));
  }

  private updateUpgrade(dt: number): void {
    this.upgradeTimer += dt;
    const choice = Number(this.controls().upgradeChoice);
    if (choice >= 0 && choice < this.upgradeChoices.length) {
      this.upgradeChoices[choice].apply();
      this.controls().upgradeChoice = -1;
      this.hud()?.hideUpgrade?.();
      this.nextWave();
      return;
    }
    if (this.upgradeTimer > 14) {
      this.upgradeChoices[0].apply();
      this.hud()?.hideUpgrade?.();
      this.nextWave();
    }
  }

  private nextWave(): void {
    if (this.waveIndex + 1 >= WAVES.length) {
      this.endRun(true);
      return;
    }
    this.startWave(this.waveIndex + 1);
    (window as any).BugTideSfx?.play?.('wave');
  }

  private damageCore(amount: number): void {
    this.coreHp = Math.max(0, this.coreHp - amount);
    this.trauma = Math.min(1, this.trauma + 0.34);
    this.hud()?.damageFlash?.();
    (window as any).BugTideSfx?.play?.('hurt');
    if (this.coreHp <= 0) {
      this.endRun(false);
    }
  }

  private damageHero(amount: number): void {
    if (this.heroInvulnerable > 0) {
      return;
    }
    this.heroInvulnerable = 0.72;
    this.heroHp = Math.max(0, this.heroHp - amount);
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.hud()?.damageFlash?.();
    (window as any).BugTideSfx?.play?.('hurt');
    if (this.heroHp <= 0) {
      this.endRun(false);
    }
  }

  private endRun(victory: boolean): void {
    if (this.phase === 'result') {
      return;
    }
    this.phase = 'result';
    this.overdrive = 0;
    this.overdriveCooldown = 0;
    this.score += this.coreHp * 3 + (victory ? 300 : 0);
    const bestKey = 'bugtide.cocos.best';
    const previousBest = Number(sys.localStorage.getItem(bestKey) || 0);
    const best = Math.max(previousBest, this.score);
    sys.localStorage.setItem(bestKey, String(best));
    this.hud()?.showResult?.({
      victory,
      score: this.score,
      best,
      kills: this.kills,
      coreHp: this.coreHp,
      heroHp: this.heroHp,
      wave: Math.min(this.waveIndex + 1, WAVES.length),
    });
    this.hud()?.setPhase?.(victory ? 'victory' : 'defeat');
    this.controls().restart = false;
    (window as any).BugTideSfx?.play?.(victory ? 'victory' : 'defeat');
  }

  private restartRun(): void {
    for (const enemy of this.enemies) {
      enemy.node.destroy();
    }
    this.enemies = [];
    for (const bullet of this.bullets) {
      bullet.node.destroy();
    }
    this.bullets = [];
    for (const particle of this.particles) {
      particle.node.destroy();
    }
    this.particles = [];
    this.boss = null;
    this.heroHp = HERO_MAX_HP;
    this.coreHp = CORE_MAX_HP;
    this.kills = 0;
    this.score = 0;
    this.fireInterval = 0.26;
    this.bulletDamage = 13;
    this.bulletCount = 1;
    this.heroSpeed = HERO_SPEED;
    this.overdrive = 0;
    this.overdriveCooldown = 0;
    this.trauma = 0;
    this.heroPosition.set(HERO_START.x, heightAt(HERO_START.x, HERO_START.z), HERO_START.z);
    this.heroRoot.setPosition(this.heroPosition);
    this.controls().restart = false;
    this.controls().upgradeChoice = -1;
    this.hud()?.hideResult?.();
    this.startWave(0);
  }

  private updateCamera(dt: number, immediate = false): void {
    if (this.phase === 'intro') {
      this.introAngle += dt * 0.065;
      this.cameraPosition.set(Math.cos(this.introAngle) * 30, 21.5, Math.sin(this.introAngle) * 30);
      this.targetLook.set(0, 4.2, 0);
    } else {
      const size = screen.windowSize;
      const aspect = size.height > 0 ? size.width / size.height : 1.5;
      if (aspect >= 1.15) {
        const widePullback = aspect > 1.9 ? Math.max(0.86, 1.9 / aspect) : 1;
        this.cameraPosition.set(
          0.2 + (4.4 - 0.2) * widePullback,
          3.5 + (19.6 - 3.5) * widePullback,
          -0.6 + (36.0 + 0.6) * widePullback,
        );
        this.targetLook.set(0.2, 3.5, -0.6);
      } else {
        const portrait = Math.max(1, 1.23 / Math.max(0.5, aspect));
        this.cameraPosition.set(
          this.heroPosition.x,
          this.heroPosition.y + 11.6 * portrait,
          this.heroPosition.z + 14.4 * portrait,
        );
        this.targetLook.set(this.heroPosition.x, this.heroPosition.y + 1.45, this.heroPosition.z);
      }
    }
    const factor = immediate ? 1 : 1 - Math.exp(-dt * 4.8);
    Vec3.lerp(this.cameraLook, this.cameraLook, this.targetLook, factor);
    this.cameraNode.setPosition(this.cameraPosition);
    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma * 0.38;
      this.cameraNode.setPosition(
        this.cameraPosition.x + (Math.random() - 0.5) * shake,
        this.cameraPosition.y + (Math.random() - 0.5) * shake,
        this.cameraPosition.z + (Math.random() - 0.5) * shake,
      );
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }
    this.cameraNode.lookAt(this.cameraLook);
  }

  private updateHud(dt: number): void {
    this.hudTimer += dt;
    if (this.hudTimer < 0.08) {
      return;
    }
    this.hudTimer = 0;
    this.pushHud();
  }

  private pushHud(force = false): void {
    this.hud()?.update?.({
      heroHp: this.heroHp,
      heroMaxHp: HERO_MAX_HP,
      coreHp: this.coreHp,
      coreMaxHp: CORE_MAX_HP,
      wave: this.waveIndex + 1,
      waveTotal: WAVES.length,
      kills: this.kills,
      score: this.score,
      overdrive: this.overdrive,
      overdriveMax: 2.8,
      overdriveCooldown: this.overdriveCooldown,
      overdriveCooldownMax: 8.5,
      bossHp: this.boss ? Math.max(0, this.boss.hp) : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 0,
      phase: this.phase,
      force,
    });
  }
}
