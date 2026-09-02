// ── AURA ONE · 30k surface-sampled particles bound to the parts ──
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { FIELD_GLSL, FIELD_UNIFORMS_GLSL } from './materials.js';
import { mulberry32 } from './utils.js';

const BRIGHT = {
  copper: 1.35, gold: 1.4, steel: 1.15, alu: 1.1, magnet: 0.85,
  diaphragm: 1.0, pcb: 1.1, battery: 0.9, plastic: 0.7, rubber: 0.55,
  fabric: 0.6, fabricBlack: 0.5, fabricMesh: 0.55, fabricSilver: 0.9,
  led: 2.0, flex: 1.25,
};

function geometryArea(geo) {
  const pos = geo.attributes.position;
  const idx = geo.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cr = new THREE.Vector3();
  let area = 0;
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    ab.subVectors(b, a); ac.subVectors(c, a);
    area += cr.crossVectors(ab, ac).length() * 0.5;
  }
  return area;
}

const PARTICLE_VERT = /* glsl */`
precision highp float;
attribute vec3 aLocal;
attribute vec3 aNormal;
attribute float aPart;
attribute float aRand;
attribute float aBright;

uniform sampler2D uParts;
uniform float uPartCount;
uniform float uPix, uSize;
uniform float uExpand, uSwirl;
uniform vec3  uCloud;
uniform vec3  uCamBias;
uniform float uTime;
${FIELD_UNIFORMS_GLSL}
${FIELD_GLSL}

varying float vA;
varying float vSpark;

mat4 partMatrix(float i, out vec4 state){
  float v = (i + 0.5) / uPartCount;
  vec4 c0 = texture2D(uParts, vec2(0.5/8.0, v));
  vec4 c1 = texture2D(uParts, vec2(1.5/8.0, v));
  vec4 c2 = texture2D(uParts, vec2(2.5/8.0, v));
  vec4 c3 = texture2D(uParts, vec2(3.5/8.0, v));
  state   = texture2D(uParts, vec2(4.5/8.0, v));
  return mat4(c0, c1, c2, c3);
}

void main(){
  vec4 state;
  mat4 M = partMatrix(aPart, state);
  float dis = state.x;

  vec3 obj = (M * vec4(aLocal, 1.0)).xyz;
  vec3 nrm = normalize(mat3(M) * aNormal);
  vec3 wp  = (modelMatrix * vec4(obj, 1.0)).xyz;
  vec3 wn  = normalize(mat3(modelMatrix) * nrm);

  float f   = auraField(wp);
  float thr = dis * 1.34 - 0.17;
  float age = (thr - f) / 0.30;

  if (dis < 0.0008 || age <= 0.0 || state.z < 0.5) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    gl_PointSize = 0.0; vA = 0.0; vSpark = 0.0;
    return;
  }
  age = min(age, 1.0);

  // drift off the surface along the normal
  vec3 p = wp + wn * (age * (0.05 + aRand * 0.20));
  p.y += age * age * 0.035 * (aRand - 0.35);

  // expansion into a slow cloud, biased toward the lens
  if (uExpand > 0.0005) {
    vec3 d = wp - uCloud;
    float L = max(length(d), 0.0001);
    vec3 dir = d / L;
    float radius = mix(0.95, 3.90, aRand * aRand * 0.7 + aRand * 0.3);
    float ang = uSwirl * (0.7 + aRand * 1.7) * (0.4 + age);
    float cs = cos(ang), sn = sin(ang);
    dir.xz = mat2(cs, -sn, sn, cs) * dir.xz;
    vec3 target = uCloud + dir * radius + uCamBias * (0.25 + aRand * 0.55);
    p = mix(p, target, uExpand * age);
  }

  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;

  vSpark = step(0.9855, aRand);
  float sz = uSize * (0.42 + aRand * 0.75) * (1.0 + vSpark * 2.2);
  gl_PointSize = clamp(sz * uPix / max(d, 0.35), 0.55, 11.0);

  float fadeIn  = smoothstep(0.0, 0.10, age);
  float fadeOut = 1.0 - smoothstep(0.72, 1.0, age) * 0.34;
  vA = fadeIn * fadeOut * aBright * (0.55 + aRand * 0.55);
}
`;

