import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ASSET_PATHS, FIXED_DT, SHARED_PHYSICS } from '../src/config.js';
import { LEVEL_CONFIGS, getLevelConfig } from '../src/levels.js';
import { GameStateMachine, GAME_STATES } from '../src/stateMachine.js';
import { rayIntersectAABB, computeBeamFocus } from '../src/physics.js';
import { GameSimulation } from '../src/simulation.js';

// 1. Asset relative paths (GitHub Pages safety)
for (const [k, p] of Object.entries(ASSET_PATHS)) {
  assert.ok(p.startsWith('assets/'), `${k} must be relative under assets/`);
  assert.ok(fs.existsSync(p), `Missing asset: ${p}`);
}
const sourceFiles = ['index.html', ...fs.readdirSync('src').map((f) => `src/${f}`)];
for (const f of sourceFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  assert.ok(!txt.includes('/assets/'), `Absolute /assets/ in ${f}`);
  assert.ok(!txt.includes('assests'), `Typo assests in ${f}`);
}

// 2. State machine
const fsm = new GameStateMachine();
assert.equal(fsm.transition(GAME_STATES.PAUSED), false);
assert.equal(fsm.transition(GAME_STATES.PLAYING), true);
assert.equal(fsm.transition(GAME_STATES.PAUSED), true);
assert.equal(fsm.transition(GAME_STATES.PLAYING), true);
assert.equal(fsm.transition(GAME_STATES.WON), true);
assert.equal(fsm.transition(GAME_STATES.PAUSED), false);
assert.equal(fsm.transition(GAME_STATES.PLAYING), true);
assert.equal(fsm.transition(GAME_STATES.LOST), true);
assert.equal(fsm.transition(GAME_STATES.PLAYING), true);

// 3. Raycast & focus math
assert.notEqual(rayIntersectAABB(0, 300, 1, 0, 1000, { x: 498, y: 100, w: 4, h: 400 }), null);
assert.equal(computeBeamFocus(0, 22, 0, 0.65, true), 0);
assert.ok(computeBeamFocus(0, 22, 1, 0.65, false) < 0.4);

// 4. Mirror smooth rotation, pivot invariance & boundaries
const sm = new GameSimulation(1);
const pX = sm.mirrors[0].pivotX;
const pY = sm.mirrors[0].pivotY;
const startDeg = sm.mirrors[0].angleDeg;
sm.step(FIXED_DT, { inputMode: 'mouse', mouseTarget: { x: 1020, y: 390 }, vent: false });
assert.ok(Math.abs(sm.mirrors[0].angleDeg - startDeg) > 0.1);
for (let i = 0; i < 60; i++) {
  sm.step(FIXED_DT, { inputMode: 'mouse', mouseTarget: { x: 1020, y: 390 }, vent: false });
}
assert.ok(Math.abs(sm.mirrors[0].angleDeg) < 0.2);
assert.ok(sm.mirrors[0].beamFocus > 0.99);
assert.equal(sm.mirrors[0].pivotX, pX);
assert.equal(sm.mirrors[0].pivotY, pY);

const lim = new GameSimulation(1);
let sawLimit = false;
for (let i = 0; i < 120; i++) {
  lim.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 1, vent: false });
  for (const ev of lim.drainEvents()) {
    if (ev.type === 'limit' && ev.side === 1) sawLimit = true;
  }
  assert.ok(lim.mirrors[0].angleDeg <= SHARED_PHYSICS.mirrorMaxAngleDeg + 1e-6);
  assert.ok(lim.mirrors[0].angleDeg >= SHARED_PHYSICS.mirrorMinAngleDeg - 1e-6);
}
assert.equal(sawLimit, true);
assert.equal(lim.mirrors[0].atLimit, 1);

// 5. Level 1 & Level 2 win/loss
const l1w = new GameSimulation(1);
l1w.mirrors[0].angleDeg = 0;
l1w.mirrors[0].targetAngleDeg = 0;
let v = false;
for (let i = 0; i < 60 * 60 && l1w.outcome === null; i++) {
  if (l1w.pressure > 72) v = true;
  else if (l1w.pressure < 38) v = false;
  l1w.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: v });
}
assert.equal(l1w.outcome, 'won');

const l1l = new GameSimulation(1);
l1l.mirrors[0].angleDeg = 0;
l1l.mirrors[0].targetAngleDeg = 0;
for (let i = 0; i < 60 * 30 && l1l.outcome === null; i++) {
  l1l.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: false });
}
assert.equal(l1l.outcome, 'lost');

