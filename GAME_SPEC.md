# Geyser Catoptric – Spec
Canvas: 1280x720, single screen, HTML5 Canvas + vanilla JS, no build step.

Concept: Tilt a parabolic mirror to focus sunlight on a solar receiver.
Focused light heats the geyser basin and raises the central PRESSURE GAUGE.
If pressure passes the REDLINE the geyser erupts = LOSE.

Controls: A/D or Left/Right = tilt mirror. Mouse move = aim mirror at cursor.
Space (hold) = vent steam (pressure drops fast, but mirror fogs and beam
focus weakens). R = instant restart. P/Esc = pause. Q/E = switch active
mirror (Level 2).

Core variables: mirrorAngle, beamFocus (0-1, based on angle error to the
receiver), receiverCharge (0-100), pressure (0-100), redline = 85,
ventFog (0-1), eruptionTimer.

Rules:
- Receiver charges only while beamFocus > 0.6.
- Pressure rises with beamFocus and with ambient geyser heat; falls when venting.
- Eruption cycle: every N seconds a steam plume column rises across the beam
  path (collision rect) and blocks light for ~2s. A warning telegraph (rumble,
  ground glow) shows 1.5s before.
- WIN: receiverCharge reaches 100 (Level 2: both receivers).
- LOSE: pressure >= 100 (gauge needle past redline for 1.5s = eruption).

Level 1 (guided): 1 mirror, 1 receiver, slow calm geysers, on-screen tutorial
hints, forgiving redline timer, eruption every 14s.
Level 2 (hard): 2 mirrors in split lanes, 2 receivers, faster pressure rise,
eruptions every 8s alternating lanes, tighter hold-time to charge, no hints.
Level 3 (The Prismatic Caldera): 2 rotatable mirrors, 1 rotatable central
optical prism (splits incoming sunlight into 2 outgoing beams), 2 solar
receivers, 3 geothermal geyser lanes erupting in non-sequential order
(LEFT -> RIGHT -> CENTRE -> repeat, ~7s interval). Controls in Level 3:
E switches active mirror, Q rotates the optical prism clockwise (+5° per
press; does NOT switch mirrors). Obstructing either outgoing prism beam
with steam stops BOTH outgoing beams until cleared. Deep volcanic amber
atmosphere. Both receivers must reach 100% to trigger FINAL CLEAR.

HUD: pressure gauge center-top with red zone, receiver charge bars, timer,
level label, win/lose overlay with "R to restart".
Juice: screen shake on eruption, steam particles, beam glow, gauge needle
jitter near redline, SFX for tilt, vent, warning, eruption, win, lose.