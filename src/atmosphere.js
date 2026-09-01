// ── AURA ONE · backdrop, suspended dust, core glow ───────────────
import * as THREE from 'three';
import { mulberry32 } from './utils.js';

/* ═══════════════ backdrop ═══════════════════════════════════════ */

const BACKDROP_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uTime, uAspect;
uniform float uPool, uEdge, uFog, uNoise, uGrid, uHorizon, uPulse, uLight;
uniform vec2  uCenter;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  float a = h21(i), b = h21(i+vec2(1,0)), c = h21(i+vec2(0,1)), d = h21(i+vec2(1,1));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for(int i=0;i<5;i++){ v += a*vnoise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main(){
  vec2 uv = vUv;
  vec2 q = (uv - uCenter);
  q.x *= uAspect;

  float r = length(q);

  // ── neutral radial pool ────────────────────────────────────
  float pool = exp(-r * r * 2.35);
  float lvl = mix(uEdge, uPool, pool);

  // ── volumetric haze ────────────────────────────────────────
  float mist = fbm(uv * vec2(2.6 * uAspect, 2.6) + vec2(uTime * 0.012, uTime * 0.008));
  float mist2 = fbm(uv * vec2(6.1 * uAspect, 6.1) - vec2(uTime * 0.009, 0.0));
  lvl += (mist - 0.5) * uFog * (0.35 + pool * 0.9);
  lvl += (mist2 - 0.5) * uFog * 0.35 * uNoise;

  // ── technical grid ─────────────────────────────────────────
  if (uGrid > 0.001) {
    vec2 g = uv * vec2(uAspect, 1.0);
    float fade = smoothstep(1.02, 0.16, r);
    vec2 fine = abs(fract(g * 26.0) - 0.5);
    float fl = (1.0 - smoothstep(0.0, 0.028, min(fine.x, fine.y)));
    vec2 bold = abs(fract(g * 6.5) - 0.5);
    float bl = (1.0 - smoothstep(0.0, 0.012, min(bold.x, bold.y)));
    lvl += (fl * 0.0085 + bl * 0.019) * uGrid * fade;
  }

  // ── soft horizon ───────────────────────────────────────────
  if (uHorizon > 0.001) {
    float hl = exp(-pow((uv.y - 0.402) * 26.0, 2.0));
    lvl += hl * uHorizon * 0.055;
  }

  // ── core pulse ─────────────────────────────────────────────
  lvl += uPulse * exp(-r * r * 5.5) * 0.16;

  vec3 col = vec3(max(lvl, 0.0));

  // ── neutral white studio ───────────────────────────────────
  float w = mix(0.50, 0.84, pool);
  col = mix(col, vec3(w) + (mist - 0.5) * 0.012, uLight);

  gl_FragColor = vec4(col, 1.0);
}
`;

export class Backdrop {
  constructor() {
    this.uniforms = {
      uTime: { value: 0 }, uAspect: { value: 1.78 },
      uPool: { value: 0.0 }, uEdge: { value: 0.0 },
      uFog: { value: 0.02 }, uNoise: { value: 0.4 },
      uGrid: { value: 0.0 }, uHorizon: { value: 0.0 },
      uPulse: { value: 0.0 }, uLight: { value: 0.0 },
      uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    };
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: BACKDROP_FRAG,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  set(s, time, aspect) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uAspect.value = aspect;
    u.uPool.value = s.pool;
    u.uEdge.value = s.pool * 0.10;
    u.uFog.value = s.fog;
    u.uNoise.value = s.noise;
    u.uGrid.value = s.grid;
    u.uHorizon.value = s.horizon;
    u.uPulse.value = s.pulse;
    u.uLight.value = s.light;
    u.uCenter.value.set(s.cx, s.cy);
  }
}

/* ═══════════════ suspended dust ═════════════════════════════════ */

const DUST_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime, uSize, uPix;
varying float vA;
void main(){
  vec3 p = position;
  p.x += sin(uTime * 0.11 + aSeed * 43.0) * 0.16;
  p.y += cos(uTime * 0.09 + aSeed * 71.0) * 0.13;
  p.z += sin(uTime * 0.07 + aSeed * 17.0) * 0.16;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uPix * (0.45 + aSeed * 0.85) / max(d, 0.9), 0.5, 3.4);
  vA = smoothstep(22.0, 1.6, d) * (0.16 + aSeed * 0.56);
}
`;
const DUST_FRAG = /* glsl */`
uniform float uAmount;
varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c);
  if (d > 0.25) discard;
  float a = (1.0 - d * 4.0);
  a *= a;
  gl_FragColor = vec4(vec3(0.80, 0.83, 0.88) * a * vA * uAmount * 0.95, 1.0);
}
`;

export function buildDust(count = 2600) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const rnd = mulberry32(8821);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() * 2 - 1) * 7.0;
    pos[i * 3 + 1] = (rnd() * 2 - 1) * 4.0;
    pos[i * 3 + 2] = (rnd() * 2 - 1) * 6.0;
    seed[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: 6.2 },
      uPix: { value: 1 }, uAmount: { value: 0 },
    },
    vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 12;
  return pts;
}

/* ═══════════════ core glow ══════════════════════════════════════ */

export function buildGlow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.92)');
  grd.addColorStop(0.16, 'rgba(232,239,255,0.42)');
  grd.addColorStop(0.42, 'rgba(186,200,224,0.11)');
  grd.addColorStop(0.72, 'rgba(150,166,190,0.03)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);

  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: t, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    })
  );
  m.renderOrder = 20;
  m.frustumCulled = false;
  m.visible = false;
  return m;
}
