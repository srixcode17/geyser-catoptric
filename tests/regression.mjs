import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ASSET_PATHS, FIXED_DT, SHARED_PHYSICS } from '../src/config.js';
import { LEVEL_CONFIGS, LEVEL_IDS, getLevelConfig, getNextLevelId } from '../src/levels.js';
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

// 12. Level 3 — The Prismatic Caldera (config, progression, prism physics, obstruction, win/loss)
assert.deepEqual(LEVEL_IDS, [1, 2, 3]);
assert.equal(getNextLevelId(1), 2);
assert.equal(getNextLevelId(2), 3);
assert.equal(getNextLevelId(3), null);

const s3 = new GameSimulation(3);
assert.equal(s3.mirrors.length, 2, 'L3 must have 2 mirrors');
assert.ok(s3.prism !== null, 'L3 must have 1 optical prism');
assert.equal(s3.receivers.length, 2, 'L3 must have 2 receivers');
assert.equal(s3.geysers.length, 3, 'L3 must have 3 geyser lanes');
assert.equal(s3.geysers[0].label, 'LEFT');
assert.equal(s3.geysers[1].label, 'CENTRE');
assert.equal(s3.geysers[2].label, 'RIGHT');

// Bounds check
for (const m of s3.mirrors) assert.ok(m.x > 0 && m.x < 1280 && m.y > 0 && m.y < 720);
for (const r of s3.receivers) assert.ok(r.x > 0 && r.x < 1280 && r.y > 0 && r.y < 720);
assert.ok(s3.prism.x > 0 && s3.prism.x < 1280 && s3.prism.y > 0 && s3.prism.y < 720);

// Prism inactive when mirrors miss
s3.mirrors[0].angleDeg = -45; s3.mirrors[0].targetAngleDeg = -45;
s3.mirrors[1].angleDeg = 45; s3.mirrors[1].targetAngleDeg = 45;
s3.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
assert.equal(s3.prism.active, false);
assert.equal(s3.receivers[0].charge, 0);
assert.equal(s3.receivers[1].charge, 0);

// Prism rotation changes both output directions distinctly & settles via Q (+5 deg increments)
s3.mirrors[0].angleDeg = 0; s3.mirrors[0].targetAngleDeg = 0;
s3.mirrors[1].angleDeg = 0; s3.mirrors[1].targetAngleDeg = 0;
const out0Before = s3.prism.outputs[0].angleDeg;
const out1Before = s3.prism.outputs[1].angleDeg;
assert.ok(Math.abs(out0Before - out1Before) > 90, 'split beams must have distinct directions');
for (let i = 0; i < 5; i++) s3.rotatePrism(1); // -25 -> 0 deg
for (let i = 0; i < 60; i++) s3.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
assert.ok(Math.abs(s3.prism.angleDeg) < 0.2, 'prism settles at 0 deg');
assert.notEqual(s3.prism.outputs[0].angleDeg, out0Before);
assert.notEqual(s3.prism.outputs[1].angleDeg, out1Before);
assert.equal(s3.prism.aligned, true);

// Single completed receiver must NOT trigger victory in L3
s3.receivers[0].charge = 100;
s3.receivers[1].charge = 40;
s3.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
assert.equal(s3.outcome, null, 'L3 requires BOTH receivers at 100%');

// Steam obstruction on EITHER outgoing beam stops BOTH outgoing beams
const ob = new GameSimulation(3);
ob.mirrors[0].angleDeg = 0; ob.mirrors[0].targetAngleDeg = 0;
ob.mirrors[1].angleDeg = 0; ob.mirrors[1].targetAngleDeg = 0;
ob.prism.angleDeg = 0; ob.prism.targetAngleDeg = 0;
ob.geysers[2].state = 'erupting'; // obstruct RIGHT output (beam 1)
ob.geysers[2].stateTimer = 1.5;
ob.geysers[2].plumeHeight = 465;
ob.geysers[2].plumeRect = { x: 805 - 59, y: 642 - 465, w: 118, h: 465 };
ob.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
assert.equal(ob.prism.blocked, true, 'obstructing RIGHT beam must block prism');
assert.equal(ob.prism.outputs[0].blocked, true, 'LEFT output must also stop');
assert.equal(ob.prism.outputs[1].blocked, true, 'RIGHT output must stop');
assert.equal(ob.receivers[0].charging, false);
assert.equal(ob.receivers[1].charging, false);

