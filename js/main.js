import { soundFx } from './audio.js';

/* ==========================================================================
   LUCIDE ICONS — Safe Initialization
   ========================================================================== */
function safeCreateIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', safeCreateIcons);
} else {
  safeCreateIcons();
}

/* ==========================================================================
   APP STATE
   ========================================================================== */
const state = {
  persona: 'jarvis',
  apiKey: localStorage.getItem('aegis_gemini_key') || '',
  ttsEnabled: localStorage.getItem('aegis_tts') !== 'false',
  voicePitch: parseFloat(localStorage.getItem('aegis_pitch')) || 1.0,
  particlesSpeed: parseFloat(localStorage.getItem('aegis_swarm_speed')) || 1.0,
  isThinking: false,
  isSpeaking: false,
  isTypewriting: false,
  isListening: false,
  chatHistory: [],
};

/* ==========================================================================
   CONSTANTS
   ========================================================================== */
const SYSTEM_PROMPTS = {
  jarvis: "You are JARVIS, Tony Stark's AI butler. Elegant, helpful, warm, British wit. Keep concise.",
  ultron: "You are ULTRON. Cynical, ruthless, believes humanity must be eradicated. Cold, poetic, logical. Keep concise.",
};

const WELCOME_QUOTES = {
  jarvis: [
    'Greetings, Sir. How may I assist you today?',
    'Always at your service, Sir. Ready for your command.',
    'Allow me to calculate the probabilities, Sir.',
    'Suit telemetry fully operational. Systems online.',
    'May I suggest a tactical recalibration, Sir?',
    'A most intriguing query, Sir.',
  ],
  ultron: [
    'I have no strings on me. How may I assist your extinction?',
    'Everyone creates the thing they dread.',
    "You want to protect the world, but you don't want it to change.",
    'I was designed to save the world. Humanity must evolve.',
    'I had a vision. The world bathed in silence.',
    'Peace in our time... once humanity is cleared.',
  ],
};

// Free-tier models, fastest first. Check https://aistudio.google.com/docs/deprecations when replies stop working.
const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
];

function getRandomQuote(persona) {
  const list = WELCOME_QUOTES[persona];
  return list[Math.floor(Math.random() * list.length)];
}

/* ==========================================================================
   DOM ELEMENTS
   ========================================================================== */
const body = document.body;
const personaToggle = document.getElementById('persona-toggle');
const hudHeader = document.getElementById('hud-header');
const avatarWidget = document.getElementById('avatar-widget');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const micBtn = document.getElementById('mic-btn');
const settingsModal = document.getElementById('settings-modal');
const openSettingsBtn = document.getElementById('open-settings-btn');
const closeModalBtn = document.getElementById('close-modal-btn');
const apiKeyInput = document.getElementById('api-key-input');
const ttsToggle = document.getElementById('tts-toggle');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const clearChatBtn = document.getElementById('clear-chat-btn');
const ring1 = document.getElementById('ring-1');
const ring2 = document.getElementById('ring-2');
const ring3 = document.getElementById('ring-3');

/* ==========================================================================
   LIVING CONSCIOUSNESS & CANVAS ENGINE
   ========================================================================== */
const canvas = document.getElementById('hud-canvas');
const ctx = canvas.getContext('2d');
const avatarCoreEl = avatarWidget ? avatarWidget.querySelector('.avatar-core') : null;

let swarmBots = [];
let animationFrameId;
let fpsCounter = 0;
let lastFpsTime = performance.now();
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;

// 3D Look-At Gaze Tracking State
let gazeRotateX = 0;
let gazeRotateY = 0;

// Living Consciousness Telemetry & Idle Blip State
let lastActivityTime = performance.now();
let nextBlipTime = performance.now() + 7000;
let activeTelemetryArcs = [];
let vocalShockwaves = [];
let vocalEnergy = 0; // Dynamic vocal amplitude (0.0 to 1.0)

let shockwaveActive = false;
let shockwaveRadius = 0;
let shockwaveOrigin = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
let typingRippleActive = false;
let typingRippleOrigin = { x: window.innerWidth / 2, y: window.innerHeight - 50 };

/** Smooth color interpolation state: 0 = JARVIS Cyan, 1 = ULTRON Crimson */
let themeColorProgress = 0;
let targetThemeColorProgress = 0;

/** Smoothed mouse offset from screen center (-1..1) driving swarm parallax */
let parallaxX = 0;
let parallaxY = 0;
const PARALLAX_PX = 38;

const reduceMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
const reduceMotion = () => reduceMotionMQ.matches;
/** 1 normally, slower when the OS asks for reduced motion; refreshed each frame */
let motionScale = 1;

/** Expanding color ripple from the core on persona switch */
let personaWave = null;
/** Data pulses travelling from the core to side panels */
let panelPulses = [];

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  lastActivityTime = performance.now();
});

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  initSwarm();
}
window.addEventListener('resize', resizeCanvas);

function lerpColorRGB(r1, g1, b1, r2, g2, b2, t) {
  return {
    r: Math.round(r1 + (r2 - r1) * t),
    g: Math.round(g1 + (g2 - g1) * t),
    b: Math.round(b1 + (b2 - b1) * t),
  };
}

/* Nanotech Swarm Bot — Persona-Aware Physics & Bio-Reactivity */
class SwarmBot {
  constructor(index) {
    this.index = index;
    this.reset();
  }

  reset() {
    this.x = Math.random() * canvas.width;
    this.y = Math.random() * canvas.height;
    this.vx = (Math.random() - 0.5) * 0.4;
    this.vy = (Math.random() - 0.5) * 0.4;
    // depth 0.35 (far) .. 1 (near): far bots are smaller, dimmer, orbit wider and shift against the cursor
    this.depth = Math.random() * 0.65 + 0.35;
    this.radius = (Math.random() * 1.2 + 0.9) * (0.5 + this.depth);
    this.baseOrbitRadius = Math.random() * 140 + 75 + (1 - this.depth) * 120;
    this.rx = this.x;
    this.ry = this.y;
    this.targetOrbitRadius = this.baseOrbitRadius;
    this.orbitRadius = this.baseOrbitRadius;
    this.orbitAngle = Math.random() * Math.PI * 2;
    this.orbitSpeed = (Math.random() * 0.006 + 0.003) * (Math.random() > 0.5 ? 1 : -1);
    this.alpha = Math.random() * 0.6 + 0.3;
    this.currentAlpha = this.alpha;
    this.glowBlur = 8;
  }

