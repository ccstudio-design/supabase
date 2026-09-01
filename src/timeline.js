// ── AURA ONE · the film. a pure function of progress. ────────────
import * as THREE from 'three';
import {
  sat, mix, smoothstep, smootherstep, seg, spline, splineN, stations,
  inOutCubic, inOutSine, outCubic, outQuint, inOutQuint,
} from './utils.js';

export const SEGMENTS = [
  ['darkness', 0.000, 0.055],
  ['reveal', 0.055, 0.165],
  ['macro', 0.165, 0.330],
  ['exploded', 0.330, 0.455],
  ['fly', 0.455, 0.540],
  ['core', 0.540, 0.620],
  ['reassembly', 0.620, 0.700],
  ['oneform', 0.700, 0.830],
  ['nothing', 0.830, 0.935],
  ['finale', 0.935, 1.000],
];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ── 03 MACRO · eight stations on the surface ──────────────────── */
export const MACRO = [
  { cam: V(0.62, 1.42, 0.36), tgt: V(-0.12, 1.29, 0.00), t: 'TITANIUM FRAME', s: '0.8 MM', a: 'bandArc' },
  { cam: V(1.43, 0.43, 0.36), tgt: V(1.068, 0.30, 0.02), t: 'LASER INDEX', s: '12 POSITIONS', a: 'sliderIndex_1' },
  { cam: V(1.46, 0.38, 0.52), tgt: V(1.05, 0.12, 0.00), t: 'CERAMIC', s: 'HINGE', a: 'hingeBlock_1' },
  { cam: V(1.56, 0.06, 0.78), tgt: V(1.19, -0.15, 0.36), t: 'POLISHED SEAM', s: '0.05 MM TOLERANCE', a: 'bezel_1' },
  { cam: V(1.34, 0.40, 0.28), tgt: V(1.24, 0.05, 0.00), t: 'ROTARY CONTROL', s: '24 DETENTS', a: 'crown' },
  { cam: V(0.50, -0.10, 0.86), tgt: V(0.76, -0.48, 0.30), t: 'TECHNICAL KNIT', s: 'MEMORY FOAM', a: 'cushion_1' },
  { cam: V(1.88, -0.36, 0.30), tgt: V(1.34, -0.50, 0.00), t: 'ENGRAVED', s: '0.2 MM DEPTH', a: 'engrave' },
  { cam: V(1.52, -1.34, 0.44), tgt: V(1.20, -1.00, 0.00), t: 'USB-C', s: '5 MIN, 2 H PLAYBACK', a: 'usb' },
];

/* ── 05 FLY THROUGH · the pass ─────────────────────────────────── */
const FLY = [V(-1.5, 1.0, 6.4), V(3.9, 0.7, 3.4), V(4.5, 0.28, 0.9), V(3.15, 0.16, 0.34), V(2.3, 0.07, 0.2), V(1.9, 0, 0)];
const FLY_FOV = [40, 52, 62, 56, 48, 44];

/* ── 04 EXPLODED · call-outs ───────────────────────────────────── */
const EXPLODED_LABELS = [
  { a: 'diaphragm_1', t: '40 MM', s: 'DRIVER', side: -1, dy: 76, at: 0.34 },
  { a: 'battery_1', t: 'LI-ION CELL', s: '2 × 780 MAH', side: 1, dy: -58, at: 0.48 },
  { a: 'pcb_1', t: 'MAIN LOGIC', s: '6-LAYER PCB', side: 1, dy: 92, at: 0.62 },
  { a: 'slider_1', t: 'TITANIUM SLIDER', s: '12 POSITIONS', side: -1, dy: -64, at: 0.76 },
];

export const MATERIAL_WORDS = {
  titanium: ['TITANIUM', 'GRADE 5 · 0.8 MM · BEAD BLASTED'],
  ceramic: ['BLACK CERAMIC', 'ZIRCONIA · 1300 HV · POLISHED'],
  transparent: ['TRANSPARENT', 'OPTICAL PC · 92% CLARITY'],
  signature: ['SIGNATURE', 'TITANIUM · GRAPHITE · CERAMIC'],
};

/* ═══════════════════════════════════════════════════════════════ */