// Clearing steam restores BOTH outputs automatically
ob.geysers[2].state = 'calm';
ob.geysers[2].plumeHeight = 0;
ob.geysers[2].plumeRect = null;
ob.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
assert.equal(ob.prism.blocked, false);
assert.equal(ob.prism.aligned, true);
assert.equal(ob.receivers[0].charging, true);
assert.equal(ob.receivers[1].charging, true);

// Level 3 Q/E separation: rotatePrism does not switch active mirror
const qe = new GameSimulation(3);
assert.equal(qe.activeMirrorIndex, 0);
qe.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false, rotatePrism: 1, switchPrev: false, switchNext: false });
assert.equal(qe.activeMirrorIndex, 0, 'Q rotates prism and must NOT switch mirrors in L3');
assert.equal(qe.prism.targetAngleDeg, -20);
qe.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false, rotatePrism: 0, switchPrev: false, switchNext: true });
assert.equal(qe.activeMirrorIndex, 1, 'E switches active mirror in L3');

// Level 3 WIN + non-sequential eruption order (LEFT 0 -> RIGHT 2 -> CENTRE 1)
const l3w = new GameSimulation(3);
l3w.mirrors[0].angleDeg = 0; l3w.mirrors[0].targetAngleDeg = 0;
l3w.mirrors[1].angleDeg = 0; l3w.mirrors[1].targetAngleDeg = 0;
l3w.prism.angleDeg = 0; l3w.prism.targetAngleDeg = 0;
v = false;
const eruptSeq = [];
for (let i = 0; i < 60 * 60 && l3w.outcome === null; i++) {
  if (l3w.pressure > 74) v = true;
  else if (l3w.pressure < 38) v = false;
  l3w.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: v });
  for (const ev of l3w.drainEvents()) if (ev.type === 'eruption') eruptSeq.push(ev.geyserId);
}
assert.equal(l3w.outcome, 'won');
assert.deepEqual(eruptSeq.slice(0, 3), [0, 2, 1], 'L3 eruption sequence must be LEFT->RIGHT->CENTRE');

// Level 3 LOSS (no venting) + full restart reset
const l3l = new GameSimulation(3);
l3l.mirrors[0].angleDeg = 0; l3l.mirrors[0].targetAngleDeg = 0;
l3l.mirrors[1].angleDeg = 0; l3l.mirrors[1].targetAngleDeg = 0;
l3l.prism.angleDeg = 0; l3l.prism.targetAngleDeg = 0;
for (let i = 0; i < 60 * 30 && l3l.outcome === null; i++) {
  l3l.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: false });
}
assert.equal(l3l.outcome, 'lost');
l3l.reset(3);
assert.equal(l3l.outcome, null);
assert.equal(l3l.receivers[0].charge, 0);
assert.equal(l3l.receivers[1].charge, 0);
assert.equal(l3l.prism.angleDeg, -25);
assert.equal(l3l.prism.blocked, false);

// Level 3 perf check (600 ticks)
const t3 = performance.now();
for (let i = 0; i < 600; i++) l3l.step(FIXED_DT, { inputMode: 'keyboard', tiltAxis: 0, vent: i % 180 > 120 });
const ms3 = performance.now() - t3;
assert.ok(ms3 < 100, `L3 simulation too slow: ${ms3.toFixed(2)}ms`);

console.log(`REGRESSION_PASS | L1_win=${l1w.elapsedTime.toFixed(1)}s | L2_win=${l2w.elapsedTime.toFixed(1)}s | L3_win=${l3w.elapsedTime.toFixed(1)}s | L2_600ticks=${ms.toFixed(2)}ms | L3_600ticks=${ms3.toFixed(2)}ms | L3_seq=${eruptSeq.join('->')} | milestones=${seenStages.join(',')}`);
