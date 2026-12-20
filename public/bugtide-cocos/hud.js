(function () {
  'use strict';

  // Player settings persist across reloads and are consumed by Bootstrap via
  // BugTideInput.settings ({quality:'high'|'medium', fpsCap:30|60,
  // rangeRing:boolean} plus the FEEL-2C accessibility keys: cameraFollow,
  // shake (0|0.5|1 — the UI ladder shows 无/50/100), hitStop, fov 50|55|60).
  // The FEEL-2A world layer reads the same keys for its camera/hit-stop work.
  // FEEL-5B adds difficulty ('casual'|'standard'|'challenging' — the world layer
  // samples it once per run start, mid-run switches only persist) and the
  // audio keys masterVolume (0..100 slider in 25 steps) / music / sfx which
  // the WebAudio engine applies live. R7-B drops the masterVolume default to
  // 50 and rebuilds the synthesized audio so nothing hums (see the audio
  // section below).
  // R6-B adds perf (性能自检: ?perf=1 drives the world layer's FPS/p95 panel;
  // the URL wins at load and the toggle reloads with the param) and
  // portraitHint (竖屏进入主菜单时的「横屏体验更佳」提示开关).
  const SETTINGS_KEY = 'bugtide.settings.v1';
  // Minimal fake-DOM harnesses (tests/cocos-input.test.js) run without
  // window timers; R18 timers stay optional so phase resets never throw.
  function clearWinTimeout(id) {
    if (id && typeof window.clearTimeout === 'function') window.clearTimeout(id);
  }
  function setWinTimeout(fn, ms) {
    return typeof window.setTimeout === 'function' ? window.setTimeout(fn, ms) : 0;
  }
  // R15-W11: settings-page build/version line. The template is fixed —
  // `v{major}.{minor} · build {YYYYMMDD} · © 海角工作室` — only the two
  // constants below move; openMenu toggles the row per menu kind.
  const BUILD_VERSION = '0.14';
  const BUILD_DATE = '20261218';
  const DEFAULT_SETTINGS = {
    quality: 'high', fpsCap: 60, rangeRing: true, cameraFollow: false, shake: 0.5, hitStop: true, fov: 55,
    difficulty: 'standard', masterVolume: 50, music: true, sfx: true,
    perf: false, portraitHint: true,
  };
  const SHAKE_STEPS = [0, 0.5, 1];
  const FOV_STEPS = [50, 55, 60];
  const DIFFICULTY_STEPS = ['casual', 'standard', 'challenging'];
  const DIFFICULTY_LABELS = { casual: '休闲', standard: '标准', challenging: '挑战' };
  // Missing/null/''/booleans read as "not stored" (defaults); legacy builds
  // that stored the raw 0/50/100 spelling are normalized back onto the ladder.
  function normalizeShake(value) {
    if (value == null || typeof value === 'boolean' || value === '') return DEFAULT_SETTINGS.shake;
    const n = Number(value);
    if (n === 0) return 0;
    if (n === 0.5 || n === 50) return 0.5;
    if (n === 1 || n === 100) return 1;
    return DEFAULT_SETTINGS.shake;
  }
  function normalizeFov(value) {
    if (value == null || typeof value === 'boolean' || value === '') return DEFAULT_SETTINGS.fov;
    const n = Number(value);
    return FOV_STEPS.includes(n) ? n : DEFAULT_SETTINGS.fov;
  }
  // FEEL-5B: any value outside the three-level ladder falls back to 标准.
  function normalizeDifficulty(value) {
    return DIFFICULTY_STEPS.includes(value) ? value : DEFAULT_SETTINGS.difficulty;
  }
  // HUD readout for the world layer's pushHud.difficulty: only an exact,
  // valid ladder value renders (「难度 标准」); anything else stays hidden so
  // older builds without the field degrade silently.
  function formatDifficultyLabel(value) {
    if (!DIFFICULTY_STEPS.includes(value)) return null;
    return '难度 ' + DIFFICULTY_LABELS[value];
  }
  // Master volume clamps to 0..100; junk values read as the 50 default (R7-B;
  // was 75 before the audio redo). The slider UI steps in 25s, but a
  // previously stored intermediate value (the old continuous slider) keeps its
  // exact level instead of snapping.
  function normalizeVolume(value) {
    if (value == null || typeof value === 'boolean' || value === '') return DEFAULT_SETTINGS.masterVolume;
    const n = Number(value);
    if (!Number.isFinite(n)) return DEFAULT_SETTINGS.masterVolume;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  // Backfill: stored JSON from older builds may lack the new keys entirely.
  // masterVolume additionally falls back to the pre-FEEL-5B legacy
  // bugtide.cocos.volume key so existing players keep their level.
  function normalizeSettings(stored, legacyVolume) {
    const s = (stored && typeof stored === 'object' && !Array.isArray(stored)) ? stored : {};
    return {
      quality: s.quality === 'medium' ? 'medium' : 'high',
      fpsCap: s.fpsCap === 30 ? 30 : 60,
      rangeRing: typeof s.rangeRing === 'boolean' ? s.rangeRing : DEFAULT_SETTINGS.rangeRing,
      cameraFollow: typeof s.cameraFollow === 'boolean' ? s.cameraFollow : DEFAULT_SETTINGS.cameraFollow,
      shake: normalizeShake(s.shake),
      hitStop: typeof s.hitStop === 'boolean' ? s.hitStop : DEFAULT_SETTINGS.hitStop,
      fov: normalizeFov(s.fov),
      difficulty: normalizeDifficulty(s.difficulty),
      masterVolume: s.masterVolume == null && legacyVolume != null
        ? normalizeVolume(legacyVolume)
        : normalizeVolume(s.masterVolume),
      music: typeof s.music === 'boolean' ? s.music : DEFAULT_SETTINGS.music,
      sfx: typeof s.sfx === 'boolean' ? s.sfx : DEFAULT_SETTINGS.sfx,
      perf: typeof s.perf === 'boolean' ? s.perf : DEFAULT_SETTINGS.perf,
      portraitHint: typeof s.portraitHint === 'boolean' ? s.portraitHint : DEFAULT_SETTINGS.portraitHint,
    };
  }
  function shakeLabel(value) {
    const n = Number(value);
    if (n === 0) return '无';
    if (n === 1) return '100';
    return '50';
  }
  function readStoredSettings() {
    let raw = null;
    try {
      raw = window.localStorage?.getItem(SETTINGS_KEY) ?? null;
    } catch { raw = null; }
    // Legacy master volume (pre-FEEL-5B builds stored only this slider).
    let legacyVolume = null;
    try { legacyVolume = window.localStorage?.getItem('bugtide.cocos.volume'); } catch { legacyVolume = null; }
    if (raw == null) {
      // Older builds only persisted the economy flag; keep that tier on upgrade.
      let legacy = null;
      try { legacy = window.localStorage?.getItem('bugtide.cocos.economy'); } catch { legacy = null; }
      return normalizeSettings({ quality: legacy === '1' ? 'medium' : DEFAULT_SETTINGS.quality }, legacyVolume);
    }
    try {
      return normalizeSettings(JSON.parse(raw), legacyVolume);
    } catch {
      return normalizeSettings(DEFAULT_SETTINGS, legacyVolume);
    }
  }

  const input = {
    moveX: 0,
    moveY: 0,
    overdriveHeld: false,
    keyboardX: 0,
    keyboardY: 0,
    keyboardOverdrive: false,
    pointerAim: null,
    settings: readStoredSettings(),
    economy: false,
    started: false,
    // L2-B: the active level — 1「潮来之前」/ 2「雾林高地」. startLevel sets it
    // before the run begins (main-menu 开始守夜 always picks 1); the L2 world
    // layer (DSH) reads it in startRun/restart to spawn the matching layout.
    level: 1,
    upgradeChoice: -1,
    // R16: placement mode confirm/cancel. HUD writes 'confirm' | 'cancel' here
    // (same channel style as upgradeChoice); the world layer consumes and
    // clears it. The HUD never reads it back as state and never hides itself.
    placement: '',
    rerollRequest: false, // FEEL-4B: set true by the reroll button, consumed+cleared by the world layer
    restart: false,
    paused: false, home: false, overdriveTap: false,
  };
  input.economy = input.settings.quality === 'medium';
  window.BugTideInput = input;

  const root = document.getElementById('bugtide-hud');
  const $ = (id) => document.getElementById(id);
  const statusCard = $('status-card');
  const hpFill = $('hp-fill');
  const hpNumber = $('hp-number');
  const heroHud = $('hero-hud');
  const hpBar = $('hp-bar');
  const hpLimit = $('hp-limit');
  const hpMax = $('hp-max');
  const waveNumber = $('wave-number');
  const objectiveCue = $('objective-cue');
  const threatCues = Array.from($('threat-cues')?.children ?? []);
  const economyButton = $('economy-button');
  const canvas = $('GameCanvas');
  const bossWrap = $('boss-wrap');
  const bossFill = $('boss-fill');
  const bossNumber = $('boss-number');
  const overdriveButton = $('overdrive-button');
  const joystick = $('joystick');
  const knob = $('joystick-knob');
  const loadingScreen = $('loading-screen');
  const loadingFill = $('loading-fill');
  const loadingLabel = $('loading-label');
  const startScreen = $('start-screen');
  const upgradeScreen = $('upgrade-screen');
  const upgradeGrid = $('upgrade-grid');
  const upgradeTitle = $('upgrade-title');
  const upgradeCountdown = $('upgrade-countdown');
  const rangeChip = $('range-chip');
  const difficultyChip = $('difficulty-chip'); // FEEL-5B: pushHud.difficulty readout
  const statusMeta = $('status-meta'); // R14-W1: objective/range/difficulty share one secondary line
  const resultScreen = $('result-screen');
  const banner = $('banner');
  let bannerTimer = 0;
  let audioContext = null;
  let lastShotAt = 0;
  let phase = 'intro';
  let joystickPointer = null;
  const pressedKeys = new Set();

  function setPhase(nextPhase) {
    phase = nextPhase;
    if (phase === 'intro' || isResultPhase(phase)) resetDownFx();
    if (phase !== 'playing') {
      clearHeroHit();
      clearInput();
      if (phase==='upgrade' && guideStep>=0) finishGuide();
    }
    root.className = root.className.replace(/phase-\w+/g, '').trim();
    root.classList.add(`phase-${phase}`);
    syncWickFlowerVisibility();
    positionDownPanel();
  }

  function setLoading(label, progress) {
    if (progress < 0) {
      loadingScreen.classList.add('hidden');
      return;
    }
    loadingScreen.classList.remove('hidden');
    if (typeof label === 'string') {
      loadingLabel.textContent = label;
    }
    loadingFill.style.width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
  }

  // ===== R6-B: 主菜单实时场景叠层（pushHud.menuLive 契约，CSS 侧见 .menu-live） =====
  // The world layer pushes menuLive:true while the main menu floats over the
  // live 3D island. Strict boolean: only true enables the overlay, an explicit
  // false forces the static-image fallback, and a push without the field keeps
  // the last known value (battle pushes carry neither, so the flag survives
  // the trip out and back). The overlay itself is CSS (.menu-live); this side
  // owns the class and makes returning from battle/pause/result restore it
  // without combat-HUD leftovers.
  let menuLive = null; // last pushHud.menuLive seen (null = never pushed → fallback)
  function pushedMenuLive(state) {
    if (!containerData(state) || state.menuLive === undefined) return null;
    return state.menuLive === true;
  }
  function isMenuLive() {
    return menuLive === true;
  }
  function applyMenuLive() {
    root.classList.toggle('menu-live', menuLive === true);
  }

  function showStart() {
    loadingScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
    // R6-B: a return to the menu (battle/pause/result → 主菜单) must not keep
    // combat overlays alive under the live scene.
    resetDownFx();
    hideIntroCard(); // R13-B: nor the wave-intro card or its boss vignette
    resetWickFlowerFx(); // R16: nor the placement/flower overlays or their timers
    banner.classList.remove('show');
    guide.hidden = true;
    applyMenuLive(); // restore the live-scene overlay from the last pushed value
    maybeShowPortraitHint();
    setPhase('intro');
  }

  function hideStart() {
    startScreen.classList.add('hidden');
    hidePortraitHint(true);
    setPhase('playing');
  }

  function syncKeyboard() {
    input.keyboardX = (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') ? 1 : 0)
      - (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') ? 1 : 0);
    input.keyboardY = (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') ? 1 : 0)
      - (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') ? 1 : 0);
    input.keyboardOverdrive = pressedKeys.has('Space');
  }
  window.addEventListener('keydown', (event) => {
    if (handlePlacementKey(event)) return;
    if (event.code === 'Escape' && !event.repeat && phase === 'playing' && !menu.open) {
      event.preventDefault();
      openMenu('pause');
      return;
    }
    if (input.paused || phase !== 'playing' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(event.code)) return;
    if (event.code === 'Space' && event.target?.tagName === 'BUTTON') return;
    if (event.target?.tagName !== 'INPUT' && event.target?.tagName !== 'TEXTAREA') {
      event.preventDefault();
      pressedKeys.add(event.code);
      syncKeyboard();
      skipIntroCard(); // R13-B: any game key skips the wave-intro card (movement still applies)
    }
  }, true);
  window.addEventListener('keyup', (event) => {
    pressedKeys.delete(event.code);
    syncKeyboard();
  }, true);
  function clearInput() {
    pressedKeys.clear();
    syncKeyboard();
    input.pointerAim = null;
    input.overdriveHeld = false;
    input.overdriveTap = false;
    joystickPointer = null;
    input.moveX = 0;
    input.moveY = 0;
    knob.style.transform = 'translate(0, 0)';
  }
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearHeroHit();
      clearInput();
      // FEEL-5B: a hidden page pauses the synth (battery + no background roar);
      // a rejection (policy change) stays silent per the browser contract.
      if (audioContext?.state === 'running') {
        try { audioContext.suspend(); } catch { /* ignore */ }
      }
    } else if (audioContext?.state === 'suspended') {
      resumeAudio(audioContext); // any later gesture re-locks it if this is refused
    }
  });

  function aimWithMouse(event) {
    if (input.paused || phase !== 'playing' || event.pointerType !== 'mouse' || !(event.buttons & 1)) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    input.pointerAim = { x: (event.clientX - rect.left) / rect.width, y: (rect.bottom - event.clientY) / rect.height };
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (input.paused || event.button !== 0 || event.pointerType !== 'mouse' || phase !== 'playing') return;
    canvas.setPointerCapture(event.pointerId);
    aimWithMouse(event);
  });
  canvas.addEventListener('pointermove', aimWithMouse);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, () => { input.pointerAim = null; });
  }

  const menu = $('menu');
  const guide = $('guide');
  const audioButton = $('audio-button');
  function hudStorage() {
    try { return window.localStorage; } catch { return null; }
  }
  function read(key, fallback) {
    try { return Number(hudStorage()?.getItem('bugtide.cocos.' + key) ?? fallback); }
    catch { return fallback; }
  }
  function save(key, value) {
    try { hudStorage()?.setItem('bugtide.cocos.' + key, String(value)); } catch { /* session-only */ }
  }
  const text = (node, value) => {
    if (node.textContent !== String(value)) node.textContent = String(value);
  };
  // Runtime mirror of input.settings.masterVolume (the 主音量 slider). The
  // legacy bugtide.cocos.volume key stays aligned for older code paths.
  let volume = input.settings.masterVolume;
  let lastVolume = volume || 75;
  let guideStep = read('guide', 0) ? -1 : 0;
  let shareImage = null;

  // ===== R6-B: 性能自检开关（?perf=1 URL 契约，面板本体归世界层） =====
  // Toggle 「性能自检」 in settings: ON writes perf=1 into the URL and reloads
  // so the world layer's FPS/p95 self-check panel (DSH) boots with it; OFF
  // strips the param. The state itself persists in bugtide.settings.v1 and the
  // two are synced at load with the URL winning (URL 优先).
  const PERF_URL_PARAM = 'perf';
  // Read ?perf=… out of a query string without URLSearchParams (the HUD also
  // runs inside test VMs that only carry JS intrinsics). '1'/'true' → true,
  // anything else present ('0'/'false'/bare '?perf') → false, absent → null.
  function readPerfUrlParam(search) {
    if (typeof search !== 'string' || !search) return null;
    const match = /[?&]perf(?:=([^&]*))?/.exec(search);
    if (!match) return null;
    const value = match[1] == null ? '' : decodeURIComponent(match[1]);
    return value === '1' || value === 'true';
  }
  // Rebuild the query string with perf set/removed, keeping every other param
  // (returns the query without the leading '?'; '' when nothing remains).
  function urlWithPerf(search, enabled) {
    const query = typeof search === 'string' ? search.replace(/^\?/, '') : '';
    const kept = query ? query.split('&').filter(part => part && part.split('=')[0] !== PERF_URL_PARAM) : [];
    if (enabled) kept.push(PERF_URL_PARAM + '=1');
    return kept.join('&');
  }
  // Navigate to the same page with perf set/removed (a reload, without adding
  // a history entry). No-op when the environment has no navigable location.
  function reloadWithPerf(enabled) {
    const loc = window.location;
    if (!loc || typeof loc.replace !== 'function') return;
    const query = urlWithPerf(loc.search, enabled);
    try {
      loc.replace(String(loc.pathname || '') + (query ? '?' + query : '') + String(loc.hash || ''));
    } catch { /* navigation refused: the toggle itself still persisted */ }
  }
  // Load-time sync, URL 优先: a URL param overwrites (and repersists) the
  // stored flag; with no param a stored ON value is projected into the URL so
  // the world layer's panel sees it on a plain reload.
  function syncPerfWithUrl() {
    const loc = window.location;
    const fromUrl = readPerfUrlParam(loc?.search);
    if (fromUrl != null) {
      if (input.settings.perf !== fromUrl) {
        input.settings.perf = fromUrl;
        saveSettings();
      }
      return;
    }
    if (input.settings.perf && typeof window.history?.replaceState === 'function') {
      const query = urlWithPerf(loc.search, true);
      try {
        window.history.replaceState(null, '', String(loc.pathname || '') + '?' + query + String(loc.hash || ''));
      } catch { /* ignore: some environments (file://) refuse URL rewrites */ }
    }
  }

  function syncOptions() {
    const medium = input.settings.quality === 'medium';
    economyButton.textContent = medium ? '中' : '高';
    economyButton.setAttribute('aria-pressed', String(medium));
    $('fpscap-button').textContent = input.settings.fpsCap === 30 ? '30' : '60';
    $('fpscap-button').setAttribute('aria-pressed', String(input.settings.fpsCap === 30));
    $('range-ring-button').textContent = input.settings.rangeRing ? '开' : '关';
    $('range-ring-button').setAttribute('aria-pressed', String(input.settings.rangeRing));
    $('camera-follow-button').textContent = input.settings.cameraFollow ? '开' : '关';
    $('camera-follow-button').setAttribute('aria-pressed', String(input.settings.cameraFollow));
    $('shake-button').textContent = shakeLabel(input.settings.shake);
    $('shake-button').setAttribute('aria-pressed', String(input.settings.shake > 0));
    $('hitstop-button').textContent = input.settings.hitStop ? '开' : '关';
    $('hitstop-button').setAttribute('aria-pressed', String(input.settings.hitStop));
    $('fov-button').textContent = String(input.settings.fov);
    $('fov-button').setAttribute('aria-pressed', 'true');
    // FEEL-5B audio + difficulty rows.
    $('difficulty-button').textContent = DIFFICULTY_LABELS[input.settings.difficulty] ?? '标准';
    $('difficulty-button').setAttribute('aria-pressed', 'true');
    $('music-button').textContent = input.settings.music ? '开' : '关';
    $('music-button').setAttribute('aria-pressed', String(input.settings.music));
    $('sfx-button').textContent = input.settings.sfx ? '开' : '关';
    $('sfx-button').setAttribute('aria-pressed', String(input.settings.sfx));
    // R6-B rows: 性能自检 (?perf=1 reload contract) and 竖屏提示.
    $('perf-button').textContent = input.settings.perf ? '开' : '关';
    $('perf-button').setAttribute('aria-pressed', String(input.settings.perf));
    $('portrait-hint-button').textContent = input.settings.portraitHint ? '开' : '关';
    $('portrait-hint-button').setAttribute('aria-pressed', String(input.settings.portraitHint));
    $('volume').value = volume;
    text($('volume-value'), volume + '%');
    const transparency = read('transparency', 0);
    $('transparency').value = transparency;
    text($('opacity-value'), transparency + '%');
    root.style.setProperty('--visibility',String(1-transparency/100));
    audioButton.setAttribute('aria-label',volume ? '静音' : '取消静音');
    audioButton.querySelector?.('use')?.setAttribute('href',volume ? '#sound' : '#muted');
  }
  // R6-B: sync ?perf=… with the stored flag (URL wins) before the first render.
  syncPerfWithUrl();
  syncOptions();
  function saveSettings() {
    try {
      window.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(input.settings));
    } catch { /* storage unavailable: keep settings for this session only */ }
  }

  function applySettings() {
    saveSettings();
    // Legacy builds only read the economy flag; keep it aligned with the tier.
    input.economy = input.settings.quality === 'medium';
    save('economy',Number(input.economy));
    applyAudioSettings(); // FEEL-5B: volume/music/sfx take effect live
    syncOptions();
  }
  economyButton.addEventListener('click', () => {
    input.settings.quality = input.settings.quality === 'high' ? 'medium' : 'high';
    applySettings();
  });
  $('fpscap-button').addEventListener('click', () => {
    input.settings.fpsCap = input.settings.fpsCap === 60 ? 30 : 60;
    applySettings();
  });
  $('range-ring-button').addEventListener('click', () => {
    input.settings.rangeRing = !input.settings.rangeRing;
    applySettings();
  });
  $('camera-follow-button').addEventListener('click', () => {
    input.settings.cameraFollow = !input.settings.cameraFollow;
    applySettings();
  });
  $('shake-button').addEventListener('click', () => {
    const idx = SHAKE_STEPS.indexOf(input.settings.shake);
    input.settings.shake = SHAKE_STEPS[(idx + 1) % SHAKE_STEPS.length] ?? DEFAULT_SETTINGS.shake;
    applySettings();
  });
  $('hitstop-button').addEventListener('click', () => {
    input.settings.hitStop = !input.settings.hitStop;
    applySettings();
  });
  $('fov-button').addEventListener('click', () => {
    const idx = FOV_STEPS.indexOf(input.settings.fov);
    input.settings.fov = FOV_STEPS[(idx + 1) % FOV_STEPS.length] ?? DEFAULT_SETTINGS.fov;
    applySettings();
  });
  // FEEL-5B: difficulty cycles 休闲 → 标准 → 挑战 and only persists — the
  // world layer samples input.settings.difficulty when a run starts, so a
  // mid-run switch never interrupts the current one.
  $('difficulty-button').addEventListener('click', () => {
    const idx = DIFFICULTY_STEPS.indexOf(input.settings.difficulty);
    input.settings.difficulty = DIFFICULTY_STEPS[(idx + 1) % DIFFICULTY_STEPS.length] ?? DEFAULT_SETTINGS.difficulty;
    applySettings();
  });
  $('music-button').addEventListener('click', () => {
    input.settings.music = !input.settings.music;
    applySettings();
  });
  $('sfx-button').addEventListener('click', () => {
    input.settings.sfx = !input.settings.sfx;
    applySettings();
    if (input.settings.sfx) tone(460, .12, 'sine', .05, 630); // audible confirmation once sound is back
  });
  // R6-B: 性能自检 — flip the flag, persist it, then reload with/without
  // perf=1 so the world layer's self-check panel boots in the new state.
  $('perf-button').addEventListener('click', () => {
    input.settings.perf = !input.settings.perf;
    applySettings();
    reloadWithPerf(input.settings.perf);
  });
  // R6-B: 竖屏提示 — turning it off hides a visible hint at once; turning it
  // on re-offers it when the menu is currently open in portrait.
  $('portrait-hint-button').addEventListener('click', () => {
    input.settings.portraitHint = !input.settings.portraitHint;
    applySettings();
    if (input.settings.portraitHint) maybeShowPortraitHint();
    else hidePortraitHint(true);
  });
  function setVolume(value) {
    if (volume) lastVolume = volume;
    volume = normalizeVolume(value);
    input.settings.masterVolume = volume;
    save('volume', volume); // legacy key stays aligned for older code paths
    applySettings();
  }
  $('volume').addEventListener('input', e=>setVolume(Number(e.target.value)));
  $('volume').addEventListener('change', ()=>tone(460,.12,'sine',.05,630));
  $('transparency').addEventListener('input',e=>{
    save('transparency',e.target.value);
    syncOptions();
  });
  audioButton.addEventListener('click',()=>{
    setVolume(volume ? 0 : lastVolume);
    if (volume) tone(460,.12,'sine',.05,630);
  });

  function openMenu(kind) {
    if (menu.open) return;
    setMusicDuck(true); // FEEL-5B: pause/settings/levels dip the music, no dead air
    input.paused = kind === 'pause';
    if (input.paused) {
      clearHeroHit();
      clearInput();
      banner.classList.remove('show');
    }
    text($('menu-title'),{pause:'暂停守夜',levels:'选择关卡',settings:'设置'}[kind]);
    // L2-B: the current-level line belongs to the pause view only.
    if (pauseLevel) pauseLevel.hidden = kind !== 'pause';
    renderLevelLabels();
    $('level-list').hidden = kind !== 'levels';
    if (kind === 'levels') renderLevelList(); // FEEL-5B: fresh save each open
    $('options').hidden = kind === 'levels';
    $('pause-actions').hidden = !input.paused;
    // R15-W11: the build/version row belongs to the settings page only —
    // pause and level-select views hide it (the menu footer chapter block
    // keeps its own corner text untouched).
    const buildVersionRow = $('build-version');
    if (buildVersionRow) {
      buildVersionRow.hidden = kind !== 'settings';
      text(buildVersionRow, 'v' + BUILD_VERSION + ' · build ' + BUILD_DATE + ' · © 海角工作室');
    }
    renderPauseBuild(input.paused); // FEEL-4B: build summary lives in the pause view only
    menu.showModal();
    syncWickFlowerVisibility();
  }
  function dismiss() {
    menu.close();
    input.paused = false;
    syncWickFlowerVisibility();
    setMusicDuck(false);
    renderLevelLabels(); // L2-B: closing any menu view re-syncs the level line
    if (phase === 'playing') canvas.focus({preventScroll:true});
  }
  $('settings-button').addEventListener('click',()=>openMenu('settings'));
  $('quick-settings').addEventListener('click',()=>openMenu('settings'));
  $('levels-button').addEventListener('click',()=>openMenu('levels'));
  $('pause-button').addEventListener('click',()=>openMenu('pause'));
  $('resume').addEventListener('click',dismiss);
  $('close-menu').addEventListener('click',dismiss);
  menu.addEventListener('cancel',event=>{ event.preventDefault(); dismiss(); });
  function finishGuide() {
    guide.hidden = true;
    guideStep = -1;
    save('guide',1);
  }
  $('skip').addEventListener('click',finishGuide);
  function updateGuide(state) {
    if (guideStep < 0 || phase !== 'playing') return;
    if (state.wave > 1 || state.phase === 'upgrade') return finishGuide();
    if (guideStep === 0 && (input.moveX || input.moveY || input.keyboardX || input.keyboardY)) guideStep++;
    if (guideStep === 1 && state.kills) guideStep++;
    text($('guide-text'),['摇杆或 WASD 移动','虫子靠近时自动射击','清完每波虫群，直接三选一强化'][guideStep]);
    guide.hidden = false;
    banner.classList.remove('show');
  }
  function bannerFor(title, copy, ms) {
    if (!guide.hidden || guideStep>=0) return false;
    text(banner,copy ? title + ' · ' + copy : title);
    banner.classList.add('show');
    window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => banner.classList.remove('show'), ms || 2000);
    return true;
  }

  // ===== R17 §C: L3「沉船湾」潮汐 HUD（徽标 / 切换横幅 / 下一波预告） =====
  // Contract (only L3 pushes tide; L1/L2 omit the field → #tide-row stays hidden):
  //   pushHud.tide = {state:'low'|'high', label, next?:{state,label}}
  //     next is present only when the next wave exists and its tide differs
  //     (W1–W6 with it, W7/W8 without).
  //   events / hudEvents: {type:'tide-banner', state, label, title, copy, at}
  //     → dedupe by `at` → bannerFor(title, copy, 2600), title/copy 逐字透传.
  //   Fallback when no tide-banner is received: compare tide.label changes
  //     (not state — W7→W8 keeps low but 退潮→大退潮) against the same copy
  //     table, at most once per wave+label; W1's first label stays silent.
  const TIDE_BANNER_MS = 2600;
  const TIDE_BANNER_COPY = {
    退潮: { title: '潮落', copy: '两翼潮坪露出' },
    涨潮: { title: '潮涨', copy: '潮坪没入' },
    大退潮: { title: '大退潮', copy: '礁盘尽露' },
  };
  const TIDE_LABELS = { low: '退潮', high: '涨潮' };
  const tideRow = $('tide-row');
  const tideChip = $('tide-chip');
  const tideLabelNode = $('tide-label');
  const tideNext = $('tide-next');
  const upgradeTideNext = $('upgrade-tide-next');
  let tidePulseTimer = 0;
  let tideShownLabel = null; // label currently painted on the chip
  let tideLastLabel = null;  // label of the previous push (fallback transition)
  const tideBannerAts = new Set();
  const tideFallbackFired = new Set();
  function tideStateOf(data) {
    return data.state === 'high' ? 'high' : data.state === 'low' ? 'low' : null;
  }
  function tideLabelOf(data, state) {
    if (typeof data.label === 'string' && data.label.trim()) return data.label.trim();
    return TIDE_LABELS[state] ?? null;
  }
  function pulseTideChip() {
    if (!tideChip) return;
    tideChip.classList.remove('pulse');
    void tideChip.offsetWidth; // restart the 0.3s pulse on a fresh label change
    tideChip.classList.add('pulse');
    window.clearTimeout(tidePulseTimer);
    tidePulseTimer = window.setTimeout(() => tideChip.classList.remove('pulse'), 300);
  }
  function setTideNextHint(label) {
    const value = label ? `下一波：${label}` : '';
    if (tideNext) {
      tideNext.hidden = !label;
      text(tideNext, value);
    }
    // 升级选卡是全屏面板（wave-card/.combat 随 phase-upgrade 隐藏）：同一条预告
    // 镜像到面板内，W1–W6 选卡窗口（≤14s）也能读到下一波潮位。
    if (upgradeTideNext) {
      upgradeTideNext.hidden = !label;
      text(upgradeTideNext, value);
    }
  }
  function updateTideChip(tide) {
    if (!tideRow) return null;
    const data = containerData(tide);
    const state = data ? tideStateOf(data) : null;
    const label = data && state ? tideLabelOf(data, state) : null;
    if (!label) {
      tideRow.hidden = true;
      tideRow.classList.remove('spring');
      text(tideLabelNode, '');
      setTideNextHint(null);
      window.clearTimeout(tidePulseTimer);
      tideChip?.classList.remove('pulse');
      tideShownLabel = null;
      return null;
    }
    const spring = label === '大退潮';
    tideRow.hidden = false;
    tideRow.setAttribute('data-state', state);
    tideRow.classList.toggle('spring', spring);
    text(tideLabelNode, label);
    if (tideShownLabel !== null && tideShownLabel !== label) pulseTideChip();
    tideShownLabel = label;
    const next = containerData(data.next);
    const nextLabel = next
      ? (typeof next.label === 'string' && next.label.trim()
        ? next.label.trim()
        : (TIDE_LABELS[tideStateOf(next)] ?? null))
      : null;
    setTideNextHint(nextLabel);
    return { state, label, spring, nextLabel };
  }
  function tideBannerEvents(state) {
    const list = [];
    for (const stream of [state?.events, state?.hudEvents]) {
      if (!Array.isArray(stream)) continue;
      for (const event of stream) if (event?.type === 'tide-banner') list.push(event);
    }
    return list;
  }
  function updateTideHud(state) {
    const tide = state?.tide;
    const data = containerData(tide);
    const stateName = data ? tideStateOf(data) : null;
    const label = data && stateName ? tideLabelOf(data, stateName) : null;
    if (!label) {
      updateTideChip(null);
      tideLastLabel = null;
      return;
    }
    const previousLabel = tideLastLabel;
    updateTideChip(data);
    tideLastLabel = label;
    const wave = asNumber(state?.wave);
    const waveKey = label => `${Number.isFinite(wave) ? wave : 0}|${label}`;
    let eventLabel = null;
    for (const event of tideBannerEvents(state)) {
      const at = Number.isFinite(event.at) ? event.at : null;
      if (at !== null) {
        if (tideBannerAts.has(at)) continue;
        tideBannerAts.add(at);
      }
      const eventState = event.state === 'high' ? 'high' : event.state === 'low' ? 'low' : null;
      const eventName = typeof event.label === 'string' && event.label.trim() ? event.label.trim() : null;
      const table = (eventName && TIDE_BANNER_COPY[eventName])
        || (eventState === 'high' ? TIDE_BANNER_COPY.涨潮 : TIDE_BANNER_COPY.退潮);
      const title = typeof event.title === 'string' ? event.title : table.title;
      const copy = typeof event.copy === 'string' ? event.copy : table.copy;
      // title/copy are passed through verbatim (no trimming/rewriting).
      bannerFor(title, copy, TIDE_BANNER_MS);
      eventLabel = eventName ?? table.title;
      if (eventName) tideFallbackFired.add(waveKey(eventName));
    }
    if (previousLabel !== null && previousLabel !== label && eventLabel === null) {
      const key = waveKey(label);
      if (!tideFallbackFired.has(key)) {
        tideFallbackFired.add(key);
        const table = TIDE_BANNER_COPY[label];
        if (table) bannerFor(table.title, table.copy, TIDE_BANNER_MS);
      }
    }
  }
  function resetTideFx() {
    window.clearTimeout(tidePulseTimer);
    tideChip?.classList.remove('pulse');
    tideShownLabel = null;
    tideLastLabel = null;
    tideBannerAts.clear();
    tideFallbackFired.clear();
    if (tideRow) {
      tideRow.hidden = true;
      tideRow.classList.remove('spring');
    }
    if (tideNext) { tideNext.hidden = true; text(tideNext, ''); }
    if (upgradeTideNext) { upgradeTideNext.hidden = true; text(upgradeTideNext, ''); }
    if (tideLabelNode) text(tideLabelNode, '');
  }

  // Reserve corners for the cards and touch controls. Keep the arrow's bearing
  // even when its badge slides along the edge to avoid another control.
  const warnings = new Map();
  function updateDirectionCues(target, threats, incoming = []) {
    for (const [id, el] of warnings) {
      if (incoming.some(cue => cue.id === id)) continue;
      el.remove();
      warnings.delete(id);
    }
    for (const {id} of incoming) {
      if (warnings.has(id)) continue;
      const el = threatCues[0].cloneNode(true);
      el.className = 'cue incoming';
      $('threat-cues').append(el);
      warnings.set(id, el);
    }
    const cues = [target, ...(threats || [null,null,null,null]), ...incoming];
    const nodes = [objectiveCue, ...threatCues, ...warnings.values()];
    nodes.forEach((el,i)=>{
      const cue=cues[i];
      el.hidden = !cue;
      el.classList.toggle('near', !!cue?.near);
      if (cue) text(el.lastElementChild,i===0 ? cue.label : cue.count>1 ? cue.count : '');
    });
    if (!cues.some(Boolean)) return;
    const w = root.clientWidth, h = root.clientHeight;
    // FEEL-3B: an active safe-window banner joins the dodge set, so warning
    // cues slide around it instead of covering the breathe-window label.
    const dodgePanels = [heroHud,pauseCard,joystick,overdriveButton,guide,banner,bossHud];
    if (introCard) dodgePanels.push(introCard); // R13-B: warnings slide around the intro card too
    if (safeBanner?.classList.contains('show')) dodgePanels.push(safeBanner);
    const boxes = dodgePanels.map(el=>el.getBoundingClientRect()).filter(r=>r.width);
    const sizes = nodes.map(el=>el.getBoundingClientRect());
    nodes.forEach((el,i)=>{
      const cue = cues[i];
      if (!cue) return;
      const dx = cue.x*w, dy = cue.y*h;
      const rx = sizes[i].width/2+4, ry = sizes[i].height/2+4;
      const sx=(w/2-rx)/Math.max(1,Math.abs(dx)), sy=(h/2-ry)/Math.max(1,Math.abs(dy));
      const vertical = sx < sy;
      const x0=w/2+dx*Math.min(sx,sy), y0=h/2+dy*Math.min(sx,sy);
      let x=x0,y=y0;
      for (let j=0;j<Math.max(w,h)/4;j++) {
        const shift=Math.ceil(j/2)*(j%2 ? 8 : -8);
        x=x0+(vertical ? 0 : shift);
        y=y0+(vertical ? shift : 0);
        if (x<rx-.01 || x>w-rx+.01 || y<ry-.01 || y>h-ry+.01) continue;
        if (!boxes.some(b=>x+rx>b.left && x-rx<b.right && y+ry>b.top && y-ry<b.bottom)) break;
      }
      el.style.left=x+'px';
      el.style.top=y+'px';
      el.style.setProperty('--cue-angle',Math.atan2(dy,dx)+'rad');
      boxes.push({left:x-rx,top:y-ry,right:x+rx,bottom:y+ry});
    });
  }
  const pauseCard=$('pause-button').parentElement;
  function avoidKeeper(point) {
    if (!point) return;
    const x=point.x*root.clientWidth, y=point.y*root.clientHeight;
    const pad=Math.max(18,root.clientHeight*.055);
    // offsetTop excludes our own transform, so the panel cannot oscillate.
    const overlaps=el=>x>el.offsetLeft-pad && x<el.offsetLeft+el.offsetWidth+pad
      && y>el.offsetTop-pad && y<el.offsetTop+el.offsetHeight+pad;
    for (const panel of [pauseCard,bossHud]) {
      panel.classList.toggle('avoid-hero',overlaps(panel));
    }
    for (const dial of [joystick,overdriveButton]) {
      dial.classList.toggle('near-hero',overlaps(dial));
    }
  }
  const lastEventAt = new Map(); // Existing threat-event throttling.
  function shareOf(value, max) {
    const limit = Number(max);
    if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(value)) return 1;
    return Math.max(0, Math.min(1, value / limit));
  }
  function heroLife(state) {
    const value = asNumber(state?.heroHp);
    const max = asNumber(state?.heroMax ?? state?.heroMaxHp);
    const ratio = Number.isFinite(value) && Number.isFinite(max) && max > 0 ? shareOf(value, max) : null;
    return {
      value,
      current: Number.isFinite(value) ? Math.ceil(Math.max(0, ratio == null ? value : Math.min(value, max))) : null,
      max: ratio == null ? null : max,
      ratio,
    };
  }
  function renderHeroLife(life) {
    text(hpNumber, life.current ?? '—');
    hpLimit.hidden = hpBar.hidden = life.ratio == null;
    if (life.ratio != null) {
      text(hpMax, life.max);
      hpBar.setAttribute('aria-valuenow', Math.min(life.current, life.max));
      hpBar.setAttribute('aria-valuemax', life.max);
    }
    hpFill.style.width = (life.ratio ?? 0) * 100 + '%';
  }

  function update(state) {
    // R6-B: menuLive rides every push, so consume it before the combat
    // branches — intro-phase pushes (the live menu) and battle pushes both
    // apply it, and a push without the field keeps the last known value.
    const live = pushedMenuLive(state);
    if (live != null && live !== menuLive) {
      menuLive = live;
      applyMenuLive();
    }
    const life = heroLife(state);
    renderHeroLife(life);
    const survivalEvents = lifeEvents(state.events, state.hudEvents);
    const battle = isSurvivalBattle(state);
    const objective = updateSurvivalState(state, life, battle, survivalEvents);
    if (!isResultPhase(phase)) setMusicLayer(isResultPhase(state.phase) ? 'calm' : musicLayerFor(state), pressureFor(state));
    // FEEL-5B: difficulty readout chip driven by pushHud.difficulty (DSH
    // side); a missing or invalid field keeps it hidden (缺字段静默降级).
    const difficultyLabel = formatDifficultyLabel(state?.difficulty);
    if (difficultyChip) {
      difficultyChip.hidden = difficultyLabel == null;
      text(difficultyChip, difficultyLabel ?? '');
    }
    // L2-B: the pause/result level line follows pushHud.level when pushed; a
    // push without the field keeps the last known level object (缺字段容错).
    const pushedLevelData = containerData(state?.level);
    if (pushedLevelData) pushedLevel = pushedLevelData;
    renderLevelLabels();
    text(waveNumber,state.wave);
    text($('wave-total'),state.waveTotal);
    text($('remaining'),state.remaining);
    text($('kill-count'),state.kills);
    bossWrap.hidden=!(state.bossMaxHp>0) || !!(state.boss && typeof state.boss==='object' && !Array.isArray(state.boss));
    if (!bossWrap.hidden) {
      bossFill.style.width=state.bossHp/state.bossMaxHp*100+'%';
      text(bossNumber,Math.ceil(state.bossHp));
    }
    // T3N-B: boss mother bar, enemy-kind chips and the threat event stream.
    // The bar/chips update on every push (they live in .combat, so non-playing
    // phases hide them anyway); first-encounter hints wait until playing so
    // the banner is actually visible when the hint is marked seen.
    // T3O-B: the bar settles at its final size (phase dots + weak line laid
    // out) before any same-push warning fires, so arrow placement measures the
    // real panel and dodges below it instead of a half-laid-out bar.
    updateBoss(state.boss, peekBossPhase(state.events));
    // FEEL-5C: the kind chips (wave-card height) and the streak chip (right
    // column) must be laid out before the safe-window banner measures them;
    // otherwise a push carrying priority + streak + safeWindow overlaps. The
    // banner also has to be up before this push's warnings fire, so the
    // arrows still dodge it within the same frame.
    updatePriorityChips(state);
    updateTideHud(state);
    updateStreak(state.streak);
    positionStreakChip();
    fireThreatEvents(state.events, state?.cameraYaw);
    updateOverdriveHud(state);
    for (const node of bossNameNodes) text(node, bossDisplayName(state?.bossName));
    // T3M-B readouts, both optional: the auto-fire range chip needs rangeLevel,
    // and a pushed upgradeIndex (with optional upgradeMax) feeds the panel
    // title. Older builds send neither, so both stay hidden/default silently.
    const rangeLabel = formatAutoFireRange(state?.rangeLevel, state?.autoFireRange);
    if (rangeChip) {
      rangeChip.hidden = rangeLabel == null;
      text(rangeChip, rangeLabel ?? '');
    }
    if (statusMeta) {
      statusMeta.hidden = (rangeChip?.hidden ?? true) && (difficultyChip?.hidden ?? true);
    }
    positionBossHud();
    updateSafeWindow(state?.safeWindow);
    const pushedIndex = asNumber(state?.upgradeIndex);
    if (Number.isInteger(pushedIndex)) {
      const pushedMax = asNumber(state?.upgradeMax);
      upgradeMeta = {
        index: pushedIndex,
        max: Number.isInteger(pushedMax) && pushedMax >= 1 ? pushedMax : null,
      };
      if (phase === 'upgrade') renderUpgradeTitle();
    }
    // FEEL-2A upgrades push: {index, max, remaining, choices:[…]} — the choice
    // list feeds the panel when showUpgrade is called without options, and
    // remaining seeds the auto-pick countdown. All parts optional.
    const pushedUpgrades = containerData(state?.upgrades);
    if (pushedUpgrades) {
      const idx = asNumber(pushedUpgrades.index), mx = asNumber(pushedUpgrades.max);
      if (Number.isInteger(idx) && Number.isInteger(mx) && mx >= 1 && idx >= 0 && idx < mx) {
        upgradeMeta = { index: idx, max: mx };
        if (phase === 'upgrade') renderUpgradeTitle();
      }
      if (Array.isArray(pushedUpgrades.choices)) {
        upgradeChoices = pushedUpgrades.choices.filter(choice => containerData(choice));
        syncUpgradeChoices(); // FEEL-4B: a reroll can swap options while the panel is open
      }
      const rem = asNumber(pushedUpgrades.remaining);
      if (Number.isFinite(rem) && rem > 0) upgradeSecondsSeed = rem;
      // FEEL-4B reroll counter: >0 shows the button, 0 hides it; a missing or
      // malformed field keeps the last known value (older builds push neither).
      // Only an actual change closes the local wait — same-value pushes flow
      // every frame and must not blink the loading state away.
      const rerolls = asNumber(pushedUpgrades.rerollLeft);
      if (Number.isInteger(rerolls) && rerolls >= 0 && rerolls !== rerollLeft) {
        rerollLeft = rerolls;
        clearRerollLoading();
        if (phase === 'upgrade') renderRerollButton();
      }
      // FEEL-4B pause-page build summary rows. Absent field keeps the previous
      // rows; a present-but-junky one clears them (parseBuildList filters).
      if (pushedUpgrades.build !== undefined) upgradeBuild = parseBuildList(pushedUpgrades.build);
      if (input.paused) renderPauseBuild(true);
    }
    // R13-B: the per-wave intro card runs before the layout reads below, so
    // the warnings measure the card in the same frame it appears.
    updateIntroCard(state?.intro);
    updatePlacement(state.placement);
    updateFlowers(state.flowers, state.events, state.hudEvents);
    // Bootstrap pushes the card data before showUpgrade hides the combat HUD.
    // Skip layout reads for the outgoing controls on that transition frame.
    updateHeroHit(state, life, battle, survivalEvents.hit);
    if (phase !== 'playing' || state.phase === 'upgrade') return;
    avoidKeeper(state.keeper);
    updateGuide(state);
    // Hints wait until the banner is visible so a hidden hint is not marked seen.
    if (placementValid === null) maybeFirstHints(state, state.events);
    updateDirectionCues(survivalTargetCue(state, objective),state.threatCues,state.warnings);
    positionHeroHit();
  }
  // T3M-B upgrade panel. The world layer may pass meta as the second
  // showUpgrade argument ({upgradeIndex, upgradeMax, upgradeSeconds}) and/or
  // push upgradeIndex/upgradeMax in pushHud; both are optional. Missing fields
  // keep the legacy title and simply hide the countdown (older builds).
  const UPGRADE_FALLBACK_MAX = 7;
  const UPGRADE_TIMEOUT_SECONDS = 14; // Bootstrap.updateUpgrade auto-picks past 14s
  let upgradeMeta = null;
  let upgradeEndsAt = 0;
  let upgradeTicker = 0;
  // FEEL-2C: choice list/seconds seeded from the FEEL-2A `upgrades` push, used
  // when showUpgrade is called without explicit options/seconds.
  let upgradeChoices = null;
  let upgradeSecondsSeed = null;
  // Shared "is this a usable data object" guard for the FEEL-2C containers.
  function containerData(value) {
    return (value && typeof value === 'object' && !Array.isArray(value)) ? value : null;
  }
  // Coerce push fields, treating null/''/booleans as missing rather than 0
  // (Number(null) === 0 would otherwise read a missing level as "Lv 0").
  function asNumber(value) {
    if (value == null || typeof value === 'boolean' || value === '') return NaN;
    return Number(value);
  }
  function formatUpgradeTitle(index, max) {
    const i = asNumber(index), m = asNumber(max);
    if (!Number.isInteger(i) || !Number.isInteger(m) || m < 1 || i < 0 || i >= m) return null;
    return `第 ${i + 1} 次升级 / 第 ${m} 次升级`;
  }
  function formatCountdownSeconds(secondsLeft) {
    const s = asNumber(secondsLeft);
    if (!Number.isFinite(s) || s <= 0 || s > 3) return null;
    return String(Math.ceil(s));
  }
  function formatAutoFireRange(level, range) {
    const l = asNumber(level), r = asNumber(range);
    if (!Number.isFinite(l) || l < 0 || !Number.isFinite(r) || r <= 0) return null;
    return `射界 Lv ${l} · 范围 ${r.toFixed(1)}`;
  }
  function renderUpgradeTitle() {
    if (!upgradeTitle) return;
    const index = upgradeMeta?.index;
    const max = upgradeMeta?.max ?? (Number.isInteger(Number(index)) ? UPGRADE_FALLBACK_MAX : null);
    text(upgradeTitle, formatUpgradeTitle(index, max) ?? '选择一项强化');
  }
  function tickUpgradeCountdown() {
    if (phase !== 'upgrade' || !upgradeCountdown) return stopUpgradeCountdown();
    const remaining = (upgradeEndsAt - performance.now()) / 1000;
    const seconds = formatCountdownSeconds(remaining);
    if (seconds == null) {
      upgradeCountdown.classList.remove('show');
      text(upgradeCountdown, '');
      if (remaining <= 0) stopUpgradeCountdown(); // hold at zero: the world layer still owns the auto-pick
      return;
    }
    const label = '自动选择 ' + seconds + ' 秒';
    if (upgradeCountdown.textContent !== label) {
      text(upgradeCountdown, label);
      upgradeCountdown.classList.remove('tick');
      void upgradeCountdown.offsetWidth; // restart the per-second pulse
    }
    upgradeCountdown.classList.add('show', 'tick');
  }
  function stopUpgradeCountdown() {
    if (upgradeTicker) {
      window.clearInterval(upgradeTicker);
      upgradeTicker = 0;
    }
    upgradeCountdown?.classList.remove('show', 'tick');
  }
  function startUpgradeCountdown(seconds) {
    stopUpgradeCountdown();
    if (!upgradeCountdown || !window.setInterval) return;
    const total = Number(seconds);
    upgradeEndsAt = performance.now() + (Number.isFinite(total) && total > 0 ? total : UPGRADE_TIMEOUT_SECONDS) * 1000;
    tickUpgradeCountdown();
    upgradeTicker = window.setInterval(tickUpgradeCountdown, 200);
  }
  // FEEL-2C card contract (FEEL-2A choices): {id, name, desc, level, maxLevel,
  // evolution?} — the legacy {title, description, stat} shape still renders.
  // `level` renders «Lv 1→2»; a maxed or malformed pair hides the line.
  function formatCardLevel(level, maxLevel) {
    const l = asNumber(level), m = asNumber(maxLevel);
    if (!Number.isInteger(l) || !Number.isInteger(m) || l < 0 || m < 1 || l >= m) return null;
    return `Lv ${l}→${l + 1}`;
  }
  function isEvolutionCard(option) {
    return containerData(option)?.evolution === true;
  }
  function isRareCard(option) {
    return option?.rare === true || (typeof option?.rarity === 'string' && option.rarity.trim().toLowerCase() === 'rare');
  }
  // FEEL-4B card value line: the world layer may attach the current→upgraded
  // numbers as structured fields — canonical statFrom/statTo, with
  // valueFrom/valueTo accepted as aliases — so the HUD never parses the desc
  // text. Numbers render trimmed to ≤2 decimals, strings verbatim; missing or
  // one-sided fields fall back to the existing stat/desc rendering.
  function formatStatValue(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? String(Number(value.toFixed(2))) : null;
    if (typeof value === 'string' && value.trim()) return value.trim();
    return null;
  }
  function formatCardValues(option) {
    const data = containerData(option);
    if (!data) return null;
    const from = formatStatValue(data.statFrom ?? data.valueFrom);
    const to = formatStatValue(data.statTo ?? data.valueTo);
    return from != null && to != null ? `${from} → ${to}` : null;
  }
  // Shared by showUpgrade and the FEEL-4B in-place reroll refresh: builds the
  // card buttons only, leaving title/phase/countdown ownership to the callers.
  function renderUpgradeCards(list) {
    upgradeGrid.innerHTML = '';
    list.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      const rare = isRareCard(option);
      const evolution = !rare && isEvolutionCard(option);
      button.className = 'upgrade-card' + (rare ? ' rare' : evolution ? ' evolution' : '');
      const title = option.title ?? option.name;
      const desc = option.description ?? option.desc;
      const stat = option.stat ?? option.value;
      const level = formatCardLevel(option.level, option.maxLevel);
      // The world layer owns the numbers: structured statFrom/statTo render as
      // 「current → upgraded」; otherwise desc is rendered verbatim (it may
      // already contain the values; never duplicate them here).
      const values = formatCardValues(option);
      const tag = rare ? '<i class="rare-tag">稀有</i>' : evolution ? '<i class="evo-tag">进化</i>' : '';
      const levelLine = level ? `<i class="card-level">${level}</i>` : '';
      const em = values ?? (stat == null || stat === '' ? (level || evolution || rare ? '' : '选择补给') : stat);
      button.innerHTML = `${tag}<span>0${index + 1}</span><b>${title}</b><p>${desc}</p>${levelLine}${em ? `<em>${em}</em>` : ''}`;
      button.addEventListener('click', () => {
        if (input.upgradeChoice >= 0) {
          return;
        }
        input.upgradeChoice = index;
        button.classList.add('picked'); // FEEL-5B: cold highlight + settle pop
        button.disabled = true;
        button.style.opacity = '0.55';
        stopUpgradeCountdown();
      });
      upgradeGrid.appendChild(button);
    });
  }
  function showUpgrade(options, meta) {
    const list = (Array.isArray(options) && options.length ? options : upgradeChoices) ?? [];
    renderUpgradeCards(list);
    renderedChoicesKey = upgradeChoicesKey(list);
    // Explicit meta wins; otherwise keep what the world layer pushed last.
    const pick = (value) => { const n = asNumber(value); return Number.isFinite(n) ? n : null; };
    const metaIndex = pick(meta?.upgradeIndex ?? meta?.index);
    const metaMax = pick(meta?.upgradeMax ?? meta?.max);
    upgradeMeta = {
      index: metaIndex ?? upgradeMeta?.index ?? null,
      max: metaMax ?? upgradeMeta?.max ?? null,
    };
    const metaRerolls = pick(meta?.rerollLeft);
    if (Number.isInteger(metaRerolls) && metaRerolls >= 0) rerollLeft = metaRerolls;
    renderRerollButton(); // FEEL-4B: reflect the counter, clear the reroll wait
    clearRerollLoading();
    renderUpgradeTitle();
    upgradeScreen.classList.remove('hidden');
    setPhase('upgrade');
    // Explicit seconds win; otherwise the upgrades push seeds the clock.
    const seconds = pick(meta?.upgradeSeconds ?? meta?.seconds);
    startUpgradeCountdown(seconds ?? upgradeSecondsSeed);
    upgradeSecondsSeed = null; // consumed: a stale remainder must not leak into the next panel
  }

  function hideUpgrade() {
    stopUpgradeCountdown();
    clearRerollLoading(); // FEEL-4B: a closed panel never keeps the reroll wait up
    renderedChoicesKey = null;
    upgradeScreen.classList.add('hidden');
    setPhase('playing');
  }

  const RANK_GRADES = ['S', 'A', 'B', 'C'];
  function rankGrade(grade) {
    if (typeof grade !== 'string') return null;
    const g = grade.trim().toUpperCase();
    return RANK_GRADES.includes(g) ? g : null;
  }
  function formatRankDetail(rank) {
    const parts = [];
    const percent = asNumber(rank?.heroHpPct);
    const downs = asNumber(rank?.downs);
    if (percent >= 0 && percent <= 100) {
      const normalized = percent <= 1 ? percent * 100 : percent;
      parts.push(`生命 ${Math.round(normalized)}%`);
    }
    if (Number.isInteger(downs) && downs >= 0) parts.push('倒地 ' + downs);
    return parts.join(' · ');
  }
  function formatRunTime(seconds) {
    const total = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
    return `${Math.floor(total / 60)}分${total % 60}秒`;
  }
  function showResult(data) {
    const progress = containerData(data.progress);
    const level = data.level?.index ?? pushedLevel?.index;
    if (progress && (level === 1 || level === 2 || level === 3)) {
      const id = `level${level}`;
      sessionBest.set(id, mergeLevelBest(sessionBest.get(id), progress));
    }
    const victory = data.victory === true;
    const newRecord = victory && progress?.newRecord === true;
    const rankWrap = $('result-rank');
    const grade = rankGrade(data.rank?.grade);
    if (rankWrap) {
      rankWrap.hidden = grade == null && !newRecord;
      rankWrap.className = grade ? 'rank-' + grade : '';
      text($('result-grade'), grade ?? '');
      text($('result-rank-detail'), grade ? formatRankDetail(data.rank) : '');
    }
    const recordBadge = $('result-record');
    if (recordBadge) recordBadge.hidden = !newRecord;
    const bestLine = $('result-best');
    if (bestLine) {
      const hasBest = RANK_GRADES.includes(progress?.bestGrade) && Number.isFinite(progress?.bestTimeSec);
      bestLine.hidden = !hasBest;
      text(bestLine, hasBest ? `本关最佳 评级 ${progress.bestGrade} · 用时 ${formatRunTime(progress.bestTimeSec)}` : '');
    }
    const next = progress?.unlockedNext;
    const showUnlock = victory && (next === 2 || next === 3);
    const unlockLine = $('result-unlock');
    if (showUnlock) {
      const id = `level${next}`;
      // World reports the unlock after its storage attempt. Keep it usable if that write failed.
      if (!readLevelSave(hudStorage())?.unlocked.includes(id)) sessionUnlocks.add(id);
    }
    if (unlockLine) {
      unlockLine.hidden = !showUnlock;
      text(unlockLine, showUnlock ? `解锁 · ${next === 2 ? '第二夜' : '第三夜'} ${LEVEL_META[`level${next}`].name}` : '');
    }
    text($('result-title'),data.victory ? '守夜成功' : '守夜失败');
    text($('result-copy'),data.victory ? '守塔人撑过了这一夜。' : '守塔人倒下了。');
    const life = heroLife(data);
    const resultLife = $('result-life');
    resultLife.hidden = life.ratio == null;
    text($('result-life-value'), life.ratio == null ? '' : `${life.current}/${life.max}`);
    text($('result-time'), formatRunTime(data.seconds));
    text($('result-kills'),data.kills);
    text($('result-upgrades'), String(data.upgradesTaken ?? 0));
    text($('result-score'),data.score);
    text($('share-status'),'');
    shareImage=null;
    resetDownFx(); // a settled run never leaves the down overlay or chips up
    hideIntroCard(); // R13-B: nor a wave-intro card or the boss vignette
    stopSafeWindow(); // FEEL-3B: nor the breathe banner
    setMusicLayer('calm'); // FEEL-5B: 结算停止 tense/boss — trailing pushes stay ignored
    $('share').disabled=true;
    $('share').hidden=true; // R14-W3: no dead button while the battle frame is being captured
    // L2-B: the settled page names the level that was just played.
    renderLevelLabels();
    // Read only the WebGL surface after rendering, before the drawing buffer is cleared.
    window.cc?.director.once(window.cc.Director.EVENT_AFTER_DRAW,()=>{
      canvas.toBlob(blob=>{
        shareImage=blob;
        $('share').disabled=!blob;
        // R14-W3: the share entry only exists once it can actually work —
        // a failed capture leaves no button at all (never a greyed one).
        $('share').hidden=!blob;
        if (!blob) text($('share-status'),'无法生成战斗截图');
      },'image/png');
    });
    resultScreen.classList.remove('hidden');
    setPhase('result');
  }
  $('share').addEventListener('click',async()=>{
    if (!shareImage) return;
    const file=new File([shareImage],'moon-coast.png',{type:'image/png'});
    if (navigator.canShare?.({files:[file]})) {
      try {
        await navigator.share({title:'守望海角 · 虫潮',files:[file]});
        return;
      } catch(error) { if (error.name==='AbortError') return; }
    }
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download=file.name;
    link.click();
    window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    text($('share-status'),'已下载战斗截图，可分享给好友');
  });
  function hideResult() {
    resultScreen.classList.add('hidden');
    setPhase('playing');
  }

  // The legacy callback is shared with tower damage in pre-R18 builds.
  // The next push can confirm a real hero HP drop. A hero-hit event wins.
  function damageFlash() {
    pendingDamageFlash = true;
  }

  function ensureAudio() {
    if (audioContext) {
      if (audioContext.state === 'suspended') {
        resumeAudio(audioContext);
      }
      return audioContext;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      return null;
    }
    try {
      audioContext = new AudioCtor();
      if (audioContext.state === 'suspended') resumeAudio(audioContext);
      audioGraph = buildAudioGraph(audioContext);
    } catch {
      // Graph build failure degrades to the legacy SFX-only path (direct
      // destination, manual volume); music/ambient simply stay silent.
      audioGraph = null;
    }
    return audioContext;
  }

  function tone(frequency, duration, type, gainValue, slideTo) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type || 'triangle';
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
    }
    // With the graph up the master bus already carries 主音量 and 音效开关;
    // the manual volume scaling only remains for the degraded no-graph path.
    gain.gain.setValueAtTime((gainValue || 0.03)*(audioGraph ? 1 : volume/100), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain).connect(audioGraph ? audioGraph.sfxBus : ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  function noise(duration, gainValue) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = (gainValue || 0.02)*(audioGraph ? 1 : volume/100);
    source.buffer = buffer;
    source.connect(gain).connect(audioGraph ? audioGraph.sfxBus : ctx.destination);
    source.start();
  }

  window.BugTideSfx = {
    play(name, detail) {
      const pitch = detail === 'boss' ? .52 : detail === 'armor' ? .75 : detail === 'swift' ? 1.35 : 1;
      if (name === 'windup') return tone(detail === 'boss' ? 490 : 1160, .068, 'triangle', .04, 290);
      if (name === 'warning') return tone(680, .13, 'sine', .033, 390);
      if (name === 'spawn') return tone(185*pitch, .09, 'triangle', .03, 115*pitch);
      if (name === 'shot') {
        const now = performance.now();
        if (now - lastShotAt < AUDIO_TUNE.SHOT.gap) return;
        lastShotAt = now;
        playShot();
      } else if (name === 'flower-shot') {
        tone(170, .085, 'sine', .032, 92);
        noise(.035, .009);
      } else if (name === 'hit') {
        noise(0.045, 0.018);
        tone(520*pitch, .056/pitch, 'triangle', .036, 195*pitch);
      } else if (name === 'hurt') {
        // R7-B: was sawtooth 110→55 — a low saw reads as buzz next to the new
        // quiet ambience; a triangle thud keeps the hit without the harsh edge.
        tone(140, 0.18, 'triangle', 0.04, 62);
      } else if (name === 'kill') {
        tone(220*pitch, .11/pitch, 'triangle', .035, 440*pitch);
      } else if (name === 'wave') {
        tone(294, 0.14, 'sine', 0.03, 392);
      } else if (name === 'boss-intro') {
        // R13-B: the boss ritual card's one-shot cold cue — a low swell plus a
        // short triangle call, both under the warning cue's 0.033 loudness so
        // the ritual never masks a threat call.
        tone(147, .5, 'sine', .03, 92);
        tone(587.33, .3, 'triangle', .02, 392);
      } else if (name === 'overdrive') {
        // R7-B: triangle riser instead of sawtooth — same lift, no raspy edge.
        tone(240, 0.26, 'triangle', 0.032, 660);
      } else if (name === 'victory') {
        tone(392, 0.3, 'sine', 0.04, 523);
      } else if (name === 'defeat') {
        tone(196, 0.5, 'sine', 0.04, 82);
      }
    },
  };

  // Ocean and wind are independent filtered noise beds. Only modulation
  // oscillators run continuously. All audible pitched sources end naturally.
  const MUSIC_LAYERS = ['calm', 'tense', 'boss'];
  const MUSIC_XFADE_SECONDS = 0.8; // spec: 0.6–1.0s crossfade between layers
  const MUSIC_DUCK_FACTOR = 0.35;  // pause/menu music level (降音量, 不停表)
  const TENSE_HERO_RATIO = 0.4;    // Hero life below 40%.
  const TENSE_ENEMY_COUNT = 12;    // 同屏敌多（无 boss 时）
  const STREAK_KILLS = 5;          // 连杀中（与连杀 chip 同阈值）
  const AUDIO_TUNE = {
    SHOT: { gap: 55, body: .112, action: .038, tail: .024, seconds: .138 },
    AMBIENT_WASH: [
      { name: 'surf', bufferSeconds: 4, center: 510, q: 1.15, base: .019, depth: .016, lfoHz: .123 },
      { name: 'wind', bufferSeconds: 5.3, center: 1260, q: 1.8, base: .009, depth: .006, lfoHz: .101 },
    ],
    AMBIENT_HIGHPASS_HZ: 205,
    // calm chimes: C 大调五声音阶 (C5 D5 E5 G5 A5 C6), all inside 400–1400Hz.
    CHIME_NOTES: [523.25, 587.33, 659.25, 783.99, 880, 1046.5],
    CHIME: {
      intervalMin: 4, intervalMax: 8, // seconds between chime starts
      decayMin: 1.5, decayMax: 3,     // per-chime fade-out length
      peak: .009, attack: 0.02,
      partialRatio: 2.756, partialPeak: .003, // glassy inharmonic shimmer
    },
    // tense: mid/high filtered-noise pulse beats (LFO-driven, fixed nodes).
    TENSE_PULSES: [
      { bufferSeconds: 4.0, center: 1150, q: 2.0, base: .021, depth: .019, lfoHz: 2.1 },
      { bufferSeconds: 5.3, center: 640, q: 2.6, base: .018, depth: .016, lfoHz: 3.3 },
    ],
    // boss: rhythmic short notes on a 0.75s grid (80 BPM) — pitch-dropping
    // sine thumps (percussive, enveloped, ≤0.3s) plus a cold mid tick.
    BOSS_BEAT_SECONDS: 0.75,
    BOSS_THUMP: { from: 234, to: 119, sweep: .13, decay: .21, peak: .019, attack: 0.014 },
    BOSS_TICK: { frequency: 587.33, decay: 0.12, peak: .012, attack: 0.01 },
  };
  // Render once at the device sample rate. A falling pressure pulse,
  // delayed breech clack and diffuse reflection cost one source per trigger.
  let shotBuffer;
  function renderShot(ctx) {
    const spec = AUDIO_TUNE.SHOT, rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.ceil(rate * spec.seconds), rate);
    const data = buffer.getChannelData(0);
    let seed = 723, phase = 0, soft = 0, air = 0;
    const fast = 1 - Math.exp(-2 * Math.PI * 2900 / rate);
    const slow = 1 - Math.exp(-2 * Math.PI * 680 / rate);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      soft += fast * (seed / 2147483648 - 1 - soft);
      air += slow * (soft - air);
      phase += 2 * Math.PI * (112 + 235 * Math.exp(-t * 80)) / rate;
      const body = spec.body * Math.sin(phase) * Math.exp(-t * 60);
      const action = spec.action * (soft - air) * (Math.exp(-t * 145) +
        (t > .021 ? 1.7 * Math.exp(-190 * (t - .021)) : 0));
      const tail = spec.tail * (air + .28 * Math.sin(2 * Math.PI * 293 * t)) *
        Math.exp(-23 * t) * Math.min(1, t / .023);
      data[i] = (body + action + tail) * Math.min(1, t / .001, (spec.seconds - t) / .015);
    }
    return buffer;
  }
  function playShot() {
    const ctx = ensureAudio();
    if (!ctx || !input.settings.sfx) return;
    const source = ctx.createBufferSource();
    source.buffer = shotBuffer ??= renderShot(ctx);
    if (audioGraph) source.connect(audioGraph.sfxBus);
    else {
      const gain = ctx.createGain();
      gain.gain.value = volume / 100;
      source.connect(gain).connect(ctx.destination);
    }
    source.start();
  }
  let audioGraph = null;
  let musicLayer = 'calm';
  let wavePressure = 0;
  let musicDuck = false;
  let nextChimeAt = 0; // scheduler state: next due chime / boss grid beat
  let nextBeatAt = 0;
  let beatIndex = 0;
  const SCHEDULER_TICK_MS = 250;

  // white noise loop: uncorrelated samples wrap clean (a wrap step looks like
  // every other step), and the two lengths 4.0s/5.3s drift against each other
  // so layered voices never phase-lock into an audible period.
  function makeNoiseBuffer(ctx, seconds) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return buffer;
  }
  // one band-passed + slowly breathing noise voice (shape shared by the
  // ambient wash and the tense pulses; the constants differ).
  function buildNoiseVoice(ctx, bus, spec, buffers) {
    const source = ctx.createBufferSource();
    source.buffer = buffers.get(spec.bufferSeconds);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = spec.center;
    filter.Q.value = spec.q;
    const swell = ctx.createGain();
    swell.gain.value = spec.base;
    const lfo = ctx.createOscillator();
    lfo.type = 'triangle'; // click-free breathing/pulsing
    lfo.frequency.value = spec.lfoHz;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = spec.depth;
    lfo.connect(lfoGain).connect(swell.gain); // modulator, not an audio path
    source.connect(filter).connect(swell).connect(bus);
    source.start();
    lfo.start();
    return swell;
  }
  // Sparse chimes and boss beats use separate buses, with no tonal floor.
  function buildTenseLayer(ctx, bus, buffers) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    for (const spec of AUDIO_TUNE.TENSE_PULSES) buildNoiseVoice(ctx, gain, spec, buffers);
    return { gain };
  }
  // boss layer: a silent shell gain — all boss content is scheduled short
  // notes (scheduleBossThump/Tick); nothing drones between beats.
  function buildNoteLayer(ctx, bus) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(bus);
    return { gain };
  }
  // ---- event one-shots for the music layers (same pattern as BugTideSfx:
  // enveloped from 0.0001, always stopped; never resident) ----
  function scheduleChime(graph, at) {
    const ctx = graph.ctx;
    const chime = AUDIO_TUNE.CHIME;
    const frequency = AUDIO_TUNE.CHIME_NOTES[Math.floor(Math.random() * AUDIO_TUNE.CHIME_NOTES.length)];
    const decay = chime.decayMin + Math.random() * (chime.decayMax - chime.decayMin);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const partial = ctx.createOscillator();
    partial.type = 'sine';
    partial.frequency.value = frequency * chime.partialRatio;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(chime.peak, at + chime.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    const partialGain = ctx.createGain();
    partialGain.gain.setValueAtTime(0.0001, at);
    partialGain.gain.exponentialRampToValueAtTime(chime.partialPeak, at + chime.attack * 0.6);
    partialGain.gain.exponentialRampToValueAtTime(0.0001, at + decay * 0.45);
    osc.connect(gain);
    partial.connect(partialGain).connect(gain);
    gain.connect(graph.layers.calm.gain);
    osc.start(at);
    partial.start(at);
    osc.stop(at + decay + 0.05);
    partial.stop(at + decay * 0.45 + 0.05);
  }
  function scheduleBossThump(graph, at, strong) {
    const ctx = graph.ctx;
    const spec = AUDIO_TUNE.BOSS_THUMP;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(spec.from, at);
    osc.frequency.exponentialRampToValueAtTime(spec.to, at + spec.sweep); // the thump
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(strong ? spec.peak : spec.peak * 0.65, at + spec.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + spec.decay);
    osc.connect(gain).connect(graph.layers.boss.gain);
    osc.start(at);
    osc.stop(at + spec.decay + 0.05);
  }
  function scheduleBossTick(graph, at) {
    const ctx = graph.ctx;
    const spec = AUDIO_TUNE.BOSS_TICK;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = spec.frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(spec.peak, at + spec.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + spec.decay);
    osc.connect(gain).connect(graph.layers.boss.gain);
    osc.start(at);
    osc.stop(at + spec.decay + 0.05);
  }
  // ---- slow music scheduler: sparse chimes on calm, the pulse grid on boss.
  // Driven by one setInterval created with the graph; when the context is
  // suspended currentTime freezes, so nothing schedules and nothing drifts.
  // Music off skips scheduling entirely (the bus is muted anyway).
  function runMusicScheduler(graph) {
    const now = graph.ctx.currentTime;
    if (musicLayer === 'calm' && input.settings.music) {
      if (nextChimeAt <= now) {
        const at = Math.max(now + 0.03, nextChimeAt);
        scheduleChime(graph, at);
        nextChimeAt = at + AUDIO_TUNE.CHIME.intervalMin
          + Math.random() * (AUDIO_TUNE.CHIME.intervalMax - AUDIO_TUNE.CHIME.intervalMin);
      }
    } else {
      nextChimeAt = now + 0.5; // re-arm on the next calm entry
    }
    if (musicLayer === 'boss' && input.settings.music) {
      const horizon = now + 0.5; // lookahead covers one throttled tab tick
      while (nextBeatAt <= horizon) {
        if (nextBeatAt >= now - 0.1) { // stale beats (throttled tab) are skipped, never stacked
          const at = Math.max(nextBeatAt, now + 0.03);
          scheduleBossThump(graph, at, beatIndex % 2 === 0); // strong/weak alternation
          if (beatIndex % 4 === 2) scheduleBossTick(graph, at + AUDIO_TUNE.BOSS_BEAT_SECONDS / 2);
        }
        beatIndex += 1;
        nextBeatAt += AUDIO_TUNE.BOSS_BEAT_SECONDS;
      }
    } else {
      nextBeatAt = now + 0.25; // the grid restarts on the next boss entry
      beatIndex = 0;
    }
  }
  function buildAudioGraph(ctx) {
    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(100, volume)) / 100;
    master.connect(ctx.destination);
    const musicBus = ctx.createGain();
    musicBus.gain.value = input.settings.music ? 1 : 0;
    musicBus.connect(master);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = input.settings.sfx ? 1 : 0;
    sfxBus.connect(master);
    // shared white-noise buffers: one per distinct loop length, reused by the
    // ambient wash and the tense pulses (four sources, two buffers).
    const buffers = new Map();
    for (const spec of [...AUDIO_TUNE.AMBIENT_WASH, ...AUDIO_TUNE.TENSE_PULSES]) {
      if (!buffers.has(spec.bufferSeconds)) buffers.set(spec.bufferSeconds, makeNoiseBuffer(ctx, spec.bufferSeconds));
    }
    // 环境音 (默认开): two band-passed washes → shared highpass → music bus
    // (音乐开关 controls the whole atmosphere, 音效开关 the event sounds).
    const ambientHighpass = ctx.createBiquadFilter();
    ambientHighpass.type = 'highpass';
    ambientHighpass.frequency.value = AUDIO_TUNE.AMBIENT_HIGHPASS_HZ;
    ambientHighpass.connect(musicBus);
    for (const spec of AUDIO_TUNE.AMBIENT_WASH) buildNoiseVoice(ctx, ambientHighpass, spec, buffers);
    const layers = {
      calm: buildNoteLayer(ctx, musicBus),
      tense: buildTenseLayer(ctx, musicBus, buffers),
      boss: buildNoteLayer(ctx, musicBus),
    };
    for (const layer of MUSIC_LAYERS) layers[layer].gain.gain.value = layerGain(layer);
    // one slow scheduler drives the sparse chimes and the boss grid; it only
    // ramps params / creates enveloped one-shots, never per-frame nodes.
    nextChimeAt = ctx.currentTime + 2; // soft entry: no chime right at unlock
    nextBeatAt = ctx.currentTime + 1;
    beatIndex = 0;
    window.setInterval(() => {
      if (!audioGraph) return;
      try { runMusicScheduler(audioGraph); } catch { /* suspended or unusable: retry next tick */ }
    }, SCHEDULER_TICK_MS);
    return { ctx, master, musicBus, sfxBus, layers, ambientHighpass };
  }
  // Crossfade the layer gains over MUSIC_XFADE_SECONDS; safe to call with no
  // graph (before the first gesture) — the level is applied when it is built.
  function layerGain(layer) {
    if (layer === 'tense') return wavePressure + (musicLayer === 'tense' ? .18 : 0);
    return layer === musicLayer ? 1 : 0;
  }
  function pressureFor(state) {
    const wave = Number(state?.wave);
    if (!['playing', 'upgrade'].includes(state?.phase) || !(wave >= 1)) return 0;
    return .12 + .10 * Math.min(7, wave - 1);
  }
  function setMusicLayer(name, pressure = 0) {
    if (!MUSIC_LAYERS.includes(name)) return;
    if (name === musicLayer && pressure === wavePressure) return;
    musicLayer = name;
    wavePressure = pressure;
    const graph = audioGraph;
    if (!graph) return;
    try {
      const now = graph.ctx.currentTime;
      for (const layer of MUSIC_LAYERS) {
        const param = graph.layers[layer].gain.gain;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(layerGain(layer), now + MUSIC_XFADE_SECONDS);
      }
    } catch { /* suspended or unusable context: the next switch retries */ }
  }
  function applyMusicBus() {
    const graph = audioGraph;
    if (!graph) return;
    try {
      const target = input.settings.music ? (musicDuck ? MUSIC_DUCK_FACTOR : 1) : 0;
      graph.musicBus.gain.setTargetAtTime(target, graph.ctx.currentTime, 0.25);
    } catch { /* ignore */ }
  }
  // 主音量 / 音乐 / 音效 all take effect immediately on the live graph.
  function applyAudioSettings() {
    const graph = audioGraph;
    if (!graph) return;
    try {
      graph.master.gain.setTargetAtTime(Math.max(0, Math.min(100, volume)) / 100, graph.ctx.currentTime, 0.05);
    } catch { /* ignore */ }
    applyMusicBus();
    try {
      graph.sfxBus.gain.setTargetAtTime(input.settings.sfx ? 1 : 0, graph.ctx.currentTime, 0.05);
    } catch { /* ignore */ }
  }
  function setMusicDuck(ducked) {
    musicDuck = ducked === true;
    applyMusicBus();
  }
  function resumeAudio(ctx) {
    try {
      const pending = ctx.resume();
      if (pending?.catch) pending.catch(() => {}); // rejected resume stays silent
    } catch { /* ignore */ }
  }
  // ---- music state inference (pure; no new DSH fields needed) ----
  // boss presence, matching updateBoss's object check plus the legacy
  // bossHp/bossMaxHp pushes.
  function bossTracked(state) {
    if (containerData(state?.boss)) return true;
    const legacyMax = asNumber(state?.bossMaxHp);
    return Number.isFinite(legacyMax) && legacyMax > 0;
  }
  // 同屏敌数: `remaining` is the live total; the enemyKinds sum is the
  // fallback for pushes that omit it.
  function countEnemies(state) {
    const remaining = asNumber(state?.remaining);
    if (Number.isFinite(remaining) && remaining > 0) return remaining;
    const kinds = containerData(state?.enemyKinds);
    if (!kinds) return 0;
    let total = 0;
    for (const value of Object.values(kinds)) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) total += Math.floor(n);
    }
    return total;
  }
  // calm → tense → boss inference from the existing pushHud fields only:
  // boss on screen wins, then low hero life / streak running / many enemies.
  function musicLayerFor(state) {
    if (bossTracked(state) || (state?.phase === 'playing' && state.wave > 1 && state.wave === state.waveTotal)) return 'boss';
    const { ratio } = heroLife(state);
    if (ratio != null && ratio < TENSE_HERO_RATIO) return 'tense';
    const kills = asNumber(containerData(state?.streak)?.kills);
    if (Number.isInteger(kills) && kills >= STREAK_KILLS) return 'tense';
    if (countEnemies(state) >= TENSE_ENEMY_COUNT) return 'tense';
    return 'calm';
  }
  // Test/state getters (the HUD reads its own layer decisions nowhere else).
  function currentMusicLayer() {
    return musicLayer;
  }
  function isMusicDucked() {
    return musicDuck;
  }
  function hasAudioGraph() {
    return audioGraph != null;
  }
  // R7-B test hook: one scheduler pass. Production runs it from the graph's
  // setInterval; the tests call it directly against a frozen/advanced clock.
  function tickMusicScheduler() {
    if (!audioGraph) return;
    try { runMusicScheduler(audioGraph); } catch { /* ignore */ }
  }

  // T3M-S2 story briefing (HUD/Web layer only). The full briefing runs while
  // the world stays in phase 'intro' with started=false, so no wave, damage,
  // auto-fire or joystick value changes; Bootstrap.startRun proceeds unchanged
  // the moment the briefing closes. Copy is verbatim from
  // docs/collab/story-intro.md (guarded by tests/cocos-hud-story.test.js).
  // L2-B adds the second-night pack for 雾林高地 (verbatim from
  // docs/collab/story-intro-l2.md, guarded by tests/cocos-hud-l2.test.js):
  // same page flow, its own seen key and repeat-entry line, and the L1 key and
  // copy stay byte-for-byte unchanged.
  const STORY_KEY = 'bugtide.story.seen.v1';
  const STORY_TITLE = '第一夜 · 潮来之前';
  const STORY_SHORT = '潮又来了。灯还亮着，守夜继续。';
  const STORY_PAGES = [
    { title: '守塔人', lines: ['岛上只剩一名守塔人。', '他从没离开过这座海角。', '有人劝他走，他说，灯总得有人看着。'] },
    { title: '潮来', lines: ['虫群原本住在旧航路之下的深海。', '满潮时，它们顺着暗沟往上浮。', '今夜它们爬上了岸，直冲守塔人。'] },
    { title: '灯', lines: ['岛边的灯为夜航的船标出岸线。', '虫群逼近时，守塔人沿海岸移动。', '撑过这一夜，等天亮。'] },
  ];
  const STORY_KEY_L2 = 'bugtide.story.l2.seen.v1';
  const STORY_TITLE_L2 = '第二夜 · 雾林高地';
  const STORY_SHORT_L2 = '雾又漫上来了。灯还亮着。';
  const STORY_PAGES_L2 = [
    { title: '雾起', lines: ['潮退之后，北面的高地起了雾。', '旧航路下的虫群没有退，它们顺着雾里的林道往上爬。'] },
    { title: '高地灯', lines: ['守塔人把备用信标搬上了高地。', '雾里看不见海，只能靠灯。', '虫群追上高地。绕开它们，撑到天亮。'] },
  ];
  // R17 L3 adds the third-night pack for 沉船湾 (verbatim from
  // docs/collab/story-intro-l3.md, guarded by tests/cocos-hud-l3.test.js);
  // same flow, its own seen key and repeat-entry line, L1/L2 untouched.
  const STORY_KEY_L3 = 'bugtide.story.l3.seen.v1';
  const STORY_TITLE_L3 = '第三夜 · 沉船湾';
  const STORY_SHORT_L3 = '潮水又退了。岛边的灯还亮着。';
  const STORY_PAGES_L3 = [
    { title: '退潮', lines: ['潮水退下去，沉船湾的礁盘露了出来。', '旧航路的沉船和断堤，又一次见了月光。', '岛边的灯照着旧航路。'] },
    { title: '潮汐', lines: ['潮一退，虫子就顺着两翼的潮坪往上爬。', '潮一涨，潮坪没进海里，它们只能挤上北堤。', '虫群追着守塔人而来。撑到天亮。'] },
  ];
  const STORY_PACKS = {
    1: { key: STORY_KEY, title: STORY_TITLE, short: STORY_SHORT, pages: STORY_PAGES },
    2: { key: STORY_KEY_L2, title: STORY_TITLE_L2, short: STORY_SHORT_L2, pages: STORY_PAGES_L2 },
    3: { key: STORY_KEY_L3, title: STORY_TITLE_L3, short: STORY_SHORT_L3, pages: STORY_PAGES_L3 },
  };
  const storyScreen = $('story-screen');
  const storyToast = $('story-toast');
  let storyPage = 0;
  let storyOpen = false;
  let storyToastTimer = 0;
  // The active pack follows input.level, so the same flow serves both nights.
  function storyPackFor(level) {
    const n = Number(level);
    return STORY_PACKS[n === 2 ? 2 : n === 3 ? 3 : 1];
  }
  function activeStoryPack() {
    return storyPackFor(input.level);
  }
  // Seen flag helpers. A missing or unreadable legacy field defaults to
  // "unread, show the briefing"; only our own '1' counts as read. The keyed
  // variants let L1 and L2 share the machinery; the bare names keep the exact
  // L1 contract older callers/tests rely on.
  function readStoryKeySeen(storage, key) {
    let value = null;
    try { value = storage.getItem(key); } catch { value = null; }
    return value === '1';
  }
  function readStorySeen(storage) {
    return readStoryKeySeen(storage, STORY_KEY);
  }
  function markStoryKeySeen(storage, key) {
    try { storage.setItem(key, '1'); } catch { /* storage unavailable: replay next visit */ }
  }
  function markStorySeen(storage) {
    markStoryKeySeen(storage, STORY_KEY);
  }
  function clearStoryKeySeen(storage, key) {
    try { storage.removeItem(key); } catch { /* storage unavailable */ }
  }
  function clearStorySeen(storage) {
    clearStoryKeySeen(storage, STORY_KEY);
  }
  // Settings「重看开场」: all three nights replay on their next entry.
  function clearAllStorySeen(storage) {
    clearStoryKeySeen(storage, STORY_KEY);
    clearStoryKeySeen(storage, STORY_KEY_L2);
    clearStoryKeySeen(storage, STORY_KEY_L3);
  }
  function storyModeFor(seen) {
    return seen ? 'short' : 'full';
  }
  // Default total keeps the exported L1 contract; L2 passes its own page count.
  function nextStoryPage(page, total = STORY_PAGES.length) {
    const p = Number(page);
    const count = Number.isInteger(Number(total)) && total >= 1 ? total : STORY_PAGES.length;
    if (!Number.isInteger(p) || p < 1) return 1;
    return Math.min(p + 1, count);
  }
  function storyButtonsForPage(page, total = STORY_PAGES.length) {
    const count = Number.isInteger(Number(total)) && total >= 1 ? total : STORY_PAGES.length;
    const last = page >= count;
    return { next: last ? '开始守夜' : '继续', skip: '跳过' };
  }
  function renderStoryPage(page) {
    const pack = activeStoryPack();
    const p = Number(page);
    storyPage = Math.min(pack.pages.length, Math.max(1, Number.isInteger(p) ? p : 1));
    const data = pack.pages[storyPage - 1];
    text($('story-page-title'), data?.title ?? '');
    const lines = [...(data?.lines ?? [])];
    if (storyPage === pack.pages.length) lines.push('每波清完，原地三选一强化。击退虫母，守到天亮。');
    $('story-body').innerHTML = lines.map(line => `<p>${line}</p>`).join('');
    const labels = storyButtonsForPage(storyPage, pack.pages.length);
    text($('story-next'), labels.next);
    text($('story-skip'), labels.skip);
    const dots = $('story-dots')?.children ?? [];
    for (let i = 0; i < dots.length; i += 1) {
      dots[i].classList.toggle('on', i < storyPage);
      dots[i].hidden = i >= pack.pages.length; // the markup ships 3 dots; L2 has 2 pages
    }
  }
  function showStoryBriefing() {
    if (phase !== 'intro' || !storyScreen || storyOpen) return;
    storyOpen = true;
    text($('story-title'), activeStoryPack().title);
    if (!startScreen.classList.contains('hidden')) startScreen.classList.add('hidden');
    renderStoryPage(1);
    storyScreen.classList.remove('hidden');
  }
  function finishStory() {
    markStoryKeySeen(hudStorage(), activeStoryPack().key);
    storyScreen?.classList.add('hidden');
    storyOpen = false;
    storyPage = 0;
    if (!input.started) {
      ensureAudio();
      input.started = true; // Bootstrap.startRun takes over on its next tick
      canvas.focus({preventScroll:true});
    }
  }
  function advanceStory() {
    if (!storyOpen) return;
    const pack = activeStoryPack();
    if (storyPage >= pack.pages.length) return finishStory();
    renderStoryPage(nextStoryPage(storyPage, pack.pages.length));
  }
  function skipStory() { finishStory(); }
  // Repeat entry: a one-line reminder that never blocks input, auto-dismisses
  // after 2s and can be tapped away. The line follows the active level.
  function showStoryReminder() {
    if (!storyToast) return;
    storyToast.innerHTML = `<span>${activeStoryPack().short}</span><small>跳过</small>`;
    storyToast.hidden = false;
    window.clearTimeout(storyToastTimer);
    storyToastTimer = window.setTimeout(hideStoryReminder, 2000);
  }
  function hideStoryReminder() {
    window.clearTimeout(storyToastTimer);
    storyToastTimer = 0;
    if (storyToast) storyToast.hidden = true;
  }
  $('story-next').addEventListener('click', advanceStory);
  $('story-skip').addEventListener('click', skipStory);
  storyToast?.addEventListener('click', hideStoryReminder);
  // Settings「重看开场」: clear both nights' flags; each briefing returns on
  // its next entry.
  $('story-replay-button').addEventListener('click', () => {
    clearAllStorySeen(hudStorage());
    const replay = $('story-replay-button');
    replay.disabled = true;
    text(replay, '已清除');
    window.setTimeout(() => {
      text(replay, '重看开场');
      replay.disabled = false;
    }, 1600);
  });

  // ===== R6-B: 真机适配（刘海安全区探测 + 竖屏提示） =====
  // 安全区: the CSS already paces every panel/button off env(safe-area-inset-*)
  // via --top/--right/--bottom/--left; here we additionally measure the real
  // insets once at boot and flag the root with .safe-area when any of them is
  // non-trivial, so tests (and future JS geometry like cue dodging) can tell a
  // notched device from a flat one without parsing CSS.
  const SAFE_AREA_MIN_PX = 1;
  function parseInsetPx(value) {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  function hasSafeArea(top, right, bottom, left) {
    return [top, right, bottom, left].some(value => Number(value) >= SAFE_AREA_MIN_PX);
  }
  // Returns {top,right,bottom,left} in px, or null when the environment cannot
  // measure (headless/test mocks without getComputedStyle or document.body).
  function measureSafeArea(win) {
    try {
      const doc = win?.document;
      if (!doc?.createElement || !doc.body || typeof win?.getComputedStyle !== 'function') return null;
      const probe = doc.createElement('div');
      probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;'
        + 'visibility:hidden;pointer-events:none;'
        + 'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);'
        + 'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
      doc.body.appendChild(probe);
      const style = win.getComputedStyle(probe);
      const insets = {
        top: parseInsetPx(style?.paddingTop),
        right: parseInsetPx(style?.paddingRight),
        bottom: parseInsetPx(style?.paddingBottom),
        left: parseInsetPx(style?.paddingLeft),
      };
      probe.remove?.();
      return insets;
    } catch {
      return null;
    }
  }
  let safeAreaInsets = null;
  function safeAreaState() {
    return safeAreaInsets ? { ...safeAreaInsets } : null;
  }
  (function applySafeAreaClass() {
    const insets = measureSafeArea(window);
    if (insets && hasSafeArea(insets.top, insets.right, insets.bottom, insets.left)) {
      safeAreaInsets = insets;
      root.classList.add('safe-area');
    }
  })();

  // 竖屏提示: a one-line「横屏体验更佳」pill over the main menu, portrait only,
  // never blocking (auto-fades after 5s, a tap dismisses it, the settings row
  // turns it off for good). No orientation lock anywhere — landscape simply
  // never shows it, and leaving the menu hides it immediately.
  const PORTRAIT_HINT_TEXT = '横屏体验更佳';
  const PORTRAIT_HINT_MS = 5000;   // spec: auto fade-out after 5s
  const PORTRAIT_HINT_FADE_MS = 450; // CSS opacity transition length
  const portraitHint = $('portrait-hint');
  let portraitHintTimer = 0;
  let portraitHintFadeTimer = 0;
  if (portraitHint) portraitHint.textContent = PORTRAIT_HINT_TEXT;
  function isPortraitViewport() {
    try {
      return window.matchMedia?.('(orientation: portrait)')?.matches ?? false;
    } catch {
      return false;
    }
  }
  function hidePortraitHint(immediate) {
    window.clearTimeout(portraitHintTimer);
    portraitHintTimer = 0;
    window.clearTimeout(portraitHintFadeTimer);
    portraitHintFadeTimer = 0;
    if (!portraitHint) return;
    if (immediate) {
      portraitHint.classList.remove('show');
      portraitHint.hidden = true;
      return;
    }
    portraitHint.classList.remove('show'); // CSS fades it out, then it unrenders
    portraitHintFadeTimer = window.setTimeout(() => {
      portraitHintFadeTimer = 0;
      portraitHint.hidden = true;
    }, PORTRAIT_HINT_FADE_MS);
  }
  function maybeShowPortraitHint() {
    if (!portraitHint) return;
    const menuOpen = !startScreen.classList.contains('hidden');
    const allowed = input.settings.portraitHint !== false;
    if (!allowed || !menuOpen || !isPortraitViewport()) return hidePortraitHint(true);
    portraitHint.hidden = false;
    portraitHint.classList.remove('show');
    void portraitHint.offsetWidth; // restart the entrance animation
    portraitHint.classList.add('show');
    window.clearTimeout(portraitHintTimer);
    portraitHintTimer = window.setTimeout(() => {
      portraitHintTimer = 0;
      hidePortraitHint();
    }, PORTRAIT_HINT_MS);
  }
  portraitHint?.addEventListener('click', () => hidePortraitHint(true));
  // Orientation flips while the menu is open re-evaluate the hint; in battle
  // (menu hidden) they just make sure it is gone.
  function onOrientationChange() {
    if (startScreen.classList.contains('hidden')) hidePortraitHint(true);
    else maybeShowPortraitHint();
  }
  window.addEventListener('orientationchange', onOrientationChange);


  // ===== FEEL-2C: 主动超载充能 + 连杀 chip（HUD/Web 层） =====
  // Contract with the FEEL-2A world layer (both fields optional; older builds
  // that push neither keep the legacy look):
  //   pushHud overdrive: {charge, max, activeMs, ready}
  //     - activeMs > 0 → the skill is running: label counts down («4.2s»),
  //       button glows with the existing .active look and stays enabled.
  //     - charge ≥ max or ready === true → label「就绪」, cold glow, enabled.
  //     - otherwise → button disabled/greyed showing the charge percent, with
  //       a thin fill strip inside the button mirroring it. The old
  //       fire-duration auto-trigger readout only remains for legacy pushes.
  //   pushHud streak: {kills, mult} — the chip shows「连杀 ×N · 倍率 ×M」from
  //     5 kills; a broken streak (the world layer resets it on hurt/gap) fades
  //     out over 0.3s via the CSS transition.
  const overdriveChargeEl = $('overdrive-charge');
  const overdriveChargeFillEl = $('overdrive-charge-fill');
  // The label lives in its own span: setting the button's textContent would
  // wipe the charge strip that lives inside the button.
  const overdriveLabelEl = $('overdrive-label') ?? overdriveButton;
  const streakChip = $('streak-chip');
  let streakFlashTimer = 0;
  function overdriveData(value) {
    return containerData(value);
  }
  function overdrivePercent(charge, max) {
    const c = Number(charge), m = Number(max);
    if (!Number.isFinite(c) || !Number.isFinite(m) || m <= 0) return null;
    return Math.max(0, Math.min(100, Math.round(c / m * 100)));
  }
  // Label + state for one pushed overdrive object; null when nothing usable
  // is on the wire (the HUD then falls back to the legacy numeric look).
  function overdriveDisplay(od) {
    const data = overdriveData(od);
    if (!data) return null;
    const pct = overdrivePercent(data.charge, data.max);
    const ms = Number(data.activeMs);
    if (Number.isFinite(ms) && ms > 0) return { mode: 'active', label: (ms / 1000).toFixed(1) + 's', pct };
    if (pct == null) return null;
    if (pct >= 100 || data.ready === true) return { mode: 'ready', label: '就绪', pct: 100 };
    // R14-W10: charging keeps the 超载 word-mark so a bare «0%» never reads as
    // an unknown element; the low/high dimming lives in updateOverdriveHud.
    return { mode: 'charge', label: '超载 ' + pct + '%', pct };
  }
  // FEEL-5B: a short one-shot pop when the skill first reaches 就绪 (the
  // infinite ready glow stays); cleared when the state leaves ready or resets.
  let overdriveReadyTimer = 0;
  function clearOverdriveReadyFx() {
    window.clearTimeout(overdriveReadyTimer);
    overdriveReadyTimer = 0;
    overdriveButton.classList.remove('just-ready');
  }
  function updateOverdriveHud(state) {
    const display = overdriveDisplay(state?.overdrive);
    // R14-W10: while charging the button recedes into the scene at ≤10% and
    // comes back as the charge fills (≥90% nearly solid), so «超载 0%» reads
    // as an ambient gauge instead of a mystery disabled control.
    const charging = display?.mode === 'charge';
    overdriveButton.classList.toggle('charging', charging);
    if (charging) {
      overdriveButton.classList.toggle('low', (display.pct ?? 0) <= 10);
      overdriveButton.classList.toggle('high', (display.pct ?? 0) >= 90);
    } else {
      overdriveButton.classList.remove('low', 'high');
    }
    if (overdriveChargeEl) overdriveChargeEl.hidden = display == null;
    if (display == null) {
      // Legacy contract: state.overdrive is a number of active seconds.
      overdriveButton.disabled = false;
      overdriveButton.classList.remove('ready');
      clearOverdriveReadyFx();
      overdriveButton.classList.toggle('active', (state?.overdrive ?? 0) > 0);
      text(overdriveLabelEl, (state?.overdrive ?? 0) > 0 ? '超载中' : (state?.overdriveCooldown ?? 0) > .05 ? state.overdriveCooldown.toFixed(1) + 's' : '超载');
      return;
    }
    if (overdriveChargeFillEl && display.pct != null) overdriveChargeFillEl.style.width = display.pct + '%';
    overdriveButton.classList.toggle('active', display.mode === 'active');
    const wasReady = overdriveButton.classList.contains('ready');
    overdriveButton.classList.toggle('ready', display.mode === 'ready');
    if (display.mode === 'ready' && !wasReady) {
      overdriveButton.classList.add('just-ready');
      window.clearTimeout(overdriveReadyTimer);
      overdriveReadyTimer = window.setTimeout(clearOverdriveReadyFx, 480);
    } else if (display.mode !== 'ready') {
      clearOverdriveReadyFx();
    }
    overdriveButton.disabled = display.mode === 'charge';
    text(overdriveLabelEl, display.label);
  }
  // 连杀 ×N · 倍率 ×M — kills must be an integer ≥ 5; a missing/unusable
  // multiplier degrades to the kills-only label.
  function formatMult(mult) {
    const m = Number(mult);
    if (!Number.isFinite(m) || m <= 0) return null;
    const rounded = Math.round(m * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }
  function formatStreak(streak) {
    const data = containerData(streak);
    if (!data) return null;
    const kills = Number(data.kills);
    if (!Number.isInteger(kills) || kills < 5) return null;
    const mult = formatMult(data.mult);
    return mult == null ? `连杀 ×${kills}` : `连杀 ×${kills} · 倍率 ×${mult}`;
  }
  function updateStreak(streak) {
    if (!streakChip) return;
    const label = formatStreak(streak);
    streakChip.classList.toggle('show', label != null);
    text(streakChip, label ?? '');
  }
  // FEEL-5C: the CSS top of the streak chip is authored for the wave card
  // without kind chips; when 喷吐/孵卵 chips (or the boss row) are visible the
  // wave card grows, so park the chip right below the measured wave card
  // instead of letting it sit on top of the chips. Restores the authored top
  // (inline cleared) whenever the chip hides.
  function positionStreakChip() {
    if (!streakChip || !waveCard) return;
    if (streakChip.classList.contains('show') && waveCard.offsetHeight > 0) {
      streakChip.style.top = (waveCard.offsetTop + waveCard.offsetHeight + 6) + 'px';
    } else if (streakChip.style.top) {
      streakChip.style.top = '';
    }
  }
  function flashStreak() {
    if (!streakChip) return;
    streakChip.classList.remove('flash');
    void streakChip.offsetWidth; // restart the flash on back-to-back milestones
    streakChip.classList.add('flash');
    window.clearTimeout(streakFlashTimer);
    streakFlashTimer = window.setTimeout(() => streakChip.classList.remove('flash'), 520);
  }

  // ===== T3N-B: 虫母血条/三阶段、新敌人预警与首次图鉴提示（HUD/Web 层） =====
  // Contract with the T3N-A world layer (all fields optional; older builds that
  // send none of them keep the legacy boss row and a clean HUD):
  //   pushHud boss: {hp, max, phase} or null — null hides the whole block.
  //   pushHud enemyKinds: {spitter, hatcher, ...} live counts (text chips).
  //   events[]: spit-warning (acid shot incoming; x/y screen 0..1 position or
  //     dx/dy direction or angle, radians) · hatch (brood spawned) ·
  //     boss-phase {phase} (accelerates the state-driven phase toast) ·
  //     acid-volley / charge (screen-edge pulse + short cue, 1.5s dedupe).
  const SEEN_KEY = 'bugtide.hud.seen.v1';
  const BOSS_NAME = '虫母';
  const WEAK_HINT = '绕后攻击腹部';
  // FEEL-4B: 疾行虫 (dash) and 甲虫 (slam) join the codex; 喷吐虫/孵卵虫 keep
  // their copy. R20 adds 工虫/小虫/虫母, condensed from the world's
  // ENEMY_INTRO / BOSS_INTRO entries (no event mapping needed: the live
  // enemyKinds count is the trigger). Each shows once per install, one per push.
  const HINT_COPY = {
    spitter: '喷吐虫：酸弹可走位躲开',
    hatcher: '孵卵虫：优先击杀，否则持续产小虫',
    swift: '疾行虫：冲刺前摇后侧移躲开',
    armor: '甲虫：正面硬，绕后打',
    worker: '工虫：成群压上，优先清理贴身的',
    mite: '小虫：成群扑来，一发就能点掉',
    boss: '虫母：绕到背后打发光腹部，避开酸液与小虫',
  };
  const EVENT_FOR_KIND = { spitter: 'spit-warning', hatcher: 'hatch', swift: 'charge', armor: 'slam' };
  // The boss's stage-3 dash also fires a bare 'charge' event, so the swift hint
  // only counts events that name their enemy kind; spitter/hatcher events have
  // always carried enemyKind and older tests push them without it, so those
  // keep matching loosely. Armor waits for FEEL-4A's slam event, but the live
  // enemyKinds count is the primary trigger for both new kinds anyway.
  function eventMatchesKind(event, kind) {
    // R20: kinds without a dedicated event mapping (worker/mite/boss) must
    // never match by accident — including malformed events with no `type`.
    if (!Object.hasOwn(EVENT_FOR_KIND, kind) || event?.type !== EVENT_FOR_KIND[kind]) return false;
    return kind === 'swift' || kind === 'armor' ? event.enemyKind === kind : true;
  }
  const BOSS_PHASE_LABELS = { 2: `${BOSS_NAME} · 第二阶段`, 3: `${BOSS_NAME} · 第三阶段` };
  const ACID_ARROW_MS = 300;     // spec: the edge arrow flashes for 0.3s
  const ACID_ARROW_WINDOW = 700; // per-direction throttle so volleys don't wall the screen
  const bossHud = $('boss-hud');
  const bossHudFill = $('boss-hud-fill');
  const bossHudNumber = $('boss-hud-number');
  const bossPhases = $('boss-phases');
  const bossPhaseDots = Array.from(bossPhases?.children ?? []);
  const bossWeak = $('boss-weak');
  const waveCard = $('wave-card');
  const kindRow = $('kind-row');
  const ekSpitter = $('ek-spitter');
  const ekSpitterCount = $('ek-spitter-n');
  const ekHatcher = $('ek-hatcher');
  const ekHatcherCount = $('ek-hatcher-n');
  const edgePulse = $('edge-pulse');
  const acidCues = $('acid-cues');
  const acidArrows = Array.from(acidCues?.children ?? []);
  let bossTrack = null;          // effective boss phase while the mother is tracked
  let bossFlashTimer = 0;
  let hatchFlashTimer = 0;
  let pulseTimer = 0;
  const acidTimers = new Map();  // arrow index -> hide timeout
  const acidFiredAt = new Map(); // direction bucket -> last arrow timestamp
  const seenHints = new Set(Object.keys(readSeenHints(hudStorage())));
  // Keep the hint line owned by hud.js so markup drift cannot empty it.
  if (bossWeak) text(bossWeak, WEAK_HINT);
  // Strict phase coercion: null/''/booleans/2.5 read as missing, '2' as 2.
  function asPhase(value) {
    if (value == null || typeof value === 'boolean' || value === '') return null;
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 3 ? n : null;
  }
  function bossPhaseLabel(phase) {
    const p = asPhase(phase);
    return p == null ? null : (BOSS_PHASE_LABELS[p] ?? null);
  }
  // Clamped 0..1 fill; null when hp/max are not usable numbers (bar shows full).
  function bossHpRatio(hp, max) {
    const h = Number(hp), m = Number(max);
    if (!Number.isFinite(h) || !Number.isFinite(m) || m <= 0) return null;
    return Math.max(0, Math.min(1, h / m));
  }
  function formatBossHp(hp, max) {
    const h = Number(hp), m = Number(max);
    if (!Number.isFinite(h) || !Number.isFinite(m) || m <= 0) return null;
    return Math.max(0, Math.ceil(h)) + '/' + Math.ceil(m);
  }
  // spit-warning direction, most specific source first: angle (radians) >
  // screen x/y (0..1 reads as a normalized screen position, the threatCues
  // convention; anything else as an offset from the centre) > dx/dy screen
  // offset > world-space dirX/dirZ (what T3N-A actually sends) rotated by the
  // camera yaw. The yaw comes from event.yaw/state.cameraYaw when pushed;
  // the default 0 is exact for the unrotated overview camera.
  function acidAngleFrom(event, yaw) {
    const e = (event && typeof event === 'object') ? event : {};
    const angle = Number(e.angle);
    if (Number.isFinite(angle)) return angle;
    const x = Number(e.x), y = Number(e.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const onScreen = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      const px = onScreen ? x - .5 : x, py = onScreen ? y - .5 : y;
      if (px || py) return Math.atan2(py, px);
    }
    const dx = Number(e.dx), dy = Number(e.dy);
    if (Number.isFinite(dx) && Number.isFinite(dy) && (dx || dy)) return Math.atan2(dy, dx);
    const wx = Number(e.dirX), wz = Number(e.dirZ);
    if (Number.isFinite(wx) && Number.isFinite(wz) && (wx || wz)) {
      const requested = yaw === undefined ? e.yaw : yaw;
      const t = Number.isFinite(Number(requested)) ? Number(requested) : 0;
      return Math.atan2(wx * Math.sin(t) + wz * Math.cos(t), wx * Math.cos(t) - wz * Math.sin(t));
    }
    return null;
  }
  // 8 compass buckets; negative angles wrap so -45° shares a bucket with 315°.
  function angleBucket(angle) {
    const step = Math.PI / 4;
    return ((Math.round(angle / step) % 8) + 8) % 8;
  }
  function readSeenHints(storage) {
    let raw = null;
    try { raw = storage?.getItem(SEEN_KEY) ?? null; } catch { raw = null; }
    if (raw == null) return {};
    try {
      const data = JSON.parse(raw);
      const seen = {};
      for (const kind of Object.keys(HINT_COPY)) {
        if (data && typeof data === 'object' && !Array.isArray(data) && data[kind]) seen[kind] = true;
      }
      return seen;
    } catch { return {}; }
  }
  function saveSeenHint(storage, kind) {
    if (!HINT_COPY[kind]) return;
    try {
      const data = readSeenHints(storage);
      data[kind] = true;
      storage?.setItem(SEEN_KEY, JSON.stringify(data));
    } catch { /* storage unavailable: the in-memory set still gates this session */ }
  }
  function flashBossBar() {
    if (!bossHud) return;
    bossHud.classList.remove('flash-phase');
    void bossHud.offsetWidth; // restart the flash on back-to-back phase jumps
    bossHud.classList.add('flash-phase');
    window.clearTimeout(bossFlashTimer);
    bossFlashTimer = window.setTimeout(() => bossHud.classList.remove('flash-phase'), 520);
    tone(500, .18, 'sine', .04, 760);
  }
  function flashHatch() {
    if (!waveCard) return;
    waveCard.classList.remove('flash-hatch');
    void waveCard.offsetWidth;
    waveCard.classList.add('flash-hatch');
    window.clearTimeout(hatchFlashTimer);
    hatchFlashTimer = window.setTimeout(() => waveCard.classList.remove('flash-hatch'), 520);
  }
  function edgePulseFx(kind) {
    if (!edgePulse) return;
    edgePulse.classList.remove('acid', 'charge', 'evo', 'slowmo');
    edgePulse.classList.add(kind);
    void edgePulse.offsetWidth; // restart the fade on back-to-back pulses
    edgePulse.classList.add('show');
    window.clearTimeout(pulseTimer);
    pulseTimer = window.setTimeout(() => edgePulse.classList.remove('show'), 480);
  }
  function showAcidArrow(angle) {
    if (angle == null || !acidArrows.length) return;
    const index = angleBucket(angle) % acidArrows.length;
    const el = acidArrows[index];
    const w = root.clientWidth, h = root.clientHeight;
    const rx = Math.max(0, w / 2 - 26), ry = Math.max(0, h / 2 - 26);
    let x = w / 2 + Math.cos(angle) * rx;
    let y = h / 2 + Math.sin(angle) * ry;
    // T3O-B fix: a forward warning used to cover ~50×7px of the boss-mother
    // bar. Any arrow whose resting box overlaps the boss bar — or the two top
    // cards on narrow screens — slides just below that panel (mirrored above
    // only when the screen is too short), so no direction covers the bar
    // name, hp text or phase dots. offset* reads real geometry on the first
    // push (updateBoss has settled the bar) and ignores the slide-in/avoid
    // transforms that shift getBoundingClientRect.
    const ax = 26, ay = 16; // arrow half extents incl. padding/border
    // FEEL-3B: the safe-window banner (when up) joins the same no-cover set.
    const dodge = [statusCard, waveCard, bossHud];
    if (introCard) dodge.push(introCard); // R13-B: acid arrows dodge the intro card too
    if (safeBanner?.classList.contains('show')) dodge.push(safeBanner);
    for (const panel of dodge) {
      if (!panel || !(panel.offsetWidth > 0)) continue;
      const left = panel.offsetLeft, top = panel.offsetTop;
      const right = left + panel.offsetWidth, bottom = top + panel.offsetHeight;
      if (x + ax > left && x - ax < right && y + ay > top && y - ay < bottom) {
        const below = bottom + ay + 6;
        y = below + ay * 2 <= h ? below : Math.max(ay, top - ay - 6);
      }
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--cue-angle', angle + 'rad');
    el.hidden = false;
    window.clearTimeout(acidTimers.get(index));
    acidTimers.set(index, window.setTimeout(() => { el.hidden = true; }, ACID_ARROW_MS));
  }
  // Strongest boss-phase carried by this push (or null) — pure, no DOM, so
  // updateBoss can settle the bar geometry before any arrows fire.
  function peekBossPhase(events) {
    if (!Array.isArray(events)) return null;
    let bossPhase = null;
    for (const raw of events) {
      const event = (raw && typeof raw === 'object') ? raw : {};
      if (event.type !== 'boss-phase') continue;
      // T3N-A sends the stage as `value`; accept `phase` too.
      const p = asPhase(event.phase ?? event.value);
      if (p != null && (bossPhase == null || p > bossPhase)) bossPhase = p;
    }
    return bossPhase;
  }
  // The side-effecting half: spit-warning arrows, hatch flash and the
  // acid-volley/charge edge pulses (1.5s dedupe). Runs after updateBoss so
  // arrow placement measures the fully laid-out boss bar (T3O-B fix).
  function fireThreatEvents(events, cameraYaw) {
    if (!Array.isArray(events)) return;
    const now = performance.now();
    for (const raw of events) {
      const event = (raw && typeof raw === 'object') ? raw : {};
      const at = Number.isFinite(event.at) ? event.at : now;
      switch (event.type) {
        case 'spit-warning': {
          const angle = acidAngleFrom(event, cameraYaw ?? event.yaw);
          const bucket = angle == null ? -1 : angleBucket(angle);
          if (at - (acidFiredAt.get(bucket) ?? -Infinity) < ACID_ARROW_WINDOW) break;
          acidFiredAt.set(bucket, at);
          showAcidArrow(angle);
          tone(920, .09, 'sine', .04, 640);
          break;
        }
        case 'hatch': {
          if (at - (lastEventAt.get('hatch') ?? -Infinity) < 1500) break;
          lastEventAt.set('hatch', at);
          flashHatch();
          break;
        }
        case 'acid-volley': {
          if (at - (lastEventAt.get('acid-volley') ?? -Infinity) < 1500) break;
          lastEventAt.set('acid-volley', at);
          edgePulseFx('acid');
          tone(300, .18, 'triangle', .045, 130); // R7-B: was sawtooth — spitty drop, no rasp
          break;
        }
        case 'charge': {
          if (at - (lastEventAt.get('charge') ?? -Infinity) < 1500) break;
          lastEventAt.set('charge', at);
          edgePulseFx('charge');
          tone(150, .2, 'triangle', .045, 95); // R7-B: was square — same thud, no edge
          break;
        }
        // FEEL-2C events: cold cues only — no new warm colors anywhere.
        case 'streak': {
          if (at - (lastEventAt.get('streak') ?? -Infinity) < 1500) break;
          lastEventAt.set('streak', at);
          flashStreak();
          tone(587, .09, 'triangle', .033, 932);
          break;
        }
        case 'evolution': {
          if (at - (lastEventAt.get('evolution') ?? -Infinity) < 3000) break;
          lastEventAt.set('evolution', at);
          edgePulseFx('evo');
          tone(523, .32, 'sine', .042, 1046);
          tone(784, .45, 'sine', .028, 1568);
          break;
        }
        case 'boss-slowmo': {
          if (at - (lastEventAt.get('boss-slowmo') ?? -Infinity) < 1500) break;
          lastEventAt.set('boss-slowmo', at);
          edgePulseFx('slowmo');
          tone(72, .5, 'sine', .06, 38);
          noise(.28, .018);
          break;
        }
      }
    }
  }
  function updateBoss(boss, eventPhase) {
    if (!bossHud) return;
    const present = !!(boss && typeof boss === 'object' && !Array.isArray(boss));
    bossHud.hidden = !present;
    if (!present) {
      bossTrack = null;
      bossPhases.hidden = true;
      bossWeak.hidden = true;
      // A phase toast must not outlive the boss as stale text; drop it if ours.
      if (banner.classList.contains('show') && String(banner.textContent).startsWith(BOSS_NAME)) {
        window.clearTimeout(bannerTimer);
        banner.classList.remove('show');
      }
      bossHud.style.top = ''; // FEEL-3B: drop any panel-dodge offset with the bar
      bossHud.style.setProperty('--boss-floor', '0px');
      return;
    }
    const ratio = bossHpRatio(boss.hp, boss.max) ?? 1;
    const percent = Math.round(ratio * 100);
    const track = bossHudFill.parentElement;
    const needsMinimum = ratio > 0 && ratio < 1 && track
      && track.getBoundingClientRect().width * percent / 100 < 2;
    bossHudFill.style.width = needsMinimum ? '2px' : percent + '%';
    const hpText = formatBossHp(boss.hp, boss.max);
    bossHudNumber.hidden = hpText == null;
    text(bossHudNumber, hpText ?? '');
    // First sight only arms the tracker (dots appear, no toast); every raise
    // afterwards flashes the bar once and announces the new phase.
    const own = asPhase(boss.phase);
    let eff = own;
    if (eventPhase != null && (eff == null || eventPhase > eff)) eff = eventPhase;
    if (eff != null) {
      if (bossTrack == null || eff > bossTrack) {
        const label = bossTrack == null ? null : bossPhaseLabel(eff);
        if (label) { flashBossBar(); bannerFor(label, ''); }
        bossTrack = eff;
      } else if (eff < bossTrack) {
        bossTrack = eff; // the encounter restarted; track silently
      }
    }
    const dots = eff ?? bossTrack;
    bossPhases.hidden = dots == null;
    bossPhaseDots.forEach((dot, i) => {
      dot.classList.toggle('on', dots != null && i < dots);
      dot.classList.toggle('now', dots === i + 1);
    });
    bossWeak.hidden = !(dots != null && dots >= 2);
    positionBossHud(); // FEEL-3B: settle the bar below the (possibly taller) cards
  }
  // Shared strict count coercion: null/''/booleans/negatives/fractions floor
  // to 0, string numbers coerce ('2' → 2), and only >0 shows a chip.
  function kindCount(data, key) {
    const n = Number(data?.[key]);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  function updateEnemyKinds(kinds) {
    if (!kindRow) return;
    // Legacy enemyKinds row: clear any priority styling from a prior push so
    // the chips read exactly like the T3N-B contract again.
    kindRow.classList.remove('priority-mode');
    ekHatcher?.classList.remove('priority');
    const data = (kinds && typeof kinds === 'object' && !Array.isArray(kinds)) ? kinds : null;
    const spitter = kindCount(data, 'spitter');
    const hatcher = kindCount(data, 'hatcher');
    ekSpitter.hidden = spitter === 0;
    text(ekSpitterCount, spitter ? String(spitter) : '');
    ekHatcher.hidden = hatcher === 0;
    text(ekHatcherCount, hatcher ? String(hatcher) : '');
    kindRow.hidden = spitter === 0 && hatcher === 0;
  }
  // FEEL-3B: priority = {spitter, hatcher} drives the same single compact row
  // (never stacked next to enemyKinds): while the world pushes live priority
  // targets the row shows those counts in the「喷吐 ×2」shape and a live
  // hatcher target gets the brighter「优先击杀」outline. With no usable
  // priority — absent, junk, or all-zero — the legacy enemyKinds row renders
  // unchanged, so old builds keep their exact look.
  function updatePriorityChips(state) {
    if (!kindRow) return;
    const priority = containerData(state?.priority);
    const spitter = kindCount(priority, 'spitter');
    const hatcher = kindCount(priority, 'hatcher');
    if (!priority || (spitter === 0 && hatcher === 0)) return updateEnemyKinds(state.enemyKinds);
    kindRow.hidden = false;
    kindRow.classList.add('priority-mode');
    ekSpitter.hidden = spitter === 0;
    text(ekSpitterCount, spitter ? '×' + spitter : '');
    ekHatcher.hidden = hatcher === 0;
    text(ekHatcherCount, hatcher ? '×' + hatcher : '');
    ekHatcher.classList.toggle('priority', hatcher > 0);
  }
  // First-encounter codex hints. At most one shows per push — the rest retry
  // on later pushes (enemyKinds stays "met"), so hints queue instead of
  // overwriting each other or a boss-phase toast in the same frame. A hint
  // only counts as seen once it actually rendered: bannerFor returns false
  // while the new-player guide owns the banner, so nothing is lost.
  function maybeFirstHints(state, events) {
    if (seenHints.size >= Object.keys(HINT_COPY).length) return;
    const kinds = (state?.enemyKinds && typeof state.enemyKinds === 'object' && !Array.isArray(state.enemyKinds)) ? state.enemyKinds : {};
    const list = Array.isArray(events) ? events : [];
    for (const kind of Object.keys(HINT_COPY)) {
      if (seenHints.has(kind)) continue;
      const met = Number(kinds[kind]) > 0 || list.some(e => eventMatchesKind(e, kind));
      if (!met) continue;
      if (bannerFor(HINT_COPY[kind], '')) {
        markHintSeen(kind);
        break;
      }
    }
  }
  function markHintSeen(kind) {
    seenHints.add(kind);
    saveSeenHint(hudStorage(), kind);
  }
  function resetThreatFx() {
    if (bossHud) {
      bossHud.hidden = true;
      bossHud.classList.remove('flash-phase');
    }
    bossTrack = null;
    bossPhases.hidden = true;
    bossWeak.hidden = true;
    if (kindRow) {
      kindRow.hidden = true;
      kindRow.classList.remove('priority-mode');
    }
    ekHatcher?.classList.remove('priority');
    waveCard?.classList.remove('flash-hatch');
    edgePulse?.classList.remove('show', 'acid', 'charge', 'evo', 'slowmo');
    if (streakChip) {
      streakChip.classList.remove('show', 'flash');
      text(streakChip, '');
    }
    window.clearTimeout(streakFlashTimer);
    for (const el of acidArrows) el.hidden = true;
    for (const id of acidTimers.values()) window.clearTimeout(id);
    acidTimers.clear();
    acidFiredAt.clear();
    window.clearTimeout(bossFlashTimer);
    window.clearTimeout(hatchFlashTimer);
    window.clearTimeout(pulseTimer);
    // and no breathe banner, whatever the previous push left behind.
    stopSafeWindow();
  }

  // Survival state comes from the world snapshots. Local timers only retire
  // short visual cues and the optional text fallback for a legacy revive.
  const DOWN_TITLE = '守塔人倒下';
  const REGEN_TEXT = '回血中';
  const CRITICAL_TEXT = '生命危急';
  const REVIVED_TEXT = '已复活';
  const REVIVES_USED_TEXT = '复活已用';
  const RESULT_PHASES = new Set(['result', 'victory', 'defeat']);
  const SURVIVAL_PHASES = new Set(['playing', 'upgrade']);
  const downScreen = $('down-screen');
  const downCount = $('down-count');
  const downHome = downScreen.nextElementSibling;
  const reviveHint = $('revive-hint');
  const objectiveHint = $('objective-hint');
  const objectiveHintText = $('objective-line');
  const survivalLive = $('survival-live');
  const hpState = $('hp-state');
  const reviveChip = $('revive-chip');
  const bossNameNodes = [$('boss-name'), $('boss-wrap-name')].filter(Boolean);
  let reviveMaxSeen = 0;
  let heroWasDown = false;
  let hadLifeSnapshot = false;
  let lowHpShown = false;
  let shownRevive = null;
  let reviveTimer = 0;
  let lastObjectiveHint = null;

  function formatReviveCountdown(secondsLeft) {
    const seconds = asNumber(secondsLeft);
    return Number.isFinite(seconds) && seconds > 0 ? String(Math.ceil(seconds)) : null;
  }
  function formatRevivesLeft(left, maxSeen) {
    const n = asNumber(left);
    if (!Number.isInteger(n) || n < 0) return null;
    if (n === 0) return REVIVES_USED_TEXT;
    const m = asNumber(maxSeen);
    return `复活 ${n}/${Number.isInteger(m) && m >= n ? m : n}`;
  }
  function bossDisplayName(name) {
    return typeof name === 'string' && name.trim() ? name.trim() : BOSS_NAME;
  }
  function isResultPhase(value) {
    return RESULT_PHASES.has(value);
  }
  function isSurvivalBattle(state) {
    return SURVIVAL_PHASES.has(phase) && (state.phase == null || SURVIVAL_PHASES.has(state.phase));
  }
  function positionDownPanel() {
    if (downScreen.hidden || !downHome) return;
    if (phase === 'upgrade') {
      if (downScreen.parentElement !== upgradeScreen) upgradeScreen.prepend(downScreen);
    } else if (downScreen.parentElement !== root) {
      root.insertBefore(downScreen, downHome);
    }
  }
  function setDownPanel(down, secondsLeft) {
    downScreen.hidden = !down;
    const count = down ? formatReviveCountdown(secondsLeft) : null;
    downCount.hidden = count == null;
    text(downCount, count ?? '');
    positionDownPanel();
  }
  function clearReviveHint() {
    clearWinTimeout(reviveTimer);
    reviveTimer = 0;
    shownRevive = null;
    reviveHint.hidden = true;
    text(reviveHint, '');
  }
  function updateReviveHint(revived, grace) {
    if (revived) {
      clearReviveHint();
      if (Number.isFinite(grace)) {
        if (grace > 0) shownRevive = 'grace';
      } else {
        shownRevive = 'brief';
        reviveTimer = setWinTimeout(() => {
          clearReviveHint();
          if (lastObjectiveHint) renderObjectiveHint(lastObjectiveHint);
        }, 800);
      }
    }
    if (shownRevive === 'grace' && !(grace > 0)) clearReviveHint();
    if (shownRevive) {
      reviveHint.hidden = false;
      text(reviveHint, shownRevive === 'grace' ? `${REVIVED_TEXT} · 虫群退散 ${Math.ceil(grace)} 秒` : REVIVED_TEXT);
    }
  }
  function survivalObjective(state) {
    const name = objectiveName(state.objective?.name);
    if (!name || state.objective.kind !== 'boss') return null;
    const acid = state.acidExposure;
    if (Number.isFinite(acid?.seconds) && acid.seconds > 0 && Number.isFinite(acid.damage)) {
      return { kind: 'boss', name, label: `快离开毒池 · ${acid.damage.toFixed(1)}伤/次 · ${(Math.ceil(acid.seconds * 10) / 10).toFixed(1)}秒` };
    }
    const distance = formatObjectiveDistance(state.objective.distance);
    return { kind: 'boss', name, label: `击败 ${name}${distance ? ' · ' + distance : ''}` };
  }
  function renderObjectiveHint(objective) {
    objectiveHint.hidden = !objective || !reviveHint.hidden;
    text(objectiveHintText, objective?.label ?? '');
  }
  function updateSurvivalState(state, life, battle, events) {
    const down = battle && state.heroDown === true;
    const left = asNumber(state.revivesLeft);
    if (battle && Number.isInteger(left) && left >= 0) reviveMaxSeen = Math.max(reviveMaxSeen, left);
    const revived = battle && state.heroDown === false && life.current > 0
      && (events.revive || (hadLifeSnapshot && heroWasDown && Number.isInteger(left) && left >= 0 && left < reviveMaxSeen));
    if (battle && life.current != null) hadLifeSnapshot = true;
    const enteredDown = down && !heroWasDown;
    heroWasDown = down;
    setDownPanel(down, state.reviveIn ?? events.down?.reviveIn);
    if (!battle || down || events.scatterEnd) clearReviveHint();
    else updateReviveHint(revived, asNumber(state.reviveGraceIn));

    const critical = battle && !down && life.ratio != null && (life.ratio < (lowHpShown ? .35 : .30));
    const regen = battle && !down && state.regen === true && !(life.ratio <= 0 || life.ratio >= 1);
    statusCard.classList.toggle('hero-down', down);
    statusCard.classList.toggle('low-hp', critical);
    statusCard.classList.toggle('regen', regen);
    if (enteredDown) text(survivalLive, DOWN_TITLE);
    else if (revived) text(survivalLive, REVIVED_TEXT);
    else if (critical && !lowHpShown) text(survivalLive, CRITICAL_TEXT);
    else if (!critical && !down && !shownRevive) text(survivalLive, '');
    lowHpShown = critical;

    const status = down ? '倒下' : critical ? CRITICAL_TEXT : regen ? REGEN_TEXT : '';
    if (hpState) {
      hpState.hidden = !status;
      if (critical && regen) {
        const combined = `<span class="hero-state-part">${CRITICAL_TEXT}</span> <span class="hero-state-part">· ${REGEN_TEXT}</span>`;
        if (hpState.innerHTML !== combined) hpState.innerHTML = combined;
      } else text(hpState, status);
    }
    const chip = battle && !down && !critical ? formatRevivesLeft(left, reviveMaxSeen) : null;
    if (reviveChip) {
      reviveChip.hidden = chip == null;
      text(reviveChip, chip ?? '');
    }

    const guiding = battle && phase === 'playing' && !down && state.phase !== 'upgrade';
    const objective = guiding ? survivalObjective(state) : null;
    lastObjectiveHint = objective;
    renderObjectiveHint(objective);
    return objective;
  }
  function resetDownFx() {
    heroWasDown = hadLifeSnapshot = lowHpShown = false;
    reviveMaxSeen = 0;
    statusCard.classList.remove('hero-down', 'regen', 'low-hp');
    setDownPanel(false);
    clearReviveHint();
    lastObjectiveHint = null;
    renderObjectiveHint(null);
    text(survivalLive, '');
    if (hpState) hpState.hidden = true;
    if (reviveChip) reviveChip.hidden = true;
    resetHeroHit();
  }

  const HIT_DIRECTIONS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
  const heroHitArea = $('hero-hit-area');
  const heroHit = $('hero-hit-dir');
  const heroHitSlot = $('hero-hit-slot');
  const seenLifeEvents = new Set();
  let hitAngle = null;
  let hitKeeper = null;
  let previousHeroHp = NaN;
  let pendingDamageFlash = false;
  let hitTimer = 0;
  let outlineTimer = 0;

  function lifeEvents(events, hudEvents) {
    const result = { hit: null, down: null, revive: null, scatterEnd: null };
    for (const stream of [events, hudEvents]) {
      if (!Array.isArray(stream)) continue;
      for (const event of stream) {
        if (event?.type === 'hero-hit') {
          if (typeof event.id !== 'string' && !Number.isFinite(event.id)) continue;
          const key = 'hit:' + event.id;
          if (seenLifeEvents.has(key)) continue;
          seenLifeEvents.add(key);
          result.hit = event;
        } else if (event?.type === 'hero-down' || event?.type === 'hero-revive' || event?.type === 'hero-scatter-end') {
          if (Number.isFinite(event.at)) {
            const key = `${event.type}:${event.at}`;
            if (seenLifeEvents.has(key)) continue;
            seenLifeEvents.add(key);
          }
          if (event.type === 'hero-down') result.down = event;
          if (event.type === 'hero-revive') result.revive = event;
          if (event.type === 'hero-scatter-end') result.scatterEnd = event;
        }
      }
    }
    return result;
  }
  function heroHitAngle(event, yaw) {
    if (event?.directional !== true) return null;
    const dir = event.dir;
    if (Number.isFinite(dir?.x) && Number.isFinite(dir?.y) && (dir.x || dir.y)) return Math.atan2(dir.y, dir.x);
    const x = Number(event.dirX), z = Number(event.dirZ);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !(x || z) || !Number.isFinite(Number(yaw))) return null;
    return acidAngleFrom(event, Number(yaw));
  }
  function heroHitSector(event, yaw) {
    const angle = heroHitAngle(event, yaw);
    return angle == null ? null : angleBucket(angle);
  }
  function hideHitDirection() {
    clearWinTimeout(hitTimer);
    hitTimer = 0;
    heroHit.hidden = true;
    heroHit.classList.remove('onscreen', 'inslot');
    hitAngle = hitKeeper = null;
  }
  function clearHeroHit() {
    pendingDamageFlash = false;
    clearWinTimeout(outlineTimer);
    outlineTimer = 0;
    hpBar.classList.remove('hit-outline');
    hideHitDirection();
  }
  function resetHeroHit() {
    clearHeroHit();
    seenLifeEvents.clear();
    previousHeroHp = NaN;
  }
  function positionHeroHit() {
    if (hitAngle == null) return;
    const viewport = root.getBoundingClientRect();
    const safe = heroHitArea.getBoundingClientRect();
    const anchor = hitKeeper;
    const length = viewport.width < viewport.height ? 32 : 38;
    const half = heroHit.offsetWidth / 2;
    let x = viewport.left + viewport.width * anchor?.x + length * Math.cos(hitAngle);
    let y = viewport.top + viewport.height * anchor?.y + length * Math.sin(hitAngle);
    const protectedNodes = [heroHud, pauseCard, bossHud, joystick, overdriveButton,
      $('placement-bar'), introCard, guide, banner, safeBanner];
    const blocked = protectedNodes.filter(node => {
      const box = node?.getBoundingClientRect();
      return box?.width > 0 && box.height > 0 && x + half + 8 > box.left && x - half - 8 < box.right
        && y + half + 8 > box.top && y - half - 8 < box.bottom;
    });
    const fits = anchor?.x >= 0 && anchor.x <= 1 && anchor.y >= 0 && anchor.y <= 1
      && x - half >= safe.left && x + half <= safe.right && y - half >= safe.top && y + half <= safe.bottom
      && blocked.length === 0;
    if (!fits) {
      const slot = heroHitSlot.getBoundingClientRect();
      x = slot.left + slot.width / 2;
      y = slot.top + slot.height / 2;
    }
    heroHit.classList.toggle('onscreen', fits);
    heroHit.classList.toggle('inslot', !fits);
    heroHit.style.left = x - safe.left + 'px';
    heroHit.style.top = y - safe.top + 'px';
  }
  window.addEventListener('resize', () => {
    positionBossHud();
    positionHeroHit();
  });
  function updateHeroHit(state, life, battle, hit) {
    const legacyHit = pendingDamageFlash && life.value < previousHeroHp;
    pendingDamageFlash = false;
    previousHeroHp = life.value;
    if (!battle || phase !== 'playing' || state.phase === 'upgrade' || input.paused
      || state.heroDown === true || document.hidden) {
      clearHeroHit();
      return;
    }
    hitKeeper = state.keeper;
    if (!legacyHit) {
      if (!hit) return;
      // Read-only direction update; the world owns the single damageFlash cue.
      if (heroHitSector(hit, state.cameraYaw) == null) { hideHitDirection(); return; }
      const angle = heroHitAngle(hit, state.cameraYaw);
      hideHitDirection();
      hitAngle = angle;
      hitKeeper = state.keeper;
      heroHit.dataset.dir = HIT_DIRECTIONS[angleBucket(angle)];
      heroHit.style.setProperty('--hit-angle', angle + 'rad');
      heroHit.hidden = false;
      void heroHit.offsetWidth;
      hitTimer = setWinTimeout(hideHitDirection, 480);
      return;
    }
    clearWinTimeout(outlineTimer);
    hpBar.classList.add('hit-outline');
    outlineTimer = setWinTimeout(() => hpBar.classList.remove('hit-outline'), 160);
    hideHitDirection();
    if (!hit) return;
    const angle = heroHitAngle(hit, state.cameraYaw);
    if (angle == null) return;
    hitAngle = angle;
    hitKeeper = state.keeper;
    heroHit.dataset.dir = HIT_DIRECTIONS[angleBucket(angle)];
    heroHit.style.setProperty('--hit-angle', angle + 'rad');
    heroHit.hidden = false;
    void heroHit.offsetWidth;
    hitTimer = setWinTimeout(hideHitDirection, 480);
  }

  // ===== R18 目标提示 + 安全窗口 + 优先级提示（HUD/Web 层） =====
  // Contract with the world layer (all fields optional; older builds that
  // push none of them keep the legacy look):
  //   pushHud objective: {kind:'boss', name, distance?} under the hero card.
  //     null hides the row. No persistent centre arrow: the battlefield stays clear.
  //   pushHud safeWindow: seconds left of the breathe window — a small cold
  //     cyan banner「整备 2.0s」counts down (100ms ticker keeps it smooth
  //     between pushes) and fades at 0; it hangs below the wave card / boss
  //     bar (hud.js measures offset geometry) so it never covers the mother
  //     bar, the cards or the warnings, and while it is up every threat arrow
  //     renders at half opacity (root.safe-window).
  //   pushHud priority: {spitter, hatcher} — priority-target counts; see
  //     updatePriorityChips for the merged single-row contract.
  const SAFE_WINDOW_LABEL = '整备';
  const OBJECTIVE_MAX_METERS = 30;
  const OBJECTIVE_KINDS = { boss: '击败' };
  const safeBanner = $('safe-window');
  const safeBannerText = $('safe-window-text');
  const safeBannerBar = $('safe-window-bar');
  let safeEndsAt = 0;
  let safeTotal = 0;
  let safeTicker = 0;
  // World units read as meters: round to whole metres, collapse anything
  // beyond 30 to「>30m」, and drop sub-metre distances as noise (the target
  // is effectively reached).
  function formatObjectiveDistance(distance) {
    const n = asNumber(distance);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n > OBJECTIVE_MAX_METERS) return '>' + OBJECTIVE_MAX_METERS + 'm';
    const meters = Math.round(n);
    return meters >= 1 ? meters + 'm' : null;
  }
  function objectiveName(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }
  function formatObjectiveLine(objective) {
    return survivalObjective({ objective })?.label ?? null;
  }
  function survivalTargetCue(state, objective) {
    const cue = state.targetCue;
    if (!cue || !objective || state.heroDown === true) return null;
    const { name, kind } = objective;
    return (cue.kind ? cue.kind === kind : cue.label === name) ? { ...cue, label: name } : null;
  }
  function formatSafeWindow(secondsLeft) {
    const s = asNumber(secondsLeft);
    if (!Number.isFinite(s) || s <= 0) return null;
    return SAFE_WINDOW_LABEL + ' ' + s.toFixed(1) + 's';
  }
  // The portrait stylesheet parks the mother bar a fixed band below the top;
  // the status card has grown taller since (objective/range rows), so when the
  // card would reach into that band the bar drops below it instead. Only ever
  // pushes down, and only while the panels truly overlap on x — landscape
  // keeps the authored top-centre spot untouched.
  function positionBossHud() {
    if (!bossHud || bossHud.hidden) return;
    const clearsX = panel => panel.offsetWidth <= 0
      || bossHud.offsetLeft + bossHud.offsetWidth + 8 <= panel.offsetLeft
      || panel.offsetLeft + panel.offsetWidth + 8 <= bossHud.offsetLeft;
    let floor = 0;
    for (const panel of [heroHud, waveCard]) {
      if (!panel || !(panel.offsetHeight > 0) || clearsX(panel)) continue;
      floor = Math.max(floor, panel.offsetTop + panel.offsetHeight);
    }
    // The portrait stylesheet takes max(authored top, --boss-floor). Setting
    // only this custom property keeps the bar parked below the cards instead
    // of clearing style.top and snapping back to the authored band every
    // other frame (the old offsetTop read-back oscillated once parked).
    bossHud.style.setProperty('--boss-floor', floor > 0 ? (floor + 8) + 'px' : '0px');
  }
  // Hang below the wave card (the streak-chip column); while the mother bar
  // is up, drop below whichever of the two reaches lower, so the banner never
  // covers the bar, the cards or — via the dodge lists — the warnings.
  function positionSafeBanner() {
    if (!safeBanner) return;
    let top = 0;
    if (bossHud && !bossHud.hidden && bossHud.offsetHeight > 0) {
      top = bossHud.offsetTop + bossHud.offsetHeight;
    }
    if (waveCard && waveCard.offsetHeight > 0) {
      top = Math.max(top, waveCard.offsetTop + waveCard.offsetHeight);
    }
    if (streakChip?.classList.contains('show') && streakChip.offsetHeight > 0) {
      top = Math.max(top, streakChip.offsetTop + streakChip.offsetHeight);
    }
    if (top > 0) safeBanner.style.top = (top + 6) + 'px';
  }
  function tickSafeWindow() {
    if (!safeTicker) return;
    const remaining = (safeEndsAt - performance.now()) / 1000;
    const label = formatSafeWindow(remaining);
    if (label == null) return stopSafeWindow();
    if (safeBannerText) text(safeBannerText, label);
    if (safeBannerBar && safeTotal > 0) {
      safeBannerBar.style.width = Math.max(0, Math.min(1, remaining / safeTotal)) * 100 + '%';
    }
  }
  function stopSafeWindow() {
    if (safeTicker) {
      window.clearInterval(safeTicker);
      safeTicker = 0;
    }
    safeBanner?.classList.remove('show'); // fades out over 0.3s via CSS
    root.classList.remove('safe-window');
    safeTotal = 0;
  }
  // Every push refreshes the countdown end (the world layer owns the clock);
  // pushes without the field stop the window immediately, matching how the
  // other optional fields degrade. The world pushes the remaining seconds
  // every ~80 ms, so the first push of a window also fixes the bar's total:
  // re-basing it to each later push pinned the fill near 100% until it ended.
  function updateSafeWindow(seconds) {
    const s = asNumber(seconds);
    if (!Number.isFinite(s) || s <= 0) return stopSafeWindow();
    if (!safeBanner) return;
    if (!safeTicker || safeTotal <= 0) safeTotal = s;
    safeEndsAt = performance.now() + s * 1000;
    positionSafeBanner();
    safeBanner.classList.add('show');
    root.classList.add('safe-window');
    if (!safeTicker && window.setInterval) safeTicker = window.setInterval(tickSafeWindow, 100);
    tickSafeWindow();
  }

  // ===== R13-B: 每波虫子介绍卡（HUD/Web 层） =====
  // Contract with the R13-A world layer (every field optional; older builds
  // that never push intro — or push junk — keep a clean HUD, 缺字段静默降级):
  //   pushHud intro: {
  //     wave: number,
  //     newKinds: [{id, name, speed:'慢'|'中'|'快', durability:'低'|'中'|'高',
  //                 attack, weakness, tip}],
  //     composition: string,
  //     boss?: {name, subtitle, phases:[…], weakness, acid, summon},
  //   } | null
  // One card per wave, three modes picked by priority: boss wave → the ritual
  // card (cold vignette + one-shot cue, 3.0s); new kinds → the cold bottom
  // card (2.6s); otherwise the one-line composition strip (1.5s). All auto
  // fade, all skippable (tap the card / any game key). The same intro — same
  // wave plus same content — never shows twice; an explicit `intro: null`
  // clears a live card while a push without the field keeps it (absence is
  // not a clear). The card is pure overlay: the wrapper never takes pointer
  // events so aiming/auto-fire/joystick keep working, the inner panel is the
  // only tap target, and the direction/acid warning arrows dodge it like any
  // other panel. Copy comes verbatim from the world layer (L1/L2 文案 DSH
  // 下发); the HUD only lays it out and adds the「本波构成：」prefix.
  const INTRO_KINDS_MS = 2600; // spec: 2–3s then auto fade
  const INTRO_LINE_MS = 1500;  // spec: ≤1.5s short strip
  const INTRO_BOSS_MS = 3000;  // ritual card: 2–3s band plus the settle
  const INTRO_SKIP_HINT = '点击跳过';
  const INTRO_LINE_PREFIX = '本波构成：';
  const introCard = $('intro-card');
  let introHideTimer = 0;
  let introShownKey = null;
  // World-layer copy is trusted but escaped anyway so a stray `<` in a bug
  // name can never break the card markup.
  function escapeIntroText(value) {
    return String(value).replace(/[&<>"']/g, ch => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[ch]
    ));
  }
  function introText(value) {
    return typeof value === 'string' && value.trim() ? escapeIntroText(value.trim()) : null;
  }
  // Dedupe key: wave + every rendered field, so a repeated identical push
  // never re-shows while a real content change legitimately does.
  function introKey(intro) {
    const kinds = (Array.isArray(intro?.newKinds) ? intro.newKinds : []).filter(containerData);
    const boss = containerData(intro?.boss);
    const tide = containerData(intro?.tide);
    const pack = value => value == null ? '' : String(value);
    return [
      asNumber(intro?.wave),
      ...kinds.map(kind => [kind.id, kind.name, kind.speed, kind.durability, kind.attack, kind.weakness, kind.tip].map(pack).join('~')),
      boss ? [boss.name, boss.subtitle, ...(Array.isArray(boss.phases) ? boss.phases : []), boss.weakness, boss.acid, boss.summon].map(pack).join('~') : '',
      typeof intro?.composition === 'string' ? intro.composition : '',
      tide ? [tide.state, tide.label].map(pack).join('~') : '',
    ].join('|');
  }
  // R17 L3: optional intro.tide = {state:'low'|'high', label}; the HUD
  // assembles the tide row copy (no world copy for it). W8（label=大退潮）
  // switches to the emphasized「大退潮 · 全场尽露」. Missing field → no row,
  // so L1/L2 render byte-for-byte as before.
  function introTideText(tide) {
    const data = containerData(tide);
    if (!data) return null;
    const label = typeof data.label === 'string' && data.label.trim() ? data.label.trim() : null;
    if (!label) return null;
    if (label === '大退潮') return { text: '大退潮 · 全场尽露', spring: true };
    const state = data.state === 'high' ? 'high' : data.state === 'low' ? 'low' : label === '涨潮' ? 'high' : 'low';
    return { text: `本波潮位：${label} · 来路：${state === 'low' ? '两翼潮坪' : '北堤'}`, spring: false };
  }
  function introTideHtml(intro) {
    const tide = introTideText(intro?.tide);
    if (!tide) return '';
    return `<i class="intro-tide${tide.spring ? ' spring' : ''}">${escapeIntroText(tide.text)}</i>`;
  }
  // One new-kind block: name + qualitative speed/durability tags, then the
  // attack / weakness / tip lines. Fields missing from the push just drop out.
  function introKindBlock(kind) {
    const data = containerData(kind);
    const name = introText(data?.name);
    if (!data || !name) return '';
    const speed = introText(data.speed);
    const durability = introText(data.durability);
    const tags = [
      speed ? `<i class="intro-tag">速度 ${speed}</i>` : '',
      durability ? `<i class="intro-tag">韧性 ${durability}</i>` : '',
    ].join('');
    const lines = [
      introText(data.attack) ? `<p>${introText(data.attack)}</p>` : '',
      introText(data.weakness) ? `<p class="intro-weak">弱点 · ${introText(data.weakness)}</p>` : '',
      introText(data.tip) ? `<p class="intro-tip">应对 · ${introText(data.tip)}</p>` : '',
    ].join('');
    return `<section class="intro-kind"><header><b>${name}</b><span class="intro-tags">${tags}</span></header>${lines}</section>`;
  }
  // The boss ritual points: one row per phase, then 弱点/酸液/召唤. Rows with
  // unusable copy drop out; an all-empty list renders no boss card at all.
  function introBossList(boss) {
    const points = [];
    for (const phase of (Array.isArray(boss?.phases) ? boss.phases : [])) {
      const line = introText(phase);
      if (line) points.push(`<li class="intro-phase">${line}</li>`);
    }
    for (const [label, value] of [['弱点', boss?.weakness], ['酸液', boss?.acid], ['召唤', boss?.summon]]) {
      const line = introText(value);
      if (line) points.push(`<li><b>${label}</b><span>${line}</span></li>`);
    }
    return points.join('');
  }
  function setIntroBossLive(on) {
    root.classList.toggle('intro-boss-live', on === true);
  }
  function hideIntroCard() {
    if (introHideTimer) {
      window.clearTimeout(introHideTimer);
      introHideTimer = 0;
    }
    if (introCard) {
      introCard.classList.remove('show', 'kinds', 'line', 'boss');
      introCard.hidden = true;
    }
    setIntroBossLive(false);
  }
  function skipIntroCard() {
    if (introCard && !introCard.hidden) hideIntroCard();
  }
  // Tap-to-skip: the wrapper stays pointer-events:none, the inner panel is the
  // only target and bubbles here, so a tap never reaches the canvas aim layer.
  introCard?.addEventListener('click', () => skipIntroCard());
  function renderIntroCard(html, mode, ms, playCue) {
    if (!introCard) return;
    if (introHideTimer) window.clearTimeout(introHideTimer);
    introCard.classList.remove('kinds', 'line', 'boss');
    introCard.classList.add(mode);
    introCard.innerHTML = html;
    introCard.hidden = false;
    introCard.classList.add('show');
    setIntroBossLive(mode === 'boss');
    if (playCue) window.BugTideSfx?.play('boss-intro');
    introHideTimer = window.setTimeout(hideIntroCard, ms);
  }
  function updateIntroCard(intro) {
    if (!introCard) return;
    if (intro === null) {
      // The world layer clears the intro only at run boundaries (restart/end),
      // so this also resets the dedupe memory: the next run legitimately sees
      // wave intros again. Absent-field pushes never come through here.
      introShownKey = null;
      if (!introCard.hidden) hideIntroCard();
      return;
    }
    const data = containerData(intro);
    if (!data) return;
    if (phase !== 'playing') return; // battle overlay only; a later push retries
    const key = introKey(data);
    if (key === introShownKey) return; // same wave + same content: never re-show
    const boss = containerData(data.boss);
    const kinds = (Array.isArray(data.newKinds) ? data.newKinds : []).filter(containerData);
    const line = typeof data.composition === 'string' ? data.composition.trim() : '';
    const tideHtml = introTideHtml(data);
    if (boss && introBossList(boss)) {
      const name = introText(boss.name) ?? BOSS_NAME;
      const subtitle = introText(boss.subtitle);
      renderIntroCard(
        `<section class="intro-boss-card">` +
        (subtitle ? `<span class="intro-boss-sub">${subtitle}</span>` : '') +
        `<b class="intro-boss-name">${name}</b>` +
        `<ul class="intro-boss-points">${introBossList(boss)}</ul>` +
        tideHtml +
        `<small class="intro-skip-hint">${INTRO_SKIP_HINT}</small></section>`,
        'boss', INTRO_BOSS_MS, true);
    } else if (kinds.map(introKindBlock).filter(Boolean).join('')) {
      renderIntroCard(
        `<div class="intro-panel">${kinds.map(introKindBlock).filter(Boolean).join('')}` +
        tideHtml +
        `<small class="intro-skip-hint">${INTRO_SKIP_HINT}</small></div>`,
        'kinds', INTRO_KINDS_MS, false);
    } else if (line) {
      renderIntroCard(
        `<div class="intro-panel intro-strip"><span>${INTRO_LINE_PREFIX}${escapeIntroText(line)}</span>${tideHtml}</div>`,
        'line', INTRO_LINE_MS, false);
    } else {
      // Junk intro (no usable content): mark it seen so it never loops.
    }
    introShownKey = key;
  }

  // ===== FEEL-4B: 免费重掷按钮 + 暂停页 build 摘要（HUD/Web 层） =====
  // Contract with the FEEL-4A world layer (all fields optional; older builds
  // that push none of them keep the legacy panel and a clean pause page):
  //   pushHud upgrades.rerollLeft: free rerolls left this run (0/1). >0 shows
  //     「重掷 ×N」 on the upgrade panel; clicking sets input.rerollRequest =
  //     true (the world layer consumes and clears it, like upgradeChoice),
  //     shows a local ≤0.3s loading state, and new options arrive via the
  //     normal showUpgrade/choices push. 0 hides the button; a missing field
  //     keeps the last known value. showUpgrade may also carry meta.rerollLeft.
  //   pushHud upgrades.build: [{id,name,level,maxLevel}] — the pause page lists
  //     「名称 Lv x/y」; empty or missing hides the block.
  const REROLL_WAIT_MS = 300; // spec: the local loading state lasts at most 0.3s
  const rerollButton = $('reroll-button');
  const pauseBuildWrap = $('pause-build');
  const pauseBuildList = $('pause-build-list');
  let rerollLeft = null;
  let rerollLoading = false;
  let rerollTimer = 0;
  let upgradeBuild = [];
  let pauseBuildText = '';
  let renderedChoicesKey = null;
  function upgradeChoicesKey(list) {
    return JSON.stringify((list ?? []).map(choice => [String(choice?.id ?? choice?.title ?? ''), isRareCard(choice),
      choice?.title ?? choice?.name ?? '', choice?.description ?? choice?.desc ?? '',
      choice?.statFrom ?? '', choice?.statTo ?? '', choice?.stat ?? choice?.value ?? '',
      choice?.level ?? '', choice?.maxLevel ?? '']));
  }
  // A reroll (or any later push) may swap the options while the panel is
  // already open — re-render the cards in place instead of waiting for a fresh
  // showUpgrade. A settled selection (upgradeChoice >= 0) is left untouched.
  function syncUpgradeChoices() {
    if (phase !== 'upgrade' || input.upgradeChoice >= 0) return;
    const key = upgradeChoicesKey(upgradeChoices);
    if (key === renderedChoicesKey) return;
    renderedChoicesKey = key;
    renderUpgradeCards(upgradeChoices ?? []);
    clearRerollLoading();
  }
  function renderRerollButton() {
    if (!rerollButton) return;
    const available = Number.isInteger(rerollLeft) && rerollLeft > 0;
    rerollButton.hidden = !available;
    rerollButton.disabled = !available || rerollLoading;
    rerollButton.classList.toggle('loading', rerollLoading);
    text(rerollButton, rerollLoading ? '重掷中…' : `重掷 ×${rerollLeft ?? 0}`);
  }
  function clearRerollLoading() {
    window.clearTimeout(rerollTimer);
    rerollTimer = 0;
    if (rerollLoading) {
      rerollLoading = false;
      renderRerollButton();
    }
  }
  function endRerollWait() {
    rerollTimer = 0;
    clearRerollLoading(); // no push inside the window: retry stays possible, never stuck
  }
  rerollButton?.addEventListener('click', () => {
    if (rerollLoading || !(Number.isInteger(rerollLeft) && rerollLeft > 0)) return;
    input.rerollRequest = true;
    rerollLoading = true;
    renderRerollButton();
    window.clearTimeout(rerollTimer);
    rerollTimer = window.setTimeout(endRerollWait, REROLL_WAIT_MS);
  });
  // 「名称 Lv x/y」— maxLevel missing or malformed degrades to 「名称 Lv x」;
  // junk entries drop out, an all-junk list hides the block.
  function parseBuildList(build) {
    if (!Array.isArray(build)) return [];
    const rows = [];
    for (const raw of build) {
      const entry = containerData(raw);
      if (!entry) continue;
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : null;
      const level = asNumber(entry.level);
      if (!name || !Number.isInteger(level) || level < 0) continue;
      const maxLevel = asNumber(entry.maxLevel);
      rows.push({ name, level, maxLevel: Number.isInteger(maxLevel) && maxLevel >= 1 ? maxLevel : null });
    }
    return rows;
  }
  function formatBuildRow(entry) {
    if (!containerData(entry)) return null;
    const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : null;
    const level = asNumber(entry.level);
    if (!name || !Number.isInteger(level) || level < 0) return null;
    const maxLevel = asNumber(entry.maxLevel);
    return Number.isInteger(maxLevel) && maxLevel >= 1
      ? `${name} Lv ${level}/${maxLevel}`
      : `${name} Lv ${level}`;
  }
  // Only the pause view shows the block (the dialog also serves 设置/选关卡);
  // the joined text is cached so the still-running paused pushes don't churn
  // the DOM every frame.
  function renderPauseBuild(visible) {
    if (!pauseBuildWrap || !pauseBuildList) return;
    const rows = visible ? upgradeBuild : [];
    pauseBuildWrap.hidden = rows.length === 0;
    const body = rows.map(row => formatBuildRow(row) ?? '').join('\n');
    if (body !== pauseBuildText) {
      pauseBuildText = body;
      pauseBuildList.innerHTML = rows
        .map(row => `<li><span>${row.name}</span><b>${row.maxLevel != null ? `Lv ${row.level}/${row.maxLevel}` : `Lv ${row.level}`}</b></li>`)
        .join('');
    }
  }

  // R19: fresh installs start at L1. The world advances unlocks and records.
  const LEVEL_SAVE_KEY = 'bugtide.levels.v1';
  const LEVEL_PROGRESS_KEY = 'bugtide.progress.v1';
  const LAST_LEVEL_KEY = 'bugtide.lastLevel';
  const LEVEL_IDS = ['level1', 'level2', 'level3'];
  const LEVEL_DEFAULT_UNLOCKED = ['level1'];
  const LEVEL_FALLBACK_NAMES = { 1: '潮来之前', 2: '雾林高地', 3: '沉船湾' };
  const LEVEL_META = {
    level1: { level: 1, node: 'level-one', name: '潮来之前', copy: '迎战海岸虫潮' },
    level2: { level: 2, node: 'level-two', name: '雾林高地', copy: '北道虫潮 · 在高地周旋' },
    level3: { level: 3, node: 'level-three', name: '沉船湾', copy: '潮汐轮转 · 退潮两翼 / 涨潮单堤' },
  };
  function normalizeLevelSave(data) {
    if (!containerData(data) || !Array.isArray(data.unlocked)) {
      return { unlocked: LEVEL_DEFAULT_UNLOCKED.slice() };
    }
    return { unlocked: LEVEL_IDS.filter(id => data.unlocked.includes(id)) };
  }
  function readLevelSave(storage) {
    try {
      const raw = storage?.getItem(LEVEL_SAVE_KEY) ?? null;
      return raw === null ? null : normalizeLevelSave(JSON.parse(raw));
    } catch {
      return normalizeLevelSave(null);
    }
  }
  function readLevelProgress(storage) {
    try {
      const save = JSON.parse(storage?.getItem(LEVEL_PROGRESS_KEY) ?? 'null');
      return save?.version === 1 ? containerData(save.levels) : null;
    } catch {
      return null;
    }
  }
  // The persisted "last entered level" record (1|2|3); junk reads as 1.
  function readLastLevel(storage) {
    let raw = null;
    try { raw = storage?.getItem(LAST_LEVEL_KEY) ?? null; } catch { raw = null; }
    const n = Number(raw);
    return n === 2 || n === 3 ? n : 1;
  }
  function saveLastLevel(level) {
    try { window.localStorage?.setItem(LAST_LEVEL_KEY, String(level === 2 ? 2 : level === 3 ? 3 : 1)); } catch { /* session-only */ }
  }
  const sessionUnlocks = new Set();
  const sessionBest = new Map();
  function bestTimeOrInfinity(record) {
    const time = record?.bestTimeSec;
    return Number.isFinite(time) && time >= 0 ? time : Infinity;
  }
  function mergeLevelBest(saved, session) {
    return {
      bestGrade: RANK_GRADES.find(grade => grade === saved?.bestGrade || grade === session?.bestGrade),
      bestTimeSec: Math.min(bestTimeOrInfinity(saved), bestTimeOrInfinity(session)),
    };
  }
  function renderLevelList() {
    const storage = hudStorage();
    const stored = readLevelSave(storage);
    const levelSave = stored ?? normalizeLevelSave(null);
    if (stored === null) {
      try { storage?.setItem(LEVEL_SAVE_KEY, JSON.stringify(levelSave)); } catch { /* session-only */ }
    }
    for (const id of levelSave.unlocked) sessionUnlocks.delete(id);
    levelSave.unlocked.push(...sessionUnlocks);
    const progress = readLevelProgress(storage);
    const lastLevel = readLastLevel(storage);
    for (const id of LEVEL_IDS) {
      const meta = LEVEL_META[id];
      const node = $(meta.node);
      if (!node) continue;
      const unlocked = levelSave.unlocked.includes(id);
      node.disabled = !unlocked;
      node.classList.toggle('locked', !unlocked);
      node.setAttribute('aria-label', unlocked ? `${meta.name}，开始守夜` : `${meta.name}，通关上一夜后解锁`);

      const record = mergeLevelBest(containerData(progress?.[id]), sessionBest.get(id));
      const hasBest = record.bestGrade !== undefined && Number.isFinite(record.bestTimeSec);
      const progressLine = $(`${meta.node}-progress`);
      if (progressLine) {
        progressLine.hidden = !hasBest;
        if (hasBest) {
          text(progressLine.firstElementChild, record.bestGrade);
          progressLine.lastChild.nodeValue = ` · ${formatRunTime(record.bestTimeSec)}`;
        }
      }
      const lockedHint = $(`${meta.node}-locked-hint`);
      if (lockedHint) lockedHint.hidden = unlocked || hasBest;

      // lastLevel covers an entry whose first briefing hasn't finished yet.
      const newTag = $(`${meta.node}-new`);
      if (newTag) newTag.hidden = !unlocked || lastLevel === meta.level
        || readStoryKeySeen(storage, storyPackFor(meta.level).key);
    }
    return levelSave;
  }
  renderLevelList();

  // ===== L2-B: 关卡名 HUD（暂停页/结算页） =====
  // pushHud.level = {index?, name?} 优先；缺 name 或整字段缺失时按
  // input.level 回退默认名（1「潮来之前」/ 2「雾林高地」）。目标行/安全窗口/
  // priority 等继续用各自的真实 pushHud 字段，不硬编码任何关卡的地名。
  let pushedLevel = null;
  const pauseLevel = $('pause-level');
  const resultLevel = $('result-level');
  function currentLevelIndex() {
    const n = asNumber(input.level);
    return n === 2 || n === 3 ? n : 1;
  }
  function formatLevelLabel(level) {
    const data = containerData(level);
    const pushed = data ? asNumber(data.index) : NaN;
    const idx = pushed === 1 || pushed === 2 || pushed === 3 ? pushed : currentLevelIndex();
    const name = data && typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : LEVEL_FALLBACK_NAMES[idx] ?? LEVEL_FALLBACK_NAMES[1];
    return `第 ${idx} 关 · ${name}`;
  }
  function renderLevelLabels() {
    const label = formatLevelLabel(pushedLevel);
    if (pauseLevel) {
      pauseLevel.hidden = !input.paused;
      text(pauseLevel, label);
    }
    if (resultLevel) text(resultLevel, label);
  }

  function startLevel(level) {
    const target = level === 2 ? 2 : level === 3 ? 3 : 1;
    if (menu.open) dismiss();
    ensureAudio();
    canvas.focus({preventScroll:true});
    // 记录本局关卡：世界层 startRun 读 input.level；bugtide.lastLevel 只是
    // 持久化记录（主按钮仍固定进 L1，避免上次玩过 L2/L3 后误入）。
    input.level = target;
    saveLastLevel(target);
    // First entry to the chosen level opens its own briefing instead of
    // starting the run; the world stays in phase 'intro' until it closes
    // (see showStoryBriefing). L1/L2/L3 的 seen key 互不影响。
    if (phase === 'intro'
      && storyModeFor(readStoryKeySeen(hudStorage(), storyPackFor(target).key)) === 'full') {
      showStoryBriefing();
      return;
    }
    input.started = true;
    hideStart();
    showStoryReminder();
  }
  $('start-button').addEventListener('click', () => startLevel(1));
  $('level-one').addEventListener('click', () => startLevel(1));
  $('level-two').addEventListener('click', () => startLevel(2));
  const levelThreeButton = $('level-three');
  if (levelThreeButton) levelThreeButton.addEventListener('click', () => startLevel(3));
  function reset(home) {
    if (menu.open) dismiss();
    clearInput();
    guide.hidden=true;
    banner.classList.remove('show');
    resetDownFx();
    resetTideFx(); // R17: a fresh run re-learns the tide from the first L3 push
    resetWickFlowerFx();
    stopUpgradeCountdown();
    resetThreatFx();
    hideIntroCard(); // R13-B: a fresh run starts with no intro card
    introShownKey = null; // …and may legitimately see wave intros again
    upgradeMeta = null; // a fresh run re-learns the upgrade index from new pushes
    upgradeChoices = null;
    clearRerollLoading(); // FEEL-4B: a fresh run starts with no reroll state at all
    rerollLeft = null;
    input.rerollRequest = false; // never leak a stale request into the next run
    renderRerollButton();
    upgradeBuild = [];
    renderedChoicesKey = null;
    renderPauseBuild(false);
    updateOverdriveHud(null); // back to the legacy「超载」look until the next push
    updateStreak(null);
    setMusicDuck(false); // a fresh run never inherits the menu duck
    setMusicLayer('calm'); // FEEL-5B: every run starts on the calm layer
    storyScreen?.classList.add('hidden'); // never leak a briefing into the next run
    storyOpen = false;
    storyPage = 0;
    hideStoryReminder();
    input.home=home;
    input.restart=!home;
    input.started=false;
    canvas.focus({preventScroll:true});
  }
  $('restart-button').addEventListener('click',()=>reset(false));
  $('retry').addEventListener('click',()=>reset(false));
  $('quit').addEventListener('click',()=>reset(true));
  $('home').addEventListener('click',()=>reset(true));
  function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.32;
    let dx = event.clientX - centerX;
    let dy = event.clientY - centerY;
    const length = Math.hypot(dx, dy);
    if (length > maxRadius) {
      dx = (dx / length) * maxRadius;
      dy = (dy / length) * maxRadius;
    }
    input.moveX = dx / maxRadius;
    input.moveY = dy / maxRadius;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  joystick.addEventListener('pointerdown', (event) => {
    if (joystickPointer!==null || input.paused) return;
    event.preventDefault();
    ensureAudio();
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
  });
  joystick.addEventListener('pointermove', (event) => {
    if (joystickPointer === event.pointerId) {
      event.preventDefault();
      updateJoystick(event);
    }
  });
  const releaseJoystick = (event) => {
    if (joystickPointer !== event.pointerId) return;
    joystickPointer = null;
    input.moveX = 0;
    input.moveY = 0;
    knob.style.transform = 'translate(0, 0)';
  };
  joystick.addEventListener('pointerup', releaseJoystick);
  joystick.addEventListener('pointercancel', releaseJoystick);

  joystick.addEventListener('lostpointercapture',releaseJoystick);
  function activateOverdrive() {
    if (input.paused || phase !== 'playing') return;
    ensureAudio();
    input.overdriveTap = true;
  }
  overdriveButton.addEventListener('pointerdown',event=>{
    if (event.button === 0) activateOverdrive();
  });
  overdriveButton.addEventListener('click',event=>{
    if (event.detail === 0) activateOverdrive();
  });
  // R16 §B–E: the world owns placement and each flower's projected geometry.
  // Both overlays live outside .combat so placement also works during combat.
  const wickFlowerHud = $('wick-flower-hud');
  const placementLayer = $('placement-layer');
  const placementTarget = $('placement-target');
  const placementRing = $('placement-ring');
  const placementRangeRing = $('placement-range-ring');
  const placementMarker = $('placement-marker');
  const placementHp = $('placement-hp');
  const placementBar = $('placement-bar');
  const placementStatus = $('placement-status');
  const placementConfirm = $('placement-confirm');
  const placementCancel = $('placement-cancel');
  const flowerLayer = $('flower-layer');
  const flowerTemplate = $('flower-overlay-template');
  const flowerStates = new Map();
  const FLOWER_KINDS = new Set(['plant', 'hit', 'select']);
  const FLOWER_PLANT_MS = 2000;
  const FLOWER_REVEAL_MS = 1500;
  const FLOWER_PLANT_FADE_MS = 600;
  const FLOWER_FADE_MS = 500;
  const FLOWER_FLASH_MS = 400;
  const FLOWER_HP_OFFSET_PX = 28;
  // null = no placement snapshot, false = invalid, true = valid.
  let placementValid = null;

  function syncWickFlowerVisibility() {
    if (!wickFlowerHud) return;
    wickFlowerHud.hidden = input.paused || menu.open || phase === 'intro' || phase === 'upgrade' || isResultPhase(phase);
    if (wickFlowerHud.hidden) {
      placementTarget?.classList.remove('shake');
      for (const state of flowerStates.values()) state.flash.classList.remove('show');
    }
  }
  function hasRing(ring) {
    return ring && Number.isFinite(ring.cx) && Number.isFinite(ring.cy)
      && Number.isFinite(ring.rx) && Number.isFinite(ring.ry) && ring.rx >= 0 && ring.ry >= 0;
  }
  function hasFlowerProjection(data) {
    return data && Number.isFinite(data.hp) && Number.isFinite(data.maxHp) && data.maxHp > 0
      && Number.isFinite(data.anchor?.x) && Number.isFinite(data.anchor?.y) && hasRing(data.rangeRing);
  }
  // With no viewBox on the viewport SVG, percentages use the corresponding
  // viewport axis for geometry and stroke units remain CSS px.
  function setFlowerRing(ellipse, { cx, cy, rx, ry }) {
    ellipse.setAttribute('cx', `${cx * 100}%`);
    ellipse.setAttribute('cy', `${cy * 100}%`);
    ellipse.setAttribute('rx', `${rx * 100}%`);
    ellipse.setAttribute('ry', `${ry * 100}%`);
  }
  function updateFlowerHealth(node, anchor, hp, maxHp, ring) {
    const ratio = shareOf(hp, maxHp);
    const top = `calc(${anchor.y * 100}% - ${FLOWER_HP_OFFSET_PX}px)`;
    node.style.left = `${anchor.x * 100}%`;
    // Keep the entire bar above the placement ellipse even with a tall ring.
    node.style.top = ring ? `min(${top}, calc(${(ring.cy - ring.ry) * 100}% - 3px))` : top;
    node.lastElementChild.firstElementChild.style.width = `${ratio * 100}%`;
    node.classList.toggle('critical', ratio <= .30);
  }
  function hidePlacement() {
    if (placementValid === null) return;
    placementValid = null;
    placementLayer.hidden = true;
    placementBar.hidden = true;
    placementConfirm.disabled = true;
    placementTarget.classList.remove('shake');
    root.classList.remove('placement-live');
  }
  function updatePlacement(data) {
    if (data?.active !== true || !hasFlowerProjection(data) || !hasRing(data.ring)) {
      hidePlacement();
      return;
    }
    if (!placementLayer || !placementBar) return;
    const valid = data.valid === true;
    const { ring, rangeRing, anchor, hp, maxHp } = data;
    if (placementValid === null) {
      // Space becomes a placement shortcut when entering with the key held.
      pressedKeys.delete('Space');
      syncKeyboard();
      placementLayer.hidden = false;
      placementBar.hidden = false;
      root.classList.add('placement-live');
    }
    if (valid !== placementValid) {
      placementTarget.classList.toggle('shake', placementValid === true && !valid && !wickFlowerHud.hidden);
      placementLayer.classList.toggle('invalid', !valid);
      placementStatus.classList.toggle('invalid', !valid);
      placementConfirm.disabled = !valid;
      placementValid = valid;
    }
    const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
    text(placementStatus, valid ? '移动主角选择落点' : reason ? `不可种植：${reason}` : '此处不可种植');
    setFlowerRing(placementRing, ring);
    setFlowerRing(placementRangeRing, { ...rangeRing, cx: ring.cx, cy: ring.cy });
    placementMarker.style.left = `${ring.cx * 100}%`;
    placementMarker.style.top = `${ring.cy * 100}%`;
    updateFlowerHealth(placementHp, anchor, hp, maxHp, ring);
  }
  function placementAcceptsInput() {
    return placementValid !== null && !wickFlowerHud.hidden && !input.paused && !menu.open;
  }
  function sendPlacement(action) {
    if (placementAcceptsInput() && (action === 'cancel' || placementValid)) input.placement = action;
  }
  function handlePlacementKey(event) {
    if (!placementAcceptsInput() || event.metaKey || event.ctrlKey || event.altKey) return false;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) sendPlacement('cancel');
      return true;
    }
    if (!['Enter', 'NumpadEnter', 'Space'].includes(event.code)) return false;
    // A focused action button handles its own native click. Suppress native
    // activation elsewhere and ignore repeat so a held key cannot queue clicks.
    const actionFocused = event.target === placementConfirm || event.target === placementCancel;
    if (!actionFocused || event.repeat) event.preventDefault();
    if (!actionFocused && !event.repeat) sendPlacement('confirm');
    return true;
  }
  placementConfirm?.addEventListener('click', () => sendPlacement('confirm'));
  placementCancel?.addEventListener('click', () => sendPlacement('cancel'));

  function flowerKey(id) {
    if (Number.isInteger(id) || (typeof id === 'string' && id.trim())) return String(id);
    return null;
  }
  function makeFlowerOverlay(id) {
    const node = flowerTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.flowerId = id;
    flowerLayer.appendChild(node);
    return {
      node,
      health: node.querySelector('.flower-hp'),
      range: node.querySelector('.flower-range-ring'),
      flash: node.querySelector('.flower-spawn-flash'),
      // R17 C6: 「浸没」小胶囊（submerged:true 时显示，样式同 .intro-tag 组）
      submergedChip: node.querySelector('.flower-submerged'),
      isSubmerged: false,
      submergedForced: false,
    };
  }
  function setFlowerSubmerged(state, submerged, anchor) {
    if (state.submergedChip) {
      state.submergedChip.style.left = `${anchor.x * 100}%`;
      state.submergedChip.style.top = `${anchor.y * 100}%`;
    }
    if (state.isSubmerged === submerged) return;
    state.isSubmerged = submerged;
    state.node.classList.toggle('submerged', submerged);
    if (state.submergedChip) state.submergedChip.hidden = !submerged;
    if (submerged) {
      // 不整层收起：潮坪没入期间保持叠加层可见以呈现「浸没」胶囊与 .45 血条，
      // 并停掉淡出定时，避免被花自身的 1.5–2s 展示窗口误收起。
      state.submergedForced = true;
      window.clearTimeout(state.fadeTimer);
      window.clearTimeout(state.hideTimer);
      state.node.hidden = false;
      void state.node.offsetWidth;
      state.node.classList.remove('fading');
      state.node.classList.add('shown');
    } else if (state.submergedForced) {
      // 水退恢复：移除胶囊/还原血条与射程圈；无有效展示窗口时正常淡出，
      // 仍在展示窗口内则按原截止时间重新排程。
      state.submergedForced = false;
      const now = performance.now();
      window.clearTimeout(state.fadeTimer);
      window.clearTimeout(state.hideTimer);
      if (state.showUntil > now) {
        const fadeMs = state.showKind === 'plant' ? FLOWER_PLANT_FADE_MS : FLOWER_FADE_MS;
        state.fadeTimer = window.setTimeout(() => state.node.classList.add('fading'), state.showUntil - now);
        state.hideTimer = window.setTimeout(() => {
          state.node.hidden = true;
          state.node.classList.remove('shown', 'fading');
        }, state.showUntil + fadeMs - now);
      } else {
        state.node.classList.add('fading');
        state.hideTimer = window.setTimeout(() => {
          state.node.hidden = true;
          state.node.classList.remove('shown', 'fading');
        }, FLOWER_FADE_MS);
      }
    }
  }
  function removeFlower(state) {
    window.clearTimeout(state.fadeTimer);
    window.clearTimeout(state.hideTimer);
    window.clearTimeout(state.flashTimer);
    state.node.remove();
  }
  function flashPlanting(state, data) {
    if (wickFlowerHud.hidden) return;
    const { flash } = state;
    if (hasRing(data.ring)) {
      setFlowerRing(flash, data.ring);
    } else {
      const { x, y } = data.anchor;
      flash.setAttribute('cx', `${x * 100}%`);
      flash.setAttribute('cy', `${y * 100}%`);
      flash.setAttribute('rx', '12');
      flash.setAttribute('ry', '8');
    }
    flash.classList.remove('show');
    void flash.getBoundingClientRect();
    flash.classList.add('show');
    window.clearTimeout(state.flashTimer);
    state.flashTimer = window.setTimeout(() => flash.classList.remove('show'), FLOWER_FLASH_MS);
  }
  function showFlower(state, kind, now, showUntil) {
    const { node } = state;
    const planted = kind === 'plant';
    const deadline = Math.max(now + (planted ? FLOWER_PLANT_MS : FLOWER_REVEAL_MS), showUntil);
    const fadeMs = planted ? FLOWER_PLANT_FADE_MS : FLOWER_FADE_MS;
    window.clearTimeout(state.fadeTimer);
    window.clearTimeout(state.hideTimer);
    node.dataset.showKind = kind;
    node.classList.remove('fading');
    if (node.hidden) {
      node.hidden = false;
      void node.offsetWidth; // Establish opacity 0 before the .12s transition.
      node.classList.add('shown');
    }
    // Both timers use the same absolute deadline, including while a menu is open.
    state.fadeTimer = window.setTimeout(() => node.classList.add('fading'), deadline - performance.now());
    state.hideTimer = window.setTimeout(() => {
      node.hidden = true;
      node.classList.remove('shown', 'fading');
    }, deadline + fadeMs - performance.now());
  }
  function updateFlowers(flowers, events, hudEvents) {
    if (!flowerTemplate?.content || !flowerLayer) return;
    if (!Array.isArray(flowers) || !flowers.length) {
      if (flowerStates.size) clearFlowerOverlays();
      return;
    }
    const now = performance.now();
    const triggers = new Map();
    // Bootstrap drains its hudEvents array through pushHud.events.
    for (const stream of [events, hudEvents]) {
      if (!Array.isArray(stream)) continue;
      for (const event of stream) {
        const id = flowerKey(event?.id);
        if (id === null) continue;
        if (event.type === 'flower-hit') triggers.set(id, 'hit');
        if (event.type === 'flower-select') triggers.set(id, 'select');
      }
    }
    const present = new Set();
    for (const data of flowers) {
      const id = flowerKey(data?.id);
      if (id === null || present.has(id) || !hasFlowerProjection(data)) continue;
      present.add(id);
      const previous = flowerStates.get(id);
      const state = previous ?? makeFlowerOverlay(id);
      if (!previous) flowerStates.set(id, state);
      const submerged = data.submerged === true;
      setFlowerSubmerged(state, submerged, data.anchor);
      setFlowerRing(state.range, data.rangeRing);
      updateFlowerHealth(state.health, data.anchor, data.hp, data.maxHp);
      const showUntil = Number.isFinite(data.showUntil) ? data.showUntil : 0;
      const showKind = FLOWER_KINDS.has(data.showKind) ? data.showKind : null;
      const newDeadline = showUntil > now && showUntil !== state.showUntil;
      // R17 C6: 没入期间不触发受击/选中/种下展示（世界层也不派发事件；hp 不变）。
      let kind = submerged ? null : triggers.get(id);
      if (!previous) kind = submerged ? null : 'plant';
      else if (!kind && !submerged && data.hp < state.hp) kind = 'hit';
      else if (!kind && !submerged && (newDeadline || showKind !== state.showKind)) kind = showKind ?? (newDeadline ? 'select' : null);
      if (kind) {
        showFlower(state, kind, now, showUntil);
        if (kind === 'plant') flashPlanting(state, data);
      }
      state.hp = data.hp;
      state.showKind = showKind;
      if (showUntil) state.showUntil = showUntil;
    }
    // A flower removed from the snapshot vanishes immediately with its timers.
    for (const [id, state] of flowerStates) {
      if (present.has(id)) continue;
      removeFlower(state);
      flowerStates.delete(id);
    }
  }
  function clearFlowerOverlays() {
    for (const state of flowerStates.values()) removeFlower(state);
    flowerStates.clear();
  }
  function resetWickFlowerFx() {
    hidePlacement();
    clearFlowerOverlays();
  }

  window.BugTideHud = {
    update,
    setLoading,
    showStart,
    hideStart,
    setPhase,
    banner: bannerFor,
    showUpgrade,
    hideUpgrade,
    showResult,
    hideResult,
    damageFlash,
    formatUpgradeTitle,
    formatCountdownSeconds,
    formatAutoFireRange,
    // T3M-S2 story briefing: page flow state machine + seen-flag persistence.
    STORY_KEY, STORY_TITLE, STORY_SHORT, STORY_PAGES,
    storyModeFor, nextStoryPage, storyButtonsForPage,
    readStorySeen, markStorySeen, clearStorySeen,
    showStoryBriefing, advanceStory, skipStory,
    showStoryReminder, hideStoryReminder,
    // L2-B: the second-night briefing pack (own seen key + repeat-entry line),
    // shared page-flow helpers and the「重看开场」双 key reset.
    STORY_KEY_L2, STORY_TITLE_L2, STORY_SHORT_L2, STORY_PAGES_L2, STORY_PACKS,
    STORY_KEY_L3, STORY_TITLE_L3, STORY_SHORT_L3, STORY_PAGES_L3,
    storyPackFor, readStoryKeySeen, markStoryKeySeen, clearStoryKeySeen,
    clearAllStorySeen,
    // R17 L3: tide chip / tide-banner (event + fallback) helpers and copy table.
    TIDE_BANNER_MS, TIDE_BANNER_COPY, TIDE_LABELS,
    updateTideChip, updateTideHud, resetTideFx,
    introTideText, introTideHtml,
    // T3N-B: boss/new-enemy pure helpers + hint persistence contract.
    SEEN_KEY, BOSS_NAME, WEAK_HINT, HINT_COPY, EVENT_FOR_KIND,
    asPhase, bossPhaseLabel, bossHpRatio, formatBossHp, acidAngleFrom, angleBucket,
    readSeenHints, saveSeenHint,
    // T3O-B: down/revive/regen pure helpers + copy constants.
    DOWN_TITLE, REGEN_TEXT, REVIVES_USED_TEXT,
    RESULT_PHASES, isResultPhase,
    formatReviveCountdown, formatRevivesLeft, bossDisplayName, heroHitSector,
    // FEEL-2C: settings ladder/normalizers + overdrive/streak/rank/card helpers.
    SETTINGS_KEY, DEFAULT_SETTINGS, SHAKE_STEPS, FOV_STEPS,
    normalizeShake, normalizeFov, normalizeSettings, shakeLabel,
    overdriveData, overdrivePercent, overdriveDisplay,
    formatStreak, formatMult,
    rankGrade, formatRankDetail,
    formatCardLevel, isEvolutionCard,
    // FEEL-3B: objective/safe-window/priority pure helpers + copy constants.
    SAFE_WINDOW_LABEL, OBJECTIVE_KINDS, OBJECTIVE_MAX_METERS,
    formatObjectiveDistance, formatObjectiveLine, formatSafeWindow,
    // FEEL-4B: card value line, reroll and pause-build pure helpers.
    formatStatValue, formatCardValues, REROLL_WAIT_MS,
    parseBuildList, formatBuildRow, eventMatchesKind,
    // FEEL-5B: difficulty/volume settings, music state machine and the
    // level-select save contract.
    DIFFICULTY_STEPS, DIFFICULTY_LABELS, normalizeDifficulty, normalizeVolume,
    formatDifficultyLabel,
    MUSIC_LAYERS, MUSIC_XFADE_SECONDS, MUSIC_DUCK_FACTOR,
    TENSE_HERO_RATIO, TENSE_ENEMY_COUNT,
    musicLayerFor, pressureFor, bossTracked, countEnemies,
    currentMusicLayer, isMusicDucked, hasAudioGraph,
    // R7-B: audio redo — the tuning table (ambient wash / chime / pulse /
    // boss constants) and a manual scheduler pass for tests.
    AUDIO_TUNE, tickMusicScheduler,
    LEVEL_SAVE_KEY, LEVEL_IDS, LEVEL_META,
    normalizeLevelSave, readLevelSave, renderLevelList,
    // L2-B: the bugtide.lastLevel record and the
    // pause/result level-name line (pushHud.level.name with fallback).
    LAST_LEVEL_KEY, LEVEL_DEFAULT_UNLOCKED, LEVEL_FALLBACK_NAMES,
    readLastLevel, saveLastLevel, formatLevelLabel, currentLevelIndex,
    // R6-B: menu-live overlay contract (pushHud.menuLive), the perf
    // self-check URL toggle (?perf=1, URL wins at load) and device
    // adaptation (safe-area probe, portrait-hint state machine).
    pushedMenuLive, isMenuLive, applyMenuLive,
    PERF_URL_PARAM, readPerfUrlParam, urlWithPerf, reloadWithPerf, syncPerfWithUrl,
    SAFE_AREA_MIN_PX, parseInsetPx, hasSafeArea, measureSafeArea, safeAreaState,
    PORTRAIT_HINT_TEXT, PORTRAIT_HINT_MS, PORTRAIT_HINT_FADE_MS,
    isPortraitViewport, maybeShowPortraitHint, hidePortraitHint,
    // R13-B: per-wave intro card contract — timings, dedupe key, render
    // helpers and the show/skip lifecycle for tests.
    INTRO_KINDS_MS, INTRO_LINE_MS, INTRO_BOSS_MS, INTRO_SKIP_HINT, INTRO_LINE_PREFIX,
    escapeIntroText, introText, introKey, introKindBlock, introBossList,
    updateIntroCard, hideIntroCard, skipIntroCard,
  };
})();
