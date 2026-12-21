// Pre-allocated pooled particle system (zero per-frame allocations / GC spikes).

export class ParticlePool {
  constructor(capacity = 260) {
    this.capacity = capacity;
    this.pool = [];
    for (let i = 0; i < capacity; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        grow: 10,
        life: 0,
        maxLife: 1,
        alpha: 0.5,
        color: '#EAF4F4',
      });
    }
    this._cursor = 0;
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
    }
  }

  spawn(x, y, vx, vy, size, grow, maxLife, alpha, color) {
    for (let n = 0; n < this.capacity; n++) {
      const idx = (this._cursor + n) % this.capacity;
      const p = this.pool[idx];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.grow = grow;
        p.life = 0;
        p.maxLife = maxLife;
        p.alpha = alpha;
        p.color = color;
        this._cursor = (idx + 1) % this.capacity;
        return;
      }
    }
  }

  spawnSteamBurst(x, y, count = 14) {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 140;
      const speedY = -120 - Math.random() * 200;
      this.spawn(
        x + (Math.random() - 0.5) * 44,
        y - Math.random() * 16,
        spread,
        speedY,
        10 + Math.random() * 16,
        24 + Math.random() * 18,
        0.55 + Math.random() * 0.65,
        0.55 + Math.random() * 0.25,
        '#EAF4F4',
      );
    }
  }

  spawnSparkBurst(x, y, count = 16, color = '#FFD36B') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 130;
      this.spawn(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 20,
        3 + Math.random() * 4,
        -2,
        0.35 + Math.random() * 0.4,
        0.9,
        color,
      );
    }
  }

  update(dt) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size = Math.max(1, p.size + p.grow * dt);
      p.vx *= 0.985;
      p.vy *= 0.996; // natural upward deceleration/dissipation
    }
  }

  render(ctx) {
    ctx.save();
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const fadeIn = Math.min(1, t * 5);
      const a = p.alpha * fadeIn * (1 - t);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
