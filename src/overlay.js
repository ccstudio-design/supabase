// ── AURA ONE · DOM chrome, tracked technical labels, cursor ──────
import * as THREE from 'three';
import { sat, outQuint, mix } from './utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);

export const CHAPTERS = [
  { p: 0.000, name: '01 DARKNESS' },
  { p: 0.055, name: '02 REVEAL' },
  { p: 0.165, name: '03 MACRO' },
  { p: 0.330, name: '04 EXPLODED VIEW' },
  { p: 0.455, name: '05 FLY THROUGH' },
  { p: 0.540, name: '06 THE CORE' },
  { p: 0.620, name: '07 REASSEMBLY' },
  { p: 0.700, name: '08 ONE FORM' },
  { p: 0.830, name: '09 FROM NOTHING' },
  { p: 0.935, name: '10 AURA ONE' },
];

const LABEL_SLOTS = 5;

export class Overlay {
  constructor() {
    this.ui = $('ui');
    this.hud = $('hud');
    this.hint = $('hint');
    this.rail = $('rail');
    this.railMark = $('railMark');
    this.railPct = $('railPct');
    this.railTicks = $('railTicks');
    this.chapterEl = $('chapter');
    this.roT = $('roT');
    this.roCam = $('roCam');
    this.roXY = $('roXY');
    this.roD = $('roD');
    this.explore = $('explore');
    this.picker = $('picker');
    this.leaders = $('leaders');
    this.labelHost = $('labels');
    this.matWord = $('matWord');
    this.matSub = $('matSub');
    this.cursor = $('cursor');

    this.moments = {
      presents: this._mom('momPresents'),
      core: this._mom('momCore'),
      material: this._mom('momMaterial'),
      final: this._mom('momFinal'),
    };

    // rail ticks
    for (const c of CHAPTERS) {
      const i = document.createElement('i');
      i.style.top = `${c.p * 100}%`;
      this.railTicks.appendChild(i);
    }
    this.tickEls = [...this.railTicks.children];

    // label slots
    this.labels = [];
    for (let i = 0; i < LABEL_SLOTS; i++) {
      const el = document.createElement('div');
      el.className = 'lab';
      el.innerHTML = '<b></b><i></i>';
      el.style.opacity = '0';
      this.labelHost.appendChild(el);

      const g = document.createElementNS(SVG_NS, 'g');
      const path = document.createElementNS(SVG_NS, 'path');
      const circ = document.createElementNS(SVG_NS, 'circle');
      circ.setAttribute('r', '3.4');
      const l1 = document.createElementNS(SVG_NS, 'line');
      const l2 = document.createElementNS(SVG_NS, 'line');
      g.append(path, circ, l1, l2);
      g.setAttribute('opacity', '0');
      this.leaders.appendChild(g);

      this.labels.push({ el, g, path, circ, l1, l2, b: el.querySelector('b'), i: el.querySelector('i') });
    }

    this._v = new THREE.Vector3();
    this._light = 0;
    this._cx = window.innerWidth / 2;
    this._cy = window.innerHeight / 2;
    this._cxs = this._cx; this._cys = this._cy;

    this._bindCursor();
  }

  _mom(id) {
    const root = $(id);
    return { root, lines: [...root.querySelectorAll('.ln > span')] };
  }

  _bindCursor() {
    const c = this.cursor;
    window.addEventListener('pointermove', (e) => {
      this._cx = e.clientX; this._cy = e.clientY;
      c.classList.add('on');
      const t = e.target;
      const hov = !!(t && t.closest && t.closest('button, .rail'));
      c.classList.toggle('hov', hov);
    }, { passive: true });
    window.addEventListener('pointerdown', () => c.classList.add('drag'));
    window.addEventListener('pointerup', () => c.classList.remove('drag'));
    window.addEventListener('pointerleave', () => c.classList.remove('on'));
  }

  tickCursor(dt) {
    const k = 1 - Math.exp(-26 * dt);
    this._cxs += (this._cx - this._cxs) * k;
    this._cys += (this._cy - this._cys) * k;
    this.cursor.style.transform = `translate3d(${this._cxs}px, ${this._cys}px, 0)`;
  }

  /* ── typographic moments ─────────────────────────────────── */
  moment(name, reveal, exit, stagger = 0.16) {
    const m = this.moments[name];
    if (!m) return;
    const n = m.lines.length;
    const span = 1 - stagger * (n - 1);
    for (let i = 0; i < n; i++) {
      const d = i * stagger;
      const a = outQuint(sat((reveal - d) / span));
      const b = outQuint(sat((exit - d) / span));
      const y = (1 - a) * 105 - b * 105;
      m.lines[i].style.transform = `translate3d(0, ${y.toFixed(2)}%, 0)`;
    }
  }

