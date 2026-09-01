// ── AURA ONE · assembly + projection ─────────────────────────────
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

import { Materials, buildStudios } from './materials.js';
import { Headphone, PRESETS } from './headphone.js';
import { Particles } from './particles.js';
import { Backdrop, buildDust, buildGlow } from './atmosphere.js';
import { buildRings, buildLattice } from './waves.js';
import { buildTexts } from './text3d.js';
import { PostFX } from './postfx.js';
import { Overlay, setLoader } from './overlay.js';
import { Scroll, LOCK_AT } from './scroll.js';
import { timeline, makeState, MATERIAL_WORDS } from './timeline.js';
import { sat, clamp, mix, smoothstep, damp } from './utils.js';

const DESIGN_ASPECT = 1.65;

/** the studio that belongs to each material, for the interactive tail */
const STUDIO = {
  titanium: { light: 0, pool: 0.060, horizon: 0.18 },
  ceramic: { light: 0, pool: 0.022, horizon: 0.44 },
  transparent: { light: 1, pool: 0.200, horizon: 0.00 },
};
const DEG = Math.PI / 180;

const nextFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

/* ═══════════════ reflector shader ═══════════════════════════════ */
const FloorShader = {
  name: 'AuraFloor',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uFade: { value: 1 },
    uPool: { value: 0.06 },
    uOpacity: { value: 0 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vCoord;
    varying vec3 vWorld;
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vCoord = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uFade, uPool, uOpacity;
    varying vec4 vCoord;
    varying vec3 vWorld;

    vec4 tex2DProj(sampler2D t, vec4 uv){ return texture2D(t, uv.xy / uv.w); }

    void main(){
      vec3 refl = tex2DProj(tDiffuse, vCoord).rgb;
      float d = length(vWorld.xz * vec2(0.30, 0.26));
      float fall = exp(-d * d * 0.85);
      float near = smoothstep(-3.4, 1.4, vWorld.z);
      // the floor continues the backdrop pool; the reflection dies with distance
      vec3 ground = vec3(uPool * (0.16 + 0.72 * fall));
      float a = uOpacity * smoothstep(0.02, 0.34, fall);
      gl_FragColor = vec4(ground + refl * fall * near * uFade * 0.42, a);
    }
  `,
};

/* ═══════════════════════════════════════════════════════════════ */

class Aura {
  constructor() {
    this.state = makeState();
    this.time = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.frameAvg = 16;
    this.mouse = new THREE.Vector2(0, 0);
    this.mouseS = new THREE.Vector2(0, 0);
    this.dragRot = 0; this.dragVel = 0; this.dragging = false; this.lastX = 0;
    this.interactive = false;
    this.livePreset = 'titanium';
    this.wipeFrom = null; this.wipeT = 1;
    this._studio = { light: 0, pool: 0.060, horizon: 0.18 };
  }

  async boot() {
    const host = document.getElementById('gl');

    /* ── 1 · type ─────────────────────────────────────────── */
    setLoader(0.06, 'LOADING TYPE');
    try {
      await Promise.all([
        document.fonts.load('200 240px Unbounded'),
        document.fonts.load('300 240px Unbounded'),
        document.fonts.load('300 16px Inter'),
      ]);
      await document.fonts.ready;
    } catch (_) { /* fall back to the system stack */ }
    await nextFrame();

    /* ── 2 · studio ───────────────────────────────────────── */
    setLoader(0.18, 'BUILDING STUDIO');
    await nextFrame();

    const renderer = this.renderer = new THREE.WebGLRenderer({
      antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false,
    });
    renderer.setPixelRatio(this.dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    host.appendChild(renderer.domElement);

    RectAreaLightUniformsLib.init();

    const scene = this.scene = new THREE.Scene();
    scene.background = null;

    const camera = this.camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 90);
    scene.add(camera);

    const { envDark, envLight } = buildStudios(renderer);
    this.envDark = envDark; this.envLight = envLight;
    scene.environment = envDark;
    scene.environmentIntensity = 0.012;
    scene.environmentRotation = new THREE.Euler(0, 0, 0);

    // key
    const key = this.key = new THREE.DirectionalLight(0xffffff, 0);
    key.position.set(3.4, 4.2, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1; key.shadow.camera.far = 16;
    key.shadow.camera.left = -3.2; key.shadow.camera.right = 3.2;
    key.shadow.camera.top = 3.2; key.shadow.camera.bottom = -3.2;
    key.shadow.bias = -0.0009;
    key.shadow.normalBias = 0.012;
    scene.add(key, key.target);

    // the blade of light that finds the metal in the dark
    const rect = this.rect = new THREE.RectAreaLight(0xffffff, 0, 0.10, 5.2);
    rect.position.set(-2.6, 0.35, 2.4);
    scene.add(rect);

    // fill that rides the lens — constant apparent brightness
    const fill = this.fill = new THREE.PointLight(0xffffff, 0, 0, 2);
    scene.add(fill);

    /* ── 3 · surfaces ─────────────────────────────────────── */
    setLoader(0.34, 'MACHINING SURFACES');
    await nextFrame();

    const mats = this.mats = new Materials(renderer);
    mats.buildTextures();
    const hp = this.hp = new Headphone(mats);
    scene.add(hp.root);

    // atmosphere
    const backdrop = this.backdrop = new Backdrop();
    scene.add(backdrop.mesh);
    const dust = this.dust = buildDust(2600);
    scene.add(dust);
    const glow = this.glowSprite = buildGlow();
    scene.add(glow);

    const rings = this.rings = buildRings();
    const lattice = this.lattice = buildLattice(110, 4.4, -0.62);
    scene.add(rings, lattice);

    // mirrored floor
    // mirror buffer at 0.75× the viewport
    const floor = this.floor = new Reflector(new THREE.PlaneGeometry(46, 46), {
      textureWidth: Math.round(window.innerWidth * 0.75),
      textureHeight: Math.round(window.innerHeight * 0.75),
      clipBias: 0.004, shader: FloorShader, multisample: 0,
    });
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.06;
    floor.material.transparent = true;
    floor.material.depthWrite = false;
    floor.visible = false;
    scene.add(floor);

    /* ── 4 · particles ────────────────────────────────────── */
    setLoader(0.56, 'SAMPLING SURFACES');
    await nextFrame();
    const particles = this.particles = new Particles(hp.parts, mats, 30000);
    hp.root.add(particles.points);

    /* ── 5 · type in space ────────────────────────────────── */
    setLoader(0.74, 'SETTING TYPE');
    await nextFrame();
    const { map: texts, group: textGroup } = buildTexts();
    this.texts = texts;
    scene.add(textGroup);

    /* ── 6 · optics ───────────────────────────────────────── */
    setLoader(0.88, 'COMPILING OPTICS');
    await nextFrame();
    this.post = new PostFX(renderer, scene, camera, { w: window.innerWidth, h: window.innerHeight });
    hp.precompile(renderer, scene, camera);
    renderer.compile(scene, camera);

    /* ── ui ───────────────────────────────────────────────── */
    this.ui = new Overlay();
    this.scroll = new Scroll({ rail: document.getElementById('rail') });
    this._bindUI();
    this.resize();
    window.addEventListener('resize', () => this.resize());

    setLoader(1, 'READY');
    this.seek(0, true);
    this.frame(performance.now());
    await nextFrame();
    this.ui.loaded();

    window.AURA = {
      seek: (p) => this.seek(p, true),
      goto: (p) => this.seek(p, false),
      render: () => this.frame(performance.now()),
      preset: (n) => this.setLivePreset(n),
      state: this.state,
      scroll: this.scroll,
      parts: hp.parts,
      partCount: hp.parts.length,
      particleCount: particles.count,
      three: THREE,
      scene, camera, renderer,
      hp, mats,
    };
    console.log(`AURA ONE · ${hp.parts.length} components · ${particles.count} particles`);
  }

  /* ── interaction ─────────────────────────────────────────── */
  _bindUI() {
    const el = this.renderer.domElement;

    window.addEventListener('pointermove', (e) => {
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
      if (this.dragging) {
        const dx = e.clientX - this.lastX;
        this.lastX = e.clientX;
        this.dragRot += dx * 0.0046;
        this.dragVel = dx * 0.0046;
      }
    }, { passive: true });

    el.addEventListener('pointerdown', (e) => {
      if (!this.interactive) return;
      this.dragging = true; this.lastX = e.clientX; this.dragVel = 0;
      el.setPointerCapture(e.pointerId);
    });
    const up = () => { this.dragging = false; };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    document.getElementById('explore').addEventListener('click', () => {
      this.scroll.target = this.scroll.length;
    });

    for (const b of document.querySelectorAll('#picker button')) {
      b.addEventListener('click', () => {
        for (const o of document.querySelectorAll('#picker button')) o.classList.toggle('on', o === b);
        this.setLivePreset(b.dataset.preset);
      });
    }
  }

  setLivePreset(name) {
    if (!PRESETS[name] || name === this.livePreset) return;
    this.wipeFrom = this.livePreset;
    this.livePreset = name;
    this.wipeT = 0;
  }

  /* ── framing ─────────────────────────────────────────────── */
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.post.setSize(w, h, this.dpr);
    if (this.floor) this.floor.getRenderTarget().setSize(Math.round(w * 0.75), Math.round(h * 0.75));
    this.particles.uniforms.uPix.value = h * this.dpr;
    this.dust.material.uniforms.uPix.value = (h * this.dpr) / 900;
    this.lattice.material.uniforms.uPix.value = h * this.dpr;
  }

  /** preserve the horizontal field below the design aspect */
  setFov(fov) {
    const a = this.camera.aspect;
    if (a >= DESIGN_ASPECT) this.camera.fov = fov;
    else {
      const hFov = 2 * Math.atan(Math.tan(fov * DEG / 2) * DESIGN_ASPECT);
      this.camera.fov = 2 * Math.atan(Math.tan(hFov / 2) / a) / DEG;
    }
    this.camera.updateProjectionMatrix();
  }

  seek(p, instant = true) { this.scroll.seek(p, instant); if (instant) this.frame(performance.now()); }

  /* ── the loop ────────────────────────────────────────────── */
  start() {
    const loop = (now) => { this.raf = requestAnimationFrame(loop); this.frame(now); };
    this.raf = requestAnimationFrame(loop);
  }

  frame(now) {
    const dt = Math.min((now - (this._last ?? now)) / 1000, 0.05);
    this._last = now;
    this.time += dt;

    // adaptive resolution
    this.frameAvg = this.frameAvg * 0.94 + (dt * 1000) * 0.06;
    if (this.frameAvg > 21 && this.dpr > 1 && this.time > 2.5) {
      this.dpr = Math.max(1, this.dpr - 0.25);
      this.frameAvg = 16;
      this.resize();
    }

    const p = this.scroll.update(dt);
    const S = timeline(p, this.state, this.time);
    this.apply(S, p, dt);

    this.post.render();
  }

  apply(S, p, dt) {
    const { camera, scene, hp, mats, particles, ui } = this;
    const w = window.innerWidth, h = window.innerHeight;

    /* ── interactive tail ─────────────────────────────────── */
    this.interactive = p >= LOCK_AT;
    ui.setPicker(S.dom.picker);
    if (S.dom.picker && this._pickerShown !== this.livePreset) {
      this._pickerShown = this.livePreset;
      for (const o of document.querySelectorAll('#picker button')) o.classList.toggle('on', o.dataset.preset === this.livePreset);
    }

    // release inertia, always settling back to a symmetrical rest
    if (this.dragging) {
      this.dragVel *= Math.exp(-6.0 * dt);
    } else {
      this.dragRot += this.dragVel;
      this.dragVel *= Math.exp(-3.4 * dt);
      this.dragRot = damp(this.dragRot, 0, 1.15, dt);
    }
    if (!this.interactive) { this.dragRot = damp(this.dragRot, 0, 6, dt); this.dragVel *= 0.82; }

    /* ── camera ───────────────────────────────────────────── */
    const k = 1 - Math.exp(-14 * dt);
    this.mouseS.x += (this.mouse.x - this.mouseS.x) * k;
    this.mouseS.y += (this.mouse.y - this.mouseS.y) * k;

    camera.position.copy(S.cam.pos);
    camera.lookAt(S.cam.target);

    const par = S.parallax + (this.interactive ? 0.06 : 0);
    if (par > 0.0001) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(right, this.mouseS.x * par);
      camera.position.addScaledVector(up, this.mouseS.y * par * 0.62);
      camera.lookAt(S.cam.target);
    }
    this.setFov(S.cam.fov);
    camera.updateMatrixWorld();

    /* ── lighting ─────────────────────────────────────────── */
    if (this.interactive) {
      const T = STUDIO[this.livePreset] || STUDIO.titanium;
      const k = 1 - Math.exp(-3.2 * dt);
      for (const key in T) this._studio[key] += (T[key] - this._studio[key]) * k;
      S.light.mode = this._studio.light;
      S.light.env = mix(1.20, 0.82 * 1.62, this._studio.light);
      S.light.key = mix(1.15, 0.72, this._studio.light);
    }
    const dip = 1 - Math.sin(Math.PI * sat(S.light.mode)) * 0.55;
    const wantLight = S.light.mode >= 0.5;
    if (wantLight !== this._envLight) {
      this._envLight = wantLight;
      scene.environment = wantLight ? this.envLight : this.envDark;
    }
    scene.environmentIntensity = S.light.env * dip;
    scene.environmentRotation.y = S.light.envRot;

    this.key.intensity = S.light.key * 0.85;
    this.rect.intensity = S.light.rectI;
    this.rect.position.x = S.light.rectX;
    this.rect.lookAt(0, -0.1, 0);

    const d = camera.position.length();
    this.fill.position.copy(camera.position)
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -0.34 * d * 0.22)
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), 0.30 * d * 0.22);
    this.fill.intensity = S.light.fill * d * d * 0.040 * mix(1, 1.35, S.light.mode);

    /* ── product ──────────────────────────────────────────── */
    hp.root.rotation.y = this.dragRot + this.mouseS.x * (this.interactive ? 0.075 : 0) + S.product.rotY;
    hp.root.rotation.z = S.product.tilt;
    hp.root.updateMatrixWorld(true);
    hp.applyPose(S.product, this.time);

    // core-driver membrane vibration
    if (S.product.vib > 0.001) {
      const amp = Math.sin(this.time * 46.0) * 0.0042 * S.product.vib;
      for (const q of hp.parts) {
        if (!q.core) continue;
        if (/diaphragm|voiceCoil|coilFormer/.test(q.name)) {
          q.mesh.matrix.elements[12] += amp;
          q.mesh.matrixWorldNeedsUpdate = true;
        }
      }
    }
    hp.setVisibility(S.product.bodyVisible, S.product.coreVisible);

    // material wipe — timeline-driven, or live in the interactive tail
    if (this.interactive) {
      if (this.wipeT < 1) {
        this.wipeT = Math.min(1, this.wipeT + dt / 0.95);
        hp.setWipe(this.wipeFrom, this.livePreset, this.wipeT);
      } else if (hp.preset !== this.livePreset) hp.setPreset(this.livePreset);
    } else {
      this.wipeT = 1; this.livePreset = S.wipe.t > 0.5 ? S.wipe.to : S.wipe.from;
      hp.setWipe(S.wipe.from, S.wipe.to, S.wipe.t);
    }
    hp.faceScan(camera);

    /* ── dissolution field ────────────────────────────────── */
    mats.G.uDissDir.value.copy(S.dissolve.dir);
    mats.G.uDissOrigin.value.copy(S.dissolve.origin);
    mats.G.uDissGrad.value = S.dissolve.grad;
    mats.G.uDissFreq.value = S.dissolve.freq;
    mats.setDissolve('body', S.dissolve.body, S.dissolve.glow);
    mats.setDissolve('core', S.dissolve.core, S.dissolve.glow);

    /* ── particles ────────────────────────────────────────── */
    particles.points.visible = S.particles.on;
    if (S.particles.on) {
      particles.sync(S.dissolve.body, S.dissolve.core);
      const u = particles.uniforms;
      u.uExpand.value = S.particles.expand;
      u.uSwirl.value = S.particles.swirl;
      u.uOpacity.value = S.particles.opacity;
      u.uTime.value = this.time;
      u.uCloud.value.copy(S.particles.cloud);
      u.uCamBias.value.copy(camera.position).normalize().multiplyScalar(S.particles.camBias * 2.4);
    }

    /* ── the interactive studio follows the material ──────── */
    if (this.interactive) {
      S.backdrop.light = this._studio.light;
      S.backdrop.pool = this._studio.pool;
      S.backdrop.horizon = this._studio.horizon;
      S.post.vignette = mix(0.58, 0.46, this._studio.light);
    } else {
      this._studio.light = 0; this._studio.pool = 0.060; this._studio.horizon = 0.18;
    }

    /* ── atmosphere ───────────────────────────────────────── */
    this.backdrop.set(S.backdrop, this.time, w / h);
    this.dust.material.uniforms.uTime.value = this.time;
    this.dust.material.uniforms.uAmount.value = S.dust;
    this.dust.visible = S.dust > 0.002;

    this.glowSprite.visible = S.glow.amount > 0.004;
    if (this.glowSprite.visible) {
      this.glowSprite.position.copy(S.glow.pos);
      this.glowSprite.scale.setScalar(S.glow.size);
      this.glowSprite.quaternion.copy(camera.quaternion);
      this.glowSprite.material.opacity = S.glow.amount * 0.30;
    }

    /* ── core system ──────────────────────────────────────── */
    this.rings.visible = S.rings.opacity > 0.003 || S.rings.final > 0.001;
    if (this.rings.visible) {
      const u = this.rings.material.uniforms;
      u.uWave.value = S.rings.wave;
      u.uFinal.value = S.rings.final;
      u.uOpacity.value = Math.max(S.rings.opacity, S.rings.final > 0 ? 1 : 0);
    }
    this.lattice.visible = S.lattice.opacity > 0.003;
    if (this.lattice.visible) {
      const u = this.lattice.material.uniforms;
      u.uWave.value = S.rings.wave;
      u.uOpacity.value = S.lattice.opacity;
      u.uAmp.value = S.lattice.amp;
    }

    /* ── floor ────────────────────────────────────────────── */
    this.floor.visible = S.reflector > 0.004;
    if (this.floor.visible) {
      const u = this.floor.material.uniforms;
      u.uOpacity.value = S.reflector * 0.75;
      u.uFade.value = S.reflector;
      u.uPool.value = S.backdrop.pool;
    }

    /* ── type ─────────────────────────────────────────────── */
    for (const id in this.texts) {
      const t = this.texts[id], st = S.texts[id];
      if (!st) { t.set(0, 0); continue; }
      t.set(st.r, st.e, st.o || {});
    }
    if (this.interactive) {
      // the hero wordmark flips to dark ink when the studio goes white
      const t3 = this.texts.auraFinal;
      if (t3 && t3.dark) t3.uniforms.uColor.value.copy(t3.base).lerp(t3.dark, this._studio.light);
    }

    /* ── optics ───────────────────────────────────────────── */
    this.post.setCamera(camera);
    this.post.apply(S.post, this.time);

    /* ── DOM ──────────────────────────────────────────────── */
    ui.setChrome(S.dom.chrome > 0.5);
    ui.setHint(S.dom.hint > 0.5);
    ui.setLight(S.light.mode);
    ui.moment('presents', S.dom.presents[0], S.dom.presents[1], 0.22);
    ui.moment('core', S.dom.core[0], S.dom.core[1], 0.14);
    ui.moment('material', S.dom.material[0], S.dom.material[1], 0.18);
    ui.moment('final', S.dom.final[0], S.dom.final[1], 0.20);
    ui.setExplore(S.dom.explore);
    if (this.interactive) {
      const mw = MATERIAL_WORDS[this.livePreset] || MATERIAL_WORDS.titanium;
      ui.setMaterialWord(mw[0], mw[1]);
      ui.moment('material', 1, 0, 0.18);
    } else {
      ui.setMaterialWord(S.dom.word, S.dom.sub);
    }
    ui.readouts(p, this.camera.fov, camera.position, this.state.seg === 'core' ? '40.0 MM' : '146 PARTS');
    ui.tickCursor(dt);

    // tracked labels
    const items = S.labels.map(l => ({
      text: l.text, sub: l.sub, side: l.side, dy: l.dy, o: l.o,
      world: typeof l.anchor === 'string' ? hp.anchor(l.anchor) : l.anchor,
    }));
    ui.labelsFrame(items, camera, w, h);
  }
}

/* ═══════════════════════════════════════════════════════════════ */
const aura = new Aura();
aura.boot().then(() => aura.start()).catch((e) => {
  console.error(e);
  const s = document.getElementById('lstat');
  if (s) s.textContent = 'WEBGL UNAVAILABLE';
});
