// Image preloader, exact sprite-sheet slicing, exterior white-keying (pressure gauge.png),
// magenta edge despill (steam eruption / warning telegraph), and offscreen caching.
// All paths are relative (assets/...) for GitHub Pages deployment.

import { ASSET_PATHS, SPRITE_RECTS } from './config.js';

function createOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve({ ok: true, img, src });
    img.onerror = () => resolve({ ok: false, img: null, src });
    img.src = encodeURI(src);
  });
}

// Exterior flood-fill white background removal (preserves interior whites/highlights on dial & needle).
function removeExteriorWhiteBg(canvas, threshold = 236, feather = 18) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const isNearWhite = (p) => {
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      return minC >= threshold && (maxC - minC) <= 22;
    };

    const push = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      if (!isNearWhite(p)) return;
      visited[p] = 1;
      queue[tail++] = p;
    };

    // Seed from all 4 outer edges
    for (let x = 0; x < w; x++) {
      push(x, 0);
      push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      push(0, y);
      push(w - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      data[p * 4 + 3] = 0;
      const x = p % w;
      const y = (p - x) / w;
      push(x - 1, y);
      push(x + 1, y);
      push(x, y - 1);
      push(x, y + 1);
    }

    // Soften 1px anti-aliased white fringe along transparent boundary
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (visited[p]) continue;
        const i = p * 4;
        if (data[i + 3] === 0) continue;
        const adjEmpty =
          visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
        if (!adjEmpty) continue;
        const lum = Math.min(data[i], data[i + 1], data[i + 2]);
        if (lum >= threshold - feather) {
          const factor = Math.max(0, (threshold - lum) / feather);
          data[i + 3] = Math.round(data[i + 3] * factor);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    // Tainted canvas (e.g. file:// protocol) — keep original image and let HUD draw fallback if needed.
    console.warn('White-keying skipped (likely file:// CORS):', err);
    return false;
  }
  return true;
}

// Gentle magenta despill for generated sprite sheets (cleans pink edge noise / magenta specks).
function cleanMagentaArtifacts(canvas, aggressive = false) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a === 0) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const magentaScore = Math.min(r, b) - g;
      if (a < 18 && magentaScore > 40) {
        d[i + 3] = 0;
      } else if (aggressive && magentaScore > 85 && r > 180 && b > 140) {
        // Pure magenta speck on steam plume -> clear alpha
        d[i + 3] = 0;
      } else if (magentaScore > 65 && r > 160 && b > 120) {
        // Shift outer pink glow toward warm fiery orange-red matching Style Bible (#E5483A)
        d[i + 2] = Math.round(g * 0.72 + b * 0.14);
        d[i + 1] = Math.min(255, Math.round(g * 1.18 + r * 0.16));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    console.warn('Magenta cleanup skipped:', err);
  }
}

function sliceToCanvas(img, rect, maxDim = null) {
  let dw = rect.w;
  let dh = rect.h;
  if (maxDim && (dw > maxDim || dh > maxDim)) {
    const s = maxDim / Math.max(dw, dh);
    dw = Math.round(dw * s);
    dh = Math.round(dh * s);
  }
  const c = createOffscreen(dw, dh);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, dw, dh);
  return c;
}

export class AssetStore {
  constructor() {
    this.raw = {};
    this.missing = [];
    this.loadedCount = 0;
    this.totalCount = Object.keys(ASSET_PATHS).length;

    // Processed / sliced cached canvases
    this.backgrounds = {};
    this.mirrorFrames = [];
    this.steamFrames = [];
    this.gaugeDial = null;
    this.gaugeNeedle = null;
    this.gaugeKeyedOk = false;
    this.receiverIdle = null;
    this.receiverCharged = null;
    this.ventIdle = null;
    this.ventActive = null;
    this.sunbeam = null;
    this.warningTelegraph = null;
    this.icons = {};
  }