export function makeState() {
  return {
    p: 0, seg: 'darkness', t: 0, chapter: 0,
    cam: { pos: V(0, 0, 4), target: V(0, 0, 0), fov: 32 },
    light: { env: 0.012, key: 0, fill: 0, mode: 0, rectX: -2.6, rectI: 0, envRot: 0 },
    product: { E: 0, S: 0, core: 0, floatAmt: 0, bodyVisible: true, coreVisible: true, vib: 0, rotY: 0, tilt: 0 },
    wipe: { from: 'signature', to: 'signature', t: 0 },
    dissolve: { body: 0, core: 0, glow: 0, dir: V(-1, 0, 0), origin: V(0, 0, 0), grad: 0.24, freq: 1.55 },
    particles: { on: false, opacity: 1, expand: 0, swirl: 0, cloud: V(0, 0, 0), camBias: 0 },
    backdrop: { pool: 0, fog: 0.02, noise: 0.4, grid: 0, horizon: 0, pulse: 0, light: 0, cx: 0.5, cy: 0.5 },
    dust: 0,
    glow: { amount: 0, pos: V(0, 0, 0), size: 2.4 },
    rings: { opacity: 0, wave: 0, final: 0 },
    lattice: { opacity: 0, amp: 0.16 },
    post: {
      bokeh: 0, focus: 3, aperture: 0.028, maxblur: 0.012,
      bloom: 0.42, vignette: 0.62, grain: 0.045, chroma: 1,
      contrast: 1.04, flash: 0, flashR: 0, exposure: 1,
    },
    texts: {},
    dom: {
      chrome: 0, hint: 0, light: 0, explore: 0, picker: false,
      presents: [0, 0], core: [0, 0], material: [0, 0], final: [0, 0],
      word: 'TITANIUM', sub: '',
    },
    labels: [],
    reflector: 0,
    parallax: 0.06,
  };
}

const _a = V(0, 0, 0), _b = V(0, 0, 0);

/**
 * The whole film, evaluated. Pure: same p → same state.
 * @param {number} p progress in [0,1]
 * @param {object} S preallocated state (see makeState)
 * @param {number} time wall clock, for living details only
 */
