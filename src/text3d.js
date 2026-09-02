// ── AURA ONE · monumental type, in the scene, physically revealed ─
import * as THREE from 'three';

const TEXT_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const TEXT_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uMap;
uniform vec3  uColor;
uniform float uReveal;   // 0 → 1.18
uniform float uExit;     // 0 → 1.18
uniform float uSweep;    // -0.3 → 1.3, light bar
uniform float uSweepAmt;
uniform float uOpacity;
varying vec2 vUv;

const float FEATHER = 0.15;

void main(){
  float x = vUv.x;

  // reveal: physical wipe with lift + focus pull
  float local = clamp((x - (uReveal - FEATHER)) / FEATHER, 0.0, 1.0);
  float vis   = 1.0 - local;
  if (uReveal <= 0.0001) { vis = 0.0; local = 1.0; }

  vec2 uv = vUv + vec2(local * 0.012, local * 0.085);
  float bias = local * 3.4;
  vec4 t = texture2D(uMap, uv, bias);

  float a = t.a * vis;

  // exit: the same wipe, running off
  float gone = clamp(((uExit - FEATHER) - x) / FEATHER + 1.0, 0.0, 1.0);
  if (uExit <= 0.0001) gone = 0.0;
  a *= (1.0 - gone);

  if (a < 0.002) discard;

  vec3 col = uColor;

  // incandescent edge on the reveal front
  float edge = exp(-pow((x - uReveal) / 0.045, 2.0)) * step(0.001, uReveal) * (1.0 - step(1.16, uReveal));
  col += vec3(0.55, 0.60, 0.70) * edge * 1.5;

  // slow light sweep
  float sw = exp(-pow((x - uSweep) / 0.10, 2.0)) * uSweepAmt;
  col += vec3(0.5, 0.53, 0.6) * sw;

  gl_FragColor = vec4(col, a * uOpacity);
}
`;

function textCanvas(lines, tracking, weight = 200) {
  const FS = 240;
  const LH = Math.round(FS * 1.14);
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `${weight} ${FS}px Unbounded, Inter, system-ui, sans-serif`;
  g.font = font;
  if (g.letterSpacing !== undefined) g.letterSpacing = `${tracking * FS}px`;
  let w = 0;
  for (const l of lines) w = Math.max(w, g.measureText(l).width);
  const padX = Math.round(FS * 0.30), padY = Math.round(FS * 0.26);
  c.width = Math.ceil(w + padX * 2);
  c.height = Math.ceil(lines.length * LH + padY * 2);

  const g2 = c.getContext('2d');
  g2.clearRect(0, 0, c.width, c.height);
  g2.font = font;
  if (g2.letterSpacing !== undefined) g2.letterSpacing = `${tracking * FS}px`;
  g2.fillStyle = '#ffffff';
  g2.textBaseline = 'middle';
  g2.textAlign = 'left';
  for (let i = 0; i < lines.length; i++) {
    g2.fillText(lines[i], padX, padY + LH * (i + 0.5));
  }
  return c;
}

export class Text3D {
  constructor(spec) {
    const lines = spec.text.split('\n');
    const canvas = textCanvas(lines, spec.tracking ?? 0.06, spec.weight ?? 200);
    const t = new THREE.CanvasTexture(canvas);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;

    const h = spec.height;
    const w = h * (canvas.width / canvas.height);

    this.uniforms = {
      uMap: { value: t },
      uColor: { value: new THREE.Color(spec.color ?? 0.86, spec.color ?? 0.86, spec.color ?? 0.86) },
      uReveal: { value: 0 }, uExit: { value: 0 },
      uSweep: { value: -1 }, uSweepAmt: { value: 0 },
      uOpacity: { value: 1 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: TEXT_VERT, fragmentShader: TEXT_FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      side: THREE.DoubleSide, toneMapped: false,
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    this.mesh.position.fromArray(spec.pos);
    if (spec.rot) this.mesh.rotation.fromArray(spec.rot);
    this.mesh.renderOrder = spec.renderOrder ?? 4;
    this.mesh.visible = false;
    this.id = spec.id;
    this.base = new THREE.Color(spec.color ?? 0.86, spec.color ?? 0.86, spec.color ?? 0.86);
    this.dark = spec.dark ? new THREE.Color(0.10, 0.105, 0.11) : null;
  }

  /** reveal / exit in [0,1] — internally stretched past the feather */
  set(reveal, exit, opts = {}) {
    const u = this.uniforms;
    u.uReveal.value = reveal <= 0 ? 0 : reveal * 1.18;
    u.uExit.value = exit <= 0 ? 0 : exit * 1.18;
    u.uSweep.value = opts.sweep ?? -1;
    u.uSweepAmt.value = opts.sweepAmt ?? 0;
    u.uOpacity.value = opts.opacity ?? 1;
    if (this.dark && opts.light !== undefined) {
      u.uColor.value.copy(this.base).lerp(this.dark, opts.light);
    } else if (opts.color !== undefined) {
      u.uColor.value.setScalar(opts.color);
    }
    this.mesh.visible = reveal > 0.0005 && exit < 0.999 && (opts.opacity ?? 1) > 0.002;
  }
}

/* ── the film's type ─────────────────────────────────────────── */
export const TEXT_SPECS = [
  { id: 'auraOne', text: 'AURA ONE', height: 0.58, tracking: 0.09, pos: [0.1, 0.14, -0.62] },
  { id: 'engineered', text: 'ENGINEERED\nTO DISAPPEAR.', height: 0.82, tracking: 0.05, pos: [0.15, 0.12, -0.62], dark: true },
  { id: 'components', text: '146 COMPONENTS.', height: 0.72, tracking: 0.07, pos: [0, 2.05, -2.8] },
  { id: 'oneObject', text: 'ONE OBJECT.', height: 0.72, tracking: 0.07, pos: [0, -2.15, -2.8] },
  { id: 'theCore', text: 'THE CORE.', height: 0.46, tracking: 0.065, pos: [-1.75, -0.62, 0], rot: [0, Math.PI / 2, 0] },
  { id: 'oneForm', text: 'ONE FORM.', height: 0.60, tracking: 0.08, pos: [0, 1.8, -1.6] },
  { id: 'fromNothing', text: 'DESIGNED\nFROM NOTHING.', height: 1.05, tracking: 0.06, pos: [0.15, 0.1, -1.65] },
  { id: 'auraFinal', text: 'AURA ONE', height: 1.12, tracking: 0.16, pos: [0, -0.08, -1.7], color: 0.82, dark: true },
];

export function buildTexts() {
  const map = {};
  const group = new THREE.Group();
  for (const s of TEXT_SPECS) {
    const t = new Text3D(s);
    map[s.id] = t;
    group.add(t.mesh);
  }
  return { map, group };
}
