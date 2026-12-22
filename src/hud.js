// Brass & dark-glass HUD renderer + interactive overlay buttons (menu, paused, won, lost).

import { CANVAS_WIDTH, CANVAS_HEIGHT, PALETTE, SHARED_PHYSICS, getNextLevelId } from './config.js';
import { GAME_STATES } from './stateMachine.js';
import { clamp } from './physics.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export class GameHud {
  constructor(assets) {
    this.assets = assets;
    this.buttons = [];
    this.displayPressure = 18;
    this.displayCharges = [0, 0];
    this.overlayAlpha = 0;
    this.transitionAlpha = 0;
    this.hoveredButton = null;
    this._lastHudTime = null;
    this.overlayFade = 0;
    this._lastOverlayState = null;
  }

  resetVisuals(pressure = 18) {
    this.displayPressure = pressure;
    this.displayCharges = [0, 0];
    this.overlayAlpha = 0;
    this.overlayFade = 0;
    this._lastOverlayState = null;
  }

  hitTest(x, y) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b.id;
      }
    }
    return null;
  }

  render(ctx, state, sim, audioMuted, alpha, timeSec, activeKeys = null) {
    this.buttons = [];

    if (state === GAME_STATES.MENU) {
      this._renderMenu(ctx, sim, timeSec);
      return;
    }

    // Active gameplay HUD (visible in playing, paused, won, lost)
    this._renderPressureGauge(ctx, sim, alpha, timeSec);
    this._renderReceiverBars(ctx, sim);
    this._renderTopCorners(ctx, sim, audioMuted);

    if (sim.config.tutorialsEnabled && state === GAME_STATES.PLAYING) {
      this._renderTutorialHints(ctx, sim);
    }

    if (state === GAME_STATES.PLAYING && activeKeys) {
      this._renderActiveKeys(ctx, activeKeys);
    }

    if (state !== this._lastOverlayState) {
      this._lastOverlayState = state;
      this.overlayFade = 0;
    }
    this.overlayFade = Math.min(1, this.overlayFade + 0.08);

    if (state === GAME_STATES.PAUSED) {
      this._renderPausedOverlay(ctx, sim);
    } else if (state === GAME_STATES.WON) {
      this._renderWonOverlay(ctx, sim);
    } else if (state === GAME_STATES.LOST) {
      this._renderLostOverlay(ctx, sim);
    }
  }

  _renderPressureGauge(ctx, sim, alpha, timeSec) {
    const cx = CANVAS_WIDTH * 0.5;
    const cy = 94;
    const radius = 72;
    const interpP = sim.prevPressure + (sim.pressure - sim.prevPressure) * alpha;
    const dtHud = this._lastHudTime === null ? 1 / 60 : Math.min(0.05, Math.max(0, timeSec - this._lastHudTime));
    this._lastHudTime = timeSec;
    this.displayPressure += (interpP - this.displayPressure) * (1 - Math.exp(-12 * dtHud));
    const smoothP = Math.abs(interpP - this.displayPressure) > 15 ? interpP : this.displayPressure;
    const normP = clamp(smoothP / SHARED_PHYSICS.maxPressure, 0, 1);

    // Damped needle jitter near redline
    let jitterRad = 0;
    if (smoothP >= sim.config.redline - 6) {
      const intensity = clamp((smoothP - (sim.config.redline - 6)) / 21, 0, 1);
      jitterRad = (Math.sin(timeSec * 47) * 0.65 + Math.cos(timeSec * 83) * 0.35) * 0.08 * intensity;
    }

    // Sweep angle: -130° (0 pressure) to +130° (100 pressure)
    const startDeg = -130;
    const endDeg = 130;
    const needleRad = ((startDeg + (endDeg - startDeg) * normP) * Math.PI) / 180 + jitterRad;

    ctx.save();

    // Soft glass backdrop behind gauge
    ctx.fillStyle = 'rgba(10, 19, 22, 0.58)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
    ctx.fill();

    if (this.assets.gaugeDial && this.assets.gaugeKeyedOk) {
      const dial = this.assets.gaugeDial;
      const dw = 170;
      const dh = (dial.height / dial.width) * dw;
      ctx.drawImage(dial, cx - dw * 0.5, cy - dh * 0.44, dw, dh);

      // Draw needle (sliced or crisp procedural brass-red needle aligned to exact dial center)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(needleRad);
      this._drawProceduralNeedle(ctx, 50);
      ctx.restore();
    } else {
      // Crisp procedural brass/glass gauge matching Style Bible
      ctx.lineWidth = 10;
      ctx.strokeStyle = PALETTE.brass;
      ctx.fillStyle = PALETTE.rockDeep;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const arcStart = (-130 - 90) * (Math.PI / 180);
      const arcSpan = (260 * Math.PI) / 180;
      ctx.lineWidth = 9;
      ctx.strokeStyle = PALETTE.safe;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 14, arcStart, arcStart + arcSpan * 0.55);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.sulfur;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 14, arcStart + arcSpan * 0.55, arcStart + arcSpan * 0.85);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 14, arcStart + arcSpan * 0.85, arcStart + arcSpan);
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(needleRad);
      this._drawProceduralNeedle(ctx, radius - 20);
      ctx.restore();
    }

    // Numeric readout pill under gauge
    const isDanger = interpP >= sim.config.redline;
    drawRoundRect(ctx, cx - 58, cy + 54, 116, 26, 8);
    ctx.fillStyle = isDanger ? 'rgba(130, 26, 19, 0.9)' : PALETTE.glass;
    ctx.fill();
    ctx.strokeStyle = isDanger ? PALETTE.danger : PALETTE.glassBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isDanger ? '#FFD3CE' : PALETTE.steam;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = isDanger
      ? `REDLINE ${(sim.config.redlineGrace - sim.redlineTimer).toFixed(1)}s`
      : `PSI ${Math.round(interpP)}%`;
    ctx.fillText(label, cx, cy + 67);

    // Warning triangle icon next to gauge when near redline
    if (isDanger && this.assets.icons.warning) {
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * 14);
      ctx.globalAlpha = pulse;
      ctx.drawImage(this.assets.icons.warning, cx + 66, cy + 44, 42, 42);
    }

    ctx.restore();
  }

  _drawProceduralNeedle(ctx, length) {
    // Needle shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.lineTo(2, -length);
    ctx.lineTo(7, 14);
    ctx.closePath();
    ctx.fill();

    // Red-brass pointer
    ctx.fillStyle = PALETTE.danger;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, 12);
    ctx.lineTo(0, -length);
    ctx.lineTo(5, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pivot cap
    ctx.fillStyle = PALETTE.brassLight;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.rockDeep;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  _renderReceiverBars(ctx, sim) {
    const startX = 24;
    const startY = 20;
    const barW = 210;
    const barH = 18;

    ctx.save();
    for (let i = 0; i < sim.receivers.length; i++) {
      const r = sim.receivers[i];
      const y = startY + i * 54;
      const targetPct = clamp(r.charge / SHARED_PHYSICS.maxCharge, 0, 1);
      const prevDisp = this.displayCharges[i] || 0;
      const dispPct = prevDisp + (targetPct - prevDisp) * 0.24;
      this.displayCharges[i] = Math.abs(targetPct - dispPct) < 0.002 ? targetPct : dispPct;
      const pct = this.displayCharges[i];

      drawRoundRect(ctx, startX, y, barW + 20, 44, 10);
      ctx.fillStyle = PALETTE.glass;
      ctx.fill();
      ctx.strokeStyle = r.charging ? PALETTE.sunbeam : PALETTE.glassBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = PALETTE.steam;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const title = sim.receivers.length > 1 ? `RECEIVER ${i + 1}` : 'SOLAR RECEIVER';
      ctx.fillText(title, startX + 10, y + 6);

      ctx.textAlign = 'right';
      ctx.fillStyle = r.charging ? PALETTE.sunbeam : PALETTE.safe;
      ctx.fillText(`${Math.floor(r.charge)}%`, startX + barW + 10, y + 6);

      // Track
      drawRoundRect(ctx, startX + 10, y + 23, barW, barH - 6, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();

      // Fill
      if (pct > 0) {
        const fw = Math.max(8, barW * pct);
        drawRoundRect(ctx, startX + 10, y + 23, fw, barH - 6, 5);
        const grad = ctx.createLinearGradient(startX + 10, 0, startX + 10 + barW, 0);
        grad.addColorStop(0, PALETTE.safe);
        grad.addColorStop(1, PALETTE.sunbeam);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // 25%, 50%, 75% milestone notch ticks on charge bar
      ctx.strokeStyle = 'rgba(10, 19, 22, 0.72)';
      ctx.lineWidth = 1.5;
      for (const frac of [0.25, 0.5, 0.75]) {
        const tx = startX + 10 + barW * frac;
        ctx.beginPath();
        ctx.moveTo(tx, y + 23);
        ctx.lineTo(tx, y + 35);
        ctx.stroke();
      }
    }

    // Active vent fog meter (small pill below receiver bars)
    const fy = startY + sim.receivers.length * 54;
    if (sim.ventFog > 0.02 || sim.venting) {
      drawRoundRect(ctx, startX, fy, 160, 26, 8);
      ctx.fillStyle = PALETTE.glass;
      ctx.fill();
      ctx.strokeStyle = PALETTE.glassBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = PALETTE.steam;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`FOG ${Math.round(sim.ventFog * 100)}%`, startX + 10, fy + 13);

      const fx = startX + 74;
      const fw = 76;
      drawRoundRect(ctx, fx, fy + 9, fw, 8, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      if (sim.ventFog > 0) {
        drawRoundRect(ctx, fx, fy + 9, Math.max(6, fw * sim.ventFog), 8, 4);
        ctx.fillStyle = PALETTE.steam;
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _renderTopCorners(ctx, sim, audioMuted) {
    // Level & timer badge (top-right left of icon buttons)
    const bx = CANVAS_WIDTH - 310;
    const by = 20;
    ctx.save();
    drawRoundRect(ctx, bx, by, 134, 44, 10);
    ctx.fillStyle = PALETTE.glass;
    ctx.fill();
    ctx.strokeStyle = PALETTE.glassBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(sim.config.shortName, bx + 67, by + 6);

    ctx.fillStyle = PALETTE.steam;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(formatTime(sim.elapsedTime), bx + 67, by + 21);

    // Icon buttons: Mute, Restart, Pause
    this._drawIconButton(ctx, 'mute', CANVAS_WIDTH - 164, by, 44, 44, null, audioMuted ? 'OFF' : 'SFX');
    this._drawIconButton(ctx, 'restart', CANVAS_WIDTH - 112, by, 44, 44, this.assets.icons.restart, 'R');
    this._drawIconButton(ctx, 'pause', CANVAS_WIDTH - 60, by, 44, 44, this.assets.icons.pause, 'II');

    // Active mirror status indicator (Level 2 & Level 3)
    if (sim.mirrors.length > 1 && this.assets.icons.reticle) {
      const m = sim.getActiveMirror();
      const status = m.blocked
        ? 'BLOCKED'
        : (m.beamFocus > SHARED_PHYSICS.focusThreshold ? 'LOCKED' : 'AIMING');
      const statusColor = m.blocked
        ? PALETTE.danger
        : (status === 'LOCKED' ? PALETTE.sunbeam : PALETTE.safe);

      const rx = 24;
      const ry = CANVAS_HEIGHT - 64;
      const switchHint = sim.prism ? '(E)' : '(Q/E)';
      drawRoundRect(ctx, rx, ry, 238, 42, 10);
      ctx.fillStyle = PALETTE.glass;
      ctx.fill();
      ctx.strokeStyle = statusColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.drawImage(this.assets.icons.reticle, rx + 6, ry + 5, 32, 32);
      ctx.fillStyle = PALETTE.steam;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`M${sim.activeMirrorIndex + 1} · ${Math.round(m.angleDeg)}° ${switchHint}`, rx + 44, ry + 21);

      ctx.fillStyle = statusColor;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(status, rx + 226, ry + 21);
    }

    // Level 3 Optical Prism status pill (angle, alignment, steam obstruction warning)
    if (sim.prism) {
      const p = sim.prism;
      const px = CANVAS_WIDTH * 0.5 - 150;
      const py = CANVAS_HEIGHT - 64;
      let pStatus = 'INACTIVE';
      let pColor = PALETTE.glassBorder;
      if (p.blocked) {
        pStatus = 'STEAM BLOCKED';
        pColor = PALETTE.danger;
      } else if (p.aligned) {
        pStatus = 'SPLIT LOCKED';
        pColor = PALETTE.sunbeam;
      } else if (p.active) {
        pStatus = 'ROTATE (Q)';
        pColor = PALETTE.safe;
      }

      drawRoundRect(ctx, px, py, 300, 42, 10);
      ctx.fillStyle = p.blocked ? 'rgba(110, 20, 16, 0.88)' : PALETTE.glass;
      ctx.fill();
      ctx.strokeStyle = pColor;
      ctx.lineWidth = p.blocked ? 2 : 1.5;
      ctx.stroke();

      ctx.fillStyle = PALETTE.steam;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const dispDeg = Math.round(p.angleDeg);
      ctx.fillText(`PRISM ${dispDeg >= 0 ? '+' : ''}${dispDeg}° (Q +5°)`, px + 14, py + 21);

      ctx.fillStyle = p.blocked ? '#FFD3CE' : pColor;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(pStatus, px + 286, py + 21);
    }

    ctx.restore();
  }

  _drawIconButton(ctx, id, x, y, w, h, iconImg, fallbackLabel) {
    this.buttons.push({ id, x, y, w, h });
    if (iconImg) {
      ctx.drawImage(iconImg, x, y, w, h);
    } else {
      drawRoundRect(ctx, x, y, w, h, 8);
      ctx.fillStyle = PALETTE.glass;
      ctx.fill();
      ctx.strokeStyle = PALETTE.brassLight;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.steam;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallbackLabel, x + w * 0.5, y + h * 0.5);
    }
  }

  _renderActiveKeys(ctx, keys) {
    const caps = keys.isPrismLevel
      ? [
          { label: 'Q', w: 28, on: keys.prism },
          { label: 'E', w: 28, on: false },
          { label: 'A', w: 28, on: keys.left },
          { label: 'D', w: 28, on: keys.right },
          { label: 'SPACE', w: 68, on: keys.vent },
        ]
      : [
          { label: 'A', w: 28, on: keys.left },
          { label: 'D', w: 28, on: keys.right },
          { label: 'SPACE', w: 68, on: keys.vent },
        ];
    const totalW = caps.reduce((acc, c) => acc + c.w + 8, -8);
    let x = CANVAS_WIDTH - 24 - totalW;
    const baseY = CANVAS_HEIGHT - 54;
    ctx.save();
    for (const c of caps) {
      drawRoundRect(ctx, x, baseY, c.w, 28, 6);
      ctx.fillStyle = c.on ? PALETTE.brass : 'rgba(14, 31, 36, 0.72)';
      ctx.fill();
      ctx.strokeStyle = c.on ? PALETTE.sunbeam : PALETTE.glassBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = c.on ? PALETTE.rockDeep : PALETTE.steam;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, x + c.w * 0.5, baseY + 14);
      x += c.w + 8;
    }
    ctx.restore();
  }

  _renderTutorialHints(ctx, sim) {
    const m = sim.mirrors[0];
    let text = 'A / D or Move Mouse to aim sunlight at the receiver';
    if (sim.pressure >= sim.config.redline - 12) {
      text = 'Hold SPACE to vent steam before pressure hits REDLINE!';
    } else if (sim.geysers[0].state === 'warning') {
      text = 'Steam plume warning! Hold SPACE or wait for it to clear';
    } else if (m.beamFocus > SHARED_PHYSICS.focusThreshold) {
      text = 'Focused! Hold steady to charge receiver — watch your pressure';
    }

    ctx.save();
    drawRoundRect(ctx, CANVAS_WIDTH * 0.5 - 248, CANVAS_HEIGHT - 54, 496, 36, 10);
    ctx.fillStyle = 'rgba(10, 19, 22, 0.78)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.glassBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = PALETTE.sunbeam;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT - 36);
    ctx.restore();
  }

  _renderMenu(ctx, sim, timeSec) {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 20, 24, 0.62)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Center dark-glass brass panel (sized comfortably for 3 level buttons)
    const pw = 660;
    const ph = 400;
    const px = (CANVAS_WIDTH - pw) * 0.5;
    const py = (CANVAS_HEIGHT - ph) * 0.5;
    drawRoundRect(ctx, px, py, pw, ph, 16);
    ctx.fillStyle = 'rgba(14, 31, 36, 0.9)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Title
    ctx.fillStyle = PALETTE.sunbeam;
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GEYSER CATOPTRIC', CANVAS_WIDTH * 0.5, py + 76);

    ctx.fillStyle = PALETTE.steam;
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText(
      'Focus sunlight onto solar receivers. Vent steam before redline.',
      CANVAS_WIDTH * 0.5,
      py + 122,
    );

    // 3 Level buttons
    const pulse = 1 + Math.sin(timeSec * 3.5) * 0.012;
    this._drawMenuButton(
      ctx,
      'play_l1',
      CANVAS_WIDTH * 0.5 - 294,
      py + 172,
      184,
      58,
      'PLAY LEVEL 1',
      true,
      pulse,
    );
    this._drawMenuButton(
      ctx,
      'play_l2',
      CANVAS_WIDTH * 0.5 - 92,
      py + 172,
      184,
      58,
      'PLAY LEVEL 2',
      false,
      1,
    );
    this._drawMenuButton(
      ctx,
      'play_l3',
      CANVAS_WIDTH * 0.5 + 110,
      py + 172,
      184,
      58,
      'PLAY LEVEL 3',
      false,
      1,
    );

    // Controls cheat-sheet
    ctx.fillStyle = 'rgba(234, 244, 244, 0.85)';
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillText('A / D · Left / Right · Mouse: Aim Mirror  ·  SPACE (hold): Vent Steam', CANVAS_WIDTH * 0.5, py + 278);
    ctx.fillText('L2: Q / E Switch Mirror  ·  L3: E Switch Mirror, Q Rotate Prism (+5°)', CANVAS_WIDTH * 0.5, py + 306);
    ctx.fillText('P / Esc: Pause  ·  R: Restart  ·  M: Mute SFX', CANVAS_WIDTH * 0.5, py + 334);

    ctx.restore();
  }

  _drawMenuButton(ctx, id, x, y, w, h, label, primary, scale = 1) {
    this.buttons.push({ id, x, y, w, h });
    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5);
    ctx.scale(scale, scale);
    drawRoundRect(ctx, -w * 0.5, -h * 0.5, w, h, 10);
    ctx.fillStyle = primary ? PALETTE.brass : 'rgba(25, 51, 58, 0.9)';
    ctx.fill();
    ctx.strokeStyle = primary ? PALETTE.sunbeam : PALETTE.safe;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = primary ? PALETTE.rockDeep : PALETTE.steam;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  _renderPausedOverlay(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 20, 24, 0.62)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const pw = 360;
    const ph = 280;
    const px = (CANVAS_WIDTH - pw) * 0.5;
    const py = (CANVAS_HEIGHT - ph) * 0.5;
    drawRoundRect(ctx, px, py, pw, ph, 14);
    ctx.fillStyle = 'rgba(14, 31, 36, 0.94)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = PALETTE.sunbeam;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CANVAS_WIDTH * 0.5, py + 50);

    this._drawMenuButton(ctx, 'resume', px + 70, py + 94, 220, 44, 'RESUME (P)', true);
    this._drawMenuButton(ctx, 'restart', px + 70, py + 150, 220, 44, 'RESTART (R)', false);
    this._drawMenuButton(ctx, 'menu', px + 70, py + 206, 220, 44, 'MAIN MENU', false);
    ctx.restore();
  }

  _renderWonOverlay(ctx, sim) {
    const t = this.overlayFade;
    const ease = 1 - Math.pow(1 - t, 3);
    ctx.save();
    ctx.globalAlpha = ease;
    ctx.fillStyle = 'rgba(9, 20, 24, 0.58)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.translate(0, (1 - ease) * 18);

    const pw = 460;
    const ph = 310;
    const px = (CANVAS_WIDTH - pw) * 0.5;
    const py = (CANVAS_HEIGHT - ph) * 0.5;
    drawRoundRect(ctx, px, py, pw, ph, 16);
    ctx.fillStyle = 'rgba(14, 31, 36, 0.94)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.sunbeam;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (this.assets.icons.star) {
      ctx.drawImage(this.assets.icons.star, CANVAS_WIDTH * 0.5 - 34, py + 18, 68, 68);
    }

    const nextLevelId = getNextLevelId(sim.levelId);
    const isFinalClear = nextLevelId === null;

    ctx.fillStyle = PALETTE.sunbeam;
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isFinalClear ? 'FINAL CLEAR · GAME COMPLETE' : 'SOLAR HARVEST COMPLETE', CANVAS_WIDTH * 0.5, py + 112);

    ctx.fillStyle = PALETTE.steam;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(
      `${sim.config.shortName} · ${formatTime(sim.elapsedTime)} · Final PSI ${Math.round(sim.pressure)}%  ·  R to restart`,
      CANVAS_WIDTH * 0.5,
      py + 152,
    );

    if (nextLevelId !== null) {
      this._drawMenuButton(ctx, 'next_level', CANVAS_WIDTH * 0.5 - 175, py + 196, 165, 50, `LEVEL ${nextLevelId}`, true);
      this._drawMenuButton(ctx, 'restart', CANVAS_WIDTH * 0.5 + 10, py + 196, 165, 50, 'REPLAY (R)', false);
    } else {
      this._drawMenuButton(ctx, 'restart', CANVAS_WIDTH * 0.5 - 175, py + 196, 165, 50, `REPLAY L${sim.levelId}`, true);
      this._drawMenuButton(ctx, 'menu', CANVAS_WIDTH * 0.5 + 10, py + 196, 165, 50, 'MAIN MENU', false);
    }
    this._drawMenuButton(ctx, 'menu', CANVAS_WIDTH * 0.5 - 80, py + 256, 160, 36, 'MAIN MENU', false);

    ctx.restore();
  }

  _renderLostOverlay(ctx, sim) {
    const t = this.overlayFade;
    const ease = 1 - Math.pow(1 - t, 3);
    ctx.save();
    ctx.globalAlpha = ease;
    ctx.fillStyle = 'rgba(30, 8, 6, 0.62)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.translate(0, (1 - ease) * 18);

    const pw = 460;
    const ph = 290;
    const px = (CANVAS_WIDTH - pw) * 0.5;
    const py = (CANVAS_HEIGHT - ph) * 0.5;
    drawRoundRect(ctx, px, py, pw, ph, 16);
    ctx.fillStyle = 'rgba(18, 16, 20, 0.95)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.danger;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (this.assets.icons.warning) {
      ctx.drawImage(this.assets.icons.warning, CANVAS_WIDTH * 0.5 - 32, py + 20, 64, 64);
    }

    ctx.fillStyle = PALETTE.danger;
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GEYSER ERUPTION!', CANVAS_WIDTH * 0.5, py + 112);

    ctx.fillStyle = PALETTE.steam;
    ctx.font = '500 15px system-ui, sans-serif';
    const reasonText =
      sim.lossReason === 'pressure_max'
        ? 'Boiler pressure hit 100%. Vent steam earlier!'
        : 'Pressure stayed past redline too long!';
    ctx.fillText(`${reasonText}  ·  R to restart`, CANVAS_WIDTH * 0.5, py + 150);

    this._drawMenuButton(ctx, 'restart', CANVAS_WIDTH * 0.5 - 175, py + 196, 165, 50, 'RESTART (R)', true);
    this._drawMenuButton(ctx, 'menu', CANVAS_WIDTH * 0.5 + 10, py + 196, 165, 50, 'MENU', false);
    ctx.restore();
  }
}
