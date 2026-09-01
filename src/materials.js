// ── AURA ONE · materials, procedural textures, shader injection, studios ──
import * as THREE from 'three';
import { mulberry32, sat } from './utils.js';

/* ═══════════════════════════════════════════════════════════════
   canvas helpers
   ═══════════════════════════════════════════════════════════════ */

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h || w;
  return c;
}

function tex(canvas, { repeat = 1, srgb = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (Array.isArray(repeat)) t.repeat.set(repeat[0], repeat[1]);
  else t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** height field (Float32Array, size²) → tangent-space normal map texture */
function heightToNormal(h, size, strength) {
  const c = cv(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * size + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** grayscale height field → 8-bit grayscale texture (roughness / mask use) */
function heightToGray(h, size, lo = 0, hi = 1) {
  const c = cv(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(sat(lo + (hi - lo) * h[i]) * 255);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** tiling value noise, fbm */
function valueNoiseField(size, freq, octaves, seed) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = Math.max(2, Math.round(freq * Math.pow(2, o)));
    const grid = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) grid[i] = rnd();
    const sm = t => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n, y0 = Math.floor(fy) % n, y1 = (y0 + 1) % n, ty = sm(fy - Math.floor(fy));
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, x0 = Math.floor(fx) % n, x1 = (x0 + 1) % n, tx = sm(fx - Math.floor(fx));
        const a = grid[y0 * n + x0], b = grid[y0 * n + x1], c2 = grid[y1 * n + x0], d2 = grid[y1 * n + x1];
        out[y * size + x] += amp * ((a + (b - a) * tx) + ((c2 + (d2 - c2) * tx) - (a + (b - a) * tx)) * ty);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   procedural surface textures
   ═══════════════════════════════════════════════════════════════ */

/** brushed metal: fine directional striations */
function brushedField(size, seed) {
  const rnd = mulberry32(seed);
  const rows = new Float32Array(size);
  for (let i = 0; i < size; i++) rows[i] = rnd();
  const out = new Float32Array(size * size);
  const grain = valueNoiseField(size, 24, 3, seed + 7);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // long streaks along X, jittered so they break up
      let v = 0, amp = 1, tot = 0;
      for (let o = 0; o < 4; o++) {
        const s = Math.pow(2, o);
        const yy = Math.floor((y * s) % size);
        const jitter = Math.sin((x / size) * Math.PI * 2 * (1 + o * 3) + rows[yy] * 40) * 0.5 + 0.5;
        v += amp * (rows[(yy + Math.floor(jitter * 3)) % size] * 0.65 + jitter * 0.35);
        tot += amp; amp *= 0.55;
      }
      v /= tot;
      out[y * size + x] = v * 0.82 + grain[y * size + x] * 0.18;
    }
  }
  return out;
}

/** bead blasted: isotropic micro-crater noise */
function blastedField(size, seed) {
  const a = valueNoiseField(size, 96, 2, seed);
  const b = valueNoiseField(size, 220, 1, seed + 3);
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = a[i] * 0.55 + b[i] * 0.45;
  return out;
}

/** orange peel: soft rolling clearcoat undulation */
function peelField(size, seed) {
  const a = valueNoiseField(size, 14, 3, seed);
  const b = valueNoiseField(size, 40, 2, seed + 11);
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = a[i] * 0.7 + b[i] * 0.3;
  return out;
}

/** coil winding: tight sinusoidal ridges */
function windingField(size) {
  const out = new Float32Array(size * size);
  const n = 46;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2 * n;
      out[y * size + x] = Math.sin(u) * 0.5 + 0.5;
    }
  }
  return out;
}

/** technical knit: interlocking loop relief */
function knitField(size) {
  const out = new Float32Array(size * size);
  const n = 54;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2 * n;
      const v = (y / size) * Math.PI * 2 * n;
      const loop = Math.abs(Math.sin(u) * Math.cos(v * 0.5)) * 0.6 +
        Math.abs(Math.cos(u * 0.5 + v)) * 0.4;
      out[y * size + x] = loop;
    }
  }
  const grain = valueNoiseField(size, 160, 2, 91);
  for (let i = 0; i < out.length; i++) out[i] = out[i] * 0.82 + grain[i] * 0.18;
  return out;
}