  setMaterialWord(word, sub) {
    if (this.matWord.textContent !== word) this.matWord.textContent = word;
    if (this.matSub.textContent !== sub) this.matSub.textContent = sub;
  }

  /* ── chrome ──────────────────────────────────────────────── */
  setChrome(on) { this.hud.classList.toggle('on', on); this.rail.classList.toggle('on', on); }
  setHint(on) { this.hint.classList.toggle('on', on); }
  setLight(v) {
    const on = v > 0.5;
    if (on !== this._lightOn) { this._lightOn = on; this.ui.classList.toggle('light', on); }
  }
  setExplore(v) {
    this.explore.style.opacity = v.toFixed(3);
    this.explore.classList.toggle('on', v > 0.5);
  }
  setPicker(on) { this.picker.classList.toggle('on', on); }

  readouts(p, fov, cam, diameter) {
    this.roT.textContent = `T ${p.toFixed(3)}`;
    this.roCam.textContent = `CAM ${fov.toFixed(1)}`;
    this.roXY.textContent = `X ${cam.x.toFixed(2)} · Y ${cam.y.toFixed(2)}`;
    this.roD.textContent = `Ø ${diameter}`;
    let name = CHAPTERS[0].name, idx = 0;
    for (let i = 0; i < CHAPTERS.length; i++) if (p >= CHAPTERS[i].p) { name = CHAPTERS[i].name; idx = i; }
    if (this._chapter !== name) {
      this._chapter = name;
      this.chapterEl.textContent = name;
      this.tickEls.forEach((e, i) => e.classList.toggle('on', i === idx));
    }
    this.railMark.style.transform = `translate3d(0, ${(p * 100).toFixed(3)}%, 0)`;
    this.railPct.textContent = String(Math.round(p * 100)).padStart(2, '0');
  }

  /* ── tracked technical labels ────────────────────────────── */
  /**
   * items: [{ text, sub, world:Vector3, side:1|-1, o:0..1 }]
   */
  labelsFrame(items, camera, w, h) {
    for (let i = 0; i < LABEL_SLOTS; i++) {
      const L = this.labels[i];
      const it = items[i];
      if (!it || it.o <= 0.004) {
        if (L.el.style.opacity !== '0') { L.el.style.opacity = '0'; L.g.setAttribute('opacity', '0'); }
        continue;
      }
      const v = this._v.copy(it.world).project(camera);
      if (v.z > 1) { L.el.style.opacity = '0'; L.g.setAttribute('opacity', '0'); continue; }
      const px = (v.x * 0.5 + 0.5) * w;
      const py = (-v.y * 0.5 + 0.5) * h;

      const s = it.side ?? (px > w * 0.5 ? 1 : -1);
      const dx = 34, dy = (it.dy ?? -30), run = 52;
      const ex = px + s * dx, ey = py + dy;
      const fx = ex + s * run;
      L.path.setAttribute('d', `M ${px + s * 5} ${py - 4} L ${ex} ${ey} L ${fx} ${ey}`);
      L.circ.setAttribute('cx', px); L.circ.setAttribute('cy', py);
      L.l1.setAttribute('x1', px - 9); L.l1.setAttribute('y1', py);
      L.l1.setAttribute('x2', px - 5.4); L.l1.setAttribute('y2', py);
      L.l2.setAttribute('x1', px + 5.4); L.l2.setAttribute('y1', py);
      L.l2.setAttribute('x2', px + 9); L.l2.setAttribute('y2', py);

      L.b.textContent = it.text;
      L.i.textContent = it.sub || '';
      L.el.className = `lab ${s > 0 ? 'right' : 'left'}`;
      const lx = s > 0 ? fx + 8 : fx - 8;
      L.el.style.transform = `translate3d(${lx}px, ${ey - 20}px, 0) ${s > 0 ? '' : 'translateX(-100%)'}`;
      L.el.style.opacity = it.o.toFixed(3);
      L.g.setAttribute('opacity', it.o.toFixed(3));

      const dash = 260;
      L.path.style.strokeDasharray = dash;
      L.path.style.strokeDashoffset = String((1 - sat(it.o * 1.35)) * dash);
    }
  }

  loaded() {
    const l = $('loader');
    l.classList.add('out');
    setTimeout(() => l.remove(), 1300);
  }
}

export function setLoader(pct, status) {
  const f = $('lbarFill'), s = $('lstat');
  if (f) f.style.width = `${Math.round(pct * 100)}%`;
  if (s && status) s.textContent = status;
}