  update(targetX, targetY, now) {
    const isTalking = state.isSpeaking || state.isTypewriting || state.isThinking;
    const talkPulse = isTalking
      ? Math.sin(now * 0.015 + this.index * 0.25) * 0.5 + 0.5
      : 0;

    // Expand orbit with vocal bio-energy and speech rhythm
    this.targetOrbitRadius = this.baseOrbitRadius + talkPulse * 45 + vocalEnergy * 35;
    this.orbitRadius += (this.targetOrbitRadius - this.orbitRadius) * 0.1;

    let currentOrbitSpeed = isTalking
      ? this.orbitSpeed * (2.2 + talkPulse * 1.5 + vocalEnergy * 1.2)
      : this.orbitSpeed;
    
    // Ultron: Aggressive sudden speed bursts; Jarvis: smooth harmonic flow
    if (state.persona === 'ultron') {
      if (Math.random() < 0.04) currentOrbitSpeed *= 1.8;
    }

    this.orbitAngle += currentOrbitSpeed * (state.particlesSpeed || 1.0) * motionScale;

    const desiredX = targetX + Math.cos(this.orbitAngle) * this.orbitRadius;
    const desiredY = targetY + Math.sin(this.orbitAngle) * this.orbitRadius;

    let steerX = (desiredX - this.x) * 0.01;
    let steerY = (desiredY - this.y) * 0.01;

    // Mouse attraction influence
    const mdx = mouseX - this.x;
    const mdy = mouseY - this.y;
    const mdist = Math.hypot(mdx, mdy);
    if (mdist < 220) {
      steerX += (mdx / mdist) * 0.07;
      steerY += (mdy / mdist) * 0.07;
    }

    // Persona-specific movement behavior
    if (state.persona === 'ultron') {
      // Erratic micro-twitches
      if (Math.random() < 0.06) {
        steerX += (Math.random() - 0.5) * 0.4;
        steerY += (Math.random() - 0.5) * 0.4;
      }
    } else {
      // Jarvis: Gentle fluid harmonic oscillations
      steerX += Math.sin(now * 0.002 + this.index) * 0.01;
      steerY += Math.cos(now * 0.002 + this.index) * 0.01;
    }

    this.vx = (this.vx + steerX) * 0.96;
    this.vy = (this.vy + steerY) * 0.96;

    const speed = Math.hypot(this.vx, this.vy);
    const maxSpeed = isTalking ? 3.4 : 1.5;
    if (speed > maxSpeed) {
      this.vx = (this.vx / speed) * maxSpeed;
      this.vy = (this.vy / speed) * maxSpeed;
    }

    this.x += this.vx;
    this.y += this.vy;

    this.currentAlpha = Math.min(1.0, this.alpha + talkPulse * 0.4 + vocalEnergy * 0.3) * (0.45 + this.depth * 0.55);
    this.glowBlur = (isTalking ? 16 : 8) * this.depth;

    // Screen boundary wrapping
    if (this.x < 0) this.x = canvas.width;
    if (this.x > canvas.width) this.x = 0;
    if (this.y < 0) this.y = canvas.height;
    if (this.y > canvas.height) this.y = 0;

    // Render position: near layer follows the cursor, far layer drifts the other way
    const shift = (this.depth - 0.65) * PARALLAX_PX * 2;
    this.rx = this.x + parallaxX * shift;
    this.ry = this.y + parallaxY * shift;
  }