const PARTICLE_FRAG = /* glsl */`
precision highp float;
uniform float uOpacity;
varying float vA;
varying float vSpark;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c);
  if (d2 > 0.25) discard;
  float a = 1.0 - d2 * 4.0;
  a *= a;
  vec3 col = mix(vec3(0.78, 0.81, 0.87), vec3(1.0, 0.98, 0.94), vSpark);
  gl_FragColor = vec4(col * a * vA * uOpacity * 0.85, 1.0);
}
`;

export class Particles {
  /** @param {Array} parts registry from headphone-build */
  constructor(parts, mats, total = 30000) {
    const usable = parts.filter(p => !p.noParticles);
    this.parts = parts;
    this.partCount = parts.length;

    // area-proportional allocation
    const areas = usable.map(p => Math.max(geometryArea(p.geo), 1e-6));
    const sum = areas.reduce((a, b) => a + b, 0);
    const counts = areas.map(a => Math.max(24, Math.round(total * a / sum)));
    // trim proportionally so the budget is honoured exactly
    let over = counts.reduce((a, b) => a + b, 0) - total;
    if (over > 0) {
      const free = counts.map(c => Math.max(0, c - 24));
      const freeSum = free.reduce((a, b) => a + b, 0) || 1;
      for (let i = 0; i < counts.length && over > 0; i++) {
        const cut = Math.min(free[i], Math.round(over * free[i] / freeSum), counts[i] - 24);
        counts[i] -= cut;
      }
    }
    const N = counts.reduce((a, b) => a + b, 0);

    const aLocal = new Float32Array(N * 3);
    const aNormal = new Float32Array(N * 3);
    const aPart = new Float32Array(N);
    const aRand = new Float32Array(N);
    const aBright = new Float32Array(N);

    const rnd = mulberry32(5150);
    const pv = new THREE.Vector3(), nv = new THREE.Vector3();
    const dummy = new THREE.Mesh();
    let w = 0;

    for (let k = 0; k < usable.length; k++) {
      const p = usable[k];
      dummy.geometry = p.geo;
      const sampler = new MeshSurfaceSampler(dummy).build();
      const idx = parts.indexOf(p);
      const bright = BRIGHT[p.kind] ?? (p.role === 'glass' ? 1.3 : p.role === 'cushion' ? 0.55 : 1.0);
      for (let i = 0; i < counts[k]; i++) {
        sampler.sample(pv, nv);
        aLocal[w * 3] = pv.x; aLocal[w * 3 + 1] = pv.y; aLocal[w * 3 + 2] = pv.z;
        aNormal[w * 3] = nv.x; aNormal[w * 3 + 1] = nv.y; aNormal[w * 3 + 2] = nv.z;
        aPart[w] = idx;
        aRand[w] = rnd();
        aBright[w] = bright;
        w++;
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aLocal', new THREE.BufferAttribute(aLocal, 3));
    g.setAttribute('aNormal', new THREE.BufferAttribute(aNormal, 3));
    g.setAttribute('aPart', new THREE.BufferAttribute(aPart, 1));
    g.setAttribute('aRand', new THREE.BufferAttribute(aRand, 1));
    g.setAttribute('aBright', new THREE.BufferAttribute(aBright, 1));

    // matrix texture: 8 texels per part (4 matrix columns + state)
    this.data = new Float32Array(this.partCount * 8 * 4);
    this.tex = new THREE.DataTexture(this.data, 8, this.partCount, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;

    this.uniforms = {
      uParts: { value: this.tex },
      uPartCount: { value: this.partCount },
      uPix: { value: 1 }, uSize: { value: 0.0145 },
      uExpand: { value: 0 }, uSwirl: { value: 0 },
      uCloud: { value: new THREE.Vector3(0, 0, 0) },
      uCamBias: { value: new THREE.Vector3(0, 0, 0) },
      uTime: { value: 0 }, uOpacity: { value: 1 },
      ...mats.G,
    };

    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      toneMapped: false,
    });

    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 14;
    this.points.visible = false;
    this.count = N;
  }

  /** push current part matrices + per-part dissolve into the texture */
  sync(bodyDissolve, coreDissolve) {
    const d = this.data;
    for (let i = 0; i < this.partCount; i++) {
      const p = this.parts[i];
      const e = p.mesh.matrix.elements;
      const o = i * 32;
      for (let j = 0; j < 16; j++) d[o + j] = e[j];
      d[o + 16] = p.core ? coreDissolve : bodyDissolve;
      d[o + 17] = 1;
      d[o + 18] = p.noParticles ? 0 : 1;
      d[o + 19] = 0;
    }
    this.tex.needsUpdate = true;
  }
}