const l2w = new GameSimulation(2);
l2w.mirrors[0].angleDeg = 0; l2w.mirrors[0].targetAngleDeg = 0;
l2w.mirrors[1].angleDeg = 0; l2w.mirrors[1].targetAngleDeg = 0;
v = false;
for (let i = 0; i < 60 * 60 && l2w.outcome === null; i++) {
  if (l2w.pressure > 75) v = true;
  else if (l2w.pressure < 40) v = false;
  l2w.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: v });
}
assert.equal(l2w.outcome, 'won');

const l2l = new GameSimulation(2);
l2l.mirrors[0].angleDeg = 0; l2l.mirrors[0].targetAngleDeg = 0;
l2l.mirrors[1].angleDeg = 0; l2l.mirrors[1].targetAngleDeg = 0;
for (let i = 0; i < 60 * 30 && l2l.outcome === null; i++) {
  l2l.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: false });
}
assert.equal(l2l.outcome, 'lost');

// 6. Full restart reset
l2l.reset(2);
assert.equal(l2l.outcome, null);
assert.equal(l2l.lossReason, null);
assert.equal(l2l.elapsedTime, 0);
assert.equal(l2l.pressure, 18);
assert.equal(l2l.ventFog, 0);
assert.equal(l2l.redlineTimer, 0);
assert.equal(l2l.receivers[0].charge, 0);
assert.equal(l2l.receivers[1].charge, 0);
assert.equal(l2l.activeMirrorIndex, 0);

// 7. Perf budget (600 ticks L2)
const t0 = performance.now();
for (let i = 0; i < 600; i++) l2l.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: i % 180 > 120 });
const ms = performance.now() - t0;
assert.ok(ms < 100, `Simulation too slow: ${ms.toFixed(2)}ms`);

// 8. Mirror selection highlight state check
assert.equal(typeof l2l.mirrors[0].id, 'number');
assert.equal(getLevelConfig(1), LEVEL_CONFIGS[1]);
assert.equal(getLevelConfig(2), LEVEL_CONFIGS[2]);

// 9. Receiver milestones, no charge when unfocused, and charge-driven glow
const rm = new GameSimulation(1);
rm.mirrors[0].angleDeg = 40; // pointing away
rm.mirrors[0].targetAngleDeg = 40;
rm.geysers[0].cycleTimer = 999;
for (let i = 0; i < 120; i++) {
  rm.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: false });
}
assert.equal(rm.receivers[0].charge, 0, 'unfocused receiver must not charge');
assert.equal(rm.receivers[0].charging, false);
assert.equal(rm.receivers[0].milestoneStage, 0);
assert.ok(rm.receivers[0].visualGlow < 0.05, 'visualGlow must stay ~0 when uncharged & unfocused');

// Align and verify milestones 1..4 fire in order
rm.mirrors[0].angleDeg = 0;
rm.mirrors[0].targetAngleDeg = 0;
const seenStages = [];
for (let i = 0; i < 60 * 20 && rm.outcome === null; i++) {
  rm.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: rm.pressure > 70 });
  for (const ev of rm.drainEvents()) {
    if (ev.type === 'milestone') seenStages.push(ev.stage);
  }
}
assert.deepEqual(seenStages, [1, 2, 3, 4], 'receiver milestones 25/50/75/100 must fire in order');
assert.ok(rm.receivers[0].visualGlow > 0.7, 'visualGlow must reflect charged state');

// 10. Mirror switch flash & beam endpoint interpolation state
const sf = new GameSimulation(2);
sf.switchMirror(1);
assert.equal(sf.mirrors[1].switchFlash, 1, 'switchMirror must trigger switchFlash on new active mirror');
sf.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: false });
assert.equal(typeof sf.mirrors[0].prevBeamEndX, 'number');
assert.equal(typeof sf.mirrors[0].prevBeamEndY, 'number');
assert.ok(sf.mirrors[1].switchFlash < 1, 'switchFlash must decay over time');

// 11. Venting builds fog and releasing decays fog cleanly
const vf = new GameSimulation(1);
vf.geysers[0].cycleTimer = 999;
for (let i = 0; i < 60; i++) vf.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: true });
const fogAfterVent = vf.ventFog;
assert.ok(fogAfterVent > 0.3, 'venting must raise ventFog');
for (let i = 0; i < 60; i++) vf.step(FIXED_DT, { tiltAxis: 0, inputMode: 'keyboard', vent: false });
assert.ok(vf.ventFog < fogAfterVent, 'releasing vent must clear ventFog');

console.log(`REGRESSION_PASS | L1_win=${l1w.elapsedTime.toFixed(1)}s | L2_win=${l2w.elapsedTime.toFixed(1)}s | L2_600ticks=${ms.toFixed(2)}ms | milestones=${seenStages.join(',')}`);