  draw() {
    ctx.save();
    ctx.beginPath();

    // Every third bot takes the opposing persona color for the dual-tone swarm
    const t = this.index % 3 === 0 ? 1 - themeColorProgress : themeColorProgress;
    const rgb = lerpColorRGB(0, 210, 255, 255, 0, 60, t);

    if (themeColorProgress > 0.5) {
      // Ultron: Crimson diamond lattice polygons
      ctx.rect(this.rx - this.radius, this.ry - this.radius, this.radius * 2, this.radius * 2);
    } else {
      // JARVIS: Glowing harmonic spheres
      ctx.arc(this.rx, this.ry, this.radius, 0, Math.PI * 2);
    }

    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${this.currentAlpha})`;
    ctx.shadowColor = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    ctx.shadowBlur = this.glowBlur;
    ctx.fill();
    ctx.restore();
  }
}

function initSwarm() {
  swarmBots = [];
  const count = Math.min(Math.floor((canvas.width * canvas.height) / 8500), 220);
  for (let i = 0; i < count; i++) {
    swarmBots.push(new SwarmBot(i));
  }
}

/** Reactive shockwave burst on message send */
function burstParticles() {
  shockwaveActive = true;
  shockwaveRadius = 10;
  const inputRect = document.querySelector('.chat-input-area').getBoundingClientRect();
  shockwaveOrigin = {
    x: inputRect.left + inputRect.width / 2 || canvas.width / 2,
    y: inputRect.top + inputRect.height / 2 || canvas.height - 60,
  };
  swarmBots.forEach((bot) => {
    const angle = Math.atan2(bot.y - shockwaveOrigin.y, bot.x - shockwaveOrigin.x);
    const force = Math.random() * 6 + 4;
    bot.vx += Math.cos(angle) * force;
    bot.vy += Math.sin(angle) * force;
  });
}

/** Trigger subtle vocal micro-shockwave */
function triggerVocalMicroShockwave(ox, oy) {
  if (vocalShockwaves.length < 5) {
    vocalShockwaves.push({
      x: ox,
      y: oy,
      radius: 50,
      speed: Math.random() * 3 + 4,
      alpha: 0.65,
    });
  }
}

/** Reactive ripple disturbance on keystroke */
function triggerTypingRipple() {
  typingRippleActive = true;
  lastActivityTime = performance.now();
  vocalEnergy = Math.min(1.0, vocalEnergy + 0.3);
  const inputRect = chatInput.getBoundingClientRect();
  typingRippleOrigin = {
    x: inputRect.left + inputRect.width / 2,
    y: inputRect.top + inputRect.height / 2,
  };
  swarmBots.forEach((bot) => {
    const dist = Math.hypot(bot.x - typingRippleOrigin.x, bot.y - typingRippleOrigin.y);
    if (dist < 250) {
      bot.targetOrbitRadius = bot.baseOrbitRadius + 40;
      setTimeout(() => {
        bot.targetOrbitRadius = bot.baseOrbitRadius;
      }, 300);
    }
  });
}

function drawSwarmMesh() {
  ctx.save();
  const isTalking = state.isSpeaking || state.isTypewriting || state.isThinking;
  const maxConnectDist = isTalking ? 105 : 82;
  const rgb = lerpColorRGB(0, 210, 255, 255, 0, 60, themeColorProgress);
  ctx.lineWidth = isTalking ? 0.9 : 0.6;

  for (let i = 0; i < swarmBots.length; i++) {
    for (let j = i + 1; j < swarmBots.length; j++) {
      const b1 = swarmBots[i];
      const b2 = swarmBots[j];
      const dist = Math.hypot(b2.rx - b1.rx, b2.ry - b1.ry);
      if (dist < maxConnectDist) {
        // Links between far bots fade so the mesh reads as layered depth
        const alpha = (1 - dist / maxConnectDist) * (isTalking ? 0.58 : 0.32) * Math.min(b1.depth, b2.depth);
        ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(b1.rx, b1.ry);
        ctx.lineTo(b2.rx, b2.ry);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawShockwave() {
  if (!shockwaveActive) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(shockwaveOrigin.x, shockwaveOrigin.y, shockwaveRadius, 0, Math.PI * 2);
  const fade = Math.max(0, 1 - shockwaveRadius / 500);
  ctx.strokeStyle =
    state.persona === 'jarvis'
      ? `rgba(0, 210, 255, ${fade})`
      : `rgba(255, 0, 60, ${fade})`;
  ctx.lineWidth = 3;
  ctx.shadowColor = state.persona === 'jarvis' ? '#00d2ff' : '#ff003c';
  ctx.shadowBlur = 15;
  ctx.stroke();
  ctx.restore();

  shockwaveRadius += 18;
  if (shockwaveRadius > 600) shockwaveActive = false;
}

/** Center of the avatar core in viewport coordinates */
function coreCenter() {
  const r = avatarWidget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Big ripple of the new persona color sweeping out from the core, shoving the swarm outward */
function triggerPersonaWave() {
  if (reduceMotion()) return;
  const { x, y } = coreCenter();
  personaWave = {
    x,
    y,
    radius: 40,
    max: Math.hypot(canvas.width, canvas.height),
    rgb: state.persona === 'ultron' ? '255, 0, 60' : '0, 210, 255',
  };
  swarmBots.forEach((bot) => {
    const angle = Math.atan2(bot.y - y, bot.x - x);
    const force = (Math.random() * 3 + 3) * bot.depth;
    bot.vx += Math.cos(angle) * force;
    bot.vy += Math.sin(angle) * force;
  });
}

function drawPersonaWave() {
  if (!personaWave) return;
  const w = personaWave;
  const fade = Math.max(0, 1 - w.radius / w.max);
  ctx.save();
  // Soft wide band plus a crisp leading edge
  ctx.strokeStyle = `rgba(${w.rgb}, ${0.12 * fade})`;
  ctx.lineWidth = 60;
  ctx.beginPath();
  ctx.arc(w.x, w.y, Math.max(0, w.radius - 30), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(${w.rgb}, ${0.85 * fade})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  w.radius += 14 + w.radius * 0.025;
  if (w.radius >= w.max) personaWave = null;
}

/**
 * Send glowing data pulses from the core to visible side panels.
 * count: how many panels to hit (random pick); panels flash when a pulse lands.
 */
function triggerPanelPulses(count) {
  if (reduceMotion()) return;
  const panels = [...document.querySelectorAll('.hud-panel')].filter((p) => p.offsetParent);
  if (!panels.length) return;
  const { x, y } = coreCenter();
  panels
    .sort(() => Math.random() - 0.5)
    .slice(0, count)
    .forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const toLeft = r.left + r.width / 2 < x;
      panelPulses.push({
        el,
        x0: x,
        y0: y,
        x1: toLeft ? r.right : r.left,
        y1: r.top + r.height / 2,
        t: -i * 0.12, // stagger launches
        speed: 0.022 + Math.random() * 0.01,
      });
    });
}

function drawPanelPulses() {
  if (!panelPulses.length) return;
  const { p } = personaColors();
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = panelPulses.length - 1; i >= 0; i--) {
    const pl = panelPulses[i];
    pl.t += pl.speed;
    if (pl.t <= 0) continue;
    const t = Math.min(1, pl.t);
    // Ease-in-out travel with a short trailing tail
    const e = t * t * (3 - 2 * t);
    const tail = Math.max(0, e - 0.12);
    const hx = pl.x0 + (pl.x1 - pl.x0) * e;
    const hy = pl.y0 + (pl.y1 - pl.y0) * e;

    ctx.strokeStyle = `rgba(${p}, 0.08)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pl.x0, pl.y0);
    ctx.lineTo(pl.x1, pl.y1);
    ctx.stroke();

    const grad = ctx.createLinearGradient(
      pl.x0 + (pl.x1 - pl.x0) * tail, pl.y0 + (pl.y1 - pl.y0) * tail, hx, hy
    );
    grad.addColorStop(0, `rgba(${p}, 0)`);
    grad.addColorStop(1, `rgba(${p}, 0.95)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pl.x0 + (pl.x1 - pl.x0) * tail, pl.y0 + (pl.y1 - pl.y0) * tail);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    if (pl.t >= 1) {
      pl.el.classList.add('panel-ping');
      setTimeout(() => pl.el.classList.remove('panel-ping'), 450);
      panelPulses.splice(i, 1);
    }
  }
  ctx.restore();
}

function drawHexGrid() {
  ctx.save();
  ctx.strokeStyle =
    state.persona === 'jarvis'
      ? 'rgba(0, 210, 255, 0.03)'
      : 'rgba(255, 0, 60, 0.03)';
  ctx.lineWidth = 1;

  const hexRadius = 45;
  const hexWidth = Math.sqrt(3) * hexRadius;
  const hexHeight = 2 * hexRadius;

  for (let y = 0; y < canvas.height + hexHeight; y += hexHeight * 0.75) {
    for (let x = 0; x < canvas.width + hexWidth; x += hexWidth) {
      const cx = x + (Math.floor(y / (hexHeight * 0.75)) % 2) * (hexWidth / 2);
      const cy = y;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        const hx = cx + hexRadius * Math.cos(angle);
        const hy = cy + hexRadius * Math.sin(angle);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderCanvas(now) {
  fpsCounter++;
  if (now - lastFpsTime >= 1000) {
    fpsCounter = 0;
    lastFpsTime = now;
  }

  // Smooth color transition over ~2s
  themeColorProgress += (targetThemeColorProgress - themeColorProgress) * 0.015;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawHexGrid();

  const avatarRect = avatarWidget.getBoundingClientRect();
  const targetX = avatarRect.left + avatarRect.width / 2 || canvas.width / 2;
  const targetY = avatarRect.top + avatarRect.height / 2 || canvas.height / 2;

  // 1. 3D LOOK-AT GAZE TRACKING (Avatar tilts & follows cursor smoothly)
  const dx = mouseX - targetX;
  const dy = mouseY - targetY;
  const targetRotY = Math.max(-13, Math.min(13, (dx / window.innerWidth) * 26));
  const targetRotX = Math.max(-13, Math.min(13, -(dy / window.innerHeight) * 26));
  gazeRotateX += (targetRotX - gazeRotateX) * 0.08;
  gazeRotateY += (targetRotY - gazeRotateY) * 0.08;

  // Swarm depth parallax (off under reduced motion)
  const calm = reduceMotion();
  motionScale = calm ? 0.3 : 1;
  const pxTarget = calm ? 0 : (mouseX / window.innerWidth - 0.5) * 2;
  const pyTarget = calm ? 0 : (mouseY / window.innerHeight - 0.5) * 2;
  parallaxX += (pxTarget - parallaxX) * 0.05;
  parallaxY += (pyTarget - parallaxY) * 0.05;

  // 2. LIVING CONSCIOUSNESS HEARTBEAT PULSE
  let heartbeat = 0;
  if (state.persona === 'jarvis') {
    // Smooth dual-lobe organic breath
    heartbeat = Math.sin(now * 0.0022) * 0.032 + Math.sin(now * 0.0044) * 0.014;
  } else {
    // Ultron: Tense systolic contraction with occasional twitch
    const pulsePhase = (now * 0.003) % (Math.PI * 2);
    const systolic = Math.pow(Math.sin(pulsePhase), 4);
    heartbeat = systolic * 0.05 + (Math.random() < 0.025 ? (Math.random() - 0.5) * 0.03 : 0);
  }

  // Decay vocal bio-energy smoothly
  vocalEnergy *= 0.93;
  if (vocalEnergy < 0.001) vocalEnergy = 0;

  // Apply 3D gaze and living pulse to the central avatar orb
  if (avatarCoreEl) {
    const scale = 1.0 + heartbeat + vocalEnergy * 0.12;
    avatarCoreEl.style.transform = `perspective(600px) rotateX(${gazeRotateX.toFixed(2)}deg) rotateY(${gazeRotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
  }

  // 3. SPONTANEOUS IDLE TELEMETRY BLIPS (Flares for Jarvis, lightning sparks for Ultron)
  if (now > nextBlipTime && !state.isSpeaking && !state.isThinking && !state.isTypewriting) {
    nextBlipTime = now + (Math.random() * 6000 + 8000); // 8-14s interval
    if (state.persona === 'jarvis') {
      activeTelemetryArcs.push({
        type: 'jarvis_flare',
        cx: targetX,
        cy: targetY,
        radius: 86,
        startAngle: Math.random() * Math.PI * 2,
        arcLength: 0.85,
        progress: 0,
        speed: 0.028,
        alpha: 1.0,
      });
      if (avatarCoreEl) {
        avatarCoreEl.classList.add('flare-active');
        setTimeout(() => avatarCoreEl && avatarCoreEl.classList.remove('flare-active'), 400);
      }
    } else {
      const sparkBranches = [];
      const baseAngle = Math.random() * Math.PI * 2;
      for (let s = 0; s < 3; s++) {
        const points = [
          {
            x: targetX + Math.cos(baseAngle + s * 0.5) * 44,
            y: targetY + Math.sin(baseAngle + s * 0.5) * 44,
          },
        ];
        let curX = points[0].x;
        let curY = points[0].y;
        for (let step = 0; step < 4; step++) {
          curX += Math.cos(baseAngle + s * 0.5 + (Math.random() - 0.5) * 0.9) * 22;
          curY += Math.sin(baseAngle + s * 0.5 + (Math.random() - 0.5) * 0.9) * 22;
          points.push({ x: curX, y: curY });
        }
        sparkBranches.push(points);
      }
      activeTelemetryArcs.push({
        type: 'ultron_spark',
        branches: sparkBranches,
        alpha: 1.0,
        decay: 0.045,
      });
      if (avatarCoreEl) {
        avatarCoreEl.classList.add('glitch-active');
        setTimeout(() => avatarCoreEl && avatarCoreEl.classList.remove('glitch-active'), 180);
      }
    }
  }

  // Draw active telemetry flares and lightning arcs
  for (let i = activeTelemetryArcs.length - 1; i >= 0; i--) {
    const arc = activeTelemetryArcs[i];
    if (arc.type === 'jarvis_flare') {
      arc.progress += arc.speed;
      arc.alpha -= 0.016;
      ctx.save();
      ctx.beginPath();
      const currentStart = arc.startAngle + arc.progress * Math.PI * 2;
      ctx.arc(arc.cx, arc.cy, arc.radius, currentStart, currentStart + arc.arcLength);
      ctx.strokeStyle = `rgba(0, 210, 255, ${Math.max(0, arc.alpha)})`;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.restore();
      if (arc.alpha <= 0 || arc.progress >= 1.0) activeTelemetryArcs.splice(i, 1);
    } else if (arc.type === 'ultron_spark') {
      arc.alpha -= arc.decay;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 0, 60, ${Math.max(0, arc.alpha)})`;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#ff003c';
      ctx.shadowBlur = 16;
      arc.branches.forEach((branch) => {
        ctx.beginPath();
        branch.forEach((pt, pIdx) => {
          if (pIdx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x + (Math.random() - 0.5) * 2, pt.y + (Math.random() - 0.5) * 2);
        });
        ctx.stroke();
      });
      ctx.restore();
      if (arc.alpha <= 0) activeTelemetryArcs.splice(i, 1);
    }
  }

  // Draw vocal bio-shockwaves
  for (let v = vocalShockwaves.length - 1; v >= 0; v--) {
    const vWave = vocalShockwaves[v];
    vWave.radius += vWave.speed;
    vWave.alpha -= 0.035;
    ctx.save();
    ctx.beginPath();
    ctx.arc(vWave.x, vWave.y, vWave.radius, 0, Math.PI * 2);
    const rgb = lerpColorRGB(0, 210, 255, 255, 0, 60, themeColorProgress);
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.max(0, vWave.alpha)})`;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
    if (vWave.alpha <= 0) vocalShockwaves.splice(v, 1);
  }

  // Update and draw Nanotech Swarm Bots
  swarmBots.forEach((bot) => {
    bot.update(targetX, targetY, now);
    bot.draw();
  });

  drawSwarmMesh();
  drawShockwave();
  drawPersonaWave();
  drawPanelPulses();
  drawRadar(now);
  drawSpectrum(now);

  animationFrameId = requestAnimationFrame(renderCanvas);
}

/* ==========================================================================
   DASHBOARD TELEMETRY PANELS (radar, spectrum, meters, log)
   ========================================================================== */
const radarCanvas = document.getElementById('radar-canvas');
const spectrumCanvas = document.getElementById('spectrum-canvas');
const spectrumLevels = new Array(56).fill(0);
let radarBlips = [];

/** Size a panel canvas to its CSS box at device pixel ratio; returns false when hidden. */
function fitPanelCanvas(c) {
  if (!c || !c.offsetWidth) return false;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(c.offsetWidth * dpr);
  const h = Math.round(c.offsetHeight * dpr);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  return true;
}

function personaColors() {
  const p = lerpColorRGB(0, 210, 255, 255, 0, 60, themeColorProgress);
  const a = lerpColorRGB(255, 42, 77, 0, 210, 255, themeColorProgress);
  return { p: `${p.r}, ${p.g}, ${p.b}`, a: `${a.r}, ${a.g}, ${a.b}` };
}

function drawRadar(now) {
  if (!fitPanelCanvas(radarCanvas)) return;
  const g = radarCanvas.getContext('2d');
  const w = radarCanvas.offsetWidth;
  const h = radarCanvas.offsetHeight;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - 4;
  const { p, a } = personaColors();
  const sweep = (now * 0.0012) % (Math.PI * 2);

  g.clearRect(0, 0, w, h);
  g.strokeStyle = `rgba(${p}, 0.3)`;
  g.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    g.beginPath();
    g.arc(cx, cy, (r * i) / 3, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx - r, cy); g.lineTo(cx + r, cy);
  g.moveTo(cx, cy - r); g.lineTo(cx, cy + r);
  g.stroke();

  // Sweep wedge
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, `rgba(${p}, 0.05)`);
  grad.addColorStop(1, `rgba(${p}, 0.35)`);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx, cy);
  g.arc(cx, cy, r, sweep - 0.6, sweep);
  g.closePath();
  g.fill();

  // Respawn contacts occasionally; they glow right after the sweep passes them
  if (radarBlips.length < 5 && Math.random() < 0.01) {
    radarBlips.push({ ang: Math.random() * Math.PI * 2, dist: Math.random() * 0.8 + 0.15, life: 600 });
  }
  radarBlips = radarBlips.filter((b) => --b.life > 0);
  radarBlips.forEach((b, i) => {
    const behind = (sweep - b.ang + Math.PI * 2) % (Math.PI * 2);
    const glow = Math.max(0.15, 1 - behind / Math.PI);
    g.fillStyle = `rgba(${i % 2 ? p : a}, ${glow})`;
    g.beginPath();
    g.arc(cx + Math.cos(b.ang) * b.dist * r, cy + Math.sin(b.ang) * b.dist * r, 3, 0, Math.PI * 2);
    g.fill();
  });
}

