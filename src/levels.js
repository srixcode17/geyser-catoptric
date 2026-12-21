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
});

export function getLevelConfig(levelId) {
  return LEVEL_CONFIGS[levelId] || LEVEL_CONFIGS[1];
}