/** six-layer pcb: gold traces, pads, silkscreen on a dark solder mask */
function pcbCanvas(size) {
  const c = cv(size), g = c.getContext('2d');
  g.fillStyle = '#0a0c0b'; g.fillRect(0, 0, size, size);
  const rnd = mulberry32(4412);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 190; i++) {
    const gold = rnd() > 0.25;
    g.strokeStyle = gold ? `rgba(198,160,86,${0.5 + rnd() * 0.5})` : 'rgba(120,128,132,0.35)';
    g.lineWidth = gold ? 1 + rnd() * 2.2 : 1;
    let x = Math.floor(rnd() * size), y = Math.floor(rnd() * size);
    g.beginPath(); g.moveTo(x, y);
    const steps = 2 + Math.floor(rnd() * 5);
    for (let s = 0; s < steps; s++) {
      const horiz = rnd() > 0.5;
      const len = (10 + rnd() * 70) * (rnd() > 0.5 ? 1 : -1);
      if (horiz) x += len; else y += len;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 120; i++) {
    const x = rnd() * size, y = rnd() * size, r = 1.6 + rnd() * 3.4;
    g.fillStyle = 'rgba(212,176,102,0.92)';
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    g.fillStyle = '#08090a';
    g.beginPath(); g.arc(x, y, r * 0.42, 0, 6.2832); g.fill();
  }
  g.fillStyle = 'rgba(228,232,235,0.5)';
  g.font = `${Math.round(size / 42)}px "SF Mono", Menlo, monospace`;
  for (let i = 0; i < 16; i++) {
    g.fillText(['AURA-A1', 'R14', 'U2', 'C08', 'REV.C', 'DSP', 'L1', 'TP3'][i % 8],
      rnd() * size * 0.9, rnd() * size * 0.9);
  }
  return c;
}

function pcbHeight(size) {
  const src = pcbCanvas(size);
  const d = src.getContext('2d').getImageData(0, 0, size, size).data;
  const out = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    out[i] = (d[i * 4] * 0.4 + d[i * 4 + 1] * 0.4 + d[i * 4 + 2] * 0.2) / 255;
  }
  return out;
}

/** li-ion cell wrap */
function batteryCanvas(w = 512, h = 256) {
  const c = cv(w, h), g = c.getContext('2d');
  g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(190,196,200,0.30)'; g.lineWidth = 2;
  g.strokeRect(12, 12, w - 24, h - 24);
  g.fillStyle = 'rgba(226,230,233,0.86)';
  g.font = `600 ${Math.round(h * 0.17)}px "SF Mono", Menlo, monospace`;
  g.fillText('AURA', 34, h * 0.36);
  g.font = `400 ${Math.round(h * 0.105)}px "SF Mono", Menlo, monospace`;
  g.fillStyle = 'rgba(206,212,216,0.62)';
  g.fillText('LI-ION  3.85 V  780 mAh', 34, h * 0.56);
  g.fillText('CELL 02 / 02   MADE IN EU', 34, h * 0.72);
  g.fillStyle = 'rgba(200,206,210,0.20)';
  for (let i = 0; i < 26; i++) g.fillRect(w - 130 + i * 4, h * 0.28, i % 3 ? 1.5 : 2.5, h * 0.44);
  return c;
}

/** laser index scale on the telescopic slider — alpha decal */
function sliderIndexCanvas(w = 256, h = 1024) {
  const c = cv(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const y = h * 0.085 + (h * 0.83) * (i / n);
    const major = i % 3 === 0;
    g.globalAlpha = major ? 0.95 : 0.55;
    g.fillRect(w * 0.30, y, major ? w * 0.30 : w * 0.18, 4);
    if (major) {
      g.font = `500 ${Math.round(w * 0.15)}px "SF Mono", Menlo, monospace`;
      g.globalAlpha = 0.9;
      g.fillText(String(i).padStart(2, '0'), w * 0.66, y + w * 0.055);
    }
  }
  return c;
}