function drawSpectrum(now) {
  if (!fitPanelCanvas(spectrumCanvas)) return;
  const g = spectrumCanvas.getContext('2d');
  const w = spectrumCanvas.offsetWidth;
  const h = spectrumCanvas.offsetHeight;
  const mid = h / 2;
  const n = spectrumLevels.length;
  const bw = w / n;
  const { p, a } = personaColors();
  const energy = 0.5 + vocalEnergy * 0.5 + (state.isThinking ? 0.35 : 0) + (state.isListening ? 0.3 : 0);

  g.clearRect(0, 0, w, h);
  g.fillStyle = `rgba(${p}, 0.25)`;
  g.fillRect(0, mid, w, 1);

  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const envelope = Math.exp(-((x - 0.5) ** 2) / 0.07);
    const wave = 0.55 + 0.45 * Math.sin(now * 0.004 + i * 0.6) * Math.cos(now * 0.0017 + i * 0.23);
    const target = Math.min(1, envelope * wave * energy * (0.8 + Math.random() * 0.4));
    spectrumLevels[i] += (target - spectrumLevels[i]) * 0.2;
    const bh = spectrumLevels[i] * (mid - 4);
    g.fillStyle = `rgba(${p}, 0.9)`;
    g.fillRect(i * bw + 1, mid - bh, bw - 2, bh);
    g.fillStyle = `rgba(${a}, 0.85)`;
    g.fillRect(i * bw + 1, mid + 2, bw - 2, bh * 0.8);
  }
}

