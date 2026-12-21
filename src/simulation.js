// Pure fixed-timestep simulation (no DOM/Canvas dependency for headless Node testing).

import { getLevelConfig, SHARED_PHYSICS } from './config.js';
import {
  clamp,
  computeBeamDirection,
  angleDegTowardTarget,
  angleBetweenDeg,
  rayIntersectAABB,
  computeBeamFocus,
} from './physics.js';

export class GameSimulation {
  constructor(levelId = 1) {
    this.levelId = levelId;
    this.config = getLevelConfig(levelId);
    this.reset(levelId);
  }

  reset(levelId = this.levelId) {
    this.levelId = levelId;
    this.config = getLevelConfig(levelId);

    this.elapsedTime = 0;
    this.activeMirrorIndex = 0;

    this.pressure = 18;
    this.prevPressure = 18;
    this.ventFog = 0;
    this.venting = false;
    this.redlineTimer = 0;

    this.outcome = null; // null | 'won' | 'lost'
    this.lossReason = null; // null | 'pressure_max' | 'redline_timeout'
    this.nextEruptLane = 0;

    this.mirrors = this.config.mirrors.map((m) => ({
      id: m.id,
      x: m.x,
      y: m.y,
      pivotX: m.x,
      pivotY: m.y - 16,
      facing: m.facing,
      sunOriginX: m.sunOriginX,
      sunOriginY: m.sunOriginY,
      angleDeg: m.initialAngleDeg,
      prevAngleDeg: m.initialAngleDeg,
      targetAngleDeg: m.initialAngleDeg,
      angularVelocityDeg: 0,
      atLimit: 0, // -1 min, 0 none, +1 max
      limitPulse: 0, // 0..1 visual stop feedback
      _prevAtLimit: 0,
      selectionGlow: 0,
      switchFlash: 0,
      settleTime: 0,
      settleAmp: 0,
      _peakVel: 0,
      beamFocus: 0,
      rawAngleErrorDeg: 0,
      blocked: false,
      blockedByGeyserId: null,
      beamEndX: m.x,
      beamEndY: m.y,
      prevBeamEndX: m.x,
      prevBeamEndY: m.y,
      beamDirX: 1,
      beamDirY: 0,
      beamAngleRad: 0,
    }));

    this.receivers = this.config.receivers.map((r) => ({
      id: r.id,
      mirrorId: r.mirrorId,
      x: r.x,
      y: r.y,
      radius: r.radius,
      charge: 0,
      charging: false,
      beamFocus: 0,
      visualGlow: 0,
      milestoneStage: 0, // 0, 1 (25%), 2 (50%), 3 (75%), 4 (100%)
      activationFlash: 0,
    }));

    this.geysers = this.config.geysers.map((g, idx) => ({
      id: g.id,
      x: g.x,
      groundY: g.groundY,
      plumeWidth: g.plumeWidth,
      plumeMaxHeight: g.plumeMaxHeight,
      state: 'calm', // 'calm' | 'warning' | 'erupting' | 'retracting'
      stateTimer: 0,
      // Stagger initial timer cleanly
      cycleTimer: this.config.alternateLanes
        ? (idx === 0 ? this.config.initialWarningOffset : Infinity)
        : this.config.initialWarningOffset,
      plumeHeight: 0,
      plumeRect: null,
      animProgress: 0,
      warningPulse: 0,
    }));

    // Initialize active mirror highlight
    if (this.mirrors.length > 0) {
      this.mirrors[this.activeMirrorIndex].selectionGlow = 1;
    }

    // Reusable event list (avoid allocations per step)
    this._events = [];
    this._updateBeams();
  }

  getActiveMirror() {
    return this.mirrors[this.activeMirrorIndex] || this.mirrors[0];
  }

  switchMirror(delta = 1) {
    if (this.mirrors.length <= 1) return false;
    const n = this.mirrors.length;
    this.activeMirrorIndex = (this.activeMirrorIndex + delta + n) % n;
    this.mirrors[this.activeMirrorIndex].switchFlash = 1;
    return true;
  }

  setActiveMirror(index) {
    if (index >= 0 && index < this.mirrors.length) {
      this.activeMirrorIndex = index;
      this.mirrors[index].switchFlash = 1;
      return true;
    }
    return false;
  }

  drainEvents() {
    if (this._events.length === 0) return [];
    const out = this._events.slice();
    this._events.length = 0;
    return out;
  }

  step(dt, inputState) {
    if (this.outcome !== null) return;

    const cfg = this.config;
    this.elapsedTime += dt;
    this.prevPressure = this.pressure;

    for (let i = 0; i < this.mirrors.length; i++) {
      this.mirrors[i].prevAngleDeg = this.mirrors[i].angleDeg;
      this.mirrors[i].prevBeamEndX = this.mirrors[i].beamEndX;
      this.mirrors[i].prevBeamEndY = this.mirrors[i].beamEndY;
    }

    // 1. Handle mirror switching
    if (inputState.switchPrev) {
      this.switchMirror(-1);
      this._events.push({ type: 'switchMirror', mirrorIndex: this.activeMirrorIndex });
    } else if (inputState.switchNext) {
      this.switchMirror(1);
      this._events.push({ type: 'switchMirror', mirrorIndex: this.activeMirrorIndex });
    }

    // 2. Smooth mechanical mirror rotation (inactive mirrors retain angle & settle cleanly)
    const active = this.getActiveMirror();
    const pairReceiver = this.receivers[active.id];
    const minDeg = SHARED_PHYSICS.mirrorMinAngleDeg;
    const maxDeg = SHARED_PHYSICS.mirrorMaxAngleDeg;

    if (inputState.inputMode === 'mouse' && inputState.mouseTarget) {
      const rawDesired = angleDegTowardTarget(
        active,
        pairReceiver,
        inputState.mouseTarget.x,
        inputState.mouseTarget.y,
      );
      active.targetAngleDeg = clamp(rawDesired, minDeg, maxDeg);
    } else if (inputState.tiltAxis) {
      const rawDesired = active.targetAngleDeg + inputState.tiltAxis * cfg.mirrorKeyboardSpeedDeg * dt;
      active.targetAngleDeg = clamp(rawDesired, minDeg, maxDeg);
      // Detect pushing into mechanical rotation stop
      if (rawDesired < minDeg - 0.01 && active.angleDeg <= minDeg + 0.35) {
        active.limitPulse = 1;
      } else if (rawDesired > maxDeg + 0.01 && active.angleDeg >= maxDeg - 0.35) {
        active.limitPulse = 1;
      }
    }

    // Integrate every mirror smoothly toward its own targetAngleDeg (no snap, exact pivot)
    const stiffness = cfg.mirrorMouseLerp * 1.15;
    for (let i = 0; i < this.mirrors.length; i++) {
      const m = this.mirrors[i];
      const prev = m.angleDeg;
      const error = m.targetAngleDeg - prev;
      const smoothFactor = 1 - Math.exp(-stiffness * dt);
      const nextAngle = clamp(prev + error * smoothFactor, minDeg, maxDeg);
      m.angleDeg = Math.abs(error) < 0.005 ? m.targetAngleDeg : nextAngle;
      m.angularVelocityDeg = dt > 0 ? (m.angleDeg - prev) / dt : 0;

      // Visual-only mechanical settling tremor after rapid rotation stops (zero physics impact)
      const absVel = Math.abs(m.angularVelocityDeg);
      if (absVel > m._peakVel) {
        m._peakVel = absVel;
      }
      if (absVel < 12 && m._peakVel > 32) {
        m.settleAmp = Math.min(1, m._peakVel / 95);
        m.settleTime = 0;
        m._peakVel = 0;
      } else if (absVel < 6) {
        m._peakVel = Math.max(0, m._peakVel - dt * 120);
      }
      if (m.settleAmp > 0.002) {
        m.settleTime += dt;
        m.settleAmp = Math.max(0, m.settleAmp * Math.exp(-9.5 * dt));
      }

      // Track mechanical limit contact & decay pulse
      if (m.angleDeg <= minDeg + 0.05) {
        m.atLimit = -1;
      } else if (m.angleDeg >= maxDeg - 0.05) {
        m.atLimit = 1;
      } else {
        m.atLimit = 0;
      }

      if (m.atLimit !== 0 && m._prevAtLimit === 0 && i === this.activeMirrorIndex) {
        m.limitPulse = 1;
        this._events.push({ type: 'limit', mirrorId: m.id, side: m.atLimit });
      }
      m._prevAtLimit = m.atLimit;
      m.limitPulse = Math.max(0, m.limitPulse - dt * 2.8);

      // Keep mechanical pivot invariant
      m.pivotX = m.x;
      m.pivotY = m.y - 16;

      // Smooth selection highlight transition (0..1) and switch ring flash decay
      const selTarget = i === this.activeMirrorIndex ? 1 : 0;
      m.selectionGlow += (selTarget - m.selectionGlow) * (1 - Math.exp(-10 * dt));
      m.switchFlash = Math.max(0, m.switchFlash - dt * 2.6);

      if (i === this.activeMirrorIndex && Math.abs(m.angularVelocityDeg) > 10) {
        this._events.push({
          type: 'tilt',
          mirrorId: m.id,
          speed: Math.min(1, Math.abs(m.angularVelocityDeg) / cfg.mirrorKeyboardSpeedDeg),
        });
      }
    }

    // 3. Steam vent and mirror fog
    this.venting = Boolean(inputState.vent);
    if (this.venting) {
      this.ventFog = clamp(this.ventFog + cfg.ventFogBuildRate * dt, 0, 1);
      this._events.push({ type: 'vent' });
    } else {
      this.ventFog = clamp(this.ventFog - cfg.ventFogClearRate * dt, 0, 1);
    }

    // 4. Eruption cycle per lane
    this._updateGeysers(dt);

    // 5. Beam reflection, ray-vs-AABB occlusion, and focus for ALL mirrors simultaneously
    this._updateBeams();

    // 6. Receiver charging (only when beamFocus > focusThreshold and unblocked)
    let totalFocus = 0;
    let allCharged = true;
    for (let i = 0; i < this.receivers.length; i++) {
      const r = this.receivers[i];
      const m = this.mirrors[r.mirrorId];
      r.beamFocus = m.beamFocus;
      totalFocus += m.beamFocus;

      if (m.beamFocus > SHARED_PHYSICS.focusThreshold && !m.blocked) {
        r.charging = true;
        r.charge = clamp(r.charge + cfg.chargeRate * m.beamFocus * dt, 0, SHARED_PHYSICS.maxCharge);
      } else {
        r.charging = false;
        if (cfg.chargeDecay > 0) {
          r.charge = clamp(r.charge - cfg.chargeDecay * dt, 0, SHARED_PHYSICS.maxCharge);
        }
      }

      // Track distinct charge milestone stages (25%, 50%, 75%, 100%)
      const stage = r.charge >= 100 ? 4 : r.charge >= 75 ? 3 : r.charge >= 50 ? 2 : r.charge >= 25 ? 1 : 0;
      if (stage > r.milestoneStage) {
        r.milestoneStage = stage;
        if (stage === 4) {
          r.activationFlash = 1;
        }
        this._events.push({ type: 'milestone', receiverId: r.id, stage, x: r.x, y: r.y - 14 });
      } else if (stage < r.milestoneStage) {
        r.milestoneStage = stage;
      }
      r.activationFlash = Math.max(0, r.activationFlash - dt * 1.4);

      // Smooth charge-dependent glow driven strictly by real gameplay charge & active focus
      const glowTarget = clamp((r.charge / SHARED_PHYSICS.maxCharge) * 0.72 + (r.charging ? 0.28 * m.beamFocus : 0), 0, 1);
      r.visualGlow += (glowTarget - r.visualGlow) * (1 - Math.exp(-8 * dt));

      if (r.charge < SHARED_PHYSICS.maxCharge) {
        allCharged = false;
      }
    }

    // 7. Central pressure gauge update
    const focusRatio = totalFocus / this.mirrors.length;
    const heating = cfg.ambientHeat + cfg.focusHeat * totalFocus;
    const cooling = (this.venting ? cfg.ventCoolRate : 0) + (focusRatio < 0.2 ? cfg.naturalCool : 0);
    this.pressure = clamp(this.pressure + (heating - cooling) * dt, 0, SHARED_PHYSICS.maxPressure);

    // 8. Redline timer & loss check
    if (this.pressure >= cfg.redline) {
      this.redlineTimer += dt;
    } else {
      this.redlineTimer = Math.max(0, this.redlineTimer - cfg.redlineRecovery * dt);
    }

    // 9. Win / Lose evaluation
    if (this.pressure >= SHARED_PHYSICS.maxPressure) {
      this.outcome = 'lost';
      this.lossReason = 'pressure_max';
      this._events.push({ type: 'lose', reason: 'pressure_max' });
    } else if (this.redlineTimer >= cfg.redlineGrace) {
      this.outcome = 'lost';
      this.lossReason = 'redline_timeout';
      this._events.push({ type: 'lose', reason: 'redline_timeout' });
    } else if (allCharged) {
      this.outcome = 'won';
      this._events.push({ type: 'win' });
    }
  }

