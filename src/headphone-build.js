// ── AURA ONE · the object. 146 parts, machined procedurally. ─────
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './utils.js';

const DEG = Math.PI / 180;

/* ── product constants ─────────────────────────────────────────── */
export const DIM = {
  CUP_R: 0.50,          // earcup outer radius   (≈ 100 mm ⌀)
  CUP_X: 1.00,          // cup centre offset
  CUP_Y: -0.50,
  BAND_R: 1.10,
  BAND_CY: 0.1125,
  A0: 17.3 * DEG,
  A1: 162.7 * DEG,
};

/* ═══════════════════════════════════════════════════════════════
   geometry primitives
   ═══════════════════════════════════════════════════════════════ */

/** profile builder — points are (radius, height) for LatheGeometry */
class Prof {
  constructor() { this.p = []; }
  to(r, y) { this.p.push([r, y]); return this; }
  /** fillet / arc: centre (cr,cy), radius rad, from a0 to a1 (rad) */
  arc(cr, cy, rad, a0, a1, n = 6) {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      this.p.push([cr + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    return this;
  }
  v2() { return this.p.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)); }
}
export const prof = () => new Prof();

export function lathe(p, seg = 64, phiStart = 0, phiLen = Math.PI * 2) {
  const g = new THREE.LatheGeometry(p.v2(), seg, phiStart, phiLen);
  g.computeVertexNormals();
  return g;
}

/** closed rounded-rectangle cross section, returns [[x,y],…] loop (first==last) */
export function rrSection(w, h, r, seg = 4) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  const hw = w / 2 - r, hh = h / 2 - r, pts = [];
  const corner = (cx, cy, a0) => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (Math.PI / 2) * (i / seg);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  corner(hw, hh, 0);
  corner(-hw, hh, Math.PI / 2);
  corner(-hw, -hh, Math.PI);
  corner(hw, -hh, 1.5 * Math.PI);
  pts.push([pts[0][0], pts[0][1]]);
  return pts;
}

/**
 * Sweep a 2D section along a 3D path with a fixed up-vector frame.
 * section x → binormal, section y → in-plane normal.
 */