/** AURA wordmark — alpha decal for the etched glass */
function markCanvas(w = 1024, h = 256, txt = 'AURA') {
  const c = cv(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `200 ${Math.round(h * 0.44)}px Unbounded, Inter, sans-serif`;
  if (g.letterSpacing !== undefined) g.letterSpacing = `${Math.round(h * 0.10)}px`;
  g.fillText(txt, w / 2, h / 2 + h * 0.02);
  return c;
}

/* ═══════════════════════════════════════════════════════════════
   shared shader: dissolution field + ghost glass
   ═══════════════════════════════════════════════════════════════ */

export const FIELD_GLSL = /* glsl */`
vec3 aura_mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec4 aura_mod289(vec4 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec4 aura_permute(vec4 x){ return aura_mod289(((x*34.0)+1.0)*x); }
vec4 aura_tisqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314*r; }
float aura_snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = aura_mod289(i);
  vec4 p = aura_permute(aura_permute(aura_permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = aura_tisqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float auraField(vec3 p){
  vec3 q = p * uDissFreq + uDissSeed;
  float n = aura_snoise(q) * 0.5 + aura_snoise(q * 2.17 + 13.7) * 0.25;
  float g = dot(p - uDissOrigin, uDissDir) * uDissGrad;
  return 0.5 + n * 0.40 + g;
}
`;

export const FIELD_UNIFORMS_GLSL = /* glsl */`
uniform vec3  uDissDir;
uniform vec3  uDissOrigin;
uniform float uDissGrad;
uniform float uDissFreq;
uniform float uDissSeed;
`;

/* ═══════════════════════════════════════════════════════════════
   Materials
   ═══════════════════════════════════════════════════════════════ */

export class Materials {
  constructor(renderer) {
    this.renderer = renderer;
    this.cache = new Map();
    this.all = [];

    // globals — one uniform object shared by every injected program
    this.G = {
      uDissDir: { value: new THREE.Vector3(-1, 0, 0) },
      uDissOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uDissGrad: { value: 0.24 },
      uDissFreq: { value: 1.55 },
      uDissSeed: { value: 0.0 },
    };
    // per-group dissolve
    this.groups = {
      body: { uDissolve: { value: 0 }, uDissolveGlow: { value: 0 } },
      core: { uDissolve: { value: 0 }, uDissolveGlow: { value: 0 } },
    };
  }

  /* ── textures ─────────────────────────────────────────────── */
  buildTextures() {
    const T = this.T = {};
    const S = 1024, M = 512;

    const brushH = brushedField(S, 12);
    T.brushRough = tex(heightToGray(brushH, S, 0.24, 0.72), { repeat: 1 });
    T.brushNormal = tex(heightToNormal(brushH, S, 2.2));

    // bead blast is a fine tooth, not a hammered finish — keep it small and shallow
    const blastH = blastedField(M, 33);
    T.blastRough = tex(heightToGray(blastH, M, 0.46, 0.60), { repeat: 10, aniso: 16 });
    T.blastNormal = tex(heightToNormal(blastH, M, 1.0), { repeat: 10, aniso: 16 });

    const peelH = peelField(M, 71);
    T.peelNormal = tex(heightToNormal(peelH, M, 1.5));

    T.windNormal = tex(heightToNormal(windingField(M), M, 3.2));

    // the knit runs around the cup, so the tile is stretched to square the loops
    const knitH = knitField(M);
    T.knitNormal = tex(heightToNormal(knitH, M, 2.4), { repeat: [4.4, 1.2] });
    T.knitRough = tex(heightToGray(knitH, M, 0.78, 0.99), { repeat: [4.4, 1.2] });

    T.pcbMap = tex(pcbCanvas(M), { srgb: true });
    T.pcbNormal = tex(heightToNormal(pcbHeight(M), M, 1.4));

    T.batteryMap = tex(batteryCanvas(), { srgb: true });
    T.batteryMap.wrapS = T.batteryMap.wrapT = THREE.ClampToEdgeWrapping;

    T.sliderIndex = tex(sliderIndexCanvas());
    T.sliderIndex.wrapS = T.sliderIndex.wrapT = THREE.ClampToEdgeWrapping;

    T.mark = tex(markCanvas());
    T.mark.wrapS = T.mark.wrapT = THREE.ClampToEdgeWrapping;

    return T;
  }

  /* ── shader injection ─────────────────────────────────────── */
  inject(mat, group, opts = {}) {
    const g = this.groups[group] || this.groups.body;
    const ghost = !!opts.ghost;
    mat.userData.aura = { group, ghost };

    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.G, g);
      shader.uniforms.uGhostSpec = { value: opts.ghostSpec ?? 0.0 };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAuraWP;')
        .replace('#include <worldpos_vertex>',
          '#include <worldpos_vertex>\n#ifndef USE_TRANSMISSION\n  vec4 _awp = modelMatrix * vec4(transformed, 1.0);\n#else\n  vec4 _awp = vec4(worldPosition.xyz, 1.0);\n#endif\n  vAuraWP = _awp.xyz;');

      // guarantee vAuraWP is written even when worldpos_vertex is a no-op
      if (!shader.vertexShader.includes('vAuraWP =')) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          'vAuraWP = (modelMatrix * vec4(transformed,1.0)).xyz;\n#include <project_vertex>');
      }

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vAuraWP;
uniform float uDissolve;
uniform float uDissolveGlow;
uniform float uGhostSpec;
${FIELD_UNIFORMS_GLSL}
${FIELD_GLSL}
float auraEdge = 0.0;
`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (uDissolve > 0.0005) {
    float _f = auraField(vAuraWP);
    float _thr = uDissolve * 1.34 - 0.17;
    if (_f < _thr) discard;
    auraEdge = smoothstep(_thr + 0.034, _thr + 0.002, _f);
  }
`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  gl_FragColor.rgb += vec3(0.92, 0.95, 1.0) * auraEdge * uDissolveGlow;
  ${ghost ? `
  float _lum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.a = clamp(gl_FragColor.a + _lum * uGhostSpec, 0.0, 1.0);` : ''}
