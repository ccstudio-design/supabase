// ── AURA ONE · virtual scroll. the film's only input. ────────────
import { clamp, sat } from './utils.js';

const LENGTH = 18500;
const LAMBDA = 5.2;
const LOCK_AT = 0.985;

export class Scroll {
  constructor(opts = {}) {
    this.length = opts.length ?? LENGTH;
    this.current = 0;
    this.target = 0;
    this.velocity = 0;
    this.locked = false;
    this.enabled = true;
    this._touchY = 0;
    this._dragging = false;

    this._onWheel = this._onWheel.bind(this);
    this._onKey = this._onKey.bind(this);

    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('keydown', this._onKey, { passive: false });

    window.addEventListener('touchstart', (e) => {
      if (e.touches.length) this._touchY = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!e.touches.length || !this.enabled) return;
      const y = e.touches[0].clientY;
      const d = (this._touchY - y) * 2.1;
      this._touchY = y;
      this.push(d);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });

    if (opts.rail) this._bindRail(opts.rail);
  }

  _onWheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    let d = e.deltaY;
    if (e.deltaMode === 1) d *= 16;          // lines
    else if (e.deltaMode === 2) d *= window.innerHeight; // pages
    d = clamp(d, -180, 180);
    this.push(d);
  }

  _onKey(e) {
    if (!this.enabled) return;
    const k = e.key;
    let d = 0;
    if (k === 'ArrowDown') d = 260;
    else if (k === 'ArrowUp') d = -260;
    else if (k === 'PageDown') d = 920;
    else if (k === 'PageUp') d = -920;
    else if (k === ' ' || k === 'Spacebar') d = e.shiftKey ? -820 : 820;
    else if (k === 'Home') { this.target = 0; e.preventDefault(); return; }
    else if (k === 'End') { this.target = this.length; e.preventDefault(); return; }
    else return;
    e.preventDefault();
    this.push(d);
  }

  push(d) {
    // at the end the film locks; only an upward gesture releases it
    if (this.locked && d > 0) return;
    this.target = clamp(this.target + d, 0, this.length);
  }

  _bindRail(rail) {
    const scrub = (e) => {
      const r = rail.getBoundingClientRect();
      const t = sat((e.clientY - r.top) / r.height);
      this.target = t * this.length;
      if (t < LOCK_AT) this.locked = false;
    };
    rail.addEventListener('pointerdown', (e) => {
      this._dragging = true;
      rail.setPointerCapture(e.pointerId);
      scrub(e);
      e.preventDefault();
    });
    rail.addEventListener('pointermove', (e) => { if (this._dragging) scrub(e); });
    const up = (e) => {
      if (!this._dragging) return;
      this._dragging = false;
      try { rail.releasePointerCapture(e.pointerId); } catch (_) { }
    };
    rail.addEventListener('pointerup', up);
    rail.addEventListener('pointercancel', up);
  }

  seek(p, instant = false) {
    this.target = sat(p) * this.length;
    if (instant) { this.current = this.target; this.velocity = 0; }
  }

  update(dt) {
    const prev = this.current;
    const k = Math.exp(-LAMBDA * Math.min(dt, 0.1));
    this.current = this.target + (this.current - this.target) * k;
    if (Math.abs(this.target - this.current) < 0.02) this.current = this.target;
    this.velocity = (this.current - prev) / Math.max(dt, 1e-4) / this.length;
    const p = this.current / this.length;
    this.locked = p >= LOCK_AT;
    return p;
  }

  get p() { return this.current / this.length; }
}

export { LOCK_AT };