  _updateGeysers(dt) {
    const cfg = this.config;
    for (let i = 0; i < this.geysers.length; i++) {
      const g = this.geysers[i];

      if (g.state === 'calm') {
        g.plumeHeight = 0;
        g.plumeRect = null;
        g.animProgress = 0;
        g.warningPulse = 0;

        if (Number.isFinite(g.cycleTimer)) {
          g.cycleTimer -= dt;
          if (g.cycleTimer <= 0) {
            g.state = 'warning';
            g.stateTimer = cfg.warningDuration;
            this._events.push({ type: 'warning', geyserId: g.id, x: g.x, y: g.groundY });
          }
        }
      } else if (g.state === 'warning') {
        g.stateTimer -= dt;
        const p = 1 - Math.max(0, g.stateTimer) / cfg.warningDuration;
        g.warningPulse = 0.45 + 0.55 * Math.abs(Math.sin(p * Math.PI * 5));
        if (g.stateTimer <= 0) {
          g.state = 'erupting';
          g.stateTimer = cfg.eruptionDuration;
          g.warningPulse = 0;
          this._events.push({ type: 'eruption', geyserId: g.id, x: g.x, y: g.groundY });
        }
      } else if (g.state === 'erupting') {
        g.stateTimer -= dt;
        const p = 1 - Math.max(0, g.stateTimer) / cfg.eruptionDuration;
        // Fast rise in first 25% of eruption duration, sustain full column
        const rise = clamp(p / 0.25, 0, 1);
        g.animProgress = rise;
        g.plumeHeight = g.plumeMaxHeight * rise;
        g.plumeRect = {
          x: g.x - g.plumeWidth * 0.5,
          y: g.groundY - g.plumeHeight,
          w: g.plumeWidth,
          h: g.plumeHeight,
        };

        if (g.stateTimer <= 0) {
          g.state = 'retracting';
          g.stateTimer = SHARED_PHYSICS.retractDuration;
        }
      } else if (g.state === 'retracting') {
        g.stateTimer -= dt;
        const p = clamp(g.stateTimer / SHARED_PHYSICS.retractDuration, 0, 1);
        g.animProgress = p;
        g.plumeHeight = g.plumeMaxHeight * p;
        g.plumeRect = g.plumeHeight > 12
          ? {
              x: g.x - g.plumeWidth * 0.5,
              y: g.groundY - g.plumeHeight,
              w: g.plumeWidth,
              h: g.plumeHeight,
            }
          : null;

        if (g.stateTimer <= 0) {
          g.state = 'calm';
          g.plumeHeight = 0;
          g.plumeRect = null;
          g.animProgress = 0;
          if (cfg.alternateLanes && this.geysers.length > 1) {
            this.nextEruptLane = (i + 1) % this.geysers.length;
            g.cycleTimer = Infinity;
            this.geysers[this.nextEruptLane].cycleTimer = Math.max(
              0.5,
              cfg.eruptionInterval - cfg.warningDuration - cfg.eruptionDuration,
            );
          } else {
            g.cycleTimer = Math.max(
              1.0,
              cfg.eruptionInterval - cfg.warningDuration - cfg.eruptionDuration,
            );
          }
        }
      }
    }
  }