`);

      mat.userData.shader = shader;
    };
    mat.customProgramCacheKey = () => `aura|${ghost ? 1 : 0}`;
    this.all.push(mat);
    return mat;
  }

  /* ── kinds ────────────────────────────────────────────────── */
  get(kind, group = 'body', variant = 'A') {
    const key = `${kind}|${group}|${variant}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const m = this._make(kind, group);
    m.name = key;
    this.cache.set(key, m);
    return m;
  }

  _make(kind, group) {
    const T = this.T;
    const P = (o) => new THREE.MeshPhysicalMaterial(o);
    let m;

    switch (kind) {

      case 'titanium':
        m = P({ color: 0x8d8f91, metalness: 1, roughness: 0.40, envMapIntensity: 1 });
        m.roughnessMap = T.brushRough;
        m.normalMap = T.brushNormal;
        m.normalScale = new THREE.Vector2(0.45, 0.45);
        m.anisotropy = 0.85; m.anisotropyRotation = 0;
        break;

      case 'titaniumPolished':
        m = P({ color: 0x93959a, metalness: 1, roughness: 0.12 });
        m.clearcoat = 0.5; m.clearcoatRoughness = 0.06;
        m.clearcoatNormalMap = T.peelNormal;
        m.clearcoatNormalScale = new THREE.Vector2(0.08, 0.08);
        break;

      case 'titaniumRaw':
        m = P({ color: 0xb0b1ad, metalness: 1, roughness: 0.44 });
        m.roughnessMap = T.blastRough;
        m.normalMap = T.blastNormal;
        m.normalScale = new THREE.Vector2(0.25, 0.25);
        break;

      case 'graphite':
        m = P({ color: 0x2a2c2f, metalness: 1, roughness: 0.48 });
        m.roughnessMap = T.brushRough;
        m.normalMap = T.brushNormal;
        m.normalScale = new THREE.Vector2(0.35, 0.35);
        m.anisotropy = 0.55;
        m.clearcoat = 0.35; m.clearcoatRoughness = 0.22;
        break;

      case 'ceramic':
        m = P({ color: 0x040404, metalness: 0, roughness: 0.20 });
        m.clearcoat = 1; m.clearcoatRoughness = 0.03;
        m.clearcoatNormalMap = T.peelNormal;
        m.clearcoatNormalScale = new THREE.Vector2(0.22, 0.22);
        m.ior = 1.75; m.reflectivity = 0.62;
        break;

      case 'ceramicPolished':
        m = P({ color: 0x0a0a0b, metalness: 0, roughness: 0.06 });
        m.clearcoat = 1; m.clearcoatRoughness = 0.02; m.ior = 1.78;
        break;

      case 'glassSmoked':
        m = P({ color: 0x0b0b0d, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.72 });
        m.clearcoat = 1; m.clearcoatRoughness = 0.02;
        m.iridescence = 0.35; m.iridescenceIOR = 1.6;
        m.iridescenceThicknessRange = [180, 520];
        m.ior = 1.52; m.depthWrite = false;
        return this.inject(m, group, { ghost: true, ghostSpec: 1.35 });

      case 'glassClear':
        m = P({ color: 0x8e979e, metalness: 0, roughness: 0.045, transparent: true, opacity: 0.16, side: THREE.DoubleSide });
        m.clearcoat = 1; m.clearcoatRoughness = 0.02;
        m.iridescence = 0.22; m.iridescenceIOR = 1.45;
        m.ior = 1.5; m.depthWrite = false;
        return this.inject(m, group, { ghost: true, ghostSpec: 1.6 });

      case 'frosted':
        m = P({ color: 0xc9ced4, metalness: 0, roughness: 0.55, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
        m.depthWrite = false;
        return this.inject(m, group, { ghost: true, ghostSpec: 0.7 });

      case 'fabric':
        m = P({ color: 0x2c2e31, metalness: 0, roughness: 0.95 });
        m.sheen = 1; m.sheenRoughness = 0.7; m.sheenColor = new THREE.Color(0x5c6165);
        m.normalMap = T.knitNormal; m.normalScale = new THREE.Vector2(0.8, 0.8);
        m.roughnessMap = T.knitRough;
        break;

      case 'fabricBlack':
        m = P({ color: 0x121315, metalness: 0, roughness: 0.96 });
        m.sheen = 1; m.sheenRoughness = 0.62; m.sheenColor = new THREE.Color(0x3a3d40);
        m.normalMap = T.knitNormal; m.normalScale = new THREE.Vector2(0.8, 0.8);
        m.roughnessMap = T.knitRough;
        break;

      case 'fabricSilver':
        m = P({ color: 0x8f959a, metalness: 0.04, roughness: 0.94 });
        m.sheen = 1; m.sheenRoughness = 0.72; m.sheenColor = new THREE.Color(0xc4c9cd);
        m.normalMap = T.knitNormal; m.normalScale = new THREE.Vector2(0.62, 0.62);
        m.roughnessMap = T.knitRough;
        break;

      case 'fabricMesh':
        m = P({ color: 0x1c1e21, metalness: 0, roughness: 0.95 });
        m.sheen = 1; m.sheenRoughness = 0.68; m.sheenColor = new THREE.Color(0x54585c);
        m.normalMap = T.knitNormal; m.normalScale = new THREE.Vector2(0.9, 0.9);
        break;

      case 'copper':
        m = P({ color: 0xb8712e, metalness: 1, roughness: 0.34 });
        m.normalMap = T.windNormal; m.normalScale = new THREE.Vector2(0.9, 0.35);
        break;

      case 'steel':
        m = P({ color: 0xa9adb1, metalness: 1, roughness: 0.24 });
        m.normalMap = T.brushNormal; m.normalScale = new THREE.Vector2(0.18, 0.18);
        break;

      case 'alu':
        m = P({ color: 0x9fa2a5, metalness: 1, roughness: 0.36 });
        m.roughnessMap = T.blastRough;
        m.normalMap = T.blastNormal; m.normalScale = new THREE.Vector2(0.3, 0.3);
        break;

      case 'pcb':
        m = P({ color: 0xffffff, metalness: 0.55, roughness: 0.42 });
        m.map = T.pcbMap;
        m.normalMap = T.pcbNormal; m.normalScale = new THREE.Vector2(0.55, 0.55);
        break;

      case 'plastic':
        m = P({ color: 0x1a1c1e, metalness: 0, roughness: 0.42 });
        m.clearcoat = 0.4; m.clearcoatRoughness = 0.25;
        break;

      case 'battery':
        m = P({ color: 0xffffff, metalness: 0.35, roughness: 0.48 });
        m.map = T.batteryMap;
        break;

      case 'diaphragm':
        // satin, not mirror — a clearcoat of 1 blows the key straight out
        m = P({ color: 0x1c1e24, metalness: 0.6, roughness: 0.28 });
        m.clearcoat = 0.6; m.clearcoatRoughness = 0.24;
        break;

      case 'flex':
        m = P({ color: 0xc98a2e, metalness: 0.2, roughness: 0.44, transparent: true, opacity: 0.88 });
        m.clearcoat = 0.6; m.side = THREE.DoubleSide;
        m.transmission = 0; m.sheen = 0.3;
        break;

      case 'rubber':
        m = P({ color: 0x0e0f10, metalness: 0, roughness: 0.88 });
        break;

      case 'magnet':
        m = P({ color: 0x5b5f63, metalness: 1, roughness: 0.58 });
        m.roughnessMap = T.blastRough;
        break;

      case 'gold':
        m = P({ color: 0xc9a24d, metalness: 1, roughness: 0.28 });
        break;

      case 'led':
        return this.inject(new THREE.MeshBasicMaterial({ color: 0xf2f6ff }), group);

      case 'engrave':
        m = P({ color: 0xd6dbe0, metalness: 0.85, roughness: 0.72, transparent: true, opacity: 0.9 });
        m.alphaMap = T.mark; m.depthWrite = false;
        m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
        break;

      case 'etch':
        m = P({ color: 0xc3c9cf, metalness: 0.6, roughness: 0.8, transparent: true, opacity: 0.82 });
        m.alphaMap = T.sliderIndex; m.depthWrite = false;
        m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
        break;

      default:
        m = P({ color: 0x6f7276, metalness: 1, roughness: 0.5 });
    }

    return this.inject(m, group);
  }

  setDissolve(group, v, glow) {
    const g = this.groups[group];
    g.uDissolve.value = v;
    g.uDissolveGlow.value = glow ?? 0;
  }
}

/* ═══════════════════════════════════════════════════════════════
   procedural studios → PMREM environments
   ═══════════════════════════════════════════════════════════════ */

function light(w, h, v, pos, look) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })
  );
  m.position.copy(pos);
  m.lookAt(look || new THREE.Vector3(0, 0, 0));
  return m;
}

