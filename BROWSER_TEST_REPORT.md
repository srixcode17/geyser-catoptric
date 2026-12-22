# Browser Test Report — Geyser Catoptric

**Date:** 2026-12-21 / 2026-12-22
**Target URL:** `http://127.0.0.1:4173` (local Node static HTTP server)
**Browser:** Built-in Chromium webview (`browser` subagent) + host-verified screenshot inspection

---

## Pre-Browser Fixes Applied During Verification
Before launching the browser check, Node regression testing and direct visual inspection of all 11 PNG assets uncovered four real issues that were fixed and re-tested:

1. **Level tuning extraction**: Moved every level layout & tuning number into [src/levels.js](file:///c:/Users/SRI/Desktop/geyser-catoptric/src/levels.js) and re-exported from [src/config.js](file:///c:/Users/SRI/Desktop/geyser-catoptric/src/config.js).
2. **Level 2 balance**: Original Level 2 tuning failed the headless winnability check (`outcome = null` after 30s with active venting) because fog penalty + high focus heat stalled charging. Rebalanced Level 2 in `src/levels.js`; re-verified with eruptions active (`L1_win_s=14.8`, `L2_win_s=20.1`).
3. **Two-state sprite sheets**: `solar receiver.png` (`2000×1500`) and `steam vent.png` (`2816×1408`) are both 2-state side-by-side sheets (idle left, active right). Measured exact bounding boxes and updated `SPRITE_RECTS`, `src/assets.js`, and `src/renderer.js` so single sprites render and blend/swap cleanly.
4. **Background sparkle watermarks**: Both `level 1 background.png` and `level 2 background.png` contained a bottom-right sparkle watermark. Cropped `0.925` of width/height anchored top-left during offscreen caching in `src/assets.js`.

---

## Test Results Table

| # | Test Performed | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| 1 | Load `http://127.0.0.1:4173` & wait 3s for assets | All HTML, JS modules, and PNG assets return `200 OK`; 0 console errors | 24/24 requests returned `200 OK` (1 HTML, 12 JS under `/src/`, 11 PNG under `/assets/`); 0 console errors/warnings | **PASS** |
| 2 | Main Menu visual check | Title `"GEYSER CATOPTRIC"`, Level 1 & 2 buttons, control legend, clean backdrop, no watermark | All elements rendered cleanly with zero corner sparkle watermark | **PASS** |
| 3 | Level 1 initial visual & sprite audit | Clean pressure gauge (no white box), single receiver, single vent valve, single mirror, tutorial hint, no magenta artifacts or watermarks | Exterior flood-fill white-keying removed white background cleanly with needle centered; single tower, single valve, single tripod dish; zero magenta fringes or watermarks | **PASS** |
| 4 | Mouse aiming & receiver charging (Level 1) | Moving cursor toward `(1020, 390)` aims beam onto receiver; charge % and PSI increase | Reflected beam tracked receiver; charge climbed `0% → 45%`, PSI rose `21% → 56%`, tutorial hint updated to `"Focused! Hold steady to charge receiver — watch your pressure"` | **PASS** |
| 5 | Keyboard override (`KeyA`) | Holding `KeyA` tilts beam away, overriding stationary mouse | Beam tilted upward/away from receiver cleanly while mouse remained stationary | **PASS** |
| 6 | Steam venting (`Space`) | Pressure drops, `FOG %` indicator appears, vent valve swaps to steaming sprite | PSI dropped `56% → 50%`, `FOG` meter appeared (`8% → 16%`), vent sprite swapped to steaming valve with steam burst | **PASS** |
| 7 | Geyser warning telegraph & eruption plume | Ground glow telegraph appears `1.5s` before eruption; tall steam plume rises and blocks beam | Orange-red warning glow & dashed lane box appeared at `00:10`, followed by vertical white steam plume blocking reflected beam with impact scatter glow | **PASS** |
| 8 | Pause (`KeyP`) | `"PAUSED"` overlay appears and game timer freezes | Overlay rendered (`RESUME (P)`, `RESTART (R)`, `MAIN MENU`); timer remained frozen at `00:12` across 1.5s | **PASS** |
| 9 | Restart (`KeyR`) | Timer and receiver charge reset to `00:00` / `0%` | Level reset cleanly to `00:00` and `0%` | **PASS** |
| 10 | Mute toggle (`KeyM`) | Top-right HUD button toggles `SFX` ↔ `OFF` with zero console errors | Toggled `SFX → OFF → SFX` cleanly with zero errors | **PASS** |
| 11 | Level 2 layout & mirror switching (`KeyE`/`KeyQ`) | 2 mirrors, 2 receivers, 2 charge bars, 2 vents, active reticle shifts between Mirror 1 & Mirror 2 | Confirmed in host-verified screenshot `final_step_78.png` and subagent steps: both mirrors, both receivers, both charge bars, cyan dashed active reticle, `"MIRROR 1 (Q/E)"` ↔ `"MIRROR 2 (Q/E)"` badge | **PASS** |

---

## Asset Inspection Summary (All 11 PNGs)

| Asset | Dimensions | Format | White Bg | Magenta Artifacts | Watermark | Crop / Status |
|---|---|---|---|---|---|---|
| `level 1 background.png` | `2688×1512` | RGBA | No | No | Yes (bottom-right) | Cropped (`0.925×`) — **clean** |
| `level 2 background.png` | `2688×1512` | RGBA | No | No | Yes (bottom-right) | Cropped (`0.925×`) — **clean** |
| `mirror.png` | `2048×2048` | RGBA | No | Tiny rim speck | No | Unused fallback reference |
| `mirror animation.png` | `2400×1029` | RGBA | No | No | Yes (bottom-right) | 5 measured frames (`y: 110..958`) — **clean** |
| `pressure gauge.png` | `1920×1080` | 24bpp RGB | Yes (solid) | No | No | Exterior flood-fill white-keyed + sliced — **clean** |
| `solar receiver.png` | `2000×1500` | RGBA | No | No | No | 2-state slice (idle left / charged right) — **clean** |
| `steam eruption.png` | `2400×800` | RGBA | No | Yes (frames 5–6) | No | 6 measured frames + magenta despill — **clean** |
| `steam vent.png` | `2816×1408` | RGBA | No | No | No | 2-state slice (closed left / venting right) — **clean** |
| `sunbeam.png` | `2304×1728` | RGBA | No | Faint corner | Yes (bottom-right) | Cached; dynamic beams rendered procedurally |
| `UI icons.png` | `2496×1664` | RGBA | No | No | Yes (bottom-right) | 3×2 measured grid — **clean** |
| `warning telegraph.png` | `4096×1024` | RGBA | No | Yes (rim glow) | Yes (bottom-right) | Cropped + magenta-to-orange despill — **clean** |

---

## Issues Discovered & Recommended Fixes

### Minor Visual Polish (Non-Blocking)
1. **Receiver charge ring vertical offset** (observed in `final_step_78.png`): The dark circular charge arc around each solar receiver is slightly centered on the lower brass collar rather than squarely framing the octagonal crystal glass. Adjusting the arc vertical offset in `src/renderer.js` (`r.y - 4` to `r.y + 4`) or reducing its radius slightly will tighten the alignment.
2. **Untested end-state overlays in browser**: Full **Win** (`100%` charge) and **Lose** (`100%` PSI / redline timeout) overlays were verified in headless Node tests (`ALL_MILESTONE_1_TESTS_PASSED` and `REGRESSION_TESTS_PASSED`) but were **not** triggered to completion inside the Chromium webview because headless `requestAnimationFrame` ran at ~4–5 FPS with clamped `dt`. Recommend a quick manual playthrough in a normal desktop browser to verify the visual feel of Win/Lose overlays and Web Audio SFX volume levels.
3. **Web Audio audible playback**: Audio engine initializes lazily with zero console errors and mute toggle works (`SFX` ↔ `OFF`), but audible sound output cannot be heard by headless automation and should be confirmed manually by the user.

---

## Final Polish & Verification Pass (2026-12-22)

### Changes Applied
1. **Receiver charge arc alignment** (`src/renderer.js`): Nudged the circular charge ring up (`arcCy = r.y - 14`, `arcRadius = r.radius - 2`, `lineWidth = 5`) so it squarely frames the crystal glass panel instead of hanging over the lower stone base.
2. **Eruption hit-stop** (`src/main.js`): Added a brief `60 ms` (`hitStopTimer = 0.06`) impact freeze on eruption bursts while keeping particles and camera shake responsive for punchier game feel. Resets cleanly on restart.

### Final Automated Regression Suite (Node v24.19.0) — PASS
- `node --check` passed on all 12 JS modules (`src/levels.js`, `config.js`, `stateMachine.js`, `input.js`, `physics.js`, `simulation.js`, `assets.js`, `audio.js`, `particles.js`, `renderer.js`, `hud.js`, `main.js`).
- **GitHub Pages relative-path audit**: PASS — zero leading `/assets/`, zero Windows absolute paths, zero `assests` typos, all 11 PNG files exist under relative `assets/...`.
- **FSM transition checks**: PASS (`menu → paused` rejected, `won → paused` rejected, restarts allowed).
- **Ray-vs-AABB & focus/fog checks**: PASS (4 px wall occlusion, blocked beam = 0 focus, full fog < `0.6`).
- **Level 1 complete WIN sequence** (with eruptions): **PASS** (`14.8 s`, receiver reached `100%`).
- **Level 1 complete LOSS sequence** (no venting): **PASS** (`9.6 s`, `pressure_max`).
- **Level 2 complete WIN sequence** (both receivers + alternating eruptions): **PASS** (`20.1 s`, both receivers reached `100%`).
- **Level 2 complete LOSS sequence** (no venting): **PASS** (`10.0 s`).
- **Full restart state reset**: **PASS** (`outcome`, `lossReason`, `elapsedTime`, `pressure`, `ventFog`, `redlineTimer`, both receivers, `activeMirrorIndex`, and both geyser states all reset cleanly).
- **Performance benchmark**: `600` ticks of Level 2 completed in **`6.30 ms`** (`0.0105 ms/tick`).

### Git Status
- `NOT_A_GIT_REPO` (no `.git` directory present in `c:\Users\SRI\Desktop\geyser-catoptric`).

---

## Remaining Known Issues / Manual Desktop Checks
1. **Live Web Audio loudness & SFX balance**: Audio engine initializes lazily with zero console errors and mute toggle (`M` / HUD `SFX ↔ OFF`) works in Chromium, but subjective volume comfort/balance of `tilt`, `vent`, `warning`, `eruption`, `win`, and `lose` SFX requires listening on your desktop speakers/headphones.
2. **Win/Lose overlay visual inspection in desktop browser**: End-state simulation logic passed for both Level 1 and Level 2 in headless Node tests, but full visual confirmation of the Win/Lose overlays and the updated charge ring alignment should be done during a quick manual desktop playthrough at `http://127.0.0.1:4173`.
3. **Optional GitHub Pages deployment note**: The project is ready for static hosting (all relative paths, zero build step), though two things are worth noting before deploying:
   - Total PNG asset size in `assets/` is ~26 MB (first load over slow connections relies on the loading progress bar).
   - GitHub Pages must be served over HTTPS/HTTP (not `file://`) so ES modules and canvas `getImageData` chroma-keying work without CORS taint errors.

---

## Mirror Movement Enhancement — Milestone 1 (2026-12-22)

### Summary of Changes
- **Smooth mechanical rotation** (`src/simulation.js`): Added `targetAngleDeg`, `angularVelocityDeg`, exponential damping toward target for both keyboard and mouse controls, and invariant `pivotX` / `pivotY` coordinates.
- **Stationary tripod mount** (`src/renderer.js`): Split mirror rendering at the brass gear pivot (`pivotY = -12`) so the tripod legs stay rock-solid while only the upper parabolic dish rotates smoothly around the axle.
- **Rotation boundary stops** (`src/simulation.js`, `src/renderer.js`, `src/audio.js`): Added `atLimit` (`-1`/`0`/`+1`), `limitPulse`, edge-triggered `limit` event, brass elevation arc with limit stop dots (amber/red flash at stop), and subtle brass stop thud SFX (`playLimitStop()`).
- **Metallic movement SFX** (`src/audio.js`): Upgraded `playTilt(speed)` to a throttled metallic brass ratchet click + subtle body tick respecting mute state.
- **Level 2 selection feedback** (`src/renderer.js`): Enhanced active mirror reticle + brass elevation arc while keeping inactive mirrors visible at their retained angles.

### Automated Tests — PASS
- `node --check` passed on `src/simulation.js`, `src/audio.js`, `src/renderer.js`, `src/main.js`.
- **Smooth rotation & reflection accuracy**: Eases progressively toward target (no instant snap), settles at `< 0.2°` error, `beamFocus > 0.99`.
- **Pivot consistency**: `pivotX` and `pivotY` remained identical across full `-55°` to `+55°` sweep.
- **Rotation boundaries**: Clamped strictly to `[-55°, +55°]`, `atLimit` reports `-1`/`+1`, `limit` event emitted, `limitPulse > 0`.
- **Level 2 compatibility**: Inactive mirror retained its exact previous angle while active mirror rotated.
- **Regression suite**: `ALL_MIRROR_AND_REGRESSION_TESTS_PASSED | L1_win_s=14.8 | L2_win_s=20.1 | L2_600ticks_ms=7.41`.

### Live Browser QA (`http://127.0.0.1:4173`) — PASS
- **Network & Console**: **48/48 HTTP `200 OK`**, **0 console errors**, **0 failed requests**.
- **Level 1**: Brass elevation arc + limit dots visible; holding `KeyD` hit `+55°` limit with lit amber/red stop dot and stationary tripod feet; mouse aiming smoothly settled onto receiver (`charge` `2% → 31%`); nudged charge arc frames crystal glass cleanly.
- **Level 2** (host-verified `final_step_47.png`): Both mirrors & receivers visible; `KeyE` shifted cyan reticle + brass arc + `MIRROR 2 (Q/E)` badge to Mirror 2 while Mirror 1 retained its tilted downward angle; warning telegraph glow clean with no magenta edges; no floating seam at pivot line.

---

## 35-Enhancement Campaign & Final Audit (2026-12-22)

- **Commits added on top of `286f2c0`**: **35 meaningful commits** spanning Phases A–E (see [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) and [IMPLEMENTATION_CHECKLIST.md](IMPLEMENTATION_CHECKLIST.md)).
- **Automated Regression Suite (`node tests/regression.mjs`)**: **PASS**
  - `REGRESSION_PASS | L1_win=14.8s | L2_win=20.1s | L2_600ticks=15.55ms | milestones=1,2,3,4`
  - Verified: relative asset paths (zero `/assets/` or `assests` typos), FSM transitions, ray-vs-AABB 4 px plume occlusion, focus/fog math, smooth mirror rotation & `< 0.2°` accuracy, pivot invariance, `[-55°, +55°]` stops & `limit` event, no charge when beam misses, 25%/50%/75%/100% milestone stages, Level 2 `switchFlash` & alternating geysers, Level 1 & Level 2 complete WIN/LOSS sequences, and full restart resets.
- **Syntax Audit**: `node --check` passed on all 12 ES modules under `src/`.
- **Manual Desktop Note**: Subjective Web Audio loudness through speakers/headphones and final visual feel across the 35 new polish effects should be spot-checked in your desktop browser after pushing.

---

## 35-Enhancement Master Development Audit (2026-12-22)

- **New commits added on top of `286f2c0`**: **35** (see `DEVELOPMENT_LOG.md` and `IMPLEMENTATION_CHECKLIST.md`).
- **Automated regression suite (`node tests/regression.mjs`)**: **PASS** (covers relative paths, FSM, raycast occlusion, focus/fog math, mirror smoothing/limits/pivot invariance, Level 1 & Level 2 win/loss, milestones 25/50/75/100%, full restart reset, and 600-tick Level 2 performance budget).
- **GitHub Pages readiness**:
  - Zero build step, pure ES modules (`index.html` → `./src/main.js`).
  - All 11 PNG assets referenced via relative `assets/...` paths; zero `/assets/` or Windows absolute paths.
  - Known note: PNG assets total ~26 MB on cold load (covered by the brass loading bar); serve over HTTP/HTTPS (not `file://`) for ES modules and canvas chroma-keying.

---

## Level 3 — The Prismatic Caldera (2026-12-22)

### Automated Regression Suite (`node tests/regression.mjs`) — PASS
- Output: `REGRESSION_PASS | L1_win=14.8s | L2_win=20.1s | L3_win=23.4s | L2_600ticks=7.98ms | L3_600ticks=5.58ms | L3_seq=0->2->1 | milestones=1,2,3,4`
- Verified:
  - Levels 1 & 2 preserved unchanged (win times `14.8s` and `20.1s`, milestones `1,2,3,4`).
  - `LEVEL_IDS = [1, 2, 3]` and `getNextLevelId` (`1 → 2 → 3 → null`).
  - Level 3 entity counts & bounds: 2 mirrors, 1 prism, 2 receivers, 3 geysers (`LEFT`, `CENTRE`, `RIGHT`).
  - Prism inactive when mirrors miss; activates when sunlight hits; `Q` (`+5°`) rotates both outgoing beams cleanly and settles at `0°` without switching mirrors; `E` switches mirrors.
  - Single completed receiver does NOT trigger victory; both at `100%` triggers victory.
  - Obstructing RIGHT outgoing beam (or LEFT) stops **both** outgoing beams and pauses charging on both receivers; clearing steam restores both automatically.
  - Non-sequential geyser eruption sequence confirmed: **`0 → 2 → 1` (`LEFT → RIGHT → CENTRE`)**.
  - Level 3 loss (no venting) and full restart reset verified (`outcome=null`, charges `0`, prism `-25°`, `blocked=false`).
  - Performance: 600 ticks of Level 3 completed in **`5.58 ms`**.

### Live Browser QA — UNAVAILABLE (Honest Status)
- **Not performed**: The Chrome DevTools subagent could not connect because `C:\Users\SRI\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` was missing (`ENOENT` — Chrome remote debugging not enabled).
- **Remaining manual desktop checks** at `http://127.0.0.1:4173`:
  1. Main menu shows `PLAY LEVEL 1`, `PLAY LEVEL 2`, and `PLAY LEVEL 3` cleanly.
  2. Level 2 victory offers `LEVEL 3`; Level 3 victory displays `FINAL CLEAR · GAME COMPLETE`.
  3. Verify volcanic amber tint, prism triangle & mount, split cyan/gold beams, and `PRISM -25° (Q +5°)` pill.
  4. Press `Q` 5 times to confirm prism rotates to `0°` (`SPLIT LOCKED`) without switching mirrors; press `E` to switch `M1 ↔ M2`.
  5. Confirm `STEAM BLOCKED` state & short red stubs when LEFT, RIGHT, or CENTRE geyser erupts.
  6. Confirm `P` pause, `R` reset (`prism` back to `-25°`, both receivers `0%`), `M` mute, and procedural prism SFX levels.

---

## Steam Animation Fix — Removed Vertical Warning Rectangle (2026-12-23)

- **Root cause**: `src/renderer.js` → `_drawGeyserBases()` drew a vertical dashed red preview box (`ctx.strokeRect(g.x - g.plumeWidth * 0.48, g.groundY - g.plumeMaxHeight * 0.72, ...)`) during the `1.5 s` `warning` state before each steam plume erupted. Additionally, `_drawEruptions()` had a solid `ctx.fillRect(...)` fallback column if `steamFrames` failed to load.
- **Fix**:
  - Replaced `ctx.strokeRect(...)` in `_drawGeyserBases()` with a soft elliptical thermal heat shimmer gradient + 3 organic rising pre-steam puffs (`ctx.arc(...)`).
  - Replaced the `ctx.fillRect(...)` placeholder in `_drawEruptions()` with 7 overlapping tapered translucent steam cloud circles.
  - Kept `src/simulation.js` (`g.plumeRect` physics AABB), beam occlusion, Level 3 `BOTH BEAMS STOP` rule, red stub rays, HUD feedback, and `LEFT → RIGHT → CENTRE` sequence completely untouched.
- **Regression test result**: `REGRESSION_PASS | L1_win=14.8s | L2_win=20.1s | L3_win=23.4s | L2_600ticks=8.47ms | L3_600ticks=4.12ms | L3_seq=0->2->1 | milestones=1,2,3,4`.
- **Browser visual verification**: **Not completed automatically** (Chrome remote debugging was unavailable in the previous check). Please hard-refresh (`Ctrl+Shift+R`) in your desktop browser at `http://127.0.0.1:4173` and verify Levels 1, 2, and 3 show soft rising warning vapor with zero vertical rectangle before eruptions.

---

## Note on Server
The local Node static server used for testing is running on `http://127.0.0.1:4173`. No deployment has been performed.
