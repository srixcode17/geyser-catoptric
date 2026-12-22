# Development Log — Geyser Catoptric

All enhancements built on top of `286f2c0 feat: add smooth mechanical mirror rotation` on branch `main`.

## Phase A — Mirror Mechanics & Feedback (01–07)
- `ca21b55` — **E01**: Smooth mirror selection highlight transitions (`selectionGlow` eased `0..1`).
- `7b120c7` — **E02**: Subtle mirror idle mechanical breathing shimmer & axle glint (visual only).
- `58d570b` — **E03**: Enhanced rotation limit feedback with expanding danger ring on `-55°` / `+55°` stops.
- `f5a0297` — **E04**: Live brass angle indicator readout pill under the active mirror.
- `4b5d867` — **E05**: Mouse aiming direction guide (dashed sightline + brass cursor reticle).
- `7652dbe` — **E06**: Level 2 mirror switch visual pulse ring (`switchFlash`).
- `09eb6fc` — **E07**: Mechanical mirror settling vibration after rapid rotation stops (visual only).

## Phase B — Solar Receiver Animation (08–14)
- `6afe9c3` — **E08**: Smooth charge-dependent receiver glow (`visualGlow` driven by real charge).
- `05003c9` — **E09**: Animated inner energy core inside receiver crystal.
- `41bdc86` — **E10**: Gentle pulsing halo while sunlight is actively charging the receiver.
- `786b053` — **E11**: Golden energy particles orbiting/rising around actively charging receivers.
- `2567aea` — **E12**: Distinct visual charge milestone stages at 25%, 50%, and 75%.
- `4041097` — **E13**: Special 100% receiver activation burst & rotating golden sun-ray crown.
- `ba45d55` — **E14**: Ascending brass milestone & completion audio chimes (`playMilestone`).

## Phase C — Sunlight & Reflection Effects (15–20)
- `6a2ad90` — **E15**: Beam core brightness & shimmer scaled by alignment focus lock-on.
- `aa61073` — **E16**: Smooth visual interpolation of moving beam endpoint (`prevBeamEndX/Y`).
- `0fd8f0c` — **E17**: Zero-allocation golden dust motes travelling along sunlight beams.
- `bfe6c38` — **E18**: Solar impact flare when focused unblocked sunlight hits the receiver.
- `a0cd26f` — **E19**: Steam obstruction scatter bloom & deflection vapor streaks.
- `5b4d4f7` — **E20**: Fogged mirror condensation haze effect tied to `ventFog`.

## Phase D — Environment & Pressure System (21–25)
- `ebd48f3` — **E21**: Drifting geothermal mist bands across the basin horizon.
- `af4a95f` — **E22**: Layered ambient rising steam wisps with smooth fade-in and upward deceleration.
- `40b4f3a` — **E23**: Smooth pressure gauge needle interpolation (`displayPressure`).
- `5bbfe5a` — **E24**: Progressive pressure warning vignette (amber caution → pulsing crimson redline).
- `52b26a9` — **E25**: Eruption impact flash & expanding ground shock ring.

## Phase E — UI, Audio, Performance & Audit (26–35)
- `6b2365f` — **E26**: Smooth receiver charge percentage bars with milestone notches.
- `ee55acd` — **E27**: Live mirror status & lock state badge (`LOCKED` / `AIMING` / `BLOCKED`).
- `6f93913` — **E28**: Smooth fade-in level transition overlay on start/level switch.
- `fa3bd52` — **E29**: Victory & defeat overlay fade/rise entrance transitions with final PSI & time stats.
- `465fa99` — **E30**: Clean HUD visual & eruption flash reset on restart (`resetVisuals`).
- `616e6f4` — **E31**: Live keyboard control feedback keycaps (`A`, `D`, `SPACE`).
- `d044f80` — **E32**: Pointer hover cursor feedback for interactive HUD buttons.
- `cf7b03e` — **E33**: Audio master gain bus & `DynamicsCompressorNode` limiter.
- `425ef5e` — **E34**: Expanded automated regression suite covering milestones, fog, and mirror states.
- **E35**: Documentation (`DEVELOPMENT_LOG.md`, `IMPLEMENTATION_CHECKLIST.md`, `BROWSER_TEST_REPORT.md`) & GitHub Pages deployment audit.

## Level 3 — The Prismatic Caldera (2026-12-22)
- `377b9bd` — **M1 & M2**: Added Level 3 config (`src/levels.js`, `src/config.js`), rotatable central optical prism (`(640, 415)`), rigid two-beam splitting physics, independent receiver charging, `BOTH BEAMS STOP` steam obstruction rule, and non-sequential `LEFT(0) → RIGHT(2) → CENTRE(1)` geyser sequence (`src/simulation.js`).
- `d0b9c43` — **M3 & M4**: Wired `Q` (`+5°` prism rotation, no mirror switch) and `E` (mirror switch) in Level 3 (`src/main.js`, L1/L2 untouched), 3-button Main Menu & `getNextLevelId` progression (`FINAL CLEAR / GAME COMPLETE`), Prism status pill & active keycaps (`src/hud.js`), deep volcanic amber atmosphere & Canvas prism/split-beam visuals (`src/renderer.js`), and procedural prism SFX (`src/audio.js`).
- **M5**: Expanded `tests/regression.mjs` with full Level 3 coverage, updated docs, and pushed to `origin/main`.

## Bug Fix — Steam Warning Vertical Rectangle (2026-12-23)
- Removed `ctx.strokeRect(...)` dashed vertical preview rectangle from `_drawGeyserBases()` in `src/renderer.js` and replaced it with soft organic thermal shimmer + rising pre-steam puffs.
- Replaced solid `ctx.fillRect(...)` fallback column in `_drawEruptions()` with layered translucent steam circles.
- Preserved all gameplay physics, collision AABBs, `BOTH BEAMS STOP` rule, and eruption timings. Verified with `node tests/regression.mjs`. (Uncommitted — awaiting manual browser visual check.)

