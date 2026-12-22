// Main entry point: fixed-timestep RAF loop, preloader screen, FSM + simulation wiring.

import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  FIXED_DT,
  MAX_RAW_DT,
  MAX_STEPS_PER_FRAME,
  PALETTE,
  getNextLevelId,
} from './config.js';
import { GameStateMachine, GAME_STATES } from './stateMachine.js';
import { InputManager } from './input.js';
import { AssetStore } from './assets.js';
import { GameSimulation } from './simulation.js';
import { AudioEngine } from './audio.js';
import { ParticlePool } from './particles.js';
import { GameRenderer } from './renderer.js';
import { GameHud } from './hud.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const assets = new AssetStore();
const particles = new ParticlePool(260);
const audio = new AudioEngine();
const fsm = new GameStateMachine(GAME_STATES.MENU);
const input = new InputManager(canvas);
const sim = new GameSimulation(1);
const renderer = new GameRenderer(assets, particles);
const hud = new GameHud(assets);

let loading = true;
let loadProgress = 0;
let lastFrameTime = performance.now();
let accumulator = 0;
let totalTime = 0;
let ventParticleTimer = 0;
let hitStopTimer = 0;
let transitionFade = 0;

function startLevel(levelId) {
  audio.unlock();
  sim.reset(levelId);
  particles.clear();
  input.clearBuffers();
  renderer.shakeTrauma = 0;
  renderer.eruptionFlash = 0;
  hud.resetVisuals(sim.pressure);
  hitStopTimer = 0;
  transitionFade = 1;
  audio.setVenting(false);
  fsm.transition(GAME_STATES.PLAYING);
}

function restartCurrentLevel() {
  startLevel(sim.levelId);
}

fsm.onChange((next) => {
  input.clearBuffers();
  if (next !== GAME_STATES.PLAYING) {
    audio.setVenting(false);
  }
});

// Unlock Web Audio lazily on first user gesture
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

function handleButtonAction(btnId) {
  audio.unlock();
  switch (btnId) {
    case 'play_l1':
      startLevel(1);
      break;
    case 'play_l2':
      startLevel(2);
      break;
    case 'play_l3':
      startLevel(3);
      break;
    case 'next_level': {
      const nextId = getNextLevelId(sim.levelId);
      if (nextId !== null) startLevel(nextId);
      break;
    }
    case 'resume':
      fsm.transition(GAME_STATES.PLAYING);
      break;
    case 'restart':
      restartCurrentLevel();
      break;
    case 'menu':
      audio.setVenting(false);
      fsm.transition(GAME_STATES.MENU);
      break;
    case 'pause':
      if (fsm.is(GAME_STATES.PLAYING)) {
        fsm.transition(GAME_STATES.PAUSED);
      } else if (fsm.is(GAME_STATES.PAUSED)) {
        fsm.transition(GAME_STATES.PLAYING);
      }
      break;
    case 'mute':
      audio.toggleMute();
      break;
    default:
      break;
  }
}

function processSimEvents() {
  const events = sim.drainEvents();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'tilt') {
      audio.playTilt(ev.speed);
    } else if (ev.type === 'limit') {
      audio.playLimitStop();
    } else if (ev.type === 'switchMirror') {
      audio.playSwitchMirror();
    } else if (ev.type === 'prismRotate') {
      audio.playPrismRotate();
    } else if (ev.type === 'prismActivate') {
      audio.playPrismActivate();
      particles.spawnSparkBurst(ev.x, ev.y, 14, PALETTE.safe);
    } else if (ev.type === 'prismBlocked') {
      audio.playPrismBlocked();
    } else if (ev.type === 'warning') {
      audio.playWarning();
      renderer.addShake(0.22);
    } else if (ev.type === 'eruption') {
      audio.playEruption();
      renderer.addShake(0.75);
      renderer.triggerEruptionFlash(ev.x, ev.y, 0.85);
      hitStopTimer = 0.06; // crisp 60ms eruption hit-stop
      particles.spawnSteamBurst(ev.x, ev.y, 22);
    } else if (ev.type === 'milestone') {
      audio.playMilestone(ev.stage);
      particles.spawnSparkBurst(ev.x, ev.y, ev.stage === 4 ? 22 : 10, PALETTE.sunbeam);
    } else if (ev.type === 'win') {
      audio.playWin();
      for (const r of sim.receivers) {
        particles.spawnSparkBurst(r.x, r.y, 28, PALETTE.sunbeam);
      }
      fsm.transition(GAME_STATES.WON);
    } else if (ev.type === 'lose') {
      audio.playLose();
      renderer.addShake(1.0);
      for (const g of sim.geysers) {
        particles.spawnSteamBurst(g.x, g.groundY, 32);
      }
      fsm.transition(GAME_STATES.LOST);
    }
  }
}

