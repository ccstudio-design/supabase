// ── AURA ONE · pose blending, material presets, physical wipes ────
import * as THREE from 'three';
import { buildHeadphone } from './headphone-build.js';
import { sat, inOutCubic, snap, mix, smoothstep } from './utils.js';

export const PRESETS = {
  signature: {
    band: 'titanium', cover: 'graphite', frame: 'titanium', shell: 'graphite',
    housing: 'graphite', bezel: 'titaniumPolished', hinge: 'ceramic',
    glass: 'glassSmoked', cushion: 'fabricBlack', ring: 'titanium',
  },
  titanium: {
    band: 'titaniumRaw', cover: 'titaniumRaw', frame: 'titaniumRaw', shell: 'titaniumRaw',
    housing: 'titaniumRaw', bezel: 'titaniumRaw', hinge: 'titaniumRaw',
    glass: 'glassSmoked', cushion: 'fabricSilver', ring: 'titaniumRaw',
  },
  ceramic: {
    band: 'ceramic', cover: 'ceramic', frame: 'ceramic', shell: 'ceramic',
    housing: 'ceramic', bezel: 'ceramicPolished', hinge: 'ceramic',
    glass: 'glassSmoked', cushion: 'fabricBlack', ring: 'ceramic',
  },
  transparent: {
    band: 'glassClear', cover: 'frosted', frame: 'titaniumPolished', shell: 'glassClear',
    housing: 'glassClear', bezel: 'titaniumPolished', hinge: 'titaniumPolished',
    glass: 'glassClear', cushion: 'frosted', ring: 'titaniumPolished',
  },
};

export const PRESET_NAMES = Object.keys(PRESETS);

const WIPE_TOP = 1.32, WIPE_BOTTOM = -1.12;

function scanTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0.00, 'rgba(255,255,255,0)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.35)');
  grd.addColorStop(0.50, 'rgba(255,255,255,1)');
  grd.addColorStop(0.58, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1.00, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export class Headphone {
  constructor(mats) {
    this.mats = mats;
    this.root = new THREE.Group();

    const { parts, G } = buildHeadphone();
    this.parts = parts;
    this.G = G;
    this.count = parts.length;

    // ── meshes ────────────────────────────────────────────────
    this.meshes = [];
    this.twins = [];
    this.exterior = [];

    for (const p of parts) {
      const m = new THREE.Mesh(p.geo, this._mat(p, 'signature', 'A'));
      m.name = p.name;
      m.castShadow = p.shadow;
      m.receiveShadow = p.shadow;
      m.matrixAutoUpdate = false;
      p.mesh = m;
      this.root.add(m);
      this.meshes.push(m);

      if (p.role) {
        const t = new THREE.Mesh(p.geo, this._mat(p, 'signature', 'B'));
        t.visible = false;
        t.matrixAutoUpdate = false;
        t.castShadow = false;
        p.twin = t;
        this.root.add(t);
        this.twins.push(t);
        this.exterior.push(p);
      }
    }

    // ── scan line ─────────────────────────────────────────────
    this.scan = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 0.062),
      new THREE.MeshBasicMaterial({
        map: scanTexture(), transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
        side: THREE.DoubleSide, toneMapped: false,
      })
    );
    this.scan.renderOrder = 60;
    this.scan.frustumCulled = false;
    this.scan.visible = false;
    this.root.add(this.scan);

    // ── clipping planes (shared, mutated per frame) ───────────
    this.planeLower = new THREE.Plane(new THREE.Vector3(0, -1, 0), WIPE_TOP);
    this.planeUpper = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WIPE_TOP);

    this.preset = 'signature';
    this.wipeFrom = null;
    this.wipeTo = null;
    this.wipeActive = false;
    this.wipeT = 0;

    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._tmp = new THREE.Vector3();
    this._tq = new THREE.Quaternion();

    this.time = 0;
  }

  _matKind(p, preset) {
    if (p.kind) return p.kind;
    return PRESETS[preset][p.role] || 'titanium';
  }

  _mat(p, preset, variant) {
    const group = p.core ? 'core' : 'body';
    return this.mats.get(this._matKind(p, preset), group, variant);
  }

  /** every preset material instantiated up front, then compiled */
  precompile(renderer, scene, camera) {
    for (const name of PRESET_NAMES) {
      for (const p of this.exterior) {
        this.mats.get(this._matKind(p, name), p.core ? 'core' : 'body', 'A');
        this.mats.get(this._matKind(p, name), p.core ? 'core' : 'body', 'B');
      }
    }
    const lower = [this.planeLower], upper = [this.planeUpper];
    for (const name of PRESET_NAMES) {
      for (const p of this.exterior) {
        p.mesh.material = this._mat(p, name, 'A');
        p.twin.material = this._mat(p, name, 'B');
        p.twin.visible = true;
      }
      // both halves of a wipe: clipped and unclipped
      for (const p of this.exterior) {
        p.mesh.material.clippingPlanes = lower;
        p.twin.material.clippingPlanes = upper;
      }
      renderer.compile(scene, camera);
      for (const p of this.exterior) {
        p.mesh.material.clippingPlanes = null;
        p.twin.material.clippingPlanes = null;
      }
      renderer.compile(scene, camera);
    }
    for (const p of this.exterior) p.twin.visible = false;
    this.setPreset('signature');
  }

  setPreset(name) {
    if (!PRESETS[name]) return;
    this.preset = name;
    this.wipeFrom = null;
    this.wipeActive = false;
    for (const p of this.exterior) {
      p.mesh.material = this._mat(p, name, 'A');
      p.twin.visible = false;
      p.mesh.material.clippingPlanes = null;
    }
    for (const p of this.parts) if (!p.role) p.mesh.material.clippingPlanes = null;
    this.scan.visible = false;
    this.scan.material.opacity = 0;
  }

  /** physical material change: a clipping-plane wipe sweeping top → bottom */
  setWipe(from, to, t) {
    // terminal branches must also tear down an in-flight wipe, in either direction
    if (t <= 0) { if (this.wipeActive || this.preset !== from) this.setPreset(from); return; }
    if (t >= 1) { if (this.wipeActive || this.preset !== to) this.setPreset(to); return; }

    if (this.wipeFrom !== from || this.wipeTo !== to) {
      // stay on `from` until the wipe completes, so the t >= 1 branch actually fires
      this.wipeFrom = from; this.wipeTo = to; this.preset = from;
      for (const p of this.exterior) {
        p.mesh.material = this._mat(p, from, 'A');
        p.twin.material = this._mat(p, to, 'B');
        p.twin.visible = true;
      }
      this.wipeActive = true;
      this.scan.visible = true;
    }

    const e = smoothstep(0, 1, t);
    const y = mix(WIPE_TOP, WIPE_BOTTOM, e);
    this.planeLower.constant = y;      // keeps y < scan  (old material)
    this.planeUpper.constant = -y;     // keeps y > scan  (new material)

    const lower = [this.planeLower], upper = [this.planeUpper];
    for (const p of this.exterior) {
      p.mesh.material.clippingPlanes = lower;
      p.twin.material.clippingPlanes = upper;
    }
    this.scan.position.y = y;
    this.scan.material.opacity = Math.sin(Math.PI * sat(t)) * 0.52 + 0.10;
  }

  faceScan(camera) {
    if (!this.scan.visible) return;
    this.scan.rotation.set(0, Math.atan2(camera.position.x, camera.position.z), 0);
  }

  /* ── pose ──────────────────────────────────────────────────── */
  /**
   * st: { E, S, core, floatAmt, bodyVisible, coreVisible }
   */
  applyPose(st, time) {
    this.time = time;
    const pos = this._p, quat = this._q, tmp = this._tmp, tq = this._tq;
    const E = st.E ?? 0, S = st.S ?? 0, C = st.core ?? 0;
    const fl = st.floatAmt ?? 0;

    for (const p of this.parts) {
      // rest → exploded, staggered
      const e = E > 0.0001 ? inOutCubic(sat((E - p.dE * 0.42) / 0.58)) : 0;
      if (e > 0) {
        pos.lerpVectors(p.restPos, p.expPos, e);
        quat.copy(p.restQuat).slerp(p.expQuat, e);
      } else {
        pos.copy(p.restPos); quat.copy(p.restQuat);
      }

      if (fl > 0.0001 && e > 0.001) {
        const w = time * 0.55 * p.float + p.seed * 12.0;
        pos.x += Math.sin(w) * 0.010 * e * fl;
        pos.y += Math.cos(w * 0.83 + 1.7) * 0.013 * e * fl;
        pos.z += Math.sin(w * 0.67 + 3.1) * 0.010 * e * fl;
      }

      // scattered → assembled
      if (S > 0.0001) {
        const a = snap(sat(((1 - S) - p.dS * 0.45) / 0.55));
        tmp.copy(pos);
        pos.lerpVectors(p.sctPos, tmp, a);
        tq.copy(p.sctQuat).slerp(quat, a);
        quat.copy(tq);
      }

      // → the core
      if (p.core && C > 0.0001 && p.corePos) {
        const c = inOutCubic(C);
        pos.lerp(p.corePos, c);
        quat.slerp(p.coreQuat, c);
      }

      p.mesh.matrix.compose(pos, quat, this._s);
      p.mesh.matrixWorldNeedsUpdate = true;
      p.wPos = p.wPos || new THREE.Vector3();
      p.wPos.copy(pos);
      if (p.twin) {
        p.twin.matrix.copy(p.mesh.matrix);
        p.twin.matrixWorldNeedsUpdate = true;
      }
    }
  }

  setVisibility(bodyVisible, coreVisible) {
    for (const p of this.parts) {
      const v = p.core ? coreVisible : bodyVisible;
      p.mesh.visible = v;
      if (p.twin) p.twin.visible = this.wipeActive && v;
    }
  }

  /** world position of a named part (for label tracking) */
  anchor(name, out) {
    const p = this.parts.find(x => x.name === name);
    out = out || new THREE.Vector3();
    if (!p) return out.set(0, 0, 0);
    return out.copy(p.wPos || p.restPos).applyMatrix4(this.root.matrixWorld);
  }
}
