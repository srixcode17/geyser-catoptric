// Layered 2D Canvas renderer for Geyser Catoptric.
// Uses pre-cached offscreen sprites, placeholder fallbacks if any asset is missing,
// dynamic procedural sunbeams with plume occlusion, and capped trauma screen shake.

import { CANVAS_WIDTH, CANVAS_HEIGHT, PALETTE, SHARED_PHYSICS } from './config.js';
import { clamp } from './physics.js';

export class GameRenderer {
  constructor(assets, particles) {
    this.assets = assets;
    this.particles = particles;
    this.shakeTrauma = 0;
    this.shakeTime = 0;
    this.eruptionFlash = 0;
    this.flashX = CANVAS_WIDTH * 0.5;
    this.flashY = 620;
  }

  addShake(amount = 0.7) {
    this.shakeTrauma = clamp(this.shakeTrauma + amount, 0, 1);
  }

  triggerEruptionFlash(x, y, strength = 1) {
    this.eruptionFlash = clamp(strength, 0, 1);
    this.flashX = x;
    this.flashY = y;
  }

  updateShake(dt) {
    this.shakeTime += dt;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    this.eruptionFlash = Math.max(0, this.eruptionFlash - dt * 3.6);
  }

  render(ctx, sim, alpha, timeSec, pointerHint = null) {
    ctx.save();

    // Trauma-based diminishing screen shake (50-200ms punchy feel)
    if (this.shakeTrauma > 0.005) {
      const mag = this.shakeTrauma * this.shakeTrauma * SHARED_PHYSICS.shakeMaxPx;
      const ox = Math.sin(this.shakeTime * 57) * mag;
      const oy = Math.cos(this.shakeTime * 63) * mag;
      ctx.translate(ox, oy);
    }

    // 1. Background
    this._drawBackground(ctx, sim.config.bgKey);

    // 2. Subtle ambient sunrise warmth
    this._drawAtmosphere(ctx, sim, timeSec);

    // 3. Geyser vents + warning telegraphs
    this._drawGeyserBases(ctx, sim, timeSec);

    // 4. Solar receivers + charge rings
    this._drawReceivers(ctx, sim, timeSec);

    // 5. Dynamic sunbeams (incoming ray -> mirror -> reflected clipped ray)
    this._drawBeams(ctx, sim, alpha, timeSec);

    // 5a. Optical prism & split outgoing beams (Level 3 only)
    if (sim.prism) {
      this._drawPrismBeams(ctx, sim, timeSec);
      this._drawPrism(ctx, sim, alpha, timeSec);
    }

    // 5b. Subtle mouse aiming direction guide when actively aiming by cursor
    if (pointerHint && pointerHint.active) {
      this._drawAimGuide(ctx, sim, pointerHint);
    }

    // 6. Parabolic mirrors (5-frame animation strip mapped to mirrorAngle)
    this._drawMirrors(ctx, sim, alpha, timeSec);

    // 7. Active steam eruption plumes (6-frame strip)
    this._drawEruptions(ctx, sim);

    // 8. Pooled particles (steam wisps, focus sparks, vent vapor)
    this.particles.render(ctx);

    // 9. Vent fog basin haze overlay
    if (sim.ventFog > 0.01) {
      ctx.save();
      ctx.globalAlpha = sim.ventFog * 0.42;
      const fogGrad = ctx.createLinearGradient(0, 140, 0, CANVAS_HEIGHT);
      fogGrad.addColorStop(0, 'rgba(234, 244, 244, 0.08)');
      fogGrad.addColorStop(0.55, 'rgba(234, 244, 244, 0.52)');
      fogGrad.addColorStop(1, 'rgba(234, 244, 244, 0.85)');
      ctx.fillStyle = fogGrad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }

    // 10. Brief eruption impact flash & expanding ground shock ring
    if (this.eruptionFlash > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(234, 244, 244, ${this.eruptionFlash * 0.24})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      const ringR = 30 + (1 - this.eruptionFlash) * 180;
      ctx.strokeStyle = PALETTE.steam;
      ctx.globalAlpha = this.eruptionFlash * 0.7;
      ctx.lineWidth = 4 * this.eruptionFlash + 1;
      ctx.beginPath();
      ctx.ellipse(this.flashX, this.flashY, ringR, ringR * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawBackground(ctx, bgKey) {
    const bg = this.assets.backgrounds[bgKey];
    if (bg) {
      ctx.drawImage(bg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      return;
    }
    // Placeholder fallback gradient matching Style Bible
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, '#3a4250');
    grad.addColorStop(0.42, '#8A3B24');
    grad.addColorStop(0.68, '#1d3238');
    grad.addColorStop(1, PALETTE.rock);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    // Ground silhouette
    ctx.fillStyle = PALETTE.rockDeep;
    ctx.fillRect(0, 620, CANVAS_WIDTH, 100);
  }

  _drawAtmosphere(ctx, sim, timeSec) {
    // Deep volcanic amber / dusk grading for Level 3 (The Prismatic Caldera)
    if (sim.config.atmosphereTheme === 'volcanic_amber') {
      ctx.save();
      const dusk = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
      dusk.addColorStop(0, 'rgba(90, 28, 12, 0.36)');
      dusk.addColorStop(0.55, 'rgba(138, 59, 36, 0.22)');
      dusk.addColorStop(1, 'rgba(18, 12, 16, 0.45)');
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }

    // Gentle sun glow at top corners corresponding to each mirror's incoming light
    for (let i = 0; i < sim.mirrors.length; i++) {
      const m = sim.mirrors[i];
      const grad = ctx.createRadialGradient(
        m.sunOriginX, m.sunOriginY, 10,
        m.sunOriginX, m.sunOriginY, 260,
      );
      grad.addColorStop(0, 'rgba(255, 211, 107, 0.34)');
      grad.addColorStop(0.45, 'rgba(255, 211, 107, 0.08)');
      grad.addColorStop(1, 'rgba(255, 211, 107, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Subtle drifting geothermal mist bands across the basin horizon (zero allocations)
    ctx.save();
    for (let b = 0; b < 3; b++) {
      const driftX = ((timeSec * (12 + b * 6) + b * 430) % (CANVAS_WIDTH + 480)) - 240;
      const by = 468 + b * 36 + Math.sin(timeSec * 0.7 + b) * 6;
      const bw = 260 + b * 60;
      const mist = ctx.createRadialGradient(driftX, by, 10, driftX, by, bw * 0.5);
      mist.addColorStop(0, 'rgba(234, 244, 244, 0.08)');
      mist.addColorStop(1, 'rgba(234, 244, 244, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(driftX - bw * 0.5, by - 50, bw, 100);
    }
    ctx.restore();

    // Progressive pressure warning vignette (amber caution at 65% -> pulsing crimson at redline)
    if (sim.pressure >= 65 && sim.pressure < sim.config.redline) {
      const warn = clamp((sim.pressure - 65) / Math.max(1, sim.config.redline - 65), 0, 1);
      ctx.save();
      ctx.strokeStyle = PALETTE.sulfur;
      ctx.lineWidth = 10 + warn * 6;
      ctx.globalAlpha = warn * (0.14 + 0.08 * Math.sin(timeSec * 6));
      ctx.strokeRect(6, 6, CANVAS_WIDTH - 12, CANVAS_HEIGHT - 12);
      ctx.restore();
    } else if (sim.pressure >= sim.config.redline) {
      const danger = clamp(
        (sim.pressure - sim.config.redline) / (SHARED_PHYSICS.maxPressure - sim.config.redline),
        0,
        1,
      );
      const pulse = 0.55 + 0.45 * Math.sin(timeSec * 12);
      ctx.save();
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 18 + danger * 8;
      ctx.globalAlpha = danger * pulse * 0.48;
      ctx.strokeRect(9, 9, CANVAS_WIDTH - 18, CANVAS_HEIGHT - 18);
      ctx.restore();
    }
  }

  _drawGeyserBases(ctx, sim, timeSec) {
    for (let i = 0; i < sim.geysers.length; i++) {
      const g = sim.geysers[i];

      // Steam vent base prop (switches between closed & actively venting valve sprite)
      const ventSprite = sim.venting ? this.assets.ventActive : this.assets.ventIdle;
      if (ventSprite) {
        const vh = 86;
        const vw = (ventSprite.width / ventSprite.height) * vh;
        ctx.drawImage(ventSprite, g.x - vw * 0.44, g.groundY - vh * 0.78, vw, vh);
      } else {
        ctx.fillStyle = PALETTE.rust;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(g.x, g.groundY, 54, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Warning telegraph glow (1.5s before eruption)
      if (g.state === 'warning') {
        const pulse = g.warningPulse;
        ctx.save();
        if (this.assets.warningTelegraph) {
          const wt = this.assets.warningTelegraph;
          const tw = 240;
          const th = (wt.height / wt.width) * tw;
          ctx.globalAlpha = 0.45 + 0.55 * pulse;
          ctx.drawImage(wt, g.x - tw * 0.5, g.groundY - th * 0.65, tw, th);
        }
        // Diegetic ground danger arc + vertical telegraph hint
        const glow = ctx.createRadialGradient(g.x, g.groundY - 6, 8, g.x, g.groundY - 6, 120);
        glow.addColorStop(0, `rgba(229, 72, 58, ${0.65 * pulse})`);
        glow.addColorStop(0.5, `rgba(232, 197, 71, ${0.32 * pulse})`);
        glow.addColorStop(1, 'rgba(229, 72, 58, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(g.x - 130, g.groundY - 120, 260, 140);

        // Soft organic vertical thermal shimmer & pre-eruption steam mist (no rectangular outline)
        const hazeH = g.plumeMaxHeight * 0.56;
        const hazeGrad = ctx.createLinearGradient(g.x, g.groundY - 8, g.x, g.groundY - hazeH);
        hazeGrad.addColorStop(0, `rgba(229, 72, 58, ${0.24 * pulse})`);
        hazeGrad.addColorStop(0.35, `rgba(232, 197, 71, ${0.14 * pulse})`);
        hazeGrad.addColorStop(1, 'rgba(234, 244, 244, 0)');
        ctx.fillStyle = hazeGrad;
        ctx.beginPath();
        ctx.ellipse(g.x, g.groundY - hazeH * 0.35, g.plumeWidth * 0.38, hazeH * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle rising tapered pre-steam puffs hinting the upcoming plume naturally
        for (let w = 0; w < 3; w++) {
          const wt = (timeSec * 1.6 + w * 0.33 + i * 0.2) % 1;
          const wy = g.groundY - 18 - wt * (g.plumeMaxHeight * 0.42);
          const wx = g.x + Math.sin(timeSec * 5 + w * 2.3) * (10 + wt * 14);
          const wr = 14 + wt * 28;
          ctx.fillStyle = `rgba(234, 244, 244, ${(1 - wt) * 0.22 * pulse})`;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (g.state === 'calm' && Number.isFinite(g.cycleTimer) && g.cycleTimer < 3.0) {
        // Very subtle pre-rumble shimmer
        const pre = 1 - g.cycleTimer / 3.0;
        ctx.save();
        ctx.globalAlpha = pre * 0.28 * (0.6 + 0.4 * Math.sin(timeSec * 8));
        ctx.fillStyle = PALETTE.sulfur;
        ctx.beginPath();
        ctx.ellipse(g.x, g.groundY - 4, 46, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  _drawReceivers(ctx, sim, timeSec) {
    for (let i = 0; i < sim.receivers.length; i++) {
      const r = sim.receivers[i];
      const chargeNorm = r.charge / SHARED_PHYSICS.maxCharge;

      // Ambient glow behind receiver when charging or focused
      if (r.beamFocus > 0.25 || chargeNorm > 0.05) {
        const glowRadius = 64 + r.beamFocus * 46 + Math.sin(timeSec * 7) * 5;
        const grad = ctx.createRadialGradient(r.x, r.y, 10, r.x, r.y, glowRadius);
        const coreColor = r.charging
          ? `rgba(255, 211, 107, ${0.42 + r.beamFocus * 0.35})`
          : `rgba(63, 208, 201, ${0.18 + chargeNorm * 0.2})`;
        grad.addColorStop(0, coreColor);
        grad.addColorStop(1, 'rgba(255, 211, 107, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(r.x, r.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Receiver sprite (blends smoothly using real charge-driven visualGlow)
      if (this.assets.receiverIdle && this.assets.receiverCharged) {
        const sr = this.assets.receiverIdle;
        const drawH = 176;
        const drawW = (sr.width / sr.height) * drawH;
        const rx = r.x - drawW * 0.5;
        const ry = r.y - drawH * 0.34;
        ctx.drawImage(this.assets.receiverIdle, rx, ry, drawW, drawH);
        const glowAlpha = clamp(r.visualGlow !== undefined ? r.visualGlow : chargeNorm, 0, 1);
        if (glowAlpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = glowAlpha;
          ctx.drawImage(this.assets.receiverCharged, rx, ry, drawW, drawH);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.fillStyle = PALETTE.rock;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = r.charging ? PALETTE.sunbeam : PALETTE.safe;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Diegetic circular charge arc framing the crystal glass panel
      const arcCy = r.y - 14;
      const arcRadius = r.radius - 2;

      // Animated inner energy core inside the receiver crystal (driven by real charge value)
      if (chargeNorm > 0.02 || r.charging) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const coreStrength = clamp(chargeNorm * 0.8 + (r.charging ? 0.35 : 0), 0, 1);
        const coreR = 10 + chargeNorm * 16 + (r.charging ? Math.sin(timeSec * 8) * 2.5 : 0);
        const coreGrad = ctx.createRadialGradient(r.x, arcCy, 2, r.x, arcCy, coreR);
        coreGrad.addColorStop(0, `rgba(255, 250, 224, ${0.72 * coreStrength})`);
        coreGrad.addColorStop(0.5, `rgba(63, 208, 201, ${0.42 * coreStrength})`);
        coreGrad.addColorStop(1, 'rgba(255, 211, 107, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(r.x, arcCy, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Gentle pulsing ring halo while sunlight is actively charging the receiver
      if (r.charging) {
        const pulsePhase = (timeSec * 1.4 + i * 0.35) % 1;
        ctx.save();
        ctx.strokeStyle = PALETTE.sunbeam;
        ctx.globalAlpha = (1 - pulsePhase) * 0.55;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, arcCy, arcRadius + 4 + pulsePhase * 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 19, 22, 0.72)';
      ctx.beginPath();
      ctx.arc(r.x, arcCy, arcRadius, -Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();

      ctx.strokeStyle = r.charging ? PALETTE.sunbeam : (chargeNorm >= 1 ? PALETTE.sunbeam : PALETTE.safe);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        r.x,
        arcCy,
        arcRadius,
        -Math.PI * 0.5,
        -Math.PI * 0.5 + Math.PI * 2 * chargeNorm,
      );
      ctx.stroke();

      // Distinct 25%, 50%, 75% charge stage markers along the receiver arc
      const stageAngles = [0, Math.PI * 0.5, Math.PI];
      for (let s = 0; s < stageAngles.length; s++) {
        const reached = chargeNorm >= (s + 1) * 0.25;
        const px = r.x + Math.cos(stageAngles[s]) * arcRadius;
        const py = arcCy + Math.sin(stageAngles[s]) * arcRadius;
        ctx.fillStyle = reached ? PALETTE.sunbeam : 'rgba(14, 31, 36, 0.9)';
        ctx.strokeStyle = reached ? PALETTE.steam : PALETTE.glassBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, reached ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Special 100% activation burst & golden crown aura (driven by real charge >= 100)
      if (chargeNorm >= 1 || r.activationFlash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const burst = r.activationFlash;
        const auraR = arcRadius + 18 + (1 - burst) * 28 + Math.sin(timeSec * 5) * 3;
        ctx.strokeStyle = PALETTE.sunbeam;
        ctx.globalAlpha = 0.45 + burst * 0.5;
        ctx.lineWidth = 3 + burst * 4;
        ctx.beginPath();
        ctx.arc(r.x, arcCy, auraR, 0, Math.PI * 2);
        ctx.stroke();

        // 8 rotating golden sun rays
        ctx.translate(r.x, arcCy);
        ctx.rotate(timeSec * 0.45);
        ctx.globalAlpha = 0.25 + burst * 0.45;
        ctx.lineWidth = 2.5;
        for (let ray = 0; ray < 8; ray++) {
          ctx.rotate(Math.PI * 0.25);
          ctx.beginPath();
          ctx.moveTo(arcRadius + 4, 0);
          ctx.lineTo(arcRadius + 22 + burst * 16, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    }
  }

  _drawBeams(ctx, sim, alpha, timeSec = 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < sim.mirrors.length; i++) {
      const m = sim.mirrors[i];
      const f = m.beamFocus;
      const fog = sim.ventFog;

      // Incoming sunlight ray (top corner -> mirror dish center)
      const inGrad = ctx.createLinearGradient(m.sunOriginX, m.sunOriginY, m.x, m.y);
      inGrad.addColorStop(0, 'rgba(255, 211, 107, 0.08)');
      inGrad.addColorStop(1, `rgba(255, 211, 107, ${0.42 * (1 - fog * 0.35)})`);
      ctx.strokeStyle = inGrad;
      ctx.lineWidth = 28 - fog * 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.sunOriginX, m.sunOriginY);
      ctx.lineTo(m.x, m.y - 16);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 245, 200, ${0.45 * (1 - fog * 0.45)})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(m.sunOriginX, m.sunOriginY);
      ctx.lineTo(m.x, m.y - 16);
      ctx.stroke();

      // Outgoing reflected beam (mirror -> smoothly interpolated clipped endpoint or receiver)
      const beamStartX = m.x;
      const beamStartY = m.y - 16;
      const endX = m.prevBeamEndX !== undefined
        ? m.prevBeamEndX + (m.beamEndX - m.prevBeamEndX) * alpha
        : m.beamEndX;
      const endY = m.prevBeamEndY !== undefined
        ? m.prevBeamEndY + (m.beamEndY - m.prevBeamEndY) * alpha
        : m.beamEndY;
      const outWidthOuter = 18 + (1 - f) * 34 + fog * 18;
      const outWidthCore = 4 + f * 9;

      const outGrad = ctx.createLinearGradient(beamStartX, beamStartY, endX, endY);
      const rCol = Math.round(255 - fog * 21);
      const gCol = Math.round(211 + fog * 33);
      const bCol = Math.round(107 + fog * 137);
      const alphaOuter = m.blocked ? 0.36 : 0.24 + f * 0.42;

      outGrad.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${alphaOuter})`);
      outGrad.addColorStop(0.85, `rgba(${rCol}, ${gCol}, ${bCol}, ${alphaOuter * 0.85})`);
      outGrad.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, ${m.blocked ? 0.12 : 0.08})`);

      ctx.strokeStyle = outGrad;
      ctx.lineWidth = outWidthOuter;
      ctx.beginPath();
      ctx.moveTo(beamStartX, beamStartY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Bright inner core when focused (extra lock-on brilliance when above charging threshold)
      const locked = f > SHARED_PHYSICS.focusThreshold && !m.blocked;
      const shimmer = locked ? 0.92 + 0.08 * Math.sin(timeSec * 18 + i) : 1;
      ctx.strokeStyle = `rgba(255, 250, 224, ${m.blocked ? 0.30 : (0.30 + f * 0.68) * shimmer})`;
      ctx.lineWidth = locked ? outWidthCore + 2.5 : outWidthCore;
      ctx.beginPath();
      ctx.moveTo(beamStartX, beamStartY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Subtle golden dust motes travelling along the reflected sunlight beam (zero allocations)
      if (f > 0.2) {
        const moteCount = m.blocked ? 4 : 7;
        const dx = endX - beamStartX;
        const dy = endY - beamStartY;
        const nx = -dy / Math.max(1, Math.hypot(dx, dy));
        const ny = dx / Math.max(1, Math.hypot(dx, dy));
        ctx.fillStyle = PALETTE.sunbeam;
        for (let k = 0; k < moteCount; k++) {
          const t = (timeSec * (0.48 + k * 0.04) + k / moteCount + i * 0.23) % 1;
          const sway = Math.sin(timeSec * 4 + k * 2.1) * (6 - f * 3);
          const mx = beamStartX + dx * t + nx * sway;
          const my = beamStartY + dy * t + ny * sway;
          ctx.globalAlpha = (0.2 + f * 0.55) * Math.sin(t * Math.PI);
          ctx.beginPath();
          ctx.arc(mx, my, 1.8 + (k % 2) * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Impact flare when focused sunlight strikes the receiver cleanly
      if (!m.blocked && f > 0.55) {
        const strength = (f - 0.55) / 0.45;
        const flareR = 26 + strength * 30 + Math.sin(timeSec * 14 + i) * 4;
        const ig = ctx.createRadialGradient(endX, endY, 2, endX, endY, flareR);
        ig.addColorStop(0, `rgba(255, 252, 232, ${0.85 * strength})`);
        ig.addColorStop(0.45, `rgba(255, 211, 107, ${0.42 * strength})`);
        ig.addColorStop(1, 'rgba(255, 211, 107, 0)');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(endX, endY, flareR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scatter glow & steam deflection rays when plume blocks sunlight
      if (m.blocked) {
        const pulse = 0.85 + 0.15 * Math.sin(timeSec * 16 + i);
        const sg = ctx.createRadialGradient(endX, endY, 4, endX, endY, 54 * pulse);
        sg.addColorStop(0, 'rgba(234, 244, 244, 0.88)');
        sg.addColorStop(0.5, 'rgba(255, 211, 107, 0.35)');
        sg.addColorStop(1, 'rgba(255, 211, 107, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(endX, endY, 54 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Scattered vapor streaks fanning out from hit point
        ctx.strokeStyle = 'rgba(234, 244, 244, 0.55)';
        ctx.lineWidth = 2;
        for (let ray = -2; ray <= 2; ray++) {
          const ang = m.beamAngleRad + ray * 0.42 + Math.sin(timeSec * 9 + ray) * 0.08;
          const len = 26 + Math.abs(ray) * 8;
          ctx.beginPath();
          ctx.moveTo(endX, endY);
          ctx.lineTo(endX - Math.cos(ang) * len, endY - Math.sin(ang) * len);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  _drawPrismBeams(ctx, sim, timeSec) {
    const p = sim.prism;
    if (!p || !p.active) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < p.outputs.length; i++) {
      const out = p.outputs[i];
      if (p.blocked) {
        // Show short flickering obstructed stub so players see steam stopped BOTH outputs
        const stubLen = 34 + Math.sin(timeSec * 20 + i) * 5;
        const sx = p.x + out.dirX * stubLen;
        const sy = p.y + out.dirY * stubLen;
        ctx.strokeStyle = 'rgba(229, 72, 58, 0.55)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        continue;
      }

      const f = out.focus;
      const locked = f > SHARED_PHYSICS.focusThreshold;
      const outerW = 14 + (1 - f) * 18;
      const coreW = locked ? 8 : 4 + f * 4;
      const tint = i === 0 ? '63, 208, 201' : '255, 211, 107'; // prismatic cyan & sunbeam gold split!

      const grad = ctx.createLinearGradient(p.x, p.y, out.endX, out.endY);
      grad.addColorStop(0, `rgba(${tint}, ${0.55 + f * 0.35})`);
      grad.addColorStop(0.75, `rgba(255, 211, 107, ${0.28 + f * 0.42})`);
      grad.addColorStop(1, `rgba(${tint}, 0.12)`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = outerW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(out.endX, out.endY);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 252, 232, ${0.38 + f * 0.58})`;
      ctx.lineWidth = coreW;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(out.endX, out.endY);
      ctx.stroke();

      // Golden motes along split beams
      const dx = out.endX - p.x;
      const dy = out.endY - p.y;
      ctx.fillStyle = PALETTE.sunbeam;
      for (let k = 0; k < 4; k++) {
        const t = (timeSec * (0.55 + k * 0.05) + k * 0.25 + i * 0.18) % 1;
        ctx.globalAlpha = (0.25 + f * 0.55) * Math.sin(t * Math.PI);
        ctx.beginPath();
        ctx.arc(p.x + dx * t, p.y + dy * t, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (locked) {
        const r = 24 + Math.sin(timeSec * 14 + i) * 4;
        const ig = ctx.createRadialGradient(out.endX, out.endY, 2, out.endX, out.endY, r);
        ig.addColorStop(0, 'rgba(255, 252, 232, 0.85)');
        ig.addColorStop(0.5, `rgba(${tint}, 0.45)`);
        ig.addColorStop(1, 'rgba(255, 211, 107, 0)');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(out.endX, out.endY, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _drawPrism(ctx, sim, alpha, timeSec) {
    const p = sim.prism;
    if (!p) return;

    let delta = p.angleDeg - p.prevAngleDeg;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    const interpDeg = p.prevAngleDeg + delta * alpha;
    const rotRad = (interpDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Pedestal brass mounting base (stationary)
    ctx.fillStyle = PALETTE.brassDark;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, 58);
    ctx.lineTo(-14, 18);
    ctx.lineTo(14, 18);
    ctx.lineTo(24, 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(-30, 56, 60, 10);
    ctx.strokeRect(-30, 56, 60, 10);

    // Activation / obstruction outer aura
    if (p.blocked) {
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * 14);
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 4;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (p.active) {
      const glowR = p.radius + 26 + p.activationFlash * 18 + Math.sin(timeSec * 6) * 4;
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, glowR);
      g.addColorStop(0, p.aligned ? 'rgba(255, 232, 148, 0.72)' : 'rgba(63, 208, 201, 0.55)');
      g.addColorStop(1, 'rgba(63, 208, 201, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rotating brass ring & optical crystal triangle prism
    ctx.save();
    ctx.rotate(rotRad);

    // Brass collar ring
    ctx.strokeStyle = p.blocked ? PALETTE.danger : (p.aligned ? PALETTE.sunbeam : PALETTE.brassLight);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
    ctx.stroke();

    // Rotation indicator notch (top of ring)
    ctx.fillStyle = PALETTE.sunbeam;
    ctx.beginPath();
    ctx.arc(0, -(p.radius + 4), 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Triangular optical glass prism
    ctx.fillStyle = p.blocked
      ? 'rgba(229, 72, 58, 0.45)'
      : (p.active ? 'rgba(130, 235, 235, 0.62)' : 'rgba(90, 145, 160, 0.45)');
    ctx.strokeStyle = p.aligned ? PALETTE.sunbeam : PALETTE.steam;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI * 0.5 + (k * Math.PI * 2) / 3;
      const vx = Math.cos(a) * p.radius;
      const vy = Math.sin(a) * p.radius;
      if (k === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner specular highlight facet
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -p.radius * 0.7);
    ctx.lineTo(p.radius * 0.35, p.radius * 0.25);
    ctx.lineTo(-p.radius * 0.35, p.radius * 0.25);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Compact angle readout pill directly beneath prism mount
    ctx.fillStyle = p.blocked ? 'rgba(120, 22, 18, 0.9)' : 'rgba(10, 19, 22, 0.82)';
    ctx.strokeStyle = p.blocked ? PALETTE.danger : (p.aligned ? PALETTE.sunbeam : PALETTE.glassBorder);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-28, 70, 56, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.blocked ? '#FFD3CE' : (p.aligned ? PALETTE.sunbeam : PALETTE.steam);
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const d = Math.round(interpDeg);
    ctx.fillText(`${d >= 0 ? '+' : ''}${d}°`, 0, 79);

    ctx.restore();
  }

  _drawAimGuide(ctx, sim, pointerHint) {
    const m = sim.getActiveMirror();
    if (!m) return;
    const dx = pointerHint.x - m.pivotX;
    const dy = pointerHint.y - m.pivotY;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) return;

    ctx.save();
    ctx.strokeStyle = PALETTE.safe;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(m.pivotX, m.pivotY);
    ctx.lineTo(pointerHint.x, pointerHint.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Miniature brass crosshair reticle at cursor
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = PALETTE.sunbeam;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pointerHint.x, pointerHint.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pointerHint.x - 14, pointerHint.y);
    ctx.lineTo(pointerHint.x - 5, pointerHint.y);
    ctx.moveTo(pointerHint.x + 5, pointerHint.y);
    ctx.lineTo(pointerHint.x + 14, pointerHint.y);
    ctx.moveTo(pointerHint.x, pointerHint.y - 14);
    ctx.lineTo(pointerHint.x, pointerHint.y - 5);
    ctx.moveTo(pointerHint.x, pointerHint.y + 5);
    ctx.lineTo(pointerHint.x, pointerHint.y + 14);
    ctx.stroke();
    ctx.restore();
  }

  _drawMirrors(ctx, sim, alpha, timeSec) {
    const frames = this.assets.mirrorFrames;
    const minDeg = SHARED_PHYSICS.mirrorMinAngleDeg;
    const maxDeg = SHARED_PHYSICS.mirrorMaxAngleDeg;

    for (let i = 0; i < sim.mirrors.length; i++) {
      const m = sim.mirrors[i];
      const interpDeg = m.prevAngleDeg + (m.angleDeg - m.prevAngleDeg) * alpha;
      const isActive = i === sim.activeMirrorIndex;

      ctx.save();
      ctx.translate(m.x, m.y);

      // Active mirror reticle & mechanical brass angle arc feedback
      const selGlow = m.selectionGlow !== undefined ? m.selectionGlow : (isActive ? 1 : 0);
      if (selGlow > 0.02) {
        ctx.save();
        if (sim.mirrors.length > 1) {
          const pulse = 1 + Math.sin(timeSec * 5) * 0.04;
          ctx.globalAlpha = selGlow;
          ctx.strokeStyle = PALETTE.safe;
          ctx.lineWidth = 3;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.arc(0, 4, 80 * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Expanding cyan pulse ring on mirror switch (Level 2)
        if (sim.mirrors.length > 1 && m.switchFlash > 0.02) {
          ctx.save();
          ctx.globalAlpha = m.switchFlash * 0.75;
          ctx.strokeStyle = PALETTE.safe;
          ctx.lineWidth = 3.5 * m.switchFlash + 1;
          ctx.beginPath();
          ctx.arc(0, 4, 72 + (1 - m.switchFlash) * 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Subtle brass elevation arc & mechanical limit stops around pivot
        ctx.globalAlpha = selGlow;
        const arcR = 92;
        const baseRad = m.facing >= 0 ? -0.42 : Math.PI + 0.42;
        const arcStart = baseRad + (minDeg * Math.PI) / 180;
        const arcEnd = baseRad + (maxDeg * Math.PI) / 180;
        ctx.strokeStyle = 'rgba(224, 164, 99, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -16, arcR, Math.min(arcStart, arcEnd), Math.max(arcStart, arcEnd));
        ctx.stroke();

        // Limit stop markers (light up amber/red with expanding ring when mirror hits its mechanical limit)
        const stops = [
          { rad: arcStart, hit: m.atLimit === -1 },
          { rad: arcEnd, hit: m.atLimit === 1 },
        ];
        for (const s of stops) {
          const sx = Math.cos(s.rad) * arcR;
          const sy = -16 + Math.sin(s.rad) * arcR;
          if (s.hit && m.limitPulse > 0.05) {
            ctx.save();
            ctx.strokeStyle = PALETTE.danger;
            ctx.globalAlpha = m.limitPulse * 0.85 * selGlow;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy, 6 + (1 - m.limitPulse) * 14, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = s.hit
            ? (m.limitPulse > 0.1 ? PALETTE.danger : PALETTE.sulfur)
            : 'rgba(224, 164, 99, 0.45)';
          ctx.beginPath();
          ctx.arc(sx, sy, s.hit ? 5 + m.limitPulse * 2.5 : 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (frames && frames.length === 5) {
        const norm = clamp((interpDeg - minDeg) / (maxDeg - minDeg), 0, 1);
        const frameIdx = clamp(Math.round(norm * (frames.length - 1)), 0, frames.length - 1);
        const sprite = frames[frameIdx];

        // Subtle mechanical idle breathing + damped settling tremor (visual only, never changes physics angle)
        const frameCenterNorm = frameIdx / (frames.length - 1);
        const idleRad = Math.sin(timeSec * 1.9 + i * 2.1) * 0.008;
        const settleRad = m.settleAmp > 0.002 ? Math.sin(m.settleTime * 42) * 0.032 * m.settleAmp : 0;
        const microTiltRad = (norm - frameCenterNorm) * 0.16 + idleRad + settleRad;
        const drawH = 196;
        const drawW = (sprite.width / sprite.height) * drawH;
        const imgX = -drawW * 0.5;
        const imgY = -drawH * 0.56;
        const pivotY = -12; // exact brass yoke/gear axle height in local coords

        ctx.save();
        if (m.facing < 0) ctx.scale(-1, 1);
        if (sim.mirrors.length > 1) {
          ctx.globalAlpha = 0.8 + 0.2 * selGlow;
        }

        // 1. Stationary tripod mount base (never tilts or shifts)
        ctx.save();
        ctx.beginPath();
        ctx.rect(-drawW, pivotY, drawW * 2, drawH);
        ctx.clip();
        ctx.drawImage(sprite, imgX, imgY, drawW, drawH);
        ctx.restore();

        // 2. Rotating upper parabolic dish around the exact gear pivot
        ctx.save();
        ctx.beginPath();
        ctx.rect(-drawW, -drawH, drawW * 2, drawH + pivotY + 4);
        ctx.clip();
        ctx.translate(0, pivotY);
        ctx.rotate(microTiltRad);
        ctx.translate(0, -pivotY);
        ctx.drawImage(sprite, imgX, imgY, drawW, drawH);
        ctx.restore();

        // 3. Subtle brass axle glint (gives life to the pivot joint without shifting position)
        const glint = 0.28 + 0.22 * Math.sin(timeSec * 3.1 + i);
        ctx.fillStyle = `rgba(255, 226, 150, ${glint})`;
        ctx.beginPath();
        ctx.arc(10, pivotY + 2, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      } else {
        // Clean placeholder mirror if sprite failed to load
        ctx.fillStyle = PALETTE.brassDark;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 2;
        ctx.fillRect(-10, 0, 20, 90);
        ctx.strokeRect(-10, 0, 20, 90);

        ctx.save();
        ctx.rotate((interpDeg * Math.PI) / 180);
        ctx.fillStyle = PALETTE.brass;
        ctx.beginPath();
        ctx.ellipse(0, -16, 48, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.steam;
        ctx.beginPath();
        ctx.ellipse(0, -20, 38, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Fogged mirror condensation haze when venting steam (visual cue explaining focus penalty)
      if (sim.ventFog > 0.04) {
        ctx.save();
        const fogR = 54 + sim.ventFog * 26;
        const fg = ctx.createRadialGradient(0, -14, 8, 0, -14, fogR);
        fg.addColorStop(0, `rgba(234, 244, 244, ${sim.ventFog * 0.62})`);
        fg.addColorStop(0.6, `rgba(234, 244, 244, ${sim.ventFog * 0.34})`);
        fg.addColorStop(1, 'rgba(234, 244, 244, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, -14, fogR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Focus indicator pill near mirror base
      if (m.beamFocus > SHARED_PHYSICS.focusThreshold && !m.blocked) {
        ctx.fillStyle = PALETTE.sunbeam;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(0, 74, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Live brass angle indicator pill under active mirror
      if (selGlow > 0.08) {
        ctx.save();
        ctx.globalAlpha = selGlow * 0.92;
        const degText = `${interpDeg >= 0 ? '+' : ''}${Math.round(interpDeg)}°`;
        const isHit = m.atLimit !== 0;
        const isFocused = m.beamFocus > SHARED_PHYSICS.focusThreshold && !m.blocked;
        ctx.fillStyle = 'rgba(10, 19, 22, 0.82)';
        ctx.strokeStyle = isHit ? PALETTE.danger : (isFocused ? PALETTE.sunbeam : PALETTE.glassBorder);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-28, 86, 56, 20, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isHit ? '#FFD3CE' : (isFocused ? PALETTE.sunbeam : PALETTE.steam);
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(degText, 0, 96);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  _drawEruptions(ctx, sim) {
    const frames = this.assets.steamFrames;
    for (let i = 0; i < sim.geysers.length; i++) {
      const g = sim.geysers[i];
      if (g.plumeHeight <= 4) continue;

      if (frames && frames.length === 6) {
        const idx = clamp(Math.floor(g.animProgress * (frames.length - 0.01)), 0, frames.length - 1);
        const sprite = frames[idx];
        const drawH = g.plumeHeight * 1.15;
        const drawW = Math.max(g.plumeWidth * 1.25, (sprite.width / sprite.height) * drawH);
        ctx.save();
        ctx.globalAlpha = g.state === 'retracting' ? g.animProgress : 0.94;
        ctx.drawImage(sprite, g.x - drawW * 0.5, g.groundY - drawH + 14, drawW, drawH);
        ctx.restore();
      } else {
        // Organic cloud fallback if steam sprite strip is unavailable (no rectangular block)
        ctx.save();
        ctx.globalAlpha = g.state === 'retracting' ? g.animProgress * 0.75 : 0.78;
        const puffs = 7;
        for (let p = 0; p < puffs; p++) {
          const t = p / (puffs - 1);
          const py = g.groundY - t * g.plumeHeight;
          const pr = (g.plumeWidth * 0.28) + t * (g.plumeWidth * 0.24);
          ctx.fillStyle = PALETTE.steam;
          ctx.beginPath();
          ctx.arc(g.x + Math.sin(p * 1.9) * 10, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
}
