// ── AURA ONE · THE CORE — pressure rings + resonance lattice ─────
import * as THREE from 'three';

const N_RINGS = 22;
const SEG = 160;

const RING_VERT = /* glsl */`
attribute float aRing;
attribute float aEdge;
attribute float aAngle;
uniform float uWave, uFinal, uN;
varying float vA;

void main(){
  float ph = fract(uWave * 2.6 - aRing / uN);
  float rad   = mix(0.20, 3.60, ph);
  float width = mix(0.004, 0.055, ph);
  float x     = ph * 1.55;
  float a     = pow(1.0 - ph, 2.1) * smoothstep(0.0, 0.06, ph) * 0.85;

  if (aRing < 0.5 && uFinal > 0.0001) {
    float f = uFinal;
    rad   = mix(0.20, 9.00, f * f * 0.85 + f * 0.15);
    width = mix(0.006, 0.085, f);
    x     = mix(0.0, 3.40, f * f);
    a     = (1.0 - smoothstep(0.80, 1.0, f)) * 1.35;
  }

  float r = rad + (aEdge - 0.5) * width;
  vec3 p = vec3(x, cos(aAngle) * r, sin(aAngle) * r);
  vA = a;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const RING_FRAG = /* glsl */`
uniform float uOpacity;
varying float vA;
void main(){
  gl_FragColor = vec4(vec3(0.80, 0.86, 0.98) * vA * uOpacity, 1.0);
}
`;

export function buildRings() {
  const verts = N_RINGS * (SEG + 1) * 2;
  const pos = new Float32Array(verts * 3);
  const aRing = new Float32Array(verts);
  const aEdge = new Float32Array(verts);
  const aAngle = new Float32Array(verts);
  const idx = [];

  let v = 0;
  for (let r = 0; r < N_RINGS; r++) {
    const base = v;
    for (let s = 0; s <= SEG; s++) {
      const ang = (s / SEG) * Math.PI * 2;
      for (let e = 0; e < 2; e++) {
        aRing[v] = r; aEdge[v] = e; aAngle[v] = ang;
        v++;
      }
    }
    for (let s = 0; s < SEG; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRing', new THREE.BufferAttribute(aRing, 1));
  g.setAttribute('aEdge', new THREE.BufferAttribute(aEdge, 1));
  g.setAttribute('aAngle', new THREE.BufferAttribute(aAngle, 1));
  g.setIndex(idx);

  const m = new THREE.ShaderMaterial({
    uniforms: {
      uWave: { value: 0 }, uFinal: { value: 0 },
      uN: { value: N_RINGS }, uOpacity: { value: 0 },
    },
    vertexShader: RING_VERT, fragmentShader: RING_FRAG,
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });

  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 18;
  mesh.visible = false;
  return mesh;
}

/* ═══════════════ resonance lattice ══════════════════════════════ */

const LAT_VERT = /* glsl */`
uniform float uWave, uPix, uAmp;
varying float vA;
void main(){
  float r = length(position.yz);
  float w = sin(r * 7.4 - uWave * 6.2831 * 2.6) * exp(-r * 0.52);
  vec3 p = position;
  p.x += w * uAmp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(uPix * (0.0016 + max(w, 0.0) * 0.0022) / max(d, 0.4), 0.6, 5.0);
  vA = (0.10 + max(w, 0.0) * 0.90) * smoothstep(2.9, 0.25, r);
}
`;
const LAT_FRAG = /* glsl */`
uniform float uOpacity;
varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  if (dot(c, c) > 0.25) discard;
  gl_FragColor = vec4(vec3(0.72, 0.79, 0.94) * vA * uOpacity * 0.85, 1.0);
}
`;

export function buildLattice(n = 110, extent = 2.85, x = -1.15) {
  const pos = new Float32Array(n * n * 3);
  let i = 0;
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      pos[i++] = x;
      pos[i++] = (a / (n - 1) - 0.5) * extent * 2;
      pos[i++] = (b / (n - 1) - 0.5) * extent * 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uWave: { value: 0 }, uPix: { value: 1 }, uAmp: { value: 0.16 }, uOpacity: { value: 0 } },
    vertexShader: LAT_VERT, fragmentShader: LAT_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 16;
  p.visible = false;
  return p;
}