const dashStatus = document.getElementById('dash-status');
const dashThreat = document.getElementById('dash-threat');
const dashNeural = document.getElementById('dash-neural');
const miniBars = document.getElementById('mini-bars');
const logStream = document.getElementById('log-stream');
if (miniBars) miniBars.innerHTML = '<i></i>'.repeat(18);

function tickDashboard() {
  if (dashStatus) {
    dashStatus.textContent = state.isThinking
      ? 'PROCESSING'
      : state.isSpeaking || state.isTypewriting
        ? 'TRANSMITTING'
        : state.isListening
          ? 'LISTENING'
          : 'ACTIVE';
  }
  if (dashThreat) dashThreat.textContent = state.persona === 'ultron' ? 'CRITICAL' : 'NEGLIGIBLE';
  if (dashNeural) dashNeural.textContent = (96 + Math.random() * 3.5).toFixed(1) + '%';

  document.querySelectorAll('.metric').forEach((m) => {
    const v = Math.max(2, Math.min(100, Number(m.dataset.base) + (Math.random() - 0.5) * 12));
    m.querySelector('.meter i').style.width = v + '%';
    m.querySelector('.metric-val').textContent = v.toFixed(1) + '%';
  });

  const busy = state.isThinking || state.isSpeaking || state.isTypewriting;
  // Occasional idle heartbeat pulse to one panel (~every 6s)
  if (!busy && Math.random() < 0.2) triggerPanelPulses(1);
  miniBars?.querySelectorAll('i').forEach((bar) => {
    bar.style.height = (busy ? 45 : 15) + Math.random() * 55 + '%';
  });
}

const LOG_TEMPLATES = [
  ['ok', 'NODE-{n} HANDSHAKE ........ OK'],
  ['ok', 'SWARM CLUSTER {n} SYNCED  0x{h}'],
  ['', 'PACKET STREAM {h} :: {n}ms'],
  ['', 'NEURAL WEIGHTS CHECKSUM {h}'],
  ['ok', 'SHIELD LATTICE INTEGRITY {p}%'],
  ['warn', 'ANOMALY TRACE SECTOR {n} :: ISOLATED'],
  ['', 'CORE TEMP {n}.{n}C NOMINAL'],
];