  _updateBeams() {
    const cfg = this.config;
    for (let i = 0; i < this.mirrors.length; i++) {
      const m = this.mirrors[i];
      const r = this.receivers[i];
      const dir = computeBeamDirection(m, r, m.angleDeg);
      m.beamDirX = dir.dx;
      m.beamDirY = dir.dy;
      m.beamAngleRad = dir.angleRad;

      const toRx = r.x - m.x;
      const toRy = r.y - m.y;
      const distToReceiver = Math.hypot(toRx, toRy);
      m.rawAngleErrorDeg = angleBetweenDeg(dir.dx, dir.dy, toRx, toRy);

      // Ray-vs-AABB test against all active plumes (zero tunnelling)
      let closestT = SHARED_PHYSICS.beamLength;
      let blocked = false;
      let blockedId = null;

      for (let gIdx = 0; gIdx < this.geysers.length; gIdx++) {
        const g = this.geysers[gIdx];
        if (!g.plumeRect) continue;
        const hitT = rayIntersectAABB(m.x, m.y, dir.dx, dir.dy, closestT, g.plumeRect);
        if (hitT !== null && hitT < closestT) {
          closestT = hitT;
          if (hitT < distToReceiver) {
            blocked = true;
            blockedId = g.id;
          }
        }
      }

      // If beam is aimed closely at receiver and unblocked, terminate cleanly at receiver center
      const rawFocus = clamp(1 - m.rawAngleErrorDeg / cfg.focusMaxAngleErrorDeg, 0, 1);
      if (!blocked && rawFocus > 0.35 && distToReceiver < closestT) {
        closestT = distToReceiver;
      }

      m.blocked = blocked;
      m.blockedByGeyserId = blockedId;
      m.beamEndX = m.x + dir.dx * closestT;
      m.beamEndY = m.y + dir.dy * closestT;
      m.beamFocus = computeBeamFocus(
        m.rawAngleErrorDeg,
        cfg.focusMaxAngleErrorDeg,
        this.ventFog,
        cfg.ventFogPenalty,
        blocked,
      );
    }
  }
}