  async loadAll(onProgress) {
    const entries = Object.entries(ASSET_PATHS);
    this.totalCount = entries.length;
    this.loadedCount = 0;
    this.missing = [];

    const results = await Promise.all(
      entries.map(async ([key, path]) => {
        const res = await loadImage(path);
        this.loadedCount += 1;
        if (onProgress) {
          onProgress(this.loadedCount / this.totalCount, path);
        }
        return [key, res];
      }),
    );

    for (const [key, res] of results) {
      if (res.ok) {
        this.raw[key] = res.img;
      } else {
        this.raw[key] = null;
        this.missing.push(res.src);
        console.warn(`Asset missing, using placeholder: ${res.src}`);
      }
    }

    this._processSprites();
  }

  _processSprites() {
    // 1. Backgrounds downscaled cleanly to 1280x720 offscreen cache
    // Crop slight bottom-right margin (0.925) to exclude the corner sparkle watermark cleanly.
    for (const key of ['bgLevel1', 'bgLevel2']) {
      if (!this.raw[key]) continue;
      const c = createOffscreen(1280, 720);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const img = this.raw[key];
      const srcW = Math.round(img.width * 0.925);
      const srcH = Math.round(img.height * 0.925);
      ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, 1280, 720);
      this.backgrounds[key] = c;
    }

    // 2. Mirror animation (5 exact measured frames, watermark excluded)
    if (this.raw.mirrorAnim) {
      this.mirrorFrames = SPRITE_RECTS.mirrorFrames.map((rect) =>
        sliceToCanvas(this.raw.mirrorAnim, rect, 280),
      );
    }

    // 3. Steam eruption (6 exact measured frames + magenta speck cleanup)
    if (this.raw.steamEruption) {
      this.steamFrames = SPRITE_RECTS.steamFrames.map((rect) => {
        const c = sliceToCanvas(this.raw.steamEruption, rect, 480);
        cleanMagentaArtifacts(c, true);
        return c;
      });
    }

    // 4. Pressure gauge (dial + detached needle, exterior flood-fill white-keyed)
    if (this.raw.pressureGauge) {
      const dial = sliceToCanvas(this.raw.pressureGauge, SPRITE_RECTS.gaugeDial, 280);
      const needle = sliceToCanvas(this.raw.pressureGauge, SPRITE_RECTS.gaugeNeedle, 180);
      const ok1 = removeExteriorWhiteBg(dial, 236, 20);
      const ok2 = removeExteriorWhiteBg(needle, 236, 20);
      this.gaugeKeyedOk = ok1 && ok2;
      this.gaugeDial = dial;
      this.gaugeNeedle = needle;
    }

    // 5. Solar receiver (2-state sheet), steam vent (2-state sheet), sunbeam
    if (this.raw.solarReceiver) {
      this.receiverIdle = sliceToCanvas(this.raw.solarReceiver, SPRITE_RECTS.receiverIdle, 280);
      this.receiverCharged = sliceToCanvas(this.raw.solarReceiver, SPRITE_RECTS.receiverCharged, 280);
    }
    if (this.raw.steamVent) {
      this.ventIdle = sliceToCanvas(this.raw.steamVent, SPRITE_RECTS.ventIdle, 220);
      this.ventActive = sliceToCanvas(this.raw.steamVent, SPRITE_RECTS.ventActive, 260);
    }
    if (this.raw.sunbeam) {
      this.sunbeam = sliceToCanvas(
        this.raw.sunbeam,
        { x: 0, y: 0, w: this.raw.sunbeam.width, h: this.raw.sunbeam.height },
        320,
      );
    }

    // 6. Warning telegraph (cropped to exclude bottom-right watermark + magenta despill)
    if (this.raw.warningTelegraph) {
      const wt = sliceToCanvas(this.raw.warningTelegraph, SPRITE_RECTS.warningTelegraph, 420);
      cleanMagentaArtifacts(wt, false);
      this.warningTelegraph = wt;
    }

    // 7. UI Icons (3x2 grid, watermark excluded)
    if (this.raw.uiIcons) {
      for (const [name, rect] of Object.entries(SPRITE_RECTS.uiIcons)) {
        this.icons[name] = sliceToCanvas(this.raw.uiIcons, rect, 128);
      }
    }
  }
}