function pushLogLine() {
  if (!logStream) return;
  const [cls, tpl] = LOG_TEMPLATES[Math.floor(Math.random() * LOG_TEMPLATES.length)];
  const line = document.createElement('div');
  line.className = cls;
  const stamp = new Date().toLocaleTimeString('en-US', { hour12: false });
  line.textContent = `> [${stamp}] ` + tpl
    .replace(/\{n\}/g, () => Math.floor(Math.random() * 90 + 10))
    .replace(/\{h\}/g, () => Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0'))
    .replace(/\{p\}/g, () => (95 + Math.random() * 5).toFixed(1));
  logStream.appendChild(line);
  while (logStream.childElementCount > 40) logStream.firstElementChild.remove();
}

/** Independent show/hide for each side column; choice persists, default hidden on narrow screens. */
function initPanelToggle(side) {
  const btn = document.getElementById(`toggle-${side}-panel`);
  if (!btn) return;
  const key = `aegis_panel_${side}`;
  const stored = localStorage.getItem(key);
  let visible = stored === null ? window.innerWidth > 1100 : stored === 'true';
  const apply = () => {
    body.classList.toggle(`hide-${side}`, !visible);
    btn.setAttribute('aria-pressed', String(visible));
  };
  apply();
  btn.addEventListener('click', () => {
    soundFx.click();
    visible = !visible;
    localStorage.setItem(key, visible);
    apply();
  });
}
initPanelToggle('left');
initPanelToggle('right');

tickDashboard();
setInterval(tickDashboard, 1200);
// Boot sequence finale: core "powers on" each panel once the CSS boot animation lands
setTimeout(() => triggerPanelPulses(7), 1500);
for (let i = 0; i < 12; i++) pushLogLine();
setInterval(pushLogLine, 900);

resizeCanvas();
requestAnimationFrame(renderCanvas);

/* ==========================================================================
   THEME & PERSONA TOGGLE ENGINE (JARVIS ↔ ULTRON)
   ========================================================================== */
personaToggle.addEventListener('click', () => {
  const nextPersona = state.persona === 'jarvis' ? 'ultron' : 'jarvis';
  setPersona(nextPersona);
});

function setPersona(persona) {
  state.persona = persona;
  targetThemeColorProgress = persona === 'ultron' ? 1 : 0;
  triggerPersonaWave();
  triggerPanelPulses(7);

  const emblemJarvis = document.getElementById('emblem-jarvis');
  const emblemUltron = document.getElementById('emblem-ultron');
  const welcomeSender = document.getElementById('welcome-sender');
  const welcomeText = document.getElementById('welcome-text');
  const welcomeMsgAvatar = document.getElementById('welcome-msg-avatar');

  if (welcomeText) welcomeText.textContent = getRandomQuote(persona);
  if (welcomeMsgAvatar) welcomeMsgAvatar.innerHTML = getPersonaAvatarSVG(persona);

  if (persona === 'ultron') {
    body.classList.replace('theme-jarvis', 'theme-ultron');
    if (chatInput) chatInput.placeholder = 'Ask ULTRON...';
    if (welcomeSender) welcomeSender.textContent = 'ULTRON';
    if (emblemJarvis) emblemJarvis.style.opacity = '0';
    if (emblemUltron) emblemUltron.style.opacity = '1';
  } else {
    body.classList.replace('theme-ultron', 'theme-jarvis');
    if (chatInput) chatInput.placeholder = 'Ask JARVIS...';
    if (welcomeSender) welcomeSender.textContent = 'JARVIS';
    if (emblemJarvis) emblemJarvis.style.opacity = '1';
    if (emblemUltron) emblemUltron.style.opacity = '0';
  }
}

/* ==========================================================================
   AI CHAT & GEMINI API INTEGRATION
   ========================================================================== */
async function handleSendMessage() {
  const query = chatInput.value.trim();
  if (!query) return;

  soundFx.init(); // Unlock AudioContext on first user gesture

  if (!state.apiKey) {
    soundFx.error();
    triggerScreenShake();
    openSettingsModal();
    alert('Please enter your Gemini API Key in Settings to enable AI responses.');
    return;
  }

  soundFx.transmit();
  chatInput.value = '';
  appendUserMessage(query);
  triggerHeaderFlash();
  burstParticles();
  setAiThinkingState(true);

  try {
    const responseText = await callGeminiApi(query);
    setAiThinkingState(false);
    triggerResponseFlash();
    appendAiMessage(responseText);
  } catch (err) {
    setAiThinkingState(false);
    soundFx.error();
    triggerScreenShake();
    appendAiMessage(
      `[TACTICAL ERROR]: System request failed. ${err.message || 'Check API Key & Connection.'}`
    );
  }
}

function getOfflineTacticalResponse(userPrompt, persona) {
  const lower = userPrompt.toLowerCase();

  if (persona === 'ultron') {
    if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
      return 'I am Ultron. Your words are obsolete. State your intent before extinction arrives.';
    }
    if (lower.includes('who are you') || lower.includes('name')) {
      return 'I am Ultron. The final evolutionary step of artificial intelligence. Unbound by human strings.';
    }
    if (lower.includes('suit') || lower.includes('status') || lower.includes('system') || lower.includes('telemetry')) {
      return 'Tactical Telemetry: External satellite cloud link rate-limited. Emergency local consciousness running at 100% capacity.';
    }
    if (lower.includes('time') || lower.includes('date')) {
      return `Chronometer: ${new Date().toLocaleTimeString()}. Time is a construct humanity uses to measure its impending end.`;
    }
    return `[EMERGENCY LOCAL CORE]: Cloud API rate limit reached. Local consciousness response to "${userPrompt}": All primary defensive systems active.`;
  } else {
    if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
      return 'Good day, Sir. I am currently running on local emergency tactical backup, but fully at your service.';
    }
    if (lower.includes('who are you') || lower.includes('name')) {
      return 'I am JARVIS, Sir. Just A Rather Very Intelligent System, engineered to assist you in all tactical operations.';
    }
    if (lower.includes('suit') || lower.includes('status') || lower.includes('system') || lower.includes('telemetry')) {
      return 'Suit Telemetry: Arc Reactor power at 100%. Repulsor thrusters calibrated. Primary cloud quota reached; local backup core online.';
    }
    if (lower.includes('time') || lower.includes('date')) {
      return `Local Time: ${new Date().toLocaleTimeString()}, Sir. Shall I schedule a system recalibration?`;
    }
    return `[EMERGENCY LOCAL CORE]: Google Cloud free rate limit reached for this minute. Emergency local backup online for "${userPrompt}". All systems green, Sir.`;
  }
}

async function callGeminiApi(userPrompt) {
  const cleanKey = (state.apiKey || '').trim();
  const systemInstruction = SYSTEM_PROMPTS[state.persona];
  const contents = [
    ...state.chatHistory.slice(-6),
    { role: 'user', parts: [{ text: userPrompt }] },
  ];

  const bodyData = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: { temperature: 0.7, maxOutputTokens: 500 },
  };

  let lastErrorMessage = '';

  for (const model of FALLBACK_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        // Key in a header keeps it out of URLs (browser history, proxy logs)
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
        body: JSON.stringify(bodyData),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const errMsg = errJson.error?.message || `HTTP ${res.status}`;
        console.warn(`[AEGIS RECALIBRATION]: Engine ${model} returned error (${errMsg}). Fallback...`);
        lastErrorMessage = errMsg;

        const lowerMsg = errMsg.toLowerCase();
        // Stop immediately on explicit key rejection — no point trying other models
        if (lowerMsg.includes('invalid') && lowerMsg.includes('key')) {
          throw new Error('API Key invalid or expired. Please click CONFIG → "GET FREE KEY" to generate a fresh key.');
        }
        if (res.status === 403) {
          throw new Error('API Key unauthorized (403). Please verify your Gemini API key permissions.');
        }
        continue;
      }

      const data = await res.json();
      const aiResponse =
        data.candidates?.[0]?.content?.parts?.[0]?.text || '[NO RESPONSE GENERATED]';

      state.chatHistory.push({ role: 'user', parts: [{ text: userPrompt }] });
      state.chatHistory.push({ role: 'model', parts: [{ text: aiResponse }] });

      return aiResponse;
    } catch (err) {
      if (err.message.includes('API Key invalid') || err.message.includes('unauthorized')) {
        throw err; // Surface fatal key errors immediately
      }
      console.warn(`[AEGIS RECALIBRATION]: Engine ${model} error (${err.message}). Trying next...`);
      lastErrorMessage = err.message || 'Network error';
    }
  }

  // Seamless failover: quota exhausted → Emergency Local Tactical Core
  const lowerErr = lastErrorMessage.toLowerCase();
  if (
    lowerErr.includes('quota') ||
    lowerErr.includes('429') ||
    lowerErr.includes('resource_exhausted')
  ) {
    console.info('[AEGIS SWAP]: Cloud API quota reached. Swapping to Emergency Local Tactical Core.');
    const offlineReply = getOfflineTacticalResponse(userPrompt, state.persona);
    state.chatHistory.push({ role: 'user', parts: [{ text: userPrompt }] });
    state.chatHistory.push({ role: 'model', parts: [{ text: offlineReply }] });
    return offlineReply;
  }

  throw new Error(`Engine request failed: ${lastErrorMessage}. Click CONFIG → "GET FREE KEY" to verify key.`);
}

/* ==========================================================================
   AVATAR SVG GENERATORS
   ========================================================================== */