export function sweep(section, path, up = new THREE.Vector3(0, 0, 1), caps = true) {
  const S = section.length, P = path.length;
  const pos = [], nor = [], uv = [], idx = [];

  // section-space normals
  const sn = [];
  for (let i = 0; i < S; i++) {
    const a = section[(i - 1 + S - 1) % (S - 1)], b = section[i], c = section[(i + 1) % (S - 1)];
    let dx = c[0] - a[0], dy = c[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    sn.push([dy / l, -dx / l]);
  }
  // section arc-length for u
  const su = [0];
  for (let i = 1; i < S; i++) su.push(su[i - 1] + Math.hypot(section[i][0] - section[i - 1][0], section[i][1] - section[i - 1][1]));
  const sTot = su[S - 1] || 1;

  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  const frames = [];
  for (let j = 0; j < P; j++) {
    const a = path[Math.max(0, j - 1)], b = path[Math.min(P - 1, j + 1)];
    T.subVectors(b, a).normalize();
    N.crossVectors(up, T);
    if (N.lengthSq() < 1e-9) N.set(1, 0, 0);
    N.normalize();
    B.crossVectors(T, N).normalize();
    frames.push([N.clone(), B.clone()]);
  }

  for (let j = 0; j < P; j++) {
    const [n, b] = frames[j], p = path[j];
    for (let i = 0; i < S; i++) {
      const s = section[i], m = sn[i];
      pos.push(p.x + b.x * s[0] + n.x * s[1], p.y + b.y * s[0] + n.y * s[1], p.z + b.z * s[0] + n.z * s[1]);
      nor.push(b.x * m[0] + n.x * m[1], b.y * m[0] + n.y * m[1], b.z * m[0] + n.z * m[1]);
      uv.push(su[i] / sTot, j / (P - 1));
    }
  }
  for (let j = 0; j < P - 1; j++) {
    for (let i = 0; i < S - 1; i++) {
      const a = j * S + i, c = (j + 1) * S + i;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }

  if (caps) {
    for (const end of [0, P - 1]) {
      const [n, b] = frames[end], p = path[end];
      const T2 = new THREE.Vector3().crossVectors(n, b).multiplyScalar(end === 0 ? -1 : 1);
      const base = pos.length / 3;
      pos.push(p.x, p.y, p.z); nor.push(T2.x, T2.y, T2.z); uv.push(0.5, 0.5);
      for (let i = 0; i < S; i++) {
        const s = section[i];
        pos.push(p.x + b.x * s[0] + n.x * s[1], p.y + b.y * s[0] + n.y * s[1], p.z + b.z * s[0] + n.z * s[1]);
        nor.push(T2.x, T2.y, T2.z);
        uv.push(0.5 + s[0], 0.5 + s[1]);
      }
      for (let i = 0; i < S - 1; i++) {
        if (end === 0) idx.push(base, base + 1 + i + 1, base + 1 + i);
        else idx.push(base, base + 1 + i, base + 1 + i + 1);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}


/** merge a set of geometries, normalising index/attribute layout first */
function mergeAll(list) {
  const norm = list.map((g) => {
    const x = g.index ? g.toNonIndexed() : g;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', x.attributes.position);
    if (x.attributes.normal) out.setAttribute('normal', x.attributes.normal);
    else { x.computeVertexNormals(); out.setAttribute('normal', x.attributes.normal); }
    if (x.attributes.uv) out.setAttribute('uv', x.attributes.uv);
    else out.setAttribute('uv', new THREE.Float32BufferAttribute(
      new Float32Array(x.attributes.position.count * 2), 2));
    return out;
  });
  const g = BGU.mergeGeometries(norm, false);
  g.computeVertexNormals();
  return g;
}

/** arc of the headband, in the XY plane */
export function bandPath(radius, cy, a0, a1, steps = 120, cx = 0) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    out.push(new THREE.Vector3(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0));
  }
  return out;
}

/** machine screw: shaft, chamfered head, torx recess */
export function screwGeo(rs = 0.011, hs = 0.05, rh = 0.019, hh = 0.011) {
  const parts = [];
  const shaft = new THREE.CylinderGeometry(rs, rs * 0.86, hs, 14, 1);
  shaft.translate(0, -hs / 2, 0);
  parts.push(shaft);
  const head = lathe(prof()
    .to(0.0001, hh)
    .to(rh * 0.62, hh)
    .arc(rh * 0.62, hh - rh * 0.26, rh * 0.26, Math.PI / 2, 0, 4)
    .to(rh * 0.88, hh - rh * 0.26)
    .arc(rh * 0.88, 0.0016, 0.0016, 0, -Math.PI / 2, 3)
    .to(rh, 0)
    .to(rs, 0), 16);
  parts.push(head);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.BoxGeometry(rh * 1.02, 0.004, rh * 0.24);
    s.translate(0, hh - 0.0012, 0);
    s.rotateY(i * Math.PI / 3);
    parts.push(s);
  }
  return mergeAll(parts);
}

/** flat annulus in the XZ plane (normal = ±Y) */
export function annulus(rIn, rOut, seg = 48) {
  const g = new THREE.RingGeometry(rIn, rOut, seg, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

/* ═══════════════════════════════════════════════════════════════
   the build
   ═══════════════════════════════════════════════════════════════ */

export function buildHeadphone() {
  const { CUP_R, CUP_X, CUP_Y, BAND_R, BAND_CY, A0, A1 } = DIM;
  const rnd = mulberry32(20260901);
  const parts = [];

  // frames: local +Y is the cup axis, pointing outboard
  const qR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
  const qL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const FRAMES = {
    cupR: { q: qR, p: new THREE.Vector3(CUP_X, CUP_Y, 0) },
    cupL: { q: qL, p: new THREE.Vector3(-CUP_X, CUP_Y, 0) },
    band: { q: new THREE.Quaternion(), p: new THREE.Vector3(0, 0, 0) },
  };

  const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

  /**
   * Register one part.
   *  frame  : cupR | cupL | band
   *  pos/rot: local pose (rot = Euler array)
   *  axis   : explode displacement along the cup axis
   *  radial : extra outward radial explode
   *  off    : explicit world explode offset (band parts)
   *  tilt   : extra explode rotation (Euler array, world)
   *  spin   : screw revolutions during travel
   */
  function add(o) {
    const f = FRAMES[o.frame];
    const lp = new THREE.Vector3().fromArray(o.pos || [0, 0, 0]);
    const lq = o.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rot)) : new THREE.Quaternion();

    const restPos = lp.clone().applyQuaternion(f.q).add(f.p);
    const restQuat = f.q.clone().multiply(lq);

    // ── exploded pose ───────────────────────────────────────────
    const expPos = restPos.clone();
    const expQuat = restQuat.clone();
    if (o.frame === 'band') {
      if (o.off) expPos.add(_v.fromArray(o.off));
    } else {
      const axisW = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q);       // outboard
      const radL = new THREE.Vector3(lp.x, 0, lp.z);
      const radW = radL.lengthSq() > 1e-8
        ? radL.normalize().applyQuaternion(f.q)
        : new THREE.Vector3(0, 0, 1).applyQuaternion(f.q);
      expPos.addScaledVector(axisW, (o.axis || 0) + 0.30);
      if (o.radial) expPos.addScaledVector(radW, o.radial);
    }
    if (o.tilt) expQuat.premultiply(_q.setFromEuler(new THREE.Euler(...o.tilt)));
    if (o.spin) expQuat.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.spin * Math.PI * 2));

    // ── scattered pose: hollow ellipsoid cloud ──────────────────
    let sx, sy, sz, rr;
    do {
      sx = rnd() * 2 - 1; sy = rnd() * 2 - 1; sz = rnd() * 2 - 1;
      rr = Math.hypot(sx, sy, sz);
    } while (rr > 1 || rr < 0.34);
    const sctPos = new THREE.Vector3(sx * 5.4, sy * 3.0, sz * 3.2);
    const sctQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      (rnd() - 0.5) * 3.2, (rnd() - 0.5) * 3.2, (rnd() - 0.5) * 3.2));

    parts.push({
      name: o.name,
      geo: o.geo,
      role: o.role || null,
      kind: o.kind || null,
      frame: o.frame,
      core: !!o.core,
      shadow: !!o.shadow,
      restPos, restQuat, expPos, expQuat, sctPos, sctQuat,
      corePos: null, coreQuat: null,
      dE: o.dE ?? 0.3,
      dS: o.dS ?? 0.3,
      float: 0.5 + rnd(),
      seed: rnd(),
    });
    return parts[parts.length - 1];
  }

  /* ═════════════════════ shared geometries ══════════════════════ */

  const G = {};

  // housing: annular wall + rear flange
  G.housing = lathe(prof()
    .to(0.205, 0.150).to(0.205, 0.128)
    .arc(0.215, 0.128, 0.010, Math.PI, Math.PI * 1.5, 4)
    .to(CUP_R - 0.030, 0.118)
    .arc(CUP_R - 0.030, 0.098, 0.020, Math.PI / 2, 0, 5)
    .to(CUP_R - 0.010, -0.030)
    .arc(CUP_R - 0.030, -0.030, 0.020, 0, -Math.PI / 2, 5)
    .to(0.470, -0.050).to(0.470, -0.036)
    .to(CUP_R - 0.036, -0.036)
    .to(CUP_R - 0.036, 0.104)
    .to(0.196, 0.104).to(0.196, 0.150), 72);

  G.bezel = lathe(prof()
    .to(0.452, 0.176)
    .arc(0.452, 0.186, 0.010, -Math.PI / 2, 0, 5)
    .to(0.462, 0.194)
    .arc(0.486, 0.194, 0.024, Math.PI, Math.PI * 0.34, 8)
    .to(CUP_R, 0.186)
    .to(CUP_R, 0.170)
    .to(0.452, 0.166), 84);

  // outer shell: dome with an aperture at the apex
  G.shell = lathe(prof()
    .to(0.128, 0.298)
    .arc(0.128, 0.286, 0.012, Math.PI / 2, 0, 4)
    .to(0.140, 0.286)
    .arc(0.0, 0.055, 0.288, 57 * DEG, 6 * DEG, 22)
    .to(CUP_R, 0.176)
    .to(CUP_R - 0.014, 0.172)
    .arc(0.0, 0.062, 0.272, 6 * DEG, 57 * DEG, 22)
    .to(0.132, 0.284), 84);

  // smoked window: shallow dome
  G.glass = lathe(prof()
    .to(0.0001, 0.336)
    .arc(0.0, 0.086, 0.250, 90 * DEG, 26 * DEG, 16)
    .to(0.136, 0.288)
    .to(0.130, 0.282)
    .arc(0.0, 0.094, 0.238, 26 * DEG, 90 * DEG, 16), 72);

  G.padRing = lathe(prof()
    .to(0.292, -0.046).to(0.292, -0.058)
    .arc(0.304, -0.058, 0.012, Math.PI, Math.PI * 1.5, 4)
    .to(0.436, -0.070)
    .arc(0.436, -0.058, 0.012, -Math.PI / 2, 0, 4)
    .to(0.448, -0.046), 64);

  // technical-knit cushion over memory foam — pillow section
  G.cushion = lathe(prof()
    .to(0.176, -0.064)
    .arc(0.196, -0.064, 0.020, Math.PI, Math.PI * 1.42, 5)
    .arc(0.300, -0.182, 0.092, Math.PI * 1.42, Math.PI * 1.88, 10)
    .arc(0.408, -0.090, 0.078, Math.PI * 1.88, Math.PI * 2.36, 10)
    .to(0.436, -0.056)
    .arc(0.424, -0.056, 0.012, 0, Math.PI / 2, 4)
    .to(0.318, -0.044)
    .arc(0.318, -0.060, 0.016, Math.PI / 2, Math.PI, 5)
    .to(0.302, -0.060).to(0.176, -0.056), 72);

  G.meshDisc = lathe(prof().to(0.0001, -0.026).to(0.206, -0.026).to(0.206, -0.020).to(0.0001, -0.020), 56);
  G.damper = lathe(prof().to(0.150, -0.014).to(0.212, -0.014).to(0.212, -0.008).to(0.150, -0.008), 48);
  G.gasket = lathe(prof()
    .arc(0.209, -0.034, 0.007, -Math.PI / 2, Math.PI * 1.5, 10), 48);

  // ── driver ──────────────────────────────────────────────────
  G.diaphragm = lathe(prof()
    .to(0.0001, 0.026)
    .arc(0.0, -0.086, 0.114, 90 * DEG, 34 * DEG, 12)
    .to(0.104, -0.018)
    .arc(0.132, -0.018, 0.028, Math.PI, Math.PI * 1.62, 8)
    .to(0.190, -0.034).to(0.200, -0.034).to(0.200, -0.030)
    .to(0.190, -0.030)
    .arc(0.132, -0.014, 0.028, Math.PI * 1.62, Math.PI, 8)
    .to(0.104, -0.014)
    .arc(0.0, -0.082, 0.110, 34 * DEG, 90 * DEG, 12), 72);

  {
    const ps = [];
    const hub = new THREE.CylinderGeometry(0.052, 0.052, 0.026, 20, 1); ps.push(hub);
    const ring = lathe(prof()
      .to(0.176, -0.013).to(0.202, -0.013).to(0.202, 0.013).to(0.176, 0.013).to(0.176, -0.013), 44);
    ps.push(ring);
    for (let i = 0; i < 6; i++) {
      const s = new RoundedBoxGeometry(0.150, 0.014, 0.026, 2, 0.005);
      s.translate(0.126, 0, 0);
      s.rotateY(i * Math.PI / 3);
      ps.push(s);
    }
    G.basket = mergeAll(ps);
  }

  G.coilFormer = new THREE.CylinderGeometry(0.062, 0.062, 0.030, 26, 1, true);
  G.voiceCoil = lathe(prof()
    .to(0.064, -0.013).to(0.078, -0.013)
    .arc(0.078, 0.0, 0.013, -Math.PI / 2, Math.PI / 2, 8)
    .to(0.064, 0.013).to(0.064, -0.013), 34);
  G.polePiece = lathe(prof()
    .to(0.0001, 0.022).to(0.046, 0.022)
    .arc(0.046, 0.016, 0.006, Math.PI / 2, 0, 4)
    .to(0.052, -0.020).to(0.0001, -0.020), 30);
  G.driverMagnet = lathe(prof()
    .to(0.056, 0.020).to(0.126, 0.020)
    .arc(0.126, 0.011, 0.009, Math.PI / 2, 0, 4)
    .to(0.135, -0.018).to(0.056, -0.018), 40);
  G.backPlate = lathe(prof()
    .to(0.0001, 0.014).to(0.146, 0.014)
    .arc(0.146, 0.008, 0.006, Math.PI / 2, 0, 4)
    .to(0.152, -0.010).to(0.0001, -0.010), 40);
  G.driverGasket = lathe(prof().arc(0.196, 0, 0.006, -Math.PI / 2, Math.PI * 1.5, 10), 44);

  // ── electronics ─────────────────────────────────────────────
  G.pcb = new RoundedBoxGeometry(0.260, 0.012, 0.160, 2, 0.004);
  G.chip = new RoundedBoxGeometry(0.038, 0.009, 0.038, 2, 0.002);
  G.chipBig = new RoundedBoxGeometry(0.056, 0.010, 0.048, 2, 0.002);
  G.led = new RoundedBoxGeometry(0.012, 0.006, 0.010, 1, 0.002);
  G.shield = new RoundedBoxGeometry(0.104, 0.014, 0.078, 2, 0.004);
  G.connector = new RoundedBoxGeometry(0.030, 0.008, 0.014, 1, 0.002);
  G.battery = new RoundedBoxGeometry(0.220, 0.032, 0.130, 3, 0.008);
  G.mic = lathe(prof()
    .to(0.0001, 0.008).to(0.016, 0.008)
    .arc(0.016, 0.003, 0.005, Math.PI / 2, 0, 3)
    .to(0.021, -0.008).to(0.0001, -0.008), 20);
  G.vent = lathe(prof().to(0.0001, 0.004).to(0.014, 0.004).to(0.014, -0.006).to(0.0001, -0.006), 16);
  G.padClip = new RoundedBoxGeometry(0.030, 0.010, 0.016, 1, 0.003);
  G.screw = screwGeo(0.011, 0.046, 0.019, 0.010);
  G.screwSm = screwGeo(0.007, 0.028, 0.013, 0.007);
  G.magnetPill = lathe(prof()
    .to(0.0001, 0.007).to(0.019, 0.007)
    .arc(0.019, 0.003, 0.004, Math.PI / 2, 0, 3)
    .to(0.023, -0.007).to(0.0001, -0.007), 18);

  {   // amber flex ribbon, curved
    const pathPts = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      pathPts.push(new THREE.Vector3(
        THREE.MathUtils.lerp(0.030, 0.128, t) + Math.sin(t * Math.PI) * 0.036,
        THREE.MathUtils.lerp(0.040, 0.150, t) - Math.sin(t * Math.PI) * 0.026,
        THREE.MathUtils.lerp(0.086, 0.010, t) + Math.sin(t * Math.PI) * 0.030,
      ));
    }
    G.flex = sweep(rrSection(0.052, 0.0035, 0.0015, 2), pathPts, new THREE.Vector3(0, 1, 0));
  }
  {   // coil lead wire
    const pathPts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      pathPts.push(new THREE.Vector3(
        THREE.MathUtils.lerp(0.070, 0.150, t),
        THREE.MathUtils.lerp(0.052, 0.116, t) + Math.sin(t * Math.PI) * 0.020,
        THREE.MathUtils.lerp(0.020, 0.062, t),
      ));
    }
    G.lead = sweep(rrSection(0.005, 0.005, 0.0024, 3), pathPts, new THREE.Vector3(0, 1, 0));
  }

  // ── right-side controls ─────────────────────────────────────
  {
    const ps = [];
    const body = lathe(prof()
      .to(0.0001, 0.030).to(0.052, 0.030)
      .arc(0.052, 0.024, 0.006, Math.PI / 2, 0, 4)
      .to(0.058, -0.024)
      .arc(0.052, -0.024, 0.006, 0, -Math.PI / 2, 4)
      .to(0.0001, -0.030), 44);
    ps.push(body);
    for (let i = 0; i < 44; i++) {
      const t = new THREE.BoxGeometry(0.010, 0.046, 0.007);
      t.translate(0.058, 0, 0);
      t.rotateY(i * Math.PI * 2 / 44);
      ps.push(t);
    }
    G.crown = mergeAll(ps);
  }
  G.crownCap = lathe(prof()
    .to(0.0001, 0.012).arc(0.0, -0.030, 0.044, 90 * DEG, 12 * DEG, 10)
    .to(0.044, -0.020).to(0.040, -0.020)
    .arc(0.0, -0.026, 0.040, 12 * DEG, 90 * DEG, 10), 40);
  G.pill = new RoundedBoxGeometry(0.030, 0.014, 0.086, 3, 0.007);
  {
    const ps = [];
    const shellU = new RoundedBoxGeometry(0.104, 0.036, 0.052, 3, 0.016);
    ps.push(shellU);
    const cav = new RoundedBoxGeometry(0.078, 0.020, 0.026, 2, 0.009);
    cav.translate(0, 0.010, 0);
    ps.push(cav);
    G.usb = mergeAll(ps);
  }

  // ── headband ────────────────────────────────────────────────
  const arcPath = bandPath(BAND_R, BAND_CY, A0, A1, 148);
  G.bandArc = sweep(rrSection(0.200, 0.045, 0.012, 4), arcPath, new THREE.Vector3(0, 0, 1));
  G.bandCover = sweep(rrSection(0.216, 0.014, 0.005, 3),
    bandPath(BAND_R + 0.0295, BAND_CY, 31 * DEG, 149 * DEG, 120), new THREE.Vector3(0, 0, 1));
  {   // variable-thickness inner knit cushion
    const p = bandPath(BAND_R - 0.030, BAND_CY, 56 * DEG, 124 * DEG, 84);
    const secs = [];
    for (let i = 0; i <= 84; i++) {
      const t = i / 84;
      const th = 0.020 + Math.sin(Math.PI * t) * 0.030;
      secs.push(th);
    }
    // build by hand so thickness can vary
    const S = rrSection(0.168, 1, 0.02, 4);
    const posArr = [], norArr = [], uvArr = [], idxArr = [];
    const up = new THREE.Vector3(0, 0, 1), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
    for (let j = 0; j < p.length; j++) {
      const a = p[Math.max(0, j - 1)], b = p[Math.min(p.length - 1, j + 1)];
      T.subVectors(b, a).normalize();
      N.crossVectors(up, T).normalize();
      B.crossVectors(T, N).normalize();
      const th = secs[j];
      for (let i = 0; i < S.length; i++) {
        const sx = S[i][0], sy = S[i][1] * th - th * 0.5 - 0.006;
        posArr.push(p[j].x + B.x * sx + N.x * sy, p[j].y + B.y * sx + N.y * sy, p[j].z + B.z * sx + N.z * sy);
        uvArr.push((i / (S.length - 1)) * 0.22, (j / (p.length - 1)) * 2.6);
        norArr.push(0, 0, 1);
      }
    }
    for (let j = 0; j < p.length - 1; j++)
      for (let i = 0; i < S.length - 1; i++) {
        const a = j * S.length + i, c = (j + 1) * S.length + i;
        idxArr.push(a, c, a + 1, a + 1, c, c + 1);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    gg.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    gg.setIndex(idxArr);
    gg.computeVertexNormals();
    G.bandCushion = gg;
  }

  G.pocket = new RoundedBoxGeometry(0.082, 0.170, 0.218, 4, 0.022);
  G.slider = new RoundedBoxGeometry(0.034, 0.360, 0.120, 4, 0.014);
  G.sliderStop = new RoundedBoxGeometry(0.014, 0.020, 0.108, 2, 0.005);
  G.sliderDecal = new THREE.PlaneGeometry(0.028, 0.300);
  G.engravePlane = new THREE.PlaneGeometry(0.132, 0.033);

  G.hingeBlock = new RoundedBoxGeometry(0.086, 0.086, 0.120, 4, 0.020);
  G.hingeProng = new RoundedBoxGeometry(0.030, 0.104, 0.062, 3, 0.013);
  G.hingePin = new THREE.CylinderGeometry(0.011, 0.011, 0.148, 18, 1);
  G.pinHead = lathe(prof()
    .to(0.0001, 0.009).to(0.014, 0.009)
    .arc(0.014, 0.005, 0.004, Math.PI / 2, 0, 3)
    .to(0.018, -0.006).to(0.0001, -0.006), 18);
  {
    const ps = [];
    const yoke = new RoundedBoxGeometry(0.038, 0.150, 0.106, 4, 0.016);
    ps.push(yoke);
    const foot = new RoundedBoxGeometry(0.130, 0.030, 0.130, 3, 0.012);
    foot.translate(0, -0.082, 0);
    ps.push(foot);
    G.yoke = mergeAll(ps);
  }

  /* ═════════════════════ registration ═══════════════════════════ */

  const CUPS = [['cupR', 1], ['cupL', -1]];

  for (const [frame, side] of CUPS) {
    const R = frame === 'cupR';

    add({ name: `housing_${side}`, geo: G.housing, role: 'housing', frame, axis: 0.12, dE: 0.58, dS: 0.06, shadow: true });
    add({ name: `gasket_${side}`, geo: G.gasket, kind: 'rubber', frame, axis: 0.26, dE: 0.56, dS: 0.10 });
    add({ name: `bezel_${side}`, geo: G.bezel, role: 'bezel', frame, axis: 0.36, dE: 0.15, dS: 0.46 });
    add({ name: `shell_${side}`, geo: G.shell, role: 'shell', frame, axis: 0.62, dE: 0.15, dS: 0.50, tilt: [0, 0, side * 8 * DEG], shadow: true });
    add({ name: `glass_${side}`, geo: G.glass, role: 'glass', frame, axis: 0.94, dE: 0.15, dS: 0.56 });

    if (R) {
      const e = add({
        name: 'engrave', geo: G.engravePlane, kind: 'engrave', frame,
        pos: [0, 0.3372, 0], rot: [-Math.PI / 2, 0, 0], axis: 1.05, dE: 0.16, dS: 0.60,
      });
      e.noParticles = true;
    }

    add({ name: `padRing_${side}`, geo: G.padRing, role: 'ring', frame, axis: -0.52, dE: 0.08, dS: 0.54 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      add({
        name: `padMagnet_${side}_${i}`, geo: G.magnetPill, kind: 'magnet', frame,
        pos: [Math.cos(a) * 0.366, -0.054, Math.sin(a) * 0.366],
        axis: -0.58, radial: 0.10, dE: 0.66, dS: 0.02,
      });
    }
    add({ name: `cushion_${side}`, geo: G.cushion, role: 'cushion', frame, axis: -0.70, dE: 0.0, dS: 0.66 });
    add({ name: `meshDisc_${side}`, geo: G.meshDisc, kind: 'fabricMesh', frame, axis: -0.44, dE: 0.08, dS: 0.52 });
    add({ name: `damper_${side}`, geo: G.damper, kind: 'fabric', frame, axis: -0.40, dE: 0.10, dS: 0.50 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      add({
        name: `vent_${side}_${i}`, geo: G.vent, kind: 'plastic', frame,
        pos: [Math.cos(a) * 0.330, 0.152, Math.sin(a) * 0.330],
        axis: 0.20, radial: 0.08, dE: 0.60, dS: 0.08,
      });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 1.9;
      add({
        name: `padClip_${side}_${i}`, geo: G.padClip, kind: 'plastic', frame,
        pos: [Math.cos(a) * 0.330, -0.050, Math.sin(a) * 0.330], rot: [0, -a, 0],
        axis: -0.48, radial: 0.12, dE: 0.64, dS: 0.04,
      });
    }

    // driver ── the core
    const drv = (o) => add({ ...o, core: R, frame });
    drv({ name: `diaphragm_${side}`, geo: G.diaphragm, kind: 'diaphragm', pos: [0, 0.006, 0], axis: -0.34, dE: 0.30, dS: 0.36 });
    drv({ name: `basket_${side}`, geo: G.basket, kind: 'alu', pos: [0, 0.038, 0], axis: -0.27, dE: 0.32, dS: 0.34 });
    drv({ name: `driverGasket_${side}`, geo: G.driverGasket, kind: 'rubber', pos: [0, 0.024, 0], axis: -0.31, dE: 0.31, dS: 0.35 });
    drv({ name: `coilFormer_${side}`, geo: G.coilFormer, kind: 'plastic', pos: [0, 0.058, 0], axis: -0.22, dE: 0.34, dS: 0.32 });
    drv({ name: `voiceCoil_${side}`, geo: G.voiceCoil, kind: 'copper', pos: [0, 0.062, 0], axis: -0.20, dE: 0.35, dS: 0.30 });
    drv({ name: `polePiece_${side}`, geo: G.polePiece, kind: 'steel', pos: [0, 0.076, 0], axis: -0.145, dE: 0.36, dS: 0.28 });
    drv({ name: `driverMagnet_${side}`, geo: G.driverMagnet, kind: 'magnet', pos: [0, 0.096, 0], axis: -0.09, dE: 0.38, dS: 0.26 });
    drv({ name: `backPlate_${side}`, geo: G.backPlate, kind: 'steel', pos: [0, 0.118, 0], axis: -0.03, dE: 0.40, dS: 0.24 });
    drv({ name: `lead_${side}`, geo: G.lead, kind: 'copper', pos: [0, 0, 0], axis: -0.25, dE: 0.37, dS: 0.27 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.9;
      drv({
        name: `driverScrew_${side}_${i}`, geo: G.screwSm, kind: 'steel',
        pos: [Math.cos(a) * 0.172, 0.140, Math.sin(a) * 0.172],
        axis: 0.80, radial: 0.14, spin: 3, dE: 0.68, dS: 0.02,
      });
    }

    // electronics
    add({ name: `pcb_${side}`, geo: G.pcb, kind: 'pcb', frame, pos: [-0.020, 0.162, 0.010], rot: [0, 0.26, 0], axis: 0.42, radial: 0.16, dE: 0.44, dS: 0.20 });
    const chipPos = [[-0.086, 0.038], [-0.010, 0.030], [0.062, -0.028], [0.098, 0.036]];
    for (let i = 0; i < 4; i++) {
      add({
        name: `chip_${side}_${i}`, geo: i === 0 ? G.chipBig : G.chip, kind: 'plastic', frame,
        pos: [-0.020 + chipPos[i][0], 0.174, 0.010 + chipPos[i][1]], rot: [0, 0.26, 0],
        axis: 0.52, radial: 0.20, dE: 0.46, dS: 0.18,
      });
    }
    add({ name: `led_${side}`, geo: G.led, kind: 'led', frame, pos: [0.062, 0.174, 0.072], axis: 0.50, radial: 0.20, dE: 0.47, dS: 0.17 });
    add({ name: `shield_${side}`, geo: G.shield, kind: 'alu', frame, pos: [-0.096, 0.176, 0.026], rot: [0, 0.26, 0], axis: 0.46, radial: 0.18, dE: 0.45, dS: 0.19 });
    add({ name: `connector_${side}`, geo: G.connector, kind: 'gold', frame, pos: [0.104, 0.172, -0.038], rot: [0, 0.26, 0], axis: 0.48, radial: 0.19, dE: 0.47, dS: 0.17 });
    add({ name: `battery_${side}`, geo: G.battery, kind: 'battery', frame, pos: [0.030, 0.196, -0.086], rot: [0, -0.18, 0], axis: 0.44, radial: 0.14, dE: 0.48, dS: 0.16 });
    add({ name: `flex_${side}`, geo: G.flex, kind: 'flex', frame, axis: 0.30, dE: 0.42, dS: 0.22 });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      add({
        name: `screw_${side}_${i}`, geo: G.screw, kind: 'steel', frame,
        pos: [Math.cos(a) * 0.436, 0.166, Math.sin(a) * 0.436],
        axis: 0.80, radial: 0.22, spin: 3.5, dE: 0.70, dS: 0.0,
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + 0.1;
      add({
        name: `bezelScrew_${side}_${i}`, geo: G.screwSm, kind: 'steel', frame,
        pos: [Math.cos(a) * 0.470, 0.150, Math.sin(a) * 0.470],
        axis: 0.80, radial: 0.24, spin: 4, dE: 0.69, dS: 0.01,
      });
    }
    for (let i = 0; i < 2; i++) {
      const a = 0.85 + i * 1.2;
      add({
        name: `mic_${side}_${i}`, geo: G.mic, kind: 'steel', frame,
        pos: [Math.cos(a) * 0.484, 0.116, Math.sin(a) * 0.484], rot: [Math.PI / 2, 0, -a],
        axis: 0.64, radial: 0.26, dE: 0.62, dS: 0.06,
      });
    }

    if (R) {
      add({ name: 'crown', geo: G.crown, role: 'frame', frame, pos: [-0.318, 0.086, 0.104], rot: [0, 0, Math.PI / 2], axis: 0.66, radial: 0.30, spin: 2, dE: 0.66, dS: 0.03 });
      add({ name: 'crownCap', geo: G.crownCap, role: 'hinge', frame, pos: [-0.348, 0.086, 0.104], rot: [0, 0, Math.PI / 2], axis: 0.68, radial: 0.32, dE: 0.67, dS: 0.02 });
      add({ name: 'pill', geo: G.pill, role: 'frame', frame, pos: [-0.336, 0.086, -0.096], axis: 0.66, radial: 0.30, dE: 0.66, dS: 0.03 });
      add({ name: 'usb', geo: G.usb, role: 'frame', frame, pos: [0.352, 0.062, 0], rot: [0, 0, -Math.PI / 2], axis: 0.60, radial: 0.28, dE: 0.64, dS: 0.05 });
    }
  }

  /* ── headband ────────────────────────────────────────────────── */
  add({ name: 'bandArc', geo: G.bandArc, role: 'band', frame: 'band', off: [0, 0.28, 0], dE: 0.55, dS: 0.02, shadow: true });
  add({ name: 'bandCover', geo: G.bandCover, role: 'cover', frame: 'band', off: [0, 0.62, 0], dE: 0.20, dS: 0.42 });
  add({ name: 'bandCushion', geo: G.bandCushion, role: 'cushion', frame: 'band', off: [0, -0.22, 0], dE: 0.20, dS: 0.44 });

  for (const s of [1, -1]) {
    const a = s > 0 ? DIM.A0 : DIM.A1;
    const ex = Math.cos(a) * BAND_R, ey = BAND_CY + Math.sin(a) * BAND_R;
    const tan = -s * (90 * DEG - Math.abs(a - (s > 0 ? 0 : Math.PI)));

    add({
      name: `pocket_${s}`, geo: G.pocket, role: 'frame', frame: 'band',
      pos: [ex + s * 0.006, ey - 0.052, 0], rot: [0, 0, tan * 0.22],
      off: [s * 0.10, 0.28, 0], dE: 0.57, dS: 0.03,
    });
    for (let i = 0; i < 2; i++) {
      add({
        name: `pocketScrew_${s}_${i}`, geo: G.screwSm, kind: 'steel', frame: 'band',
        pos: [ex + s * 0.044, ey - 0.020 - i * 0.060, 0.062], rot: [0, 0, -s * Math.PI / 2],
        off: [s * 0.34, 0.34, 0.14], spin: 3.5, dE: 0.70, dS: 0.0,
      });
    }

    add({
      name: `slider_${s}`, geo: G.slider, role: 'frame', frame: 'band',
      pos: [ex + s * 0.020, ey - 0.176, 0],
      off: [s * 0.30, 0.10, 0], dE: 0.53, dS: 0.06,
    });
    const dec = add({
      name: `sliderIndex_${s}`, geo: G.sliderDecal, kind: 'etch', frame: 'band',
      pos: [ex + s * 0.0375, ey - 0.176, 0], rot: [0, s * Math.PI / 2, 0],
      off: [s * 0.32, 0.10, 0], dE: 0.53, dS: 0.06,
    });
    dec.noParticles = true;
    for (let i = 0; i < 2; i++) {
      add({
        name: `sliderStop_${s}_${i}`, geo: G.sliderStop, kind: 'steel', frame: 'band',
        pos: [ex + s * 0.006, ey - 0.030 - i * 0.290, 0],
        off: [s * 0.36, 0.16, 0], dE: 0.63, dS: 0.05,
      });
    }

    // ceramic fork hinge at the bottom of the slider
    const hx = ex + s * 0.020, hy = ey - 0.352;
    add({
      name: `hingeBlock_${s}`, geo: G.hingeBlock, role: 'hinge', frame: 'band',
      pos: [hx, hy, 0], off: [s * 0.32, 0.02, 0], dE: 0.59, dS: 0.02,
    });
    for (let i = 0; i < 2; i++) {
      add({
        name: `hingeProng_${s}_${i}`, geo: G.hingeProng, role: 'hinge', frame: 'band',
        pos: [hx, hy - 0.052, (i ? 1 : -1) * 0.056],
        off: [s * 0.32, -0.06, (i ? 1 : -1) * 0.10], dE: 0.60, dS: 0.02,
      });
    }
    add({
      name: `hingePin_${s}`, geo: G.hingePin, kind: 'steel', frame: 'band',
      pos: [hx, hy - 0.074, 0], rot: [Math.PI / 2, 0, 0],
      off: [s * 0.32, 0.62, 0], spin: 3, dE: 0.66, dS: 0.01,
    });
    for (let i = 0; i < 2; i++) {
      add({
        name: `pinHead_${s}_${i}`, geo: G.pinHead, kind: 'steel', frame: 'band',
        pos: [hx, hy - 0.074, (i ? 1 : -1) * 0.076], rot: [(i ? 1 : -1) * Math.PI / 2, 0, 0],
        off: [s * 0.32, 0.62, (i ? 1 : -1) * 0.16], spin: 3, dE: 0.67, dS: 0.0,
      });
    }
    add({
      name: `yoke_${s}`, geo: G.yoke, role: 'frame', frame: 'band',
      pos: [hx, hy - 0.128, 0], off: [s * 0.30, -0.16, 0], dE: 0.56, dS: 0.04,
    });
    for (let i = 0; i < 2; i++) {
      add({
        name: `hingeScrew_${s}_${i}`, geo: G.screwSm, kind: 'steel', frame: 'band',
        pos: [hx, hy - 0.038, (i ? 1 : -1) * 0.090], rot: [(i ? 1 : -1) * Math.PI / 2, 0, 0],
        off: [s * 0.34, 0.34, (i ? 1 : -1) * 0.22], spin: 4, dE: 0.70, dS: 0.0,
      });
    }
  }

  /* ── core pose: the right driver, alone at the origin ───────── */
  {
    const coreQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const centre = new THREE.Vector3();
    const coreParts = parts.filter(p => p.core);
    for (const p of coreParts) centre.add(p.restPos);
    centre.divideScalar(coreParts.length || 1);
    for (const p of coreParts) {
      // diaphragm must face +X, where the camera lives
      const rel = p.restPos.clone().sub(centre);
      p.corePos = rel.applyQuaternion(coreQ).multiplyScalar(1.0);
      p.coreQuat = coreQ.clone().multiply(p.restQuat);
    }
  }

  return { parts, G, FRAMES };
}
