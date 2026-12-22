// Centralized level layouts and gameplay tuning numbers for Geyser Catoptric.
// Tweak any value here to adjust difficulty, pacing, pressure balance, or eruption timing.

export const LEVEL_CONFIGS = Object.freeze({
  1: Object.freeze({
    id: 1,
    name: 'Level 1 · Sunlit Basin',
    shortName: 'LEVEL 1',
    tutorialsEnabled: true,
    bgKey: 'bgLevel1',

    // Mirror & receiver layout (1280x720 world coordinates)
    mirrors: [
      { id: 0, x: 250, y: 510, facing: 1, initialAngleDeg: -22, sunOriginX: 70, sunOriginY: 40 },
    ],
    receivers: [
      { id: 0, mirrorId: 0, x: 1020, y: 390, radius: 52 },
    ],
    // Geyser lanes placed across the mirror->receiver beam path
    geysers: [
      { id: 0, x: 640, groundY: 640, plumeWidth: 150, plumeMaxHeight: 490 },
    ],

    // Controls
    mirrorKeyboardSpeedDeg: 68,
    mirrorMouseLerp: 10,

    // Beam focus & charging (teachable in < 60s)
    focusMaxAngleErrorDeg: 22,
    chargeRate: 9.5, // ~10.5s full focus hold to charge 0->100
    chargeDecay: 0.0, // forgiving on Level 1

    // Pressure & steam vent
    ambientHeat: 1.6,
    focusHeat: 7.0,
    naturalCool: 0.8,
    ventCoolRate: 24.0,
    ventFogBuildRate: 0.55,
    ventFogClearRate: 0.45,
    ventFogPenalty: 0.65,

    // Redline & eruption cycle
    redline: 85,
    redlineGrace: 2.2, // forgiving grace timer on Level 1
    redlineRecovery: 0.9,
    eruptionInterval: 14.0,
    warningDuration: 1.5,
    eruptionDuration: 2.0,
    initialWarningOffset: 9.0,
    alternateLanes: false,
  }),

  2: Object.freeze({
    id: 2,
    name: 'Level 2 · Twin Caldrons',
    shortName: 'LEVEL 2',
    tutorialsEnabled: false,
    bgKey: 'bgLevel2',

    mirrors: [
      { id: 0, x: 170, y: 520, facing: 1, initialAngleDeg: -26, sunOriginX: 30, sunOriginY: 30 },
      { id: 1, x: 1110, y: 520, facing: -1, initialAngleDeg: 24, sunOriginX: 1250, sunOriginY: 30 },
    ],
    receivers: [
      { id: 0, mirrorId: 0, x: 520, y: 310, radius: 46 },
      { id: 1, mirrorId: 1, x: 760, y: 310, radius: 46 },
    ],
    geysers: [
      { id: 0, x: 355, groundY: 642, plumeWidth: 135, plumeMaxHeight: 500 },
      { id: 1, x: 925, groundY: 642, plumeWidth: 135, plumeMaxHeight: 500 },
    ],

    // Controls
    mirrorKeyboardSpeedDeg: 82,
    mirrorMouseLerp: 12,

    // Beam focus & charging (hard but fair)
    focusMaxAngleErrorDeg: 16,
    chargeRate: 8.2,
    chargeDecay: 1.0,

    // Pressure & steam vent
    ambientHeat: 2.2,
    focusHeat: 6.2,
    naturalCool: 0.6,
    ventCoolRate: 28.0,
    ventFogBuildRate: 0.55,
    ventFogClearRate: 0.55,
    ventFogPenalty: 0.58,

    // Redline & eruption cycle
    redline: 85,
    redlineGrace: 1.5, // spec default
    redlineRecovery: 0.5,
    eruptionInterval: 8.0,
    warningDuration: 1.5,
    eruptionDuration: 2.0,
    initialWarningOffset: 5.0,
    alternateLanes: true,
  }),

  3: Object.freeze({
    id: 3,
    name: 'Level 3 · The Prismatic Caldera',
    shortName: 'LEVEL 3',
    tutorialsEnabled: false,
    bgKey: 'bgLevel2',
    atmosphereTheme: 'volcanic_amber',

    // Two mirrors direct sunlight into the central rotatable optical prism.
    mirrors: [
      { id: 0, x: 170, y: 535, facing: 1, initialAngleDeg: -14, sunOriginX: 35, sunOriginY: 30 },
      { id: 1, x: 1110, y: 535, facing: -1, initialAngleDeg: 14, sunOriginX: 1245, sunOriginY: 30 },
    ],

    // Central rotatable optical prism: splits incoming sunlight into two outgoing beams.
    // At prism angle 0 deg, outgoing beams point directly at Receiver 0 (330,315) & Receiver 1 (950,315).
    prism: Object.freeze({
      x: 640,
      y: 415,
      radius: 36,
      hitRadius: 48,
      initialAngleDeg: -25, // 5 presses of Q (+5 deg each) reaches 0 deg
      stepAngleDeg: 5,
      baseLeftAngleDeg: -162.12, // atan2(315-415, 330-640)
      baseRightAngleDeg: -17.88, // atan2(315-415, 950-640)
      outputFocusMaxErrorDeg: 18,
    }),

    // Two solar receivers fed by the prism's split beams
    receivers: [
      { id: 0, mirrorId: 0, fedByPrism: true, prismOutputIndex: 0, x: 330, y: 315, radius: 46 },
      { id: 1, mirrorId: 1, fedByPrism: true, prismOutputIndex: 1, x: 950, y: 315, radius: 46 },
    ],

    // Three geothermal geyser lanes (LEFT=0, CENTRE=1, RIGHT=2)
    geysers: [
      { id: 0, label: 'LEFT', x: 475, groundY: 642, plumeWidth: 118, plumeMaxHeight: 465 },
      { id: 1, label: 'CENTRE', x: 640, groundY: 642, plumeWidth: 110, plumeMaxHeight: 460 },
      { id: 2, label: 'RIGHT', x: 805, groundY: 642, plumeWidth: 118, plumeMaxHeight: 465 },
    ],

    // Controls
    mirrorKeyboardSpeedDeg: 84,
    mirrorMouseLerp: 12,
    prismInputMode: 'q_clockwise', // Q rotates prism +5 deg, E switches mirrors

    // Beam focus & charging (balanced: harder than L2, fair & winnable)
    focusMaxAngleErrorDeg: 18,
    chargeRate: 8.6,
    chargeDecay: 0.9,

    // Pressure & steam vent
    ambientHeat: 2.3,
    focusHeat: 5.8,
    naturalCool: 0.65,
    ventCoolRate: 30.0,
    ventFogBuildRate: 0.52,
    ventFogClearRate: 0.58,
    ventFogPenalty: 0.55,

    // Redline & non-sequential eruption cycle: LEFT (0) -> RIGHT (2) -> CENTRE (1) -> repeat
    redline: 85,
    redlineGrace: 1.3,
    redlineRecovery: 0.55,
    eruptionInterval: 7.0,
    warningDuration: 1.5,
    eruptionDuration: 2.0,
    initialWarningOffset: 4.5,
    alternateLanes: true,
    eruptionSequence: Object.freeze([0, 2, 1]),
  }),
});

export const LEVEL_IDS = Object.freeze(Object.keys(LEVEL_CONFIGS).map(Number).sort((a, b) => a - b));

export function getLevelConfig(levelId) {
  return LEVEL_CONFIGS[levelId] || LEVEL_CONFIGS[1];
}

export function getNextLevelId(levelId) {
  const idx = LEVEL_IDS.indexOf(levelId);
  if (idx >= 0 && idx < LEVEL_IDS.length - 1) {
    return LEVEL_IDS[idx + 1];
  }
  return null;
}
