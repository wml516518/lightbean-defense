function makeRandom(seedText) {
  let state = 2166136261;
  for (const char of seedText) {
    state ^= char.codePointAt(0);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 4294967296);
  };
}

const BEACONS = [
  { id: 'reef', route: 'reef' },
  { id: 'channel', route: 'channel' },
  { id: 'causeway', route: 'causeway' },
];

export const WAVE_ENDS = [32, 72, 120];
export const DURATION = WAVE_ENDS[WAVE_ENDS.length - 1];
export const SIGNAL = { slots: 2, hold: 24, cooldown: 6 };
export const travelTime = lit => lit ? 12 : 8;

const WAVES = [
  [{ route: 'reef', damage: 3.2, interval: 2 }, { route: 'channel', damage: 2, interval: 2.5 }],
  [{ route: 'channel', damage: 3.4, interval: 2 }, { route: 'causeway', damage: 2.4, interval: 2.4 }],
  [{ route: 'causeway', damage: 3.6, interval: 2 }, { route: 'reef', damage: 2.8, interval: 2.2 }],
];

function extinguish(beacon) {
  beacon.charged = false;
  beacon.hold = 0;
  beacon.cooldown = SIGNAL.cooldown;
}

function pressure(route, waveIndex) {
  const source = WAVES[waveIndex].find(item => item.route === route);
  return source ? source.damage / source.interval : 0;
}

export function createTideDefense({ seed = 'prototype' } = {}) {
  const random = makeRandom(seed);
  let nextRoll = random();
  function nextPack() {
    const spawnAt = game.elapsed + game.nextSpawn;
    const wave = WAVES[WAVE_ENDS.findIndex(end => spawnAt < end)];
    if (!wave) return null;
    const source = wave[Math.floor(nextRoll * wave.length)];
    const alternate = wave.find(item => item.route !== source.route);
    const lit = route => game.beacons.some(beacon => beacon.route === route && beacon.charged);
    const route = lit(source.route) && !lit(alternate.route) ? alternate.route : source.route;
    return { source, route };
  }
  const game = {
    seed,
    elapsed: 0,
    state: 'running',
    gateHp: 100,
    intercepted: 0,
    waveIndex: 0,
    beacons: BEACONS.map(item => ({ ...item, threat: pressure(item.route, 0), charged: false, hold: 0, cooldown: 0 })),
    spawns: [],
    nextSpawn: 2.5,
    routeForNextSpawn() {
      return game.state === 'running' ? (nextPack()?.route ?? null) : null;
    },
    chargeBeacon(id) {
      if (game.state !== 'running' || game.beacons.filter(item => item.charged).length >= SIGNAL.slots) return false;
      const beacon = game.beacons.find(item => item.id === id);
      if (!beacon || beacon.charged || beacon.cooldown > 0) return false;
      beacon.charged = true;
      beacon.hold = SIGNAL.hold;
      return true;
    },
    douseBeacon(id) {
      const beacon = game.beacons.find(item => item.id === id);
      if (game.state !== 'running' || !beacon?.charged) return false;
      extinguish(beacon);
      return true;
    },
    update(delta) {
      if (game.state !== 'running') return;
      delta = Math.min(delta, DURATION - game.elapsed);
      game.elapsed += delta;
      game.nextSpawn -= delta;
      const activeRoutes = new Set(game.beacons.filter(item => item.charged).map(item => item.route));
      const pack = game.nextSpawn <= 0 ? nextPack() : null;
      if (pack) {
        const { source, route } = pack;
        game.spawns.push({ route, damage: source.damage, progress: 0 });
        game.nextSpawn += source.interval;
        nextRoll = random();
      }
      for (const spawn of game.spawns) {
        spawn.progress += delta / travelTime(activeRoutes.has(spawn.route));
        if (spawn.progress >= 1) {
          if (activeRoutes.has(spawn.route)) {
            game.intercepted++;
          } else {
            game.gateHp = Math.max(0, game.gateHp - spawn.damage);
          }
          spawn.progress = 1;
        }
      }
      game.spawns = game.spawns.filter(item => item.progress < 1);
      for (const beacon of game.beacons) {
        if (beacon.charged) {
          beacon.hold -= delta;
          if (beacon.hold <= 1e-9) extinguish(beacon);
        } else if (beacon.cooldown > 0) {
          beacon.cooldown = beacon.cooldown - delta <= 1e-9 ? 0 : beacon.cooldown - delta;
        }
      }
      if (game.elapsed >= WAVE_ENDS[game.waveIndex]) {
        game.waveIndex++;
        if (game.waveIndex < WAVES.length) {
          for (const beacon of game.beacons) beacon.threat = pressure(beacon.route, game.waveIndex);
        }
      }
      if (game.waveIndex >= WAVES.length) game.state = 'cleared';
      if (game.gateHp <= 0) game.state = 'failed';
    },
  };
  return game;
}