function domeGradient(top, bottom, radius = 60) {
  const g = new THREE.SphereGeometry(radius, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(bottom) } },
    vertexShader: `varying float vy; void main(){ vy = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 a; uniform vec3 b; varying float vy;
      void main(){ float t = smoothstep(-0.75, 0.85, vy); gl_FragColor = vec4(mix(b,a,t),1.0); }`,
  });
  return new THREE.Mesh(g, mat);
}

export function buildStudios(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const V = THREE.Vector3;

  // ── dark studio ────────────────────────────────────────────
  const dark = new THREE.Scene();
  dark.add(domeGradient(new THREE.Color(0.026, 0.027, 0.029), new THREE.Color(0.004, 0.004, 0.005)));
  dark.add(light(9.0, 6.4, 3.10, new V(7.2, 5.4, 6.4)));                // key softbox
  dark.add(light(7.0, 5.0, 0.62, new V(-8.4, 2.2, 4.2)));               // fill
  dark.add(light(0.55, 22.0, 4.60, new V(4.6, 0.4, -6.2)));             // long rim strip
  dark.add(light(0.42, 16.0, 2.95, new V(-5.2, 0.8, -5.6)));            // second strip
  dark.add(light(16.0, 16.0, 0.20, new V(0, -9.0, 0), new V(0, 1, 0))); // floor bounce
  dark.add(light(9.0, 5.0, 0.46, new V(0, 0.6, 9.4)));                  // front card
  dark.add(light(14.0, 0.34, 4.60, new V(0, 6.6, 1.2), new V(0, 0, 0)));// top hairline
  const envDark = pmrem.fromScene(dark, 0.035, 0.1, 100).texture;

  // ── light studio ───────────────────────────────────────────
  const lightS = new THREE.Scene();
  lightS.add(domeGradient(new THREE.Color(0.86, 0.86, 0.86), new THREE.Color(0.40, 0.40, 0.41)));
  lightS.add(light(10.0, 7.0, 1.95, new V(6.0, 5.6, 6.0)));
  lightS.add(light(14.0, 0.4, 2.60, new V(0, 6.2, 0.8), new V(0, 0, 0)));
  lightS.add(light(0.5, 18.0, 1.70, new V(-5.0, 0.6, -4.6)));
  const envLight = pmrem.fromScene(lightS, 0.035, 0.1, 100).texture;

  pmrem.dispose();
  return { envDark, envLight };
}
