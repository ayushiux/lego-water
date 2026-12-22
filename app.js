/* global lucide */
(() => {
  const canvas = document.getElementById('lego-canvas');
  const ctx = canvas.getContext('2d');
  const cardEl = document.getElementById('widget-card');
  const subtitleEl = document.getElementById('goal-subtitle');
  const pourBtn = document.getElementById('pour-btn');
  const pourLabel = document.getElementById('pour-label');
  const undoBtn = document.getElementById('undo-btn');
  const soundBtn = document.getElementById('sound-btn');
  const resetBtn = document.getElementById('reset-btn');
  const tickEls = Array.from(document.querySelectorAll('.ruler .tick'));
  const segBtns = Array.from(document.querySelectorAll('.seg-btn'));
  const plateSwatches = Array.from(document.querySelectorAll('.plate-swatch'));

  const SIZE = 520;
  const WAVE_N = 52;
  const WAVE_STEP = SIZE / (WAVE_N - 1);
  const GOAL_ML = 2000;
  const MAX_ML = 2500;
  const RULER_TOP_Y = SIZE * 0.34;    // 2.00 L line
  const RULER_BOTTOM_Y = SIZE * 0.94; // 0.00 L base

  // Architectural poolside tile backdrops with golden-hour sunlight shafts + glassy pool palettes
  const TILE_THEMES = {
    yellow: {
      tileA: '#fce05c',
      tileB: '#f6d23b',
      tileC: '#f9d94b',
      grout: 'rgba(176, 126, 10, 0.17)',
      glaze: 'rgba(255, 252, 224, 0.46)',
      sunRay: 'rgba(255, 253, 232, 0.34)',
      sunShadow: 'rgba(191, 138, 14, 0.09)',
      waterBack: 'rgba(54, 184, 248, 0.62)',
      waterTop: 'rgba(30, 166, 248, 0.86)',
      waterMid: 'rgba(14, 104, 222, 0.93)',
      waterDeep: 'rgba(8, 48, 148, 0.98)',
      caustic: 'rgba(194, 246, 255, 0.32)',
      numAbove: '#0e1a4a',
      numBelow: '#ffea75',
    },
    cream: {
      tileA: '#f8f0e2',
      tileB: '#efe3cf',
      tileC: '#f3e9d8',
      grout: 'rgba(138, 114, 84, 0.14)',
      glaze: 'rgba(255, 255, 255, 0.56)',
      sunRay: 'rgba(255, 250, 235, 0.46)',
      sunShadow: 'rgba(128, 104, 72, 0.08)',
      waterBack: 'rgba(52, 190, 230, 0.58)',
      waterTop: 'rgba(24, 170, 226, 0.85)',
      waterMid: 'rgba(12, 112, 198, 0.92)',
      waterDeep: 'rgba(8, 56, 134, 0.97)',
      caustic: 'rgba(206, 249, 255, 0.32)',
      numAbove: '#0e1a4a',
      numBelow: '#fff4d8',
    },
    sage: {
      tileA: '#dfe9cf',
      tileB: '#cfddb9',
      tileC: '#d7e4c4',
      grout: 'rgba(66, 94, 46, 0.15)',
      glaze: 'rgba(250, 255, 244, 0.48)',
      sunRay: 'rgba(252, 255, 238, 0.36)',
      sunShadow: 'rgba(62, 88, 42, 0.09)',
      waterBack: 'rgba(46, 186, 224, 0.58)',
      waterTop: 'rgba(22, 164, 214, 0.85)',
      waterMid: 'rgba(12, 104, 186, 0.92)',
      waterDeep: 'rgba(8, 54, 122, 0.97)',
      caustic: 'rgba(206, 250, 255, 0.30)',
      numAbove: '#142736',
      numBelow: '#edf8d8',
    },
  };

  let currentPlate = 'yellow';
  let stepMl = 250;
  let totalMl = 1250;
  let displayMl = 1250;
  let history = [250, 250, 250, 250, 250];
  let soundOn = true;
  let audioCtx = null;

  const waveH = new Float32Array(WAVE_N);
  const waveV = new Float32Array(WAVE_N);

  const pourAnim = { active: false, remainingMs: 0 };
  let spoutOpen = 0;
  const drainAnim = { active: false, t: 0, x: 368 };
  let goalPreviouslyMet = false;

  // Floating sculptural brick-built yellow Lego duck
  const duck = {
    x: 338,
    y: 260,
    vx: 0,
    vy: 0,
    angle: 0,
    vAngle: 0,
    quackScale: 0,
    eyeBlink: 0,
    crownScale: 0,
  };

  // Handful of crisp, big translucent Lego ice bricks drifting calmly inside the clear pool!
  const iceBricks = [
    { x: 94,  depth: 44,  w: 38, h: 24, studs: 2, angle: -0.18, vAngle: 0, phase: 0.4, tint: 'ice' },
    { x: 224, depth: 82,  w: 32, h: 22, studs: 2, angle: 0.24,  vAngle: 0, phase: 1.9, tint: 'cyan' },
    { x: 422, depth: 52,  w: 38, h: 24, studs: 2, angle: -0.14, vAngle: 0, phase: 3.1, tint: 'ice' },
    { x: 162, depth: 124, w: 24, h: 22, studs: 1, angle: 0.34,  vAngle: 0, phase: 4.4, tint: 'mint' },
    { x: 334, depth: 112, w: 34, h: 22, studs: 2, angle: -0.25, vAngle: 0, phase: 5.2, tint: 'cyan' },
  ];

  const bubbles = Array.from({ length: 16 }, (_, i) => ({
    x: 24 + ((i * 73) % (SIZE - 48)),
    y: SIZE - 20 - ((i * 19) % 180),
    r: 2.0 + (i % 4) * 1.1,
    speed: 14 + (i % 5) * 6,
    wobble: i * 1.1,
  }));

  const counterFloat = {
    y: 260,
    vy: 0,
    tilt: 0,
    vTilt: 0,
  };

  const splashParticles = [];

  // --- Procedural Web Audio ---
  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playWaterBloop(pitch = 1, gainPeak = 0.055) {
    const ctxA = ensureAudio();
    if (!ctxA) return;
    const now = ctxA.currentTime;
    const osc = ctxA.createOscillator();
    const gain = ctxA.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(760 * pitch, now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain).connect(ctxA.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playDrainSwish() {
    const ctxA = ensureAudio();
    if (!ctxA) return;
    const now = ctxA.currentTime;
    const osc = ctxA.createOscillator();
    const gain = ctxA.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
    osc.connect(gain).connect(ctxA.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  function playDuckSqueak() {
    const ctxA = ensureAudio();
    if (!ctxA) return;
    const now = ctxA.currentTime;
    const osc = ctxA.createOscillator();
    const gain = ctxA.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain).connect(ctxA.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  function playGoalFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => {
        const ctxA = ensureAudio();
        if (!ctxA) return;
        const now = ctxA.currentTime;
        const osc = ctxA.createOscillator();
        const gain = ctxA.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain).connect(ctxA.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      }, idx * 75);
    });
  }

  // --- Helpers ---
  function mlToWaterY(ml) {
    const ratio = Math.max(0, Math.min(1.22, ml / GOAL_ML));
    return RULER_BOTTOM_Y - ratio * (RULER_BOTTOM_Y - RULER_TOP_Y);
  }

  function getSpoutPosition() {
    const cardRect = cardEl.getBoundingClientRect();
    const btnRect = pourBtn.getBoundingClientRect();
    if (!cardRect.width || !btnRect.width) return { x: 392, y: 84 };
    const scale = SIZE / cardRect.width;
    return {
      x: (btnRect.left + btnRect.width * 0.5 - cardRect.left) * scale,
      y: (btnRect.bottom - cardRect.top) * scale - 2,
    };
  }

  function splashWaveAt(x, impulse, spread = 4) {
    const idx = Math.max(0, Math.min(WAVE_N - 1, Math.round(x / WAVE_STEP)));
    for (let i = idx - spread; i <= idx + spread; i++) {
      if (i >= 0 && i < WAVE_N) {
        const falloff = Math.cos(((i - idx) / (spread + 1)) * (Math.PI * 0.5));
        waveV[i] += impulse * falloff;
      }
    }
  }

  function surfaceYAtX(x) {
    const base = mlToWaterY(displayMl);
    const fx = Math.max(0, Math.min(WAVE_N - 1.001, x / WAVE_STEP));
    const i0 = Math.floor(fx);
    const i1 = Math.min(WAVE_N - 1, i0 + 1);
    const frac = fx - i0;
    return base + waveH[i0] * (1 - frac) + waveH[i1] * frac;
  }

  function spawnSplash(x, y, count = 5, celebration = false) {
    for (let i = 0; i < count; i++) {
      splashParticles.push({
        x: x + (Math.random() - 0.5) * 16,
        y,
        vx: (Math.random() - 0.5) * (celebration ? 6.4 : 4.2),
        vy: -(celebration ? 4.4 : 2.8) - Math.random() * (celebration ? 4.2 : 2.8),
        r: celebration ? 3.2 + Math.random() * 2.6 : 2.2 + Math.random() * 2.4,
        life: 1,
        color: celebration
          ? (i % 3 === 0 ? '#ffd426' : i % 3 === 1 ? '#ffffff' : '#7ae3ff')
          : (i % 2 === 0 ? '#e6fbff' : '#78ddff'),
      });
    }
  }

  function updateSubtitleAndRuler() {
    const remaining = Math.max(0, GOAL_ML - totalMl);
    if (remaining <= 0) {
      subtitleEl.textContent = totalMl > GOAL_ML ? 'Goal smashed!' : 'Goal reached';
    } else {
      const glasses = Math.ceil(remaining / stepMl);
      subtitleEl.textContent = glasses === 1 ? '1 glass to go' : `${glasses} glasses to go`;
    }
    undoBtn.disabled = history.length === 0 || drainAnim.active;

    const waterLiters = displayMl / 1000;
    tickEls.forEach((el) => {
      const tickL = Number(el.dataset.liters);
      el.classList.toggle('submerged', waterLiters >= tickL - 0.04);
    });
  }

  // --- Core User Actions ---
  function addWater(amountMl) {
    if (totalMl >= MAX_ML) {
      duck.vy -= 5.2;
      duck.quackScale = 1;
      splashWaveAt(duck.x, 30, 4);
      spawnSplash(duck.x, duck.y + 18, 6);
      playDuckSqueak();
      return;
    }
    const actualAdd = Math.min(amountMl, MAX_ML - totalMl);
    totalMl += actualAdd;
    history.push(actualAdd);

    const durMs = Math.max(480, Math.min(820, (actualAdd / 250) * 580));
    pourAnim.active = true;
    pourAnim.remainingMs = Math.min(960, pourAnim.remainingMs + durMs);
    spoutOpen = 1;

    iceBricks.forEach((b) => {
      b.vAngle += (Math.random() - 0.5) * 0.06;
    });

    pourBtn.classList.add('pouring');
    setTimeout(() => pourBtn.classList.remove('pouring'), 280);
    playWaterBloop(1.1, 0.065);

    if (totalMl >= GOAL_ML && !goalPreviouslyMet) {
      goalPreviouslyMet = true;
      duck.vy = -7.5;
      duck.vAngle = -0.14;
      duck.quackScale = 1.25;
      splashWaveAt(duck.x, 42, 5);
      spawnSplash(duck.x, duck.y - 4, 16, true);
      playGoalFanfare();
      setTimeout(() => playDuckSqueak(), 240);
    }
    updateSubtitleAndRuler();
  }

  function undoWater() {
    if (history.length === 0 || drainAnim.active) return;
    const lastMl = history.pop();
    totalMl = Math.max(0, totalMl - lastMl);
    if (totalMl < GOAL_ML) goalPreviouslyMet = false;

    drainAnim.active = true;
    drainAnim.t = 0;
    drainAnim.x = 368;
    splashWaveAt(drainAnim.x, 46, 5);
    playDrainSwish();
    updateSubtitleAndRuler();
  }

  function resetToday() {
    pourAnim.active = false;
    pourAnim.remainingMs = 0;
    drainAnim.active = false;
    history = [];
    totalMl = 0;
    goalPreviouslyMet = false;
    waveH.fill(0);
    waveV.fill(0);
    duck.vy = -3.5;
    playDrainSwish();
    updateSubtitleAndRuler();
  }

  // --- Interactive Slosh & Duck Tap ---
  let pointerDown = false;
  let lastPtr = null;

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE,
      y: ((e.clientY - rect.top) / rect.height) * SIZE,
    };
  }

  function sloshAt(pt, dvx, dvy) {
    const impulse = Math.max(-46, Math.min(46, dvy * 1.6 + dvx * 0.55));
    splashWaveAt(pt.x, impulse, 4);
    const ddx = duck.x - pt.x;
    const ddy = duck.y - pt.y;
    if (ddx * ddx + ddy * ddy < 95 * 95) {
      duck.vx += dvx * 0.07;
      duck.vy += Math.min(2, dvy * 0.06) - 1.0;
      duck.vAngle += dvx * 0.003;
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = true;
    const pt = canvasPoint(e);
    lastPtr = pt;

    const ddx = pt.x - duck.x;
    const ddy = pt.y - duck.y;
    if (ddx * ddx + ddy * ddy < 52 * 52) {
      duck.vy = -7.2;
      duck.vx += (Math.random() - 0.5) * 2.4;
      duck.vAngle = (Math.random() - 0.5) * 0.22;
      duck.quackScale = 1.15;
      splashWaveAt(duck.x, 36, 4);
      spawnSplash(duck.x, duck.y + 18, 7);
      playDuckSqueak();
      return;
    }

    splashWaveAt(pt.x, 34, 4);
    spawnSplash(pt.x, surfaceYAtX(pt.x), 5);
    playWaterBloop(0.9 + Math.random() * 0.35, 0.045);
  });

  window.addEventListener('pointermove', (e) => {
    if (!pointerDown) return;
    const pt = canvasPoint(e);
    if (lastPtr) sloshAt(pt, pt.x - lastPtr.x, pt.y - lastPtr.y);
    lastPtr = pt;
  });

  window.addEventListener('pointerup', () => {
    pointerDown = false;
    lastPtr = null;
  });

  // --- Wire UI Controls ---
  pourBtn.addEventListener('click', () => addWater(stepMl));
  undoBtn.addEventListener('click', () => undoWater());
  resetBtn.addEventListener('click', () => resetToday());

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.innerHTML = `<i data-lucide="${soundOn ? 'volume-2' : 'volume-x'}" class="icon-svg"></i>`;
    lucide.createIcons();
    if (soundOn) playWaterBloop(1.2, 0.055);
  });

  segBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stepMl = Number(btn.dataset.step);
      segBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      pourLabel.textContent = `${stepMl} ml`;
      pourBtn.setAttribute('aria-label', `Add ${stepMl} ml`);
      playWaterBloop(1.3, 0.04);
      updateSubtitleAndRuler();
    });
  });

  plateSwatches.forEach((sw) => {
    sw.addEventListener('click', () => {
      currentPlate = sw.dataset.plate;
      document.body.dataset.plate = currentPlate;
      plateSwatches.forEach((s) => {
        const active = s === sw;
        s.classList.toggle('active', active);
        s.setAttribute('aria-checked', String(active));
      });
      playWaterBloop(1.05, 0.045);
    });
  });

  // --- Rendering Helpers ---
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  // Hand-glazed ceramic pool tiles + golden-hour window rays + swaying olive-leaf shadows + waterline caustic bounce
  function drawSunlitCeramicTile(theme, timeSec) {
    const tile = 52;
    const tones = [theme.tileA, theme.tileB, theme.tileC];
    const waterBaseY = mlToWaterY(displayMl);

    // 1. Hand-glazed ceramic tiles with subtle kiln sheen & warm recessed grout
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const x = c * tile;
        const y = r * tile;
        const hash = (c * 7 + r * 13 + ((c * r) % 5)) % 3;
        ctx.fillStyle = tones[hash];
        ctx.fillRect(x, y, tile, tile);

        // Soft diagonal ceramic glaze gradient across each tile
        const tg = ctx.createLinearGradient(x, y, x + tile, y + tile);
        tg.addColorStop(0, theme.glaze);
        tg.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
        tg.addColorStop(1, 'rgba(130, 92, 16, 0.08)');
        ctx.fillStyle = tg;
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);

        // Crisp inner bevel highlight
        ctx.fillStyle = theme.glaze;
        ctx.fillRect(x + 1.6, y + 1.6, tile - 3.2, 2.0);
        ctx.fillRect(x + 1.6, y + 1.6, 2.0, tile - 3.2);

        // Recessed grout line
        ctx.strokeStyle = theme.grout;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 0.6, y + 0.6, tile - 1.2, tile - 1.2);
      }
    }

    // 2. Warm golden-hour diagonal sunlight shafts across the tile wall
    ctx.save();
    ctx.translate(SIZE * 0.48, SIZE * 0.36);
    ctx.rotate(-0.52);
    const drift = Math.sin(timeSec * 0.42) * 7;
    for (let i = -2; i <= 2; i++) {
      const ry = i * 114 + drift;
      const rayGrad = ctx.createLinearGradient(0, ry - 34, 0, ry + 34);
      rayGrad.addColorStop(0, 'rgba(255,255,245,0)');
      rayGrad.addColorStop(0.5, theme.sunRay);
      rayGrad.addColorStop(1, 'rgba(255,255,245,0)');
      ctx.fillStyle = rayGrad;
      ctx.fillRect(-440, ry - 34, 880, 68);
    }
    ctx.restore();

    // 3. Soft dappled olive-branch window shadows swaying gently in the corner breeze
    ctx.save();
    const sway = Math.sin(timeSec * 0.72) * 0.045;
    const sway2 = Math.cos(timeSec * 0.55) * 0.035;

    function drawShadowBranch(ox, oy, baseAngle, scale, phase) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(baseAngle + sway + Math.sin(timeSec * 0.6 + phase) * 0.02);
      ctx.scale(scale, scale);
      ctx.fillStyle = theme.sunShadow;
      ctx.strokeStyle = theme.sunShadow;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';

      // Stem
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(68, 22, 152, 66);
      ctx.stroke();

      // Paired olive leaves along the stem
      const leaves = [
        { x: 32, y: 12, a: -0.78, rx: 24, ry: 8.5 },
        { x: 46, y: 20, a: 0.72,  rx: 22, ry: 8.0 },
        { x: 74, y: 28, a: -0.68, rx: 26, ry: 9.0 },
        { x: 90, y: 40, a: 0.80,  rx: 23, ry: 8.2 },
        { x: 118, y: 48, a: -0.62, rx: 24, ry: 8.4 },
        { x: 132, y: 58, a: 0.70, rx: 20, ry: 7.4 },
        { x: 158, y: 69, a: 0.28, rx: 22, ry: 7.8 },
      ];
      for (let i = 0; i < leaves.length; i++) {
        const lf = leaves[i];
        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.a + sway2 * (i % 2 === 0 ? 1 : -1));
        ctx.beginPath();
        ctx.ellipse(lf.rx * 0.6, 0, lf.rx, lf.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Upper-left botanical shadow & subtle upper-right edge branch
    drawShadowBranch(-18, -14, 0.28, 1.15, 0.0);
    drawShadowBranch(48, -26, 0.64, 0.88, 1.4);
    drawShadowBranch(SIZE + 14, 18, 2.52, 0.92, 2.6);
    ctx.restore();

    // 4. Shimmering sunlit water reflection bouncing up onto the tiles right above the waterline
    if (displayMl > 40) {
      ctx.save();
      const reflTop = Math.max(0, waterBaseY - 76);
      const reflGrad = ctx.createLinearGradient(0, waterBaseY, 0, reflTop);
      reflGrad.addColorStop(0, 'rgba(130, 224, 255, 0.24)');
      reflGrad.addColorStop(0.55, 'rgba(255, 253, 232, 0.12)');
      reflGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = reflGrad;
      ctx.fillRect(0, reflTop, SIZE, waterBaseY - reflTop);

      // Dancing horizontal light ribbons reflected off the pool crest
      ctx.strokeStyle = 'rgba(255, 255, 240, 0.34)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const rx = ((i * 94 + timeSec * 18) % (SIZE + 40)) - 20;
        const ry = waterBaseY - 12 - (i % 3) * 14 + Math.sin(timeSec * 2.6 + i * 1.4) * 4;
        const rw = 26 + (i % 3) * 14;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + rw, ry);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Gentle sunlit radial vignette so the center of the card glows warmly
    ctx.save();
    const glow = ctx.createRadialGradient(SIZE * 0.28, SIZE * 0.16, 20, SIZE * 0.5, SIZE * 0.45, SIZE * 0.72);
    glow.addColorStop(0, 'rgba(255, 254, 238, 0.22)');
    glow.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
    glow.addColorStop(1, 'rgba(130, 92, 12, 0.08)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.restore();
  }

  function traceFrontWaterPath(baseY, above = false) {
    ctx.beginPath();
    if (above) {
      ctx.moveTo(0, 0);
      ctx.lineTo(SIZE, 0);
      for (let i = WAVE_N - 1; i >= 0; i--) {
        ctx.lineTo(i * WAVE_STEP, baseY + waveH[i]);
      }
      ctx.closePath();
      return;
    }
    ctx.moveTo(0, SIZE);
    for (let i = 0; i < WAVE_N; i++) {
      ctx.lineTo(i * WAVE_STEP, baseY + waveH[i]);
    }
    ctx.lineTo(SIZE, SIZE);
    ctx.closePath();
  }

  // Draw one crisp, sculptural translucent Lego ice brick drifting inside the clear pool!
  function drawTranslucentLegoIce(brick, yPos) {
    ctx.save();
    ctx.translate(brick.x, yPos);
    ctx.rotate(brick.angle);

    const palette = brick.tint === 'mint'
      ? {
          fillTop: 'rgba(196, 255, 246, 0.50)',
          fillBot: 'rgba(84, 214, 210, 0.26)',
          border: 'rgba(226, 255, 250, 0.86)',
          stud: 'rgba(212, 255, 248, 0.58)',
        }
      : brick.tint === 'cyan'
        ? {
            fillTop: 'rgba(176, 242, 255, 0.50)',
            fillBot: 'rgba(56, 178, 242, 0.26)',
            border: 'rgba(224, 250, 255, 0.86)',
            stud: 'rgba(196, 244, 255, 0.56)',
          }
        : {
            fillTop: 'rgba(242, 253, 255, 0.56)',
            fillBot: 'rgba(146, 224, 255, 0.28)',
            border: 'rgba(255, 255, 255, 0.90)',
            stud: 'rgba(245, 254, 255, 0.64)',
          };

    const rx = -brick.w / 2;
    const ry = -brick.h / 2;

    // Soft refracted shadow below the ice brick
    ctx.fillStyle = 'rgba(4, 34, 108, 0.16)';
    roundRectPath(ctx, rx + 3, ry + 5, brick.w, brick.h, 3.5);
    ctx.fill();

    for (let s = 0; s < brick.studs; s++) {
      const sw = 10;
      const sx = rx + (s + 0.5) * (brick.w / brick.studs) - sw / 2;
      ctx.fillStyle = palette.stud;
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, sx, ry - 5.2, sw, 5.8, 1.8);
      ctx.fill();
      ctx.stroke();
    }

    const bg = ctx.createLinearGradient(rx, ry, rx, ry + brick.h);
    bg.addColorStop(0, palette.fillTop);
    bg.addColorStop(1, palette.fillBot);
    ctx.fillStyle = bg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.7;
    roundRectPath(ctx, rx, ry, brick.w, brick.h, 3.4);
    ctx.fill();
    ctx.stroke();

    // Inner acrylic Lego wall + top glass glint
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1.15;
    ctx.strokeRect(rx + 4.5, ry + 4.5, brick.w - 9, brick.h - 9);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(rx + 3, ry + 2.0, brick.w - 6, 2.8);
    ctx.restore();
  }

  function drawGlassyPoolWater(theme, timeSec) {
    if (displayMl <= 4) return;
    const baseY = mlToWaterY(displayMl);

    // 1. Back parallax wave for sunlit pool depth
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, SIZE);
    for (let i = 0; i < WAVE_N; i++) {
      const x = i * WAVE_STEP;
      const backWave = Math.sin(x * 0.022 - timeSec * 1.9 + 1.4) * 5.2 - 5.5 + waveH[i] * 0.55;
      ctx.lineTo(x, baseY + backWave);
    }
    ctx.lineTo(SIZE, SIZE);
    ctx.closePath();
    ctx.fillStyle = theme.waterBack;
    ctx.fill();
    ctx.restore();

    // 2. Main crystal-clear pool body
    ctx.save();
    traceFrontWaterPath(baseY, false);
    ctx.clip();

    const wg = ctx.createLinearGradient(0, baseY - 12, 0, SIZE);
    wg.addColorStop(0, 'rgba(34, 198, 252, 0.84)');
    wg.addColorStop(0.28, theme.waterTop);
    wg.addColorStop(0.66, theme.waterMid);
    wg.addColorStop(1, theme.waterDeep);
    ctx.fillStyle = wg;
    ctx.fillRect(0, baseY - 60, SIZE, SIZE - baseY + 60);

    // 2b. Refracted underwater ceramic pool tile grid (wavy grout lines seen through clear water!)
    ctx.save();
    const tile = 52;
    ctx.strokeStyle = 'rgba(176, 240, 255, 0.16)';
    ctx.lineWidth = 1.3;
    for (let c = 1; c < 10; c++) {
      ctx.beginPath();
      const gx = c * tile;
      for (let y = Math.max(0, Math.floor(baseY) - 10); y <= SIZE; y += 16) {
        const depthFade = Math.max(0, 1 - (y - baseY) / 360);
        const wx = gx + Math.sin(y * 0.042 + timeSec * 1.9 + c * 0.8) * 4.5 * depthFade;
        if (y === Math.max(0, Math.floor(baseY) - 10)) ctx.moveTo(wx, y);
        else ctx.lineTo(wx, y);
      }
      ctx.stroke();
    }
    for (let r = 1; r < 10; r++) {
      const gy = r * tile;
      if (gy < baseY - 8) continue;
      const depthFade = Math.max(0.15, 1 - (gy - baseY) / 340);
      ctx.globalAlpha = depthFade;
      ctx.beginPath();
      for (let x = 0; x <= SIZE; x += 20) {
        const wy = gy + Math.sin(x * 0.036 - timeSec * 1.6 + r * 0.9) * 3.8;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 2c. Diagonal sunlit underwater god rays piercing from the surface
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const topX = 68 + i * 124 + Math.sin(timeSec * 0.8 + i) * 14;
      const rayW = 44 + (i % 2) * 18;
      const slant = 92;
      const rayLen = Math.min(260, SIZE - baseY + 20);
      const rg = ctx.createLinearGradient(topX, baseY, topX + slant, baseY + rayLen);
      rg.addColorStop(0, 'rgba(204, 251, 255, 0.28)');
      rg.addColorStop(0.55, 'rgba(116, 228, 255, 0.11)');
      rg.addColorStop(1, 'rgba(116, 228, 255, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(topX, baseY - 12);
      ctx.lineTo(topX + rayW, baseY - 12);
      ctx.lineTo(topX + rayW + slant, baseY + rayLen);
      ctx.lineTo(topX + slant - 12, baseY + rayLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. Woven sunlit pool caustic shimmer (organic bright light loops + gentle ribbons)
    ctx.save();
    ctx.strokeStyle = theme.caustic;
    ctx.lineCap = 'round';
    for (let band = 0; band < 3; band++) {
      const bandY = baseY + 34 + band * 64;
      if (bandY > SIZE + 20) continue;
      ctx.lineWidth = Math.max(2, 7 - band * 1.6);
      ctx.globalAlpha = 0.36 - band * 0.08;
      ctx.beginPath();
      for (let x = -20; x <= SIZE + 20; x += 22) {
        const cy = bandY
          + Math.sin(x * 0.024 + timeSec * (1.4 + band * 0.25) + band * 1.8) * 11
          + Math.cos(x * 0.052 - timeSec * 1.1 + band) * 5;
        if (x === -20) ctx.moveTo(x, cy);
        else ctx.lineTo(x, cy);
      }
      ctx.stroke();
    }

    // Soft sunlit specular shimmer patches just beneath the water surface
    ctx.globalAlpha = 1;
    for (let k = 0; k < 7; k++) {
      const cx = 36 + k * 74 + Math.sin(timeSec * 1.15 + k * 1.9) * 16;
      const cy = baseY + 20 + (k % 3) * 22 + Math.cos(timeSec * 1.6 + k) * 5;
      if (cy > SIZE - 20) continue;
      const rad = 22 + (k % 3) * 10;
      const sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      sg.addColorStop(0, 'rgba(220, 253, 255, 0.26)');
      sg.addColorStop(0.5, 'rgba(148, 236, 255, 0.10)');
      sg.addColorStop(1, 'rgba(148, 236, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.4, rad * 0.45, Math.sin(timeSec * 0.8 + k) * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Sculptural translucent Lego ice bricks drifting inside
    for (let i = 0; i < iceBricks.length; i++) {
      const br = iceBricks[i];
      const surfY = surfaceYAtX(br.x);
      const by = surfY + br.depth + Math.sin(timeSec * 1.8 + br.phase) * 5;
      if (by < SIZE - 8 && by > surfY + 14) {
        drawTranslucentLegoIce(br, by);
      }
    }

    // 5. Rising micro-bubbles
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const bx = b.x + Math.sin(timeSec * 2.1 + b.wobble) * 5;
      if (b.y > baseY + 10) {
        ctx.beginPath();
        ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(226, 250, 255, 0.36)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fill();
      }
    }

    // 6. Organic swirling bathtub whirlpool drain on Undo
    if (drainAnim.active) {
      const k = Math.sin(drainAnim.t * Math.PI);
      const vx = drainAnim.x;
      const topY = surfaceYAtX(vx);
      const funnelDepth = Math.min(200, (SIZE - topY) * 0.72) * k;
      const topHalfW = 30 * k;
      ctx.save();

      // Soft translucent funnel core
      ctx.beginPath();
      ctx.moveTo(vx - topHalfW, topY - 2);
      ctx.bezierCurveTo(vx - topHalfW * 0.5, topY + funnelDepth * 0.25, vx - 5 * k, topY + funnelDepth * 0.65, vx, topY + funnelDepth);
      ctx.bezierCurveTo(vx + 5 * k, topY + funnelDepth * 0.65, vx + topHalfW * 0.5, topY + funnelDepth * 0.25, vx + topHalfW, topY - 2);
      ctx.closePath();
      const vg = ctx.createLinearGradient(0, topY, 0, topY + funnelDepth);
      vg.addColorStop(0, 'rgba(210, 248, 255, 0.52)');
      vg.addColorStop(0.5, 'rgba(84, 206, 255, 0.34)');
      vg.addColorStop(1, 'rgba(12, 84, 198, 0)');
      ctx.fillStyle = vg;
      ctx.fill();

      // Swirling concentric vortex rings pulling downward
      for (let ring = 0; ring < 5; ring++) {
        const p = (ring / 5 + drainAnim.t * 1.8) % 1;
        const ry = topY + p * funnelDepth * 0.88;
        const rw = (1 - p) * topHalfW * 1.05 + 3;
        const rh = Math.max(2, rw * 0.26);
        ctx.beginPath();
        ctx.ellipse(vx + Math.sin(p * 8 + timeSec * 12) * 2.5, ry, rw, rh, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(232, 252, 255, ${(1 - p) * 0.72 * k})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 7. Crisp sunlit meniscus highlight + tiny bright surface sparkles along the front wave crest
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < WAVE_N; i++) {
      const x = i * WAVE_STEP;
      const y = baseY + waveH[i];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(236, 253, 255, 0.92)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Twinkling sunlight glints riding the wave crest
    for (let g = 0; g < 5; g++) {
      const gx = 54 + g * 98 + Math.sin(timeSec * 0.9 + g * 1.7) * 18;
      const gy = surfaceYAtX(gx) - 0.5;
      const pulse = 0.45 + 0.55 * Math.sin(timeSec * 4.2 + g * 2.1);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.42 + pulse * 0.52})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 8 * pulse + 3, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Silky water stream pouring directly out of the + 250 ml button
  function drawSilkyPourStream(timeSec) {
    if (spoutOpen <= 0.03) return;
    const sp = getSpoutPosition();
    const impactY = Math.min(SIZE - 8, surfaceYAtX(sp.x) + 10);

    ctx.save();
    const nozzleW = 24 * spoutOpen;
    ctx.fillStyle = '#0d1c54';
    roundRectPath(ctx, sp.x - nozzleW / 2, sp.y - 2, nozzleW, 9 * spoutOpen, 3);
    ctx.fill();

    if (!pourAnim.active) {
      ctx.restore();
      return;
    }

    const startY = sp.y + 5;
    const len = Math.max(0, impactY - startY);
    const topHalf = 9.5;
    const botHalf = 6.2;

    ctx.beginPath();
    ctx.moveTo(sp.x - topHalf, startY);
    for (let t = 0.2; t <= 1.01; t += 0.2) {
      const y = startY + len * t;
      const w = topHalf + (botHalf - topHalf) * t + Math.sin(t * 14 - timeSec * 22) * 1.1;
      ctx.lineTo(sp.x - w, y);
    }
    for (let t = 1.0; t >= 0; t -= 0.2) {
      const y = startY + len * t;
      const w = topHalf + (botHalf - topHalf) * t - Math.sin(t * 14 - timeSec * 22) * 1.1;
      ctx.lineTo(sp.x + w, y);
    }
    ctx.closePath();

    const sg = ctx.createLinearGradient(sp.x - topHalf, 0, sp.x + topHalf, 0);
    sg.addColorStop(0, 'rgba(34, 152, 245, 0.88)');
    sg.addColorStop(0.36, 'rgba(235, 253, 255, 0.96)');
    sg.addColorStop(0.72, 'rgba(84, 206, 255, 0.92)');
    sg.addColorStop(1, 'rgba(18, 102, 224, 0.88)');
    ctx.fillStyle = sg;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(sp.x, impactY - 4, 18 + Math.sin(timeSec * 24) * 3, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240, 253, 255, 0.82)';
    ctx.fill();
    ctx.restore();
  }

  // Brick-built yellow Lego rubber duck floating on top of the water!
  function drawLegoDuck(timeSec) {
    ctx.save();
    ctx.translate(duck.x, duck.y);
    ctx.rotate(duck.angle);
    const bounce = 1 + duck.quackScale * 0.14;
    ctx.scale(bounce, 2 - bounce);

    const U = 12.6;

    function brick(gx, gy, gw, gh, fill, stroke, topStuds = 0) {
      const bx = gx * U;
      const by = gy * U;
      const bw = gw * U;
      const bh = gh * U;

      if (topStuds > 0) {
        for (let i = 0; i < topStuds; i++) {
          const sx = bx + (i + 0.5) * (bw / topStuds) - U * 0.3;
          ctx.fillStyle = fill;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.8;
          roundRectPath(ctx, sx, by - 4.8, U * 0.6, 5.4, 1.8);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.0;
      roundRectPath(ctx, bx, by, bw, bh, 2.6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(bx + 2.5, by + 1.8, bw - 5, 3.0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
      ctx.fillRect(bx + 2.5, by + bh - 4.0, bw - 5, 2.5);
    }

    ctx.beginPath();
    ctx.ellipse(0.1 * U, 2.05 * U, 3.2 * U, 0.62 * U, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 34, 108, 0.32)';
    ctx.fill();

    brick(-3.1, -0.55, 1.2, 1.15, '#ffbe0b', '#9c5d00', 1);
    brick(-2.4, 0.55, 5.2, 1.45, '#ffb703', '#9c5d00', 0);
    brick(-2.0, -0.65, 4.4, 1.25, '#ffc81e', '#9c5d00', 2);
    brick(-1.3, 0.05, 2.35, 1.0, '#ffe169', '#9c5d00', 0);
    brick(0.65, -2.55, 2.4, 1.95, '#ffca24', '#9c5d00', 2);

    brick(3.0, -1.65, 1.38, 0.6, '#ff650f', '#992f00', 0);
    brick(3.0, -1.05, 1.08, 0.46, '#eb5405', '#992f00', 0);

    const eyeX = 2.25 * U;
    const eyeY = -1.78 * U;
    if (duck.eyeBlink > 0) {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(eyeX - 4.2, eyeY);
      ctx.lineTo(eyeX + 4.2, eyeY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeX - 1.5, eyeY - 1.6, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Tiny Lego Botanical flower blooms on the duck's head once you hit 2.00 L!
    if (duck.crownScale > 0.04) {
      ctx.save();
      ctx.translate(1.85 * U, -2.95 * U);
      ctx.scale(duck.crownScale, duck.crownScale);
      ctx.fillStyle = '#2fa84f';
      ctx.strokeStyle = '#145e29';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-2.5, -2, 5, 6);
      ctx.strokeRect(-2.5, -2, 5, 6);
      const petals = [[-5, -5], [5, -5], [-5, -11], [5, -11]];
      ctx.fillStyle = '#ff6b8b';
      ctx.strokeStyle = '#a82648';
      petals.forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.arc(0, -8, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe14d';
      ctx.fill();
      ctx.restore();
    }

    if (duck.quackScale > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, duck.quackScale * 1.4);
      ctx.translate(-1.2 * U, -4.1 * U);
      ctx.rotate(-duck.angle * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0e1a4a';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, -26, -13, 54, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0e1a4a';
      ctx.font = '800 11px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('QUACK!', 1, -1);
      ctx.restore();
    }

    const rippleR = 30 + Math.sin(timeSec * 3.5) * 4;
    ctx.beginPath();
    ctx.ellipse(0, 1.9 * U, rippleR, 4.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawFloatingReadout(theme) {
    const litersStr = (displayMl / 1000).toFixed(2);
    const x = 44;
    const y = Math.min(SIZE - 52, Math.max(168, counterFloat.y + 8));
    const baseY = mlToWaterY(displayMl);

    function renderText(fillColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(counterFloat.tilt);
      ctx.fillStyle = fillColor;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '900 88px "Trebuchet MS", "Arial Black", system-ui, sans-serif';
      ctx.fillText(litersStr, 0, 0);
      const numW = ctx.measureText(litersStr).width;
      ctx.font = '900 34px "Trebuchet MS", "Arial Black", system-ui, sans-serif';
      ctx.fillText('L', numW + 8, 20);
      ctx.restore();
    }

    ctx.save();
    traceFrontWaterPath(baseY, true);
    ctx.clip();
    renderText(theme.numAbove);
    ctx.restore();

    ctx.save();
    traceFrontWaterPath(baseY, false);
    ctx.clip();
    ctx.shadowColor = 'rgba(6, 36, 108, 0.28)';
    ctx.shadowBlur = 8;
    renderText(theme.numBelow);
    ctx.restore();
  }

  // --- Main Simulation & Render Loop ---
  let lastFrameMs = performance.now();
  let soundCooldown = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function stepAndRender(nowMs) {
    const dtSec = Math.min(0.033, Math.max(0.008, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    const timeSec = nowMs * 0.001;
    soundCooldown = Math.max(0, soundCooldown - dtSec);

    if (pourAnim.active) {
      spoutOpen += (1 - spoutOpen) * 0.32;
      pourAnim.remainingMs -= dtSec * 1000;
      const sp = getSpoutPosition();
      splashWaveAt(sp.x, 125 * dtSec, 3);
      if (Math.random() < dtSec * 18) spawnSplash(sp.x, surfaceYAtX(sp.x), 1);
      if (soundCooldown <= 0) {
        playWaterBloop(0.95 + Math.random() * 0.45, 0.025);
        soundCooldown = 0.085;
      }
      if (pourAnim.remainingMs <= 0) {
        pourAnim.active = false;
        pourAnim.remainingMs = 0;
      }
    } else {
      spoutOpen *= 0.86;
    }

    if (drainAnim.active) {
      drainAnim.t += dtSec * 1.45;
      splashWaveAt(drainAnim.x, 70 * dtSec, 3);
      if (drainAnim.t >= 1) {
        drainAnim.active = false;
        updateSubtitleAndRuler();
      }
    }

    // 1D shallow-water spring wave simulation
    const tension = 56;
    const damping = 2.8;
    const spread = 28;
    for (let i = 0; i < WAVE_N; i++) {
      const idle = Math.sin(timeSec * 2.1 + i * 0.24) * 2.6 + Math.cos(timeSec * 1.3 - i * 0.17) * 1.4;
      const acc = -tension * (waveH[i] - idle) - damping * waveV[i];
      waveV[i] += acc * dtSec;
      waveH[i] += waveV[i] * dtSec;
      waveH[i] = Math.max(-42, Math.min(42, waveH[i]));
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < WAVE_N; i++) {
        if (i > 0) waveV[i - 1] += spread * (waveH[i] - waveH[i - 1]) * dtSec;
        if (i < WAVE_N - 1) waveV[i + 1] += spread * (waveH[i] - waveH[i + 1]) * dtSec;
      }
    }

    displayMl += (totalMl - displayMl) * Math.min(1, dtSec * 6.5);
    if (Math.abs(totalMl - displayMl) < 1) displayMl = totalMl;
    updateSubtitleAndRuler();

    const baseWaterY = mlToWaterY(displayMl);
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.y -= b.speed * dtSec;
      if (b.y < baseWaterY + 8) {
        b.y = SIZE - 6 - Math.random() * 24;
        b.x = 24 + Math.random() * (SIZE - 48);
      }
    }
    for (let i = 0; i < iceBricks.length; i++) {
      const br = iceBricks[i];
      const targetA = Math.sin(timeSec * 0.9 + br.phase) * 0.24;
      br.vAngle += (targetA - br.angle) * 2.5 * dtSec;
      br.vAngle *= Math.pow(0.2, dtSec);
      br.angle += br.vAngle;
    }

    // Buoyant Lego duck physics
    const duckSurfY = surfaceYAtX(duck.x);
    const slopeY = surfaceYAtX(duck.x + 24) - surfaceYAtX(duck.x - 24);
    const targetDuckY = Math.min(SIZE - 36, duckSurfY - 20 + Math.sin(timeSec * 3.0) * 2.0);
    duck.vy += (targetDuckY - duck.y) * 18.0 * dtSec;
    duck.vy *= Math.pow(0.08, dtSec);
    duck.y += duck.vy * dtSec * 60 * 0.16;

    const homeX = pourAnim.active ? 336 : 352 + Math.sin(timeSec * 0.85) * 12;
    duck.vx += (homeX - duck.x) * 1.8 * dtSec;
    duck.vx *= Math.pow(0.18, dtSec);
    duck.x = Math.max(306, Math.min(SIZE - 86, duck.x + duck.vx * dtSec * 60 * 0.18));

    const targetAngle = Math.atan2(slopeY, 48) * 0.85 + Math.sin(timeSec * 2.2) * 0.04;
    duck.vAngle += (targetAngle - duck.angle) * 22 * dtSec;
    duck.vAngle *= Math.pow(0.06, dtSec);
    duck.angle += duck.vAngle * dtSec * 60 * 0.15;

    const crownTarget = totalMl >= GOAL_ML ? 1 : 0;
    duck.crownScale += (crownTarget - duck.crownScale) * Math.min(1, dtSec * 8);
    duck.quackScale *= Math.pow(0.08, dtSec);
    if (duck.eyeBlink > 0) duck.eyeBlink -= dtSec;
    else if (Math.random() < dtSec * 0.28) duck.eyeBlink = 0.13;

    // Buoyant two-tone numeral physics
    const numSurfY = surfaceYAtX(135);
    const numSlope = surfaceYAtX(220) - surfaceYAtX(55);
    const numTargetY = Math.min(SIZE - 64, numSurfY - 2);
    counterFloat.vy += (numTargetY - counterFloat.y) * 16 * dtSec;
    counterFloat.vy *= Math.pow(0.07, dtSec);
    counterFloat.y += counterFloat.vy * dtSec * 60 * 0.16;
    const tiltTarget = Math.max(-0.14, Math.min(0.14, Math.atan2(numSlope, 165) * 0.65));
    counterFloat.vTilt += (tiltTarget - counterFloat.tilt) * 18 * dtSec;
    counterFloat.vTilt *= Math.pow(0.08, dtSec);
    counterFloat.tilt += counterFloat.vTilt * dtSec * 60 * 0.16;

    for (let i = splashParticles.length - 1; i >= 0; i--) {
      const p = splashParticles[i];
      p.vy += 12 * dtSec;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= dtSec * 1.8;
      if (p.life <= 0) splashParticles.splice(i, 1);
    }

    const theme = TILE_THEMES[currentPlate] || TILE_THEMES.yellow;
    drawSunlitCeramicTile(theme, timeSec);
    drawGlassyPoolWater(theme, timeSec);
    drawSilkyPourStream(timeSec);

    for (let i = 0; i < splashParticles.length; i++) {
      const p = splashParticles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.restore();
    }

    drawFloatingReadout(theme);
    drawLegoDuck(timeSec);

    requestAnimationFrame(stepAndRender);
  }

  window.legoWaterDebug = () => ({
    totalMl,
    displayMl: Math.round(displayMl),
    pouring: pourAnim.active,
    draining: drainAnim.active,
    iceBrickCount: iceBricks.length,
    duck: { x: Math.round(duck.x), y: Math.round(duck.y), crown: Number(duck.crownScale.toFixed(2)) },
    plate: currentPlate,
  });
  window.legoWaterAdd = () => addWater(stepMl);
  window.legoWaterUndo = () => undoWater();
  window.legoWaterQuack = () => {
    duck.vy = -6.5;
    duck.quackScale = 1.15;
    splashWaveAt(duck.x, 32, 4);
    spawnSplash(duck.x, duck.y + 16, 8);
  };

  lucide.createIcons();
  const initY = mlToWaterY(totalMl);
  duck.y = initY - 20;
  counterFloat.y = initY - 2;
  updateSubtitleAndRuler();
  requestAnimationFrame(stepAndRender);
})();