function fixedUpdate(dt) {
  input.advanceTime(dt);

  // Global mute toggle
  if (input.consume('mute')) {
    audio.toggleMute();
  }

  // Handle clicks on HUD buttons or Level 2 mirror selection
  const click = input.consumeClick();
  if (click) {
    const btnId = hud.hitTest(click.x, click.y);
    if (btnId) {
      handleButtonAction(btnId);
      return;
    }
    if (fsm.is(GAME_STATES.PLAYING) && sim.mirrors.length > 1) {
      for (let i = 0; i < sim.mirrors.length; i++) {
        const m = sim.mirrors[i];
        if (Math.hypot(click.x - m.x, click.y - m.y) < 92) {
          if (sim.activeMirrorIndex !== i) {
            sim.setActiveMirror(i);
            audio.playSwitchMirror();
          }
          break;
        }
      }
    }
  }

  // Keyboard shortcuts by state
  if (fsm.is(GAME_STATES.MENU)) {
    if (input.consume('confirm') || input.isHeld('vent')) {
      input.held.set('vent', false); // prevent immediate venting on start
      startLevel(1);
    }
    particles.update(dt);
    return;
  }

  if (input.consume('restart')) {
    restartCurrentLevel();
    return;
  }

  if (input.consume('pause')) {
    if (fsm.is(GAME_STATES.PLAYING)) {
      fsm.transition(GAME_STATES.PAUSED);
    } else if (fsm.is(GAME_STATES.PAUSED)) {
      fsm.transition(GAME_STATES.PLAYING);
    }
    return;
  }

  if (fsm.is(GAME_STATES.PAUSED)) {
    return;
  }

  if (fsm.is(GAME_STATES.WON) || fsm.is(GAME_STATES.LOST)) {
    particles.update(dt);
    renderer.updateShake(dt);
    return;
  }

  // Brief hit-stop freeze on eruption impact (keeps particles/shake alive for punchy feel)
  if (hitStopTimer > 0) {
    hitStopTimer = Math.max(0, hitStopTimer - dt);
    particles.update(dt * 0.35);
    renderer.updateShake(dt);
    return;
  }

  // Level 3 Q/E separation: Q rotates the optical prism clockwise (+5 deg); E switches mirrors.
  // Levels 1 & 2 preserve their original Q/E mirror switching behavior.
  const isPrismLevel = Boolean(sim.prism);
  const qPressed = input.consume('switchPrev');
  const ePressed = input.consume('switchNext');

  // PLAYING state fixed-step simulation
  const inputState = {
    inputMode: input.inputMode,
    tiltAxis: input.getTiltAxis(),
    mouseTarget: input.inputMode === 'mouse' ? { x: input.mouseX, y: input.mouseY } : null,
    vent: input.isHeld('vent'),
    switchPrev: isPrismLevel ? false : qPressed,
    switchNext: ePressed,
    rotatePrism: isPrismLevel && qPressed ? 1 : 0,
  };

  sim.step(dt, inputState);
  audio.setVenting(sim.venting && fsm.is(GAME_STATES.PLAYING));
  processSimEvents();

  // Ambient steam wisps when venting or warning
  ventParticleTimer += dt;
  if (ventParticleTimer >= 0.06) {
    ventParticleTimer = 0;
    for (const g of sim.geysers) {
      if (sim.venting) {
        particles.spawn(
          g.x + (Math.random() - 0.5) * 40,
          g.groundY - 12,
          (Math.random() - 0.5) * 50,
          -90 - Math.random() * 60,
          12 + Math.random() * 10,
          20,
          0.65,
          0.42,
          PALETTE.steam,
        );
      } else if (g.state === 'warning') {
        particles.spawn(
          g.x + (Math.random() - 0.5) * 60,
          g.groundY - 4,
          (Math.random() - 0.5) * 28,
          -70 - Math.random() * 50,
          8 + Math.random() * 8,
          16,
          0.55,
          0.45,
          '#FFD36B',
        );
      } else if (Math.random() < 0.25) {
        // Subtle ambient geothermal wisps rising from calm vents
        particles.spawn(
          g.x + (Math.random() - 0.5) * 32,
          g.groundY - 14,
          (Math.random() - 0.5) * 14,
          -24 - Math.random() * 20,
          7 + Math.random() * 6,
          12,
          1.2 + Math.random() * 0.5,
          0.18,
          PALETTE.steam,
        );
      }
    }

    // Golden energy sparks orbiting/rising around actively charging receivers
    for (const r of sim.receivers) {
      if (r.charging) {
        const ang = Math.random() * Math.PI * 2;
        const rad = r.radius * (0.55 + Math.random() * 0.45);
        particles.spawn(
          r.x + Math.cos(ang) * rad,
          r.y - 14 + Math.sin(ang) * rad,
          (Math.random() - 0.5) * 22,
          -28 - Math.random() * 34,
          2.2 + Math.random() * 2.4,
          -1.5,
          0.45 + Math.random() * 0.3,
          0.82,
          Math.random() > 0.35 ? PALETTE.sunbeam : PALETTE.safe,
        );
      }
    }
  }

  particles.update(dt);
  renderer.updateShake(dt);
}