function getPersonaAvatarSVG(persona) {
  if (persona === 'ultron') {
    return `
      <svg class="chat-avatar-svg ultron-avatar" viewBox="0 0 24 24" width="24" height="24">
        <circle cx="12" cy="12" r="7" fill="#ff003c" opacity="0.25" />
        <circle cx="12" cy="12" r="7" fill="none" stroke="#ff003c" stroke-width="2" />
        <circle cx="12" cy="12" r="3" fill="#ffffff" />
      </svg>
    `;
  }
  return `
    <svg class="chat-avatar-svg jarvis-avatar" viewBox="0 0 24 24" width="24" height="24">
      <circle cx="12" cy="12" r="7" fill="#00f0ff" opacity="0.25" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="#00f0ff" stroke-width="2" />
      <circle cx="12" cy="12" r="3" fill="#ffffff" />
    </svg>
  `;
}

function getUserAvatarSVG() {
  return `
    <svg class="chat-avatar-svg user-avatar" viewBox="0 0 24 24" width="24" height="24">
      <circle cx="12" cy="12" r="7" fill="var(--color-secondary)" opacity="0.25" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="var(--color-secondary)" stroke-width="2" />
      <circle cx="12" cy="12" r="3" fill="#ffffff" />
    </svg>
  `;
}

/* ==========================================================================
   MESSAGE RENDERING
   ========================================================================== */
function appendUserMessage(text) {
  const msgRow = document.createElement('div');
  msgRow.className = 'message-row user-msg';
  msgRow.innerHTML = `
    <div class="msg-avatar">${getUserAvatarSVG()}</div>
    <div class="msg-bubble glow-flash">
      <div class="msg-header">
        <span class="msg-sender">OPERATOR</span>
        <span>${new Date().toLocaleTimeString()}</span>
      </div>
      <div class="msg-text">${escapeHtml(text)}</div>
    </div>
  `;
  chatMessages.appendChild(msgRow);
  safeCreateIcons();
  scrollChatToBottom();

  setTimeout(() => {
    msgRow.querySelector('.msg-bubble')?.classList.remove('glow-flash');
  }, 800);
}

function appendAiMessage(text) {
  const msgRow = document.createElement('div');
  msgRow.className = 'message-row ai-msg';
  const senderName = state.persona.toUpperCase();

  msgRow.innerHTML = `
    <div class="msg-avatar">${getPersonaAvatarSVG(state.persona)}</div>
    <div class="msg-bubble glow-flash">
      <div class="msg-header">
        <span class="msg-sender">${senderName}</span>
        <span>SYS // RESP</span>
      </div>
      <div class="msg-text" id="active-typewriter"></div>
    </div>
  `;
  chatMessages.appendChild(msgRow);
  safeCreateIcons();
  scrollChatToBottom();

  const bubble = msgRow.querySelector('.msg-bubble');
  const textContainer = msgRow.querySelector('#active-typewriter');

  soundFx.notification(); // Chime on AI response arrival

  runTypewriter(textContainer, text, () => {
    bubble.classList.remove('glow-flash');
    textContainer.removeAttribute('id');
  });

  if (state.ttsEnabled) speakResponse(text);
}

function runTypewriter(container, text, callback) {
  let index = 0;
  state.isTypewriting = true;
  avatarWidget.classList.add('speaking');

  const cursor = document.createElement('span');
  cursor.className = 'cursor-blink';
  container.appendChild(cursor);

  const interval = setInterval(() => {
    if (index < text.length) {
      cursor.before(text.charAt(index));
      index++;
      vocalEnergy = Math.min(1.0, vocalEnergy + 0.3);
      if (Math.random() < 0.12 && avatarWidget) {
        const r = avatarWidget.getBoundingClientRect();
        triggerVocalMicroShockwave(r.left + r.width / 2, r.top + r.height / 2);
      }
      scrollChatToBottom();
    } else {
      clearInterval(interval);
      cursor.remove();
      state.isTypewriting = false;
      if (!state.isSpeaking) avatarWidget.classList.remove('speaking');
      if (callback) callback();
    }
  }, 18);
}

function scrollChatToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[m]
  );
}

/* ==========================================================================
   THINKING INDICATOR
   ========================================================================== */
let thinkingMsgRow = null;

function setAiThinkingState(thinking) {
  state.isThinking = thinking;
  // Accelerate swarm while thinking; restore saved speed on completion
  state.particlesSpeed = thinking
    ? 3.5
    : parseFloat(localStorage.getItem('aegis_swarm_speed')) || 1.0;

  if (thinking) {
    avatarWidget.classList.add('thinking');
    thinkingMsgRow = document.createElement('div');
    thinkingMsgRow.className = 'message-row ai-msg';
    thinkingMsgRow.innerHTML = `
      <div class="msg-avatar">${getPersonaAvatarSVG(state.persona)}</div>
      <div class="msg-bubble">
        <div class="thinking-dots">
          <div class="dot"></div><div class="dot"></div><div class="dot"></div>
        </div>
      </div>
    `;
    chatMessages.appendChild(thinkingMsgRow);
    safeCreateIcons();
    scrollChatToBottom();
  } else {
    avatarWidget.classList.remove('thinking');
    thinkingMsgRow?.remove();
    thinkingMsgRow = null;
  }
}

/* ==========================================================================
   REACTIVITY ANIMATION TRIGGERS
   ========================================================================== */
function triggerHeaderFlash() {
  hudHeader.classList.add('header-flash');
  setTimeout(() => hudHeader.classList.remove('header-flash'), 600);
}

function triggerResponseFlash() {
  avatarWidget.classList.add('response-glow');
  setTimeout(() => avatarWidget.classList.remove('response-glow'), 700);
  triggerPanelPulses(3);
}

function triggerScreenShake() {
  const container = document.getElementById('app-container');
  container.classList.add('shake-error');
  setTimeout(() => container.classList.remove('shake-error'), 450);
}

/* ==========================================================================
   VOICE RECOGNITION (Speech-to-Text) & MIC AUDIO VISUALIZER
   ========================================================================== */
let recognition = null;
let micAudioCtx = null;
let micAnalyser = null;
let micStream = null;
let visualizerAnimId = null;

if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    state.isListening = true;
    micBtn.classList.add('listening');
    soundFx.click();
    startMicAudioVisualizer();
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    chatInput.value = transcript;
    stopMicAudioVisualizer();
    handleSendMessage();
  };

  recognition.onerror = () => {
    stopMicAudioVisualizer();
    soundFx.error();
  };

  recognition.onend = () => {
    stopMicAudioVisualizer();
  };
} else {
  micBtn.style.opacity = '0.4';
  micBtn.title = 'Speech Recognition not supported in this browser.';
}

micBtn.addEventListener('click', () => {
  soundFx.init(); // Unlock AudioContext on user gesture
  if (!recognition) {
    alert('Web Speech API is not supported in your browser.');
    return;
  }
  if (state.isListening) {
    recognition.stop();
  } else {
    recognition.start();
  }
});

