// Pure 2D reflection, beam-focus, and ray-vs-AABB occlusion math (no DOM dependency).

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function normalize(x, y) {
  const len = Math.hypot(x, y);
  if (len <= 1e-8) return { x: 1, y: 0 };
  return { x: x / len, y: y / len };
}

export function angleBetweenDeg(ax, ay, bx, by) {
  const a = normalize(ax, ay);
  const b = normalize(bx, by);
  const dot = clamp(a.x * b.x + a.y * b.y, -1, 1);
  return Math.acos(dot) * RAD_TO_DEG;
}

// Compute the outgoing reflected ray direction for a mirror angle (deg offset from ideal neutral).
// Neutral (0 deg) aims directly toward the paired receiver when aligned, while tilting by
// `angleDeg` sweeps the reflected ray cleanly around that aiming arc so keyboard & mouse feel exact.
export function computeBeamDirection(mirror, receiver, angleDeg) {
  const baseDx = receiver.x - mirror.x;
  const baseDy = receiver.y - mirror.y;
  const baseAngle = Math.atan2(baseDy, baseDx);
  const beamAngle = baseAngle + angleDeg * DEG_TO_RAD;
  return {
    dx: Math.cos(beamAngle),
    dy: Math.sin(beamAngle),
    angleRad: beamAngle,
    baseAngleRad: baseAngle,
  };
}

// Compute the mirror tilt angle (deg) that makes the beam point straight at target (tx, ty).
export function angleDegTowardTarget(mirror, receiver, tx, ty) {
  const baseAngle = Math.atan2(receiver.y - mirror.y, receiver.x - mirror.x);
  const targetAngle = Math.atan2(ty - mirror.y, tx - mirror.x);
  let delta = (targetAngle - baseAngle) * RAD_TO_DEG;
  // Wrap to [-180, 180]
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

// Slab ray-vs-AABB intersection test (zero tunnelling across thin plumes).
// Returns distance t along ray [0..maxDist], or null if no intersection.
export function rayIntersectAABB(ox, oy, dx, dy, maxDist, rect) {
  if (!rect || rect.w <= 0 || rect.h <= 0) return null;

  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < rect.x || ox > rect.x + rect.w) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (rect.x - ox) * invD;
    let t2 = (rect.x + rect.w - ox) * invD;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < rect.y || oy > rect.y + rect.h) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (rect.y - oy) * invD;
    let t2 = (rect.y + rect.h - oy) * invD;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;
  return tMin;
}

export function computeBeamFocus(angleErrorDeg, maxAngleErrorDeg, ventFog, ventFogPenalty, blocked) {
  if (blocked) return 0;
  const rawFocus = clamp(1 - angleErrorDeg / Math.max(1, maxAngleErrorDeg), 0, 1);
  const shapedFocus = smoothstep(rawFocus);
  const fogFactor = 1 - clamp(ventFog, 0, 1) * clamp(ventFogPenalty, 0, 1);
  return clamp(shapedFocus * fogFactor, 0, 1);
}