function renderLoadingScreen() {
  ctx.fillStyle = PALETTE.rock;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.fillStyle = PALETTE.sunbeam;
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GEYSER CATOPTRIC', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.44);

  const bw = 360;
  const bh = 16;
  const bx = (CANVAS_WIDTH - bw) * 0.5;
  const by = CANVAS_HEIGHT * 0.53;
  ctx.fillStyle = PALETTE.rockDeep;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = PALETTE.safe;
  ctx.fillRect(bx, by, bw * loadProgress, bh);
  ctx.strokeStyle = PALETTE.brassLight;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  ctx.fillStyle = PALETTE.steam;
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillText(`Loading assets… ${Math.round(loadProgress * 100)}%`, CANVAS_WIDTH * 0.5, by + 34);
}

function frame(now) {
  const rawDt = Math.min(MAX_RAW_DT, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  totalTime += rawDt;

  if (loading) {
    renderLoadingScreen();
    requestAnimationFrame(frame);
    return;
  }

  accumulator += rawDt;
  let steps = 0;
  while (accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
    fixedUpdate(FIXED_DT);
    accumulator -= FIXED_DT;
    steps += 1;
  }
  const alpha = accumulator / FIXED_DT;

  const pointerHint = fsm.is(GAME_STATES.PLAYING) && input.inputMode === 'mouse'
    ? { active: true, x: input.mouseX, y: input.mouseY }
    : null;

  const activeKeys = fsm.is(GAME_STATES.PLAYING)
    ? {
        left: input.isHeld('tiltLeft'),
        right: input.isHeld('tiltRight'),
        vent: input.isHeld('vent'),
        prism: Boolean(sim.prism) && input.isHeld('switchPrev'),
        isPrismLevel: Boolean(sim.prism),
      }
    : null;

  renderer.render(ctx, sim, alpha, totalTime, pointerHint);
  hud.render(ctx, fsm.state, sim, audio.muted, alpha, totalTime, activeKeys);

  // Update pointer cursor when hovering over interactive HUD buttons
  const hoverId = hud.hitTest(input.mouseX, input.mouseY);
  hud.hoveredButton = hoverId;
  canvas.style.cursor = hoverId ? 'pointer' : (fsm.is(GAME_STATES.PLAYING) ? 'crosshair' : 'default');

  // Smooth fade-in transition overlay on level start/switch
  if (transitionFade > 0.01) {
    transitionFade = Math.max(0, transitionFade - rawDt * 2.8);
    ctx.save();
    ctx.fillStyle = PALETTE.rockDeep;
    ctx.globalAlpha = transitionFade * transitionFade;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();
  }

  requestAnimationFrame(frame);
}

// Start input & preload assets
input.attach();
requestAnimationFrame(frame);

assets.loadAll((p) => {
  loadProgress = p;
}).then(() => {
  loading = false;
});
