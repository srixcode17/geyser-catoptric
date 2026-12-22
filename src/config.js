// Centralized configuration and tuning variables for Geyser Catoptric.
// All asset paths are relative for GitHub Pages deployment.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const FIXED_DT = 1 / 60;
export const MAX_RAW_DT = 0.05;
export const MAX_STEPS_PER_FRAME = 5;

export const PALETTE = Object.freeze({
  rock: '#0E1F24',
  rockDeep: '#091418',
  rust: '#8A3B24',
  sulfur: '#E8C547',
  steam: '#EAF4F4',
  sunbeam: '#FFD36B',
  brass: '#B87333',
  brassDark: '#73451A',
  brassLight: '#E0A463',
  danger: '#E5483A',
  safe: '#3FD0C9',
  glass: 'rgba(14, 31, 36, 0.78)',
  glassBorder: 'rgba(224, 164, 99, 0.65)',
  outline: '#0A1316',
});

export const ASSET_PATHS = Object.freeze({
  bgLevel1: 'assets/level 1 background.png',
  bgLevel2: 'assets/level 2 background.png',
  mirror: 'assets/mirror.png',
  mirrorAnim: 'assets/mirror animation.png',
  pressureGauge: 'assets/pressure gauge.png',
  solarReceiver: 'assets/solar receiver.png',
  steamEruption: 'assets/steam eruption.png',
  steamVent: 'assets/steam vent.png',
  sunbeam: 'assets/sunbeam.png',
  uiIcons: 'assets/UI icons.png',
  warningTelegraph: 'assets/warning telegraph.png',
});

// Exact measured pixel rects from actual PNG assets (inspected directly).
export const SPRITE_RECTS = Object.freeze({
  // mirror animation.png (2400x1029) — 5 tilt frames, bottom watermark excluded (y<=958)
  mirrorFrames: [
    { x: 6, y: 110, w: 462, h: 848 },
    { x: 480, y: 110, w: 470, h: 848 },
    { x: 988, y: 110, w: 440, h: 848 },
    { x: 1440, y: 110, w: 468, h: 848 },
    { x: 1916, y: 110, w: 474, h: 848 },
  ],
  // steam eruption.png (2400x800) — 6 growth frames
  steamFrames: [
    { x: 106, y: 42, w: 190, h: 724 },
    { x: 498, y: 42, w: 204, h: 724 },
    { x: 882, y: 42, w: 236, h: 724 },
    { x: 1258, y: 42, w: 284, h: 724 },
    { x: 1636, y: 42, w: 330, h: 724 },
    { x: 2008, y: 42, w: 384, h: 724 },
  ],
  // pressure gauge.png (1920x1080) — dial left, detached needle right (solid white bg)
  gaugeDial: { x: 256, y: 106, w: 870, h: 974 },
  gaugeNeedle: { x: 1300, y: 200, w: 280, h: 520 },
  // UI icons.png (2496x1664) — 3x2 grid, bottom-right watermark excluded
  uiIcons: {
    pause: { x: 164, y: 164, w: 604, h: 596 },
    restart: { x: 946, y: 164, w: 604, h: 596 },
    vent: { x: 1728, y: 164, w: 604, h: 596 },
    reticle: { x: 164, y: 908, w: 604, h: 596 },
    star: { x: 946, y: 908, w: 604, h: 596 },
    warning: { x: 1728, y: 908, w: 604, h: 596 },
  },
  // warning telegraph.png (4096x1024) — excludes bottom-right sparkle watermark
  warningTelegraph: { x: 248, y: 152, w: 3600, h: 814 },
  // solar receiver.png (2000x1500) — 2-state sheet: idle (left), charged glow (right)
  receiverIdle: { x: 200, y: 178, w: 592, h: 1228 },
  receiverCharged: { x: 1200, y: 178, w: 592, h: 1228 },
  // steam vent.png (2816x1408) — 2-state sheet: closed (left), venting steam (right)
  ventIdle: { x: 302, y: 212, w: 822, h: 996 },
  ventActive: { x: 1636, y: 212, w: 1044, h: 996 },
});

export const INPUT_CONFIG = Object.freeze({
  mouseMoveThresholdPx: 3, // stationary cursor never fights keyboard controls
  actionBufferSeconds: 0.14,
});

export const SHARED_PHYSICS = Object.freeze({
  // Mirror angle convention (radians): 0 = ideal beam straight toward horizontal-up right/left
  // Stored as mirror tilt offset in degrees from straight-up normal, clamped to range.
  mirrorMinAngleDeg: -55,
  mirrorMaxAngleDeg: 55,
  focusThreshold: 0.6,
  redline: 85,
  maxPressure: 100,
  maxCharge: 100,
  beamLength: 1500,
  retractDuration: 0.35,
  shakeMaxPx: 10,
});

export { LEVEL_CONFIGS, LEVEL_IDS, getLevelConfig, getNextLevelId } from './levels.js';