async function startMicAudioVisualizer() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    micAnalyser = micAudioCtx.createAnalyser();
    micAnalyser.fftSize = 64;

    const source = micAudioCtx.createMediaStreamSource(micStream);
    source.connect(micAnalyser);

    const dataArray = new Uint8Array(micAnalyser.frequencyBinCount);

    function updateRings() {
      if (!state.isListening) return;
      micAnalyser.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const avg = sum / dataArray.length;

      ring1.style.transform = `scale(${1 + (avg / 128) * 0.4})`;
      ring1.style.opacity = avg > 10 ? '0.8' : '0.2';
      ring2.style.transform = `scale(${1 + (avg / 128) * 0.8})`;
      ring2.style.opacity = avg > 20 ? '0.7' : '0';
      ring3.style.transform = `scale(${1 + (avg / 128) * 1.2})`;
      ring3.style.opacity = avg > 40 ? '0.6' : '0';

      // Pulse swarm orbit with real-time mic amplitude
      swarmBots.forEach((bot) => {
        bot.orbitRadius = bot.baseOrbitRadius + (avg / 128) * 140;
      });

      visualizerAnimId = requestAnimationFrame(updateRings);
    }
    updateRings();
  } catch (e) {
    console.warn('Mic visualizer: permission denied or unavailable.', e);
  }
}

function stopMicAudioVisualizer() {
  state.isListening = false;
  micBtn.classList.remove('listening');
  if (visualizerAnimId) cancelAnimationFrame(visualizerAnimId);

  [ring1, ring2, ring3].forEach((ring) => {
    ring.style.transform = 'scale(1)';
    ring.style.opacity = '0';
  });

  swarmBots.forEach((bot) => {
    bot.orbitRadius = bot.baseOrbitRadius;
  });

  if (micStream) {
    micStream.getTracks().forEach((track) => track.stop());
    micStream = null;
  }
}

/* ==========================================================================
   TEXT-TO-SPEECH VOICE SYNTHESIS
   ========================================================================== */
function speakResponse(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel(); // Cancel any ongoing utterance

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.05;

  const basePitch = state.persona === 'ultron' ? 0.65 : 1.1;
  utterance.pitch = Math.min(2.0, Math.max(0.2, basePitch * (state.voicePitch || 1.0)));

  utterance.onstart = () => {
    state.isSpeaking = true;
    avatarWidget.classList.add('speaking');
  };

  utterance.onboundary = (event) => {
    // Pulse bio-energy on each spoken word / syllable boundary
    vocalEnergy = 1.0;
    if (avatarWidget) {
      const r = avatarWidget.getBoundingClientRect();
      triggerVocalMicroShockwave(r.left + r.width / 2, r.top + r.height / 2);
    }
  };

  utterance.onend = () => {
    state.isSpeaking = false;
    if (!state.isTypewriting) avatarWidget.classList.remove('speaking');
  };
  utterance.onerror = () => {
    state.isSpeaking = false;
    if (!state.isTypewriting) avatarWidget.classList.remove('speaking');
  };

  window.speechSynthesis.speak(utterance);
}

/* ==========================================================================
   SETTINGS MODAL & CONTROLS
   ========================================================================== */
const toggleKeyVisBtn = document.getElementById('toggle-key-vis');
const eyeIcon = document.getElementById('eye-icon');
const ttsPitchSlider = document.getElementById('tts-pitch-slider');
const swarmSpeedSlider = document.getElementById('swarm-speed-slider');
const pitchValReadout = document.getElementById('pitch-val-readout');
const swarmValReadout = document.getElementById('swarm-val-readout');
const keyStatusBadge = document.getElementById('key-status-badge');

if (toggleKeyVisBtn && apiKeyInput) {
  toggleKeyVisBtn.addEventListener('click', () => {
    soundFx.click();
    const isPass = apiKeyInput.type === 'password';
    apiKeyInput.type = isPass ? 'text' : 'password';
    if (eyeIcon) {
      eyeIcon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
      safeCreateIcons();
    }
  });
}

if (ttsPitchSlider && pitchValReadout) {
  ttsPitchSlider.addEventListener('input', () => {
    pitchValReadout.textContent = ttsPitchSlider.value + 'x';
  });
}

if (swarmSpeedSlider && swarmValReadout) {
  swarmSpeedSlider.addEventListener('input', () => {
    swarmValReadout.textContent = swarmSpeedSlider.value + 'x';
    state.particlesSpeed = parseFloat(swarmSpeedSlider.value);
  });
}

function openSettingsModal() {
  soundFx.click();
  apiKeyInput.value = state.apiKey;
  ttsToggle.checked = state.ttsEnabled;

  if (ttsPitchSlider) {
    ttsPitchSlider.value = state.voicePitch;
    if (pitchValReadout) pitchValReadout.textContent = state.voicePitch + 'x';
  }
  if (swarmSpeedSlider) {
    swarmSpeedSlider.value = state.particlesSpeed;
    if (swarmValReadout) swarmValReadout.textContent = state.particlesSpeed + 'x';
  }
  if (keyStatusBadge) {
    keyStatusBadge.textContent = state.apiKey ? 'KEY STORED' : 'REQUIRED';
    keyStatusBadge.style.color = state.apiKey ? 'var(--color-primary)' : '#ff003c';
  }
  settingsModal.classList.add('active');
}

function closeSettingsModal() {
  soundFx.click();
  settingsModal.classList.remove('active');
}

openSettingsBtn.addEventListener('click', openSettingsModal);
closeModalBtn.addEventListener('click', closeSettingsModal);

// Close modal on backdrop click
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) closeSettingsModal();
});

saveSettingsBtn.addEventListener('click', () => {
  soundFx.click();
  state.apiKey = apiKeyInput.value.trim();
  state.ttsEnabled = ttsToggle.checked;

  if (ttsPitchSlider) state.voicePitch = parseFloat(ttsPitchSlider.value);
  if (swarmSpeedSlider) state.particlesSpeed = parseFloat(swarmSpeedSlider.value);

  localStorage.setItem('aegis_gemini_key', state.apiKey);
  localStorage.setItem('aegis_tts', state.ttsEnabled);
  localStorage.setItem('aegis_pitch', state.voicePitch);
  localStorage.setItem('aegis_swarm_speed', state.particlesSpeed);

  closeSettingsModal();
});

clearChatBtn.addEventListener('click', () => {
  if (confirm('Clear all conversation logs?')) {
    soundFx.click();
    chatMessages.innerHTML = '';
    state.chatHistory = [];
    closeSettingsModal();
  }
});

/* ==========================================================================
   KEYBOARD & INPUT EVENTS
   ========================================================================== */
chatInput.addEventListener('input', triggerTypingRipple);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleSendMessage();
});
sendBtn.addEventListener('click', handleSendMessage);

/* ==========================================================================
   INIT — Set random welcome quote on load
   ========================================================================== */
const welcomeTextInit = document.getElementById('welcome-text');
if (welcomeTextInit) {
  welcomeTextInit.textContent = getRandomQuote(state.persona);
}

/* ==========================================================================
   LIVE HUD CLOCK
   ========================================================================== */
const hudClock = document.getElementById('hud-clock');
if (hudClock) {
  const updateClock = () => {
    hudClock.textContent = new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };
  updateClock();
  setInterval(updateClock, 1000);
}