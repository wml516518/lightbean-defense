(function () {
  'use strict';

  const input = {
    moveX: 0,
    moveY: 0,
    overdriveHeld: false,
    keyboardX: 0,
    keyboardY: 0,
    keyboardOverdrive: false,
    reloadPressed: false,
    reloading: false,
    pointerAim: null,
    economy: window.localStorage?.getItem('bugtide.cocos.economy') === '1',
    started: false,
    upgradeChoice: -1,
    restart: false,
  };
  window.BugTideInput = input;

  const root = document.getElementById('bugtide-hud');
  const $ = (id) => document.getElementById(id);
  const statusCard = $('status-card');
  const hpFill = $('hp-fill');
  const hpNumber = $('hp-number');
  const coreFill = $('core-fill');
  const coreNumber = $('core-number');
  const scoreValue = $('score');
  const killsValue = $('kills');
  const waveNumber = $('wave-number');
  const objectiveTitle = $('objective-title');
  const objectiveCopy = $('objective-copy');
  const objectiveCue = $('objective-cue');
  const relayProgress = $('relay-progress');
  const economyButton = $('economy-button');
  const canvas = $('GameCanvas');
  const bossWrap = $('boss-wrap');
  const bossFill = $('boss-fill');
  const bossNumber = $('boss-number');
  const fireButton = $('fire-button');
  const reloadButton = $('reload-button');
  reloadButton.addEventListener('click', () => {
    if (phase === 'playing' && !input.reloading) input.reloadPressed = true;
  });
  const fireCd = $('fire-cd');
  const joystick = $('joystick');
  const knob = $('joystick-knob');
  const loadingScreen = $('loading-screen');
  const loadingFill = $('loading-fill');
  const loadingLabel = $('loading-label');
  const startScreen = $('start-screen');
  const upgradeScreen = $('upgrade-screen');
  const upgradeGrid = $('upgrade-grid');
  const resultScreen = $('result-screen');
  const banner = $('banner');
  const bannerKicker = $('banner-kicker');
  const bannerTitle = $('banner-title');
  const bannerCopy = $('banner-copy');
  const damageVignette = $('damage-vignette');
  let bannerTimer = 0;
  let damageTimer = 0;
  let audioContext = null;
  let lastShotAt = 0;
  let phase = 'intro';
  let joystickPointer = null;
  const pressedKeys = new Set();

  function setPhase(nextPhase) {
    phase = nextPhase;
    if (phase !== 'playing') clearInput();
    root.className = root.className.replace(/phase-\w+/g, '').trim();
    root.classList.add(`phase-${phase}`);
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

  function showStart() {
    loadingScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
    setPhase('intro');
  }

  function hideStart() {
    startScreen.classList.add('hidden');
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
    if (phase !== 'playing' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'KeyR' && !event.repeat && event.target?.tagName !== 'INPUT'
      && event.target?.tagName !== 'TEXTAREA') {
      event.preventDefault();
      if (!input.reloading) input.reloadPressed = true;
      return;
    }
    if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(event.code)) return;
    if (event.code === 'Space' && event.target?.tagName === 'BUTTON') return;
    if (event.target?.tagName !== 'INPUT' && event.target?.tagName !== 'TEXTAREA') {
      event.preventDefault();
      pressedKeys.add(event.code);
      syncKeyboard();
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
    input.reloadPressed = false;
    input.overdriveHeld = false;
    joystickPointer = null;
    input.moveX = 0;
    input.moveY = 0;
    knob.style.transform = 'translate(0, 0)';
  }
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInput();
  });

  function aimWithMouse(event) {
    if (phase !== 'playing' || event.pointerType !== 'mouse' || !(event.buttons & 1)) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    input.pointerAim = { x: (event.clientX - rect.left) / rect.width, y: (rect.bottom - event.clientY) / rect.height };
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.pointerType !== 'mouse' || phase !== 'playing') return;
    canvas.setPointerCapture(event.pointerId);
    aimWithMouse(event);
  });
  canvas.addEventListener('pointermove', aimWithMouse);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, () => { input.pointerAim = null; });
  }

  function updateEconomyButton() {
    economyButton.textContent = input.economy ? '省电：开' : '省电：关';
    economyButton.setAttribute('aria-pressed', String(input.economy));
  }
  economyButton.addEventListener('click', () => {
    input.economy = !input.economy;
    window.localStorage?.setItem('bugtide.cocos.economy', input.economy ? '1' : '0');
    updateEconomyButton();
    if (phase === 'playing') canvas.focus({ preventScroll: true });
  });
  updateEconomyButton();

  function bannerFor(title, copy, ms) {
    bannerKicker.textContent = title === '虫王上岸' ? 'ELITE SIGNAL' : 'WAVE SIGNAL';
    bannerTitle.textContent = title;
    bannerCopy.textContent = copy;
    banner.classList.add('show');
    window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => banner.classList.remove('show'), ms || 2000);
  }

  function updateObjectiveCue(cue) {
    objectiveCue.hidden = !cue;
    if (!cue) return;
    const width = root.clientWidth;
    const height = root.clientHeight;
    const dx = cue.x * width;
    const dy = cue.y * height;
    const distance = Math.min((width * 0.5 - 64) / Math.max(1, Math.abs(dx)),
      (height * 0.5 - 42) / Math.max(1, Math.abs(dy)));
    let x = width * 0.5 + dx * distance;
    let y = height * 0.5 + dy * distance;
    const panel = x < width * 0.5 ? objectiveTitle.parentElement : $('economy-button');
    const occupied = panel.getBoundingClientRect();
    if (x > occupied.left - 48 && x < occupied.right + 48 && y < occupied.bottom + 19) {
      y = occupied.bottom + 19;
    }
    if (y > height - 93) x = Math.max(135, Math.min(width - 135, x));
    objectiveCue.style.left = x + 'px';
    objectiveCue.style.top = y + 'px';
    objectiveCue.style.setProperty('--cue-angle', Math.atan2(dy, dx) + 'rad');
    if (objectiveCue.lastElementChild.textContent !== cue.label) objectiveCue.lastElementChild.textContent = cue.label;
  }

  function update(state) {
    reloadButton.disabled = input.reloading;
    reloadButton.textContent = input.reloading ? '换弹中' : '换弹 R';
    const hpRatio = state.heroMaxHp > 0 ? state.heroHp / state.heroMaxHp : 0;
    const coreRatio = state.coreMaxHp > 0 ? state.coreHp / state.coreMaxHp : 0;
    hpFill.style.width = `${Math.max(0, Math.min(1, hpRatio)) * 100}%`;
    coreFill.style.width = `${Math.max(0, Math.min(1, coreRatio)) * 100}%`;
    hpNumber.textContent = `${Math.ceil(state.heroHp)} / ${state.heroMaxHp}`;
    coreNumber.textContent = `${Math.ceil(state.coreHp)} / ${state.coreMaxHp}`;
    scoreValue.textContent = String(Math.max(0, Math.round(state.score))).padStart(4, '0');
    killsValue.textContent = String(state.kills);
    waveNumber.textContent = String(state.wave).padStart(2, '0');
    objectiveTitle.textContent = state.relayName ? `维修 · ${state.relayName}` : '守住灯塔 · 击退虫王';
    objectiveCopy.textContent = state.relayName
      ? (state.relayNearby
        ? `正在维修 · ${Number(state.relayCharge || 0).toFixed(1)} / 4.0 秒，保持在中继站附近。`
        : '前往发光的中继站，停留 4 秒完成维修。')
      : '中继已恢复，守住灯塔直到击退虫王。';
    relayProgress.hidden = !state.relayName;
    relayProgress.value = state.relayProgress;
    updateObjectiveCue(state.targetCue);
    objectiveCopy.parentElement.classList.toggle('is-charging', Boolean(state.relayName && state.relayNearby));
    statusCard.classList.toggle('low-hp', hpRatio < 0.3);

    if (state.bossMaxHp > 0) {
      bossWrap.classList.add('show');
      const bossRatio = state.bossHp / state.bossMaxHp;
      bossFill.style.width = `${Math.max(0, Math.min(1, bossRatio)) * 100}%`;
      bossNumber.textContent = `${Math.ceil(state.bossHp)} / ${state.bossMaxHp}`;
    } else {
      bossWrap.classList.remove('show');
    }

    if (state.overdrive > 0) {
      fireButton.classList.add('active');
      fireButton.style.setProperty('--cd', '0');
      fireCd.textContent = '超载中';
    } else {
      fireButton.classList.remove('active');
      const cooldown = Number(state.overdriveCooldown) || 0;
      const cooldownMax = Number(state.overdriveCooldownMax) || 1;
      fireButton.style.setProperty('--cd', String(Math.max(0, Math.min(100, (cooldown / cooldownMax) * 100))));
      fireCd.textContent = cooldown > 0.05 ? `${cooldown.toFixed(1)}s` : '就绪';
    }
  }

  function showUpgrade(options) {
    upgradeGrid.innerHTML = '';
    options.forEach((option, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'upgrade-card';
      button.innerHTML = `<span>0${index + 1} / FIELD UPGRADE</span><b>${option.title}</b><p>${option.description}</p><em>选择强化 →</em>`;
      button.addEventListener('click', () => {
        if (input.upgradeChoice >= 0) {
          return;
        }
        input.upgradeChoice = index;
        button.disabled = true;
        button.style.opacity = '0.55';
      });
      upgradeGrid.appendChild(button);
    });
    upgradeScreen.classList.remove('hidden');
    setPhase('upgrade');
  }

  function hideUpgrade() {
    upgradeScreen.classList.add('hidden');
    setPhase('playing');
  }

  function showResult(data) {
    $('result-kicker').textContent = data.victory ? 'DAWN BREAKS' : 'NIGHTFALL';
    $('result-title').textContent = data.victory ? '灯塔仍在燃烧' : '灯塔熄灭';
    $('result-copy').textContent = data.victory
      ? '潮水退去。第一艘撤离船循着灯光靠岸。'
      : '虫潮越过了防线。海岸重新沉入黑暗。';
    $('result-score').textContent = String(data.score);
    $('result-kills').textContent = String(data.kills);
    $('result-core').textContent = `${Math.ceil(data.coreHp)}%`;
    $('result-best').textContent = String(data.best);
    resultScreen.classList.remove('hidden');
    setPhase('result');
  }

  function hideResult() {
    resultScreen.classList.add('hidden');
    setPhase('playing');
  }

  function damageFlash() {
    damageVignette.classList.add('show');
    window.clearTimeout(damageTimer);
    damageTimer = window.setTimeout(() => damageVignette.classList.remove('show'), 160);
  }

  function ensureAudio() {
    if (audioContext) {
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }
      return audioContext;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      return null;
    }
    audioContext = new AudioCtor();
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
    gain.gain.setValueAtTime(gainValue || 0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain).connect(ctx.destination);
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
    gain.gain.value = gainValue || 0.02;
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }

  window.BugTideSfx = {
    play(name) {
      if (name === 'shot') {
        const now = performance.now();
        if (now - lastShotAt < 55) return;
        lastShotAt = now;
        tone(360, 0.045, 'triangle', 0.018, 160);
      } else if (name === 'hit') {
        noise(0.045, 0.012);
      } else if (name === 'hurt') {
        tone(110, 0.16, 'sawtooth', 0.035, 55);
      } else if (name === 'kill') {
        tone(220, 0.1, 'triangle', 0.025, 440);
      } else if (name === 'wave') {
        tone(294, 0.14, 'sine', 0.03, 392);
      } else if (name === 'overdrive') {
        tone(180, 0.24, 'sawtooth', 0.03, 520);
      } else if (name === 'victory') {
        tone(392, 0.3, 'sine', 0.04, 523);
      } else if (name === 'defeat') {
        tone(196, 0.5, 'sine', 0.04, 82);
      }
    },
  };

  $('start-button').addEventListener('click', () => {
    ensureAudio();
    input.started = true;
    hideStart();
    document.getElementById('GameCanvas')?.focus();
  });

  $('restart-button').addEventListener('click', () => {
    ensureAudio();
    input.restart = true;
    canvas.focus({ preventScroll: true });
  });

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

  fireButton.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    ensureAudio();
    input.overdriveHeld = true;
    fireButton.setPointerCapture(event.pointerId);
  });
  const releaseFire = (event) => {
    event.preventDefault();
    input.overdriveHeld = false;
  };
  fireButton.addEventListener('pointerup', releaseFire);
  fireButton.addEventListener('pointercancel', releaseFire);
  fireButton.addEventListener('pointerleave', () => {
    input.overdriveHeld = false;
  });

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
  };
})();
