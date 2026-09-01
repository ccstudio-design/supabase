// ── AURA ONE · math + timing primitives ─────────────────────────
import * as THREE from 'three';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const sat = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const remap = (v, a, b, c, d) => mix(c, d, sat((v - a) / (b - a || 1e-9)));

export function smoothstep(a, b, x) {
  const t = sat((x - a) / (b - a || 1e-9));
  return t * t * (3 - 2 * t);
}
export function smootherstep(a, b, x) {
  const t = sat((x - a) / (b - a || 1e-9));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** local progress of [a,b] inside p, clamped */
export const seg = (p, a, b) => sat((p - a) / (b - a || 1e-9));

// ── easing ──────────────────────────────────────────────────────
export const inOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const inOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;
export const outCubic = t => 1 - Math.pow(1 - t, 3);
export const outQuint = t => 1 - Math.pow(1 - t, 5);
export const inCubic = t => t * t * t;
export const outExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
export const inOutQuint = t => t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;

/** hard accelerate, settle with a 0.7% overshoot — the "snap" of a machined fit */
export function snap(t) {
  t = sat(t);
  if (t >= 1) return 1;
  const e = 1 - Math.pow(1 - t, 2.8);
  const os = Math.sin(t * Math.PI) * Math.pow(t, 6) * 0.007;
  return e + os;
}

// ── deterministic rng ───────────────────────────────────────────
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── frame-rate independent damping ──────────────────────────────
export const damp = (cur, target, lambda, dt) =>
  mix(target, cur, Math.exp(-lambda * dt));

export function dampV3(cur, target, lambda, dt) {
  const k = Math.exp(-lambda * dt);
  cur.x = target.x + (cur.x - target.x) * k;
  cur.y = target.y + (cur.y - target.y) * k;
  cur.z = target.z + (cur.z - target.z) * k;
  return cur;
}

// ── vector helpers ──────────────────────────────────────────────
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** catmull-rom through points, t in [0,1] */
export function spline(points, t, out) {
  const n = points.length - 1;
  const f = sat(t) * n;
  let i = Math.floor(f);
  if (i >= n) i = n - 1;
  const u = f - i;
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  out = out || new THREE.Vector3();
  out.set(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
    0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3),
  );
  return out;
}

/** scalar catmull-rom */
export function splineN(vals, t) {
  const n = vals.length - 1;
  const f = sat(t) * n;
  let i = Math.floor(f); if (i >= n) i = n - 1;
  const u = f - i;
  const p0 = vals[Math.max(0, i - 1)], p1 = vals[i], p2 = vals[i + 1], p3 = vals[Math.min(n, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

/**
 * Walk a list of "stations" with soft holds: the film eases from station i to
 * i+1 and rests. Returns the eased station coordinate in [0, n-1].
 */
export function stations(t, count, hold = 0.42) {
  const n = count - 1;
  const f = sat(t) * n;
  const i = Math.min(n - 1, Math.floor(f));
  const u = f - i;
  const move = 1 - hold;
  const e = smootherstep(hold * 0.5, hold * 0.5 + move, u);
  return i + e;
}

/** keyframe track: [{p, v}] interpolated with smoothstep on scalars */
export function track(keys, p) {
  if (p <= keys[0].p) return keys[0].v;
  const last = keys[keys.length - 1];
  if (p >= last.p) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (p <= b.p) {
      const t = smoothstep(a.p, b.p, p);
      if (typeof a.v === 'number') return mix(a.v, b.v, t);
      const o = {};
      for (const k in a.v) o[k] = mix(a.v[k], b.v[k], t);
      return o;
    }
  }
  return last.v;
}

export { THREE };