export function timeline(p, S, time = 0) {
  p = sat(p);
  S.p = p;

  let name = 'darkness', a = 0, b = 1, idx = 0;
  for (let i = 0; i < SEGMENTS.length; i++) {
    if (p >= SEGMENTS[i][1]) { [name, a, b] = SEGMENTS[i]; idx = i; }
  }
  const t = sat((p - a) / (b - a));
  S.seg = name; S.t = t; S.chapter = idx;

  // ── defaults ────────────────────────────────────────────────
  const C = S.cam, L = S.light, P = S.product, D = S.dissolve, PT = S.particles;
  const B = S.backdrop, PO = S.post, DM = S.dom;
  S.texts = {};
  S.labels.length = 0;
  P.E = 0; P.S = 0; P.core = 0; P.floatAmt = 0; P.vib = 0; P.tilt = 0;
  P.bodyVisible = true; P.coreVisible = true;
  D.body = 0; D.core = 0; D.glow = 0; D.grad = 0.24; D.freq = 1.55;
  D.dir.set(-1, 0, 0); D.origin.set(0, 0, 0);
  PT.on = false; PT.expand = 0; PT.swirl = 0; PT.opacity = 1; PT.camBias = 0; PT.cloud.set(0, 0, 0);
  S.dust = 0; S.glow.amount = 0; S.rings.opacity = 0; S.rings.final = 0;
  S.lattice.opacity = 0; S.reflector = 0;
  B.grid = 0; B.horizon = 0; B.pulse = 0; B.noise = 0.4; B.fog = 0.02; B.cx = 0.5; B.cy = 0.5;
  B.pool = 0; B.light = 0;
  PO.bokeh = 0; PO.flash = 0; PO.flashR = 0; PO.exposure = 1; PO.chroma = 1;
  PO.bloom = 0.42; PO.contrast = 1.04; PO.grain = 0.045; PO.vignette = 0.62;
  L.rectI = 0; L.mode = 0;
  DM.explore = 0; DM.picker = false;
  DM.presents = [0, 0]; DM.core = [0, 0]; DM.material = [0, 0]; DM.final = [0, 0];
  S.wipe.t = 0; S.wipe.from = 'signature'; S.wipe.to = 'signature';
  S.parallax = 0.06;

  // chrome fades in at 0.07, the hint dies at 0.012
  DM.chrome = smoothstep(0.055, 0.085, p);
  DM.hint = 1 - smoothstep(0.004, 0.012, p);

  // the environment turns slowly across the whole film
  L.envRot = p * Math.PI * 0.62;

  const tx = (id, r, e, o) => { S.texts[id] = { r, e, o: o || null }; };

  switch (name) {

    /* ═════════ 01 DARKNESS ═════════════════════════════════════ */
    case 'darkness': {
      const e = smootherstep(0, 1, t);
      C.pos.set(mix(0.64, 0.94, e), mix(0.14, 0.24, e), mix(4.58, 4.30, e));
      C.target.set(0, 0.12, 0);
      C.fov = 32;
      L.env = mix(0.012, 0.060, e);
      L.key = 0; L.fill = 0.10;
      L.rectX = mix(-2.60, 2.40, smootherstep(0.05, 0.92, t));
      L.rectI = smoothstep(0.02, 0.16, t) * (1 - smoothstep(0.86, 1.0, t)) * 12.0;
      B.pool = 0.0; B.fog = 0.014; B.noise = 0.5;
      PO.vignette = 0.75; PO.bloom = 0.30; PO.grain = 0.052;
      DM.presents = [seg(t, 0.04, 0.30), seg(t, 0.58, 0.82)];
      S.dust = 0.10;
      S.parallax = 0.05;
      break;
    }

    /* ═════════ 02 REVEAL ═══════════════════════════════════════ */
    case 'reveal': {
      const e = smootherstep(0, 1, t);
      // arc orbit at radius 3.74
      const a0 = Math.atan2(0.80, 3.65), a1 = Math.atan2(2.30, 2.95);
      const ang = mix(a0, a1, e);
      const R = mix(4.40, 4.32, e);
      C.pos.set(Math.sin(ang) * R, mix(0.24, 0.72, e), Math.cos(ang) * R);
      C.target.set(0, mix(0.12, 0.10, e), 0);
      C.fov = mix(32, 34, e);

      const lm = inOutSine(seg(t, 0.50, 0.74));
      L.mode = lm;
      L.env = mix(0.06, 1.25, smootherstep(0.0, 0.62, t)) * mix(1, 1.55, lm);
      L.key = mix(0, 1.4, smootherstep(0.06, 0.70, t));
      L.fill = mix(0.10, 0.9, lm);
      L.rectX = 2.40; L.rectI = (1 - smoothstep(0.0, 0.22, t)) * 12.0;

      B.pool = mix(0.05, 0.06, e); B.fog = 0.016; B.light = lm;
      PO.vignette = mix(0.72, 0.52, lm); PO.grain = mix(0.050, 0.036, lm);

      tx('auraOne', seg(t, 0.14, 0.44), seg(t, 0.46, 0.60));
      tx('engineered', seg(t, 0.64, 0.92), 0, { light: lm });
      S.dust = mix(0.16, 0.06, lm);
      break;
    }

    /* ═════════ 03 MACRO ════════════════════════════════════════ */
    case 'macro': {
      L.mode = 1; L.env = 0.82 * 1.55; L.key = 0.75; L.fill = 1.0;
      B.pool = 0.014; B.light = 1; B.fog = 0.010;
      PO.vignette = 0.50; PO.grain = 0.030; PO.bloom = 0.30; PO.contrast = 1.03;
      C.fov = 30;

      const f = stations(t, MACRO.length, 0.46);
      const i = Math.min(MACRO.length - 2, Math.floor(f));
      const u = sat(f - i);
      const A = MACRO[i], Bs = MACRO[i + 1];
      C.pos.lerpVectors(A.cam, Bs.cam, u);
      C.target.lerpVectors(A.tgt, Bs.tgt, u);
      // hold the framing back off the surface so the detail reads with context
      C.pos.sub(C.target).multiplyScalar(1.34).add(C.target);
      // lift the arc between stations so the camera never cuts the object
      const lift = Math.sin(Math.PI * u) * 0.18;
      C.pos.y += lift; C.pos.z += lift * 0.6;

      PO.bokeh = 1;
      PO.focus = C.pos.distanceTo(C.target);
      PO.aperture = 0.014; PO.maxblur = 0.0070;

      // one label per station
      const k = 1 / (MACRO.length - 1);
      for (let j = 0; j < MACRO.length; j++) {
        const c = j * k;
        const o = smoothstep(c - 0.058, c - 0.020, t) * (1 - smoothstep(c + 0.020, c + 0.058, t));
        if (o > 0.004) S.labels.push({ text: MACRO[j].t, sub: MACRO[j].s, anchor: MACRO[j].a, side: j % 2 ? -1 : 1, o });
      }
      S.dust = 0.05;
      S.parallax = 0.03;
      break;
    }

    /* ═════════ 04 EXPLODED VIEW ════════════════════════════════ */
    case 'exploded': {
      const lm = 1 - inOutSine(seg(t, 0.02, 0.28));
      L.mode = lm;
      L.env = mix(1.45, 0.82 * 1.55, lm);
      L.key = mix(1.6, 0.75, lm);
      L.fill = mix(1.6, 1.0, lm);
      B.light = lm;

      // pull out of the last macro, then orbit
      const pull = smootherstep(0, 0.34, t);
      _a.lerpVectors(MACRO[7].cam, V(1.2, 0.85, 6.7), pull);
      const orb = smootherstep(0.30, 1.0, t);
      C.pos.lerpVectors(_a, V(-1.5, 1.0, 6.4), orb);
      _b.lerpVectors(MACRO[7].tgt, V(0, -0.05, 0), pull);
      C.target.copy(_b).lerp(V(0, 0.0, 0), orb);
      C.fov = mix(mix(30, 36, pull), 40, orb);

      P.E = seg(t, 0.08, 0.86);
      P.floatAmt = smoothstep(0.30, 0.70, t);

      B.pool = mix(0.014, 0.028, lm > 0.5 ? 1 - lm : 1);
      B.pool = mix(0.014, 0.028, 1 - lm);
      B.grid = mix(0.80, 0.90, t) * (1 - lm);
      B.fog = 0.020;
      PO.vignette = mix(0.62, 0.50, lm);
      PO.grain = mix(0.045, 0.030, lm);

      tx('components', seg(t, 0.55, 0.80), 0);
      tx('oneObject', seg(t, 0.72, 0.94), 0);

      for (const L2 of EXPLODED_LABELS) {
        const o = smoothstep(L2.at - 0.11, L2.at - 0.03, t) * (1 - smoothstep(L2.at + 0.15, L2.at + 0.23, t));
        if (o > 0.004) S.labels.push({ text: L2.t, sub: L2.s, anchor: L2.a, side: L2.side, dy: L2.dy, o });
      }
      S.dust = 0.70 * (1 - lm);
      S.parallax = 0.08;
      break;
    }

    /* ═════════ 05 FLY THROUGH ══════════════════════════════════ */
    case 'fly': {
      const e = inOutQuint(t);
      spline(FLY, e, C.pos);
      C.fov = splineN(FLY_FOV, e);
      C.target.set(mix(0, 0.9, smoothstep(0.2, 0.95, t)), mix(0, -0.5, smoothstep(0.2, 0.95, t)) * 0.1, 0);
      C.target.set(mix(0, 0.6, smoothstep(0.35, 1.0, t)), 0, 0);

      L.env = 1.45; L.key = 1.2; L.fill = 1.7; L.mode = 0;
      P.E = 1; P.floatAmt = 1 - smoothstep(0.5, 0.9, t);

      B.pool = 0.020; B.grid = 0.35 * (1 - smoothstep(0.5, 0.9, t)); B.fog = 0.018;

      // the body turns to particles; the right driver survives
      D.body = seg(t, 0.56, 0.93);
      D.glow = 0.55;
      D.dir.set(-1, 0, 0); D.grad = 0.26;
      PT.on = D.body > 0.0005;
      PT.opacity = 1; PT.camBias = 0.4;

      P.core = inOutCubic(seg(t, 0.70, 1.0));
      P.bodyVisible = D.body < 0.999;

      tx('components', 1, seg(t, 0.0, 0.18));
      tx('oneObject', 1, seg(t, 0.04, 0.24));

      PO.vignette = 0.58; PO.grain = 0.042; PO.bloom = 0.46;
      S.dust = 0.30;
      S.parallax = 0.10;
      break;
    }

    /* ═════════ 06 THE CORE ═════════════════════════════════════ */
    case 'core': {
      const e = smootherstep(0, 1, t);
      C.pos.set(mix(1.90, 0.94, e), mix(0.00, 0.03, e), mix(0.00, 0.07, e));
      C.target.set(0, 0, 0);
      C.fov = mix(40, 37, e);
      S.parallax = 0.22;

      L.env = 0.42; L.key = 0.7; L.fill = 0.85; L.mode = 0;
      P.E = 1; P.core = 1; P.bodyVisible = false; P.vib = smoothstep(0.06, 0.3, t);
      D.body = 1; PT.on = true;
      PT.opacity = 1 - smoothstep(0.10, 0.42, t);

      B.pool = t < 0.4 ? mix(0.012, 0.014, seg(t, 0, 0.4)) : mix(0.014, 0.024, seg(t, 0.4, 1));
      B.fog = 0.016; B.noise = 0.5;

      const wave = time * 0.20 + t * 2.2;
      S.rings.wave = wave;
      S.rings.opacity = smoothstep(0.08, 0.20, t);
      S.lattice.opacity = smoothstep(0.10, 0.28, t) * 0.9;
      S.lattice.amp = 0.16;
      S.glow.amount = smoothstep(0.10, 0.30, t) * (0.48 + 0.34 * Math.sin(wave * 6.2831 * 2.6));
      S.glow.pos.set(0, 0, 0);
      S.glow.size = 1.30;
      B.pulse = S.glow.amount * 0.30;

      // the final wave, straight through the lens
      S.rings.final = seg(t, 0.80, 1.0);
      PO.flash = smoothstep(0.93, 1.0, t);
      PO.flashR = mix(0.05, 0.95, seg(t, 0.90, 1.0));
      PO.bloom = mix(0.46, 0.70, smoothstep(0.6, 1, t));
      PO.vignette = 0.60; PO.grain = 0.040;

      tx('theCore', seg(t, 0.06, 0.34), seg(t, 0.74, 0.90));
      DM.core = [seg(t, 0.40, 0.62), seg(t, 0.80, 0.94)];
      S.dust = 0.25;
      break;
    }

    /* ═════════ 07 REASSEMBLY ═══════════════════════════════════ */
    case 'reassembly': {
      const e = smootherstep(0, 1, t);
      C.pos.set(mix(0.40, 1.90, e), mix(1.70, 0.75, e), mix(9.80, 4.10, e));
      C.target.set(0, mix(0.10, -0.02, e), 0);
      C.fov = mix(42, 34, e);

      L.env = 1.35; L.key = 1.5; L.fill = 1.5; L.mode = 0;

      P.S = 1 - seg(t, 0.10, 0.90);
      P.E = 0;
      P.bodyVisible = true;
      D.body = 1 - seg(t, 0.0, 0.035);
      PT.on = D.body > 0.0008;
      PT.opacity = 1 - smoothstep(0.0, 0.10, t);

      B.pool = 0.045; B.fog = 0.020; B.grid = 0.20 * (1 - smoothstep(0.4, 0.9, t));

      const settle = seg(t, 0.90, 0.98);
      PO.exposure = 1 + Math.sin(Math.PI * settle) * 0.14;
      PO.chroma = 1 + Math.sin(Math.PI * settle) * 2.2;
      PO.flash = (1 - smoothstep(0.0, 0.07, t)) * 0.85;
      PO.flashR = mix(0.95, 1.5, seg(t, 0, 0.07));
      PO.bloom = mix(0.62, 0.42, smoothstep(0, 0.3, t));
      PO.vignette = 0.58;
      P.tilt = Math.sin(settle * Math.PI) * 0.006 * Math.sin(time * 41.0);
      S.dust = 0.55;
      S.parallax = 0.07;
      break;
    }

    /* ═════════ 08 ONE FORM ═════════════════════════════════════ */
    case 'oneform': {
      L.mode = 0; L.env = 1.55; L.key = 1.45; L.fill = 1.2;
      B.pool = 0.050; B.fog = 0.016;
      PO.vignette = 0.56; PO.grain = 0.038;

      // base drift
      const dr = smootherstep(0, 1, t);
      _a.set(mix(1.90, 2.35, dr), mix(0.75, 0.50, dr), mix(4.10, 3.50, dr));
      C.pos.copy(_a);
      C.target.set(0, -0.02, 0);
      C.fov = 34;

      tx('oneForm', seg(t, 0.02, 0.16), seg(t, 0.20, 0.32));

      // ── titanium ────────────────────────────────────────────
      const w1 = seg(t, 0.10, 0.22);
      const w2 = seg(t, 0.44, 0.56);
      const w3 = seg(t, 0.78, 0.90);
      if (w3 > 0) { S.wipe.from = 'ceramic'; S.wipe.to = 'transparent'; S.wipe.t = w3; }
      else if (w2 > 0) { S.wipe.from = 'titanium'; S.wipe.to = 'ceramic'; S.wipe.t = w2; }
      else { S.wipe.from = 'signature'; S.wipe.to = 'titanium'; S.wipe.t = w1; }

      // ── pass 1 · grazing the arc ────────────────────────────
      const p1 = seg(t, 0.22, 0.42);
      if (p1 > 0 && p1 < 1) {
        const e1 = smootherstep(0, 1, p1);
        C.pos.set(mix(0.95, -0.80, e1), 1.43, 0.62);
        C.target.set(mix(0.35, -0.28, e1), 1.20, 0.0);
        C.fov = mix(34, 26.5, Math.sin(Math.PI * p1) * 0.58 + (1 - Math.cos(Math.PI * p1)) * 0.0);
        C.fov = 34 - Math.sin(Math.PI * p1) * 7.5;
        PO.bokeh = 1; PO.focus = C.pos.distanceTo(C.target);
        PO.aperture = 0.011; PO.maxblur = 0.0060;
      }
      // ── pass 2 · skimming the cup ───────────────────────────
      const p2 = seg(t, 0.56, 0.76);
      if (p2 > 0 && p2 < 1) {
        const e2 = smootherstep(0, 1, p2);
        C.pos.set(mix(1.85, 1.98, e2), mix(-0.05, -0.78, e2), mix(0.95, -0.55, e2));
        C.target.set(mix(1.25, 1.15, e2), mix(-0.30, -0.62, e2), 0);
        C.fov = 32;
        PO.bokeh = 1; PO.focus = C.pos.distanceTo(C.target);
        PO.aperture = 0.011; PO.maxblur = 0.0060;
      }
      // ── pass 3 · through the transparent shell ──────────────
      const p3 = seg(t, 0.90, 1.0);
      if (p3 > 0) {
        const e3 = smootherstep(0, 1, p3);
        C.pos.set(mix(1.75, 1.62, e3), mix(-0.15, -0.64, e3), mix(0.85, -0.28, e3));
        C.target.set(1.18, mix(-0.32, -0.55, e3), 0);
        C.fov = 33;
        PO.bokeh = 1; PO.focus = C.pos.distanceTo(C.target);
        PO.aperture = 0.011; PO.maxblur = 0.0060;
      }

      // ── material words ──────────────────────────────────────
      let word = 'titanium', wr = 0, we = 0;
      if (t >= 0.77) { word = 'transparent'; wr = seg(t, 0.80, 0.90); we = 0; }
      else if (t >= 0.45) { word = 'ceramic'; wr = seg(t, 0.47, 0.57); we = seg(t, 0.69, 0.77); }
      else { word = 'titanium'; wr = seg(t, 0.12, 0.22); we = seg(t, 0.35, 0.45); }
      DM.word = MATERIAL_WORDS[word][0];
      DM.sub = MATERIAL_WORDS[word][1];
      DM.material = [wr, we];

      // ── studio follows the material ─────────────────────────
      const lb = seg(t, 0.78, 0.90);
      L.mode = lb;
      B.light = lb;
      B.pool = mix(mix(mix(0.050, 0.062, seg(t, 0.10, 0.30)), 0.012, seg(t, 0.44, 0.60)), 0.205, lb);
      B.horizon = mix(mix(0.0, 0.30, seg(t, 0.10, 0.30)), 0.55, seg(t, 0.44, 0.60)) * (1 - lb);
      if (lb > 0) B.pool = mix(0.19, 0.205, lb);
      L.env = mix(1.55, 0.82 * 1.62, lb);
      L.key = mix(1.45, 0.7, lb);
      PO.vignette = mix(0.56, 0.46, lb);
      PO.grain = mix(0.038, 0.028, lb);

      S.dust = 0.18 * (1 - lb);
      S.parallax = 0.05;
      break;
    }

    /* ═════════ 09 DESIGNED FROM NOTHING ════════════════════════ */
    case 'nothing': {
      const inn = smootherstep(0, 1, seg(t, 0.0, 0.44));
      const out = smootherstep(0, 1, seg(t, 0.50, 1.0));
      C.pos.set(
        mix(mix(2.35, 0.85, inn), 2.00, out),
        mix(mix(0.50, 0.22, inn), 0.45, out),
        mix(mix(3.50, 2.10, inn), 3.20, out));
      C.target.set(0, mix(-0.02, 0.02, inn), 0);
      C.fov = mix(mix(34, 46, inn), 33, out);

      // the lightbox of ONE FORM drains back to void as the object comes apart
      const fade = 1 - inOutSine(seg(t, 0.02, 0.32));
      L.mode = fade; B.light = fade;
      L.env = mix(1.15, 0.82 * 1.62, fade);
      L.key = mix(1.0, 0.7, fade);
      L.fill = 1.4;
      B.pool = mix(0.022, 0.195, fade); B.fog = 0.020; B.noise = 0.90;

      const dOut = seg(t, 0.03, 0.42);
      const dIn = seg(t, 0.68, 0.97);
      const dv = Math.max(dOut - dIn, 0);
      D.body = dv; D.core = dv; D.glow = 0.62;
      D.grad = 0.26; D.freq = 1.45;
      D.dir.set(-0.55, 0.72, 0.42).normalize();

      P.bodyVisible = dv < 0.999;
      P.coreVisible = dv < 0.999;
      PT.on = dv > 0.0008;
      PT.expand = smoothstep(0.20, 0.52, t) * (1 - smoothstep(0.56, 0.84, t));
      PT.swirl = PT.expand * 1.5;
      PT.camBias = 0.55;
      PT.opacity = 1;

      // the preset changes while nothing is visible
      if (t >= 0.50) { S.wipe.from = 'titanium'; S.wipe.to = 'titanium'; S.wipe.t = 0; }
      else { S.wipe.from = 'transparent'; S.wipe.to = 'transparent'; S.wipe.t = 0; }

      tx('fromNothing', seg(t, 0.72, 0.95), 0);

      PO.bloom = mix(0.42, 0.58, Math.sin(Math.PI * sat(t * 1.1)));
      PO.vignette = 0.60; PO.grain = 0.044;
      S.dust = 0.22;
      S.parallax = 0.09;
      break;
    }

    /* ═════════ 10 AURA ONE ═════════════════════════════════════ */
    case 'finale': {
      const e = smootherstep(0, 1, seg(t, 0, 0.55));
      C.pos.set(mix(2.00, 0, e), mix(0.45, 0.15, e), mix(3.20, 7.40, e));
      C.target.set(0, mix(0.02, -0.10, e), 0);
      C.fov = mix(33, 28, e);

      L.mode = 0; L.env = 1.45; L.key = 1.30; L.fill = 1.0;
      S.wipe.from = 'titanium'; S.wipe.to = 'titanium';
      L.rectI = 6.0;
      L.rectX = Math.sin(time * 0.22) * 2.6;

      B.pool = 0.060; B.cy = 0.22; B.fog = 0.014; B.horizon = 0.18;
      PO.vignette = 0.58; PO.grain = 0.034; PO.bloom = 0.44;

      S.reflector = smoothstep(0.08, 0.30, t);
      P.tilt = Math.sin(time * 0.31) * 0.010;

      tx('auraFinal', seg(t, 0.10, 0.50), 0, {
        sweep: ((time * 0.10) % 1.6) - 0.3, sweepAmt: 0.30, light: L.mode,
      });
      DM.final = [seg(t, 0.46, 0.70), 0];
      DM.explore = seg(t, 0.48, 0.70) * (1 - smoothstep(0.976, 0.985, p));
      DM.picker = p >= 0.985;
      S.dust = 0.30;
      S.parallax = 0.05;
      break;
    }
  }

  return S;
}
