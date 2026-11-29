// A small zoomable canvas chart. Handles very large sorted point series by min/max decimation.
import { cssVar } from './common.js';

function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}
function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }

export class Chart {
  /**
   * opts: {xLabel, yLabel, xFormat(v), yFormat(v), tipFormat(series, i), onClick(series, i), onView(view),
   *        onBrush(x0, x1), xMin, xMax (pan limits), yZoom (allow y zoom), ariaLabel}
   */
  constructor(box, opts = {}) {
    this.box = box; this.o = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', opts.ariaLabel || 'Chart');
    this.canvas.tabIndex = 0;
    this.tip = document.createElement('div'); this.tip.className = 'tooltip';
    box.append(this.canvas, this.tip);
    this.series = []; this.annotations = [];
    this.view = null; this.home = null; this.mode = 'pan';
    this.pad = { l: 58, r: 12, t: 12, b: 34 };
    this.pointers = new Map();
    this._bind();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(box);
    window.addEventListener('themechange', () => this.draw());
  }

  setSeries(series, { keepView = false } = {}) {
    this.series = series;
    if (!keepView || !this.view) this.fit();
    this.draw();
  }
  setAnnotations(a) { this.annotations = a || []; this.draw(); }

  fit() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of this.series) {
      if (s.noFit) continue;
      const xs = s.x; if (!xs || !xs.length) continue;
      x0 = Math.min(x0, xs[0]); x1 = Math.max(x1, xs[xs.length - 1]);
      const ys = [s.y, s.lo, s.hi].filter(Boolean);
      for (const arr of ys) for (let i = 0; i < arr.length; i++) { const v = arr[i]; if (Number.isFinite(v)) { if (v < y0) y0 = v; if (v > y1) y1 = v; } }
    }
    if (!Number.isFinite(x0)) { x0 = 0; x1 = 1; y0 = 0; y1 = 1; }
    if (this.o.yFixed) [y0, y1] = this.o.yFixed;
    const py = (y1 - y0) * 0.06 || 1;
    if (x1 === x0) { x0 -= 1; x1 += 1; }
    this.home = { x0, x1, y0: this.o.yFixed ? y0 : y0 - py, y1: this.o.yFixed ? y1 : y1 + py };
    this.view = { ...this.home };
  }
  setView(v, notify = true) {
    this.view = { ...this.view, ...v };
    this.draw();
    if (notify && this.o.onView) this.o.onView(this.view);
  }
  reset() { this.view = { ...this.home }; this.draw(); if (this.o.onView) this.o.onView(this.view); }

  // ---------------------------------------------------------------- geometry
  get w() { return this.box.clientWidth; }
  get h() { return this.box.clientHeight; }
  px(x) { const v = this.view; return this.pad.l + (x - v.x0) / (v.x1 - v.x0) * (this.w - this.pad.l - this.pad.r); }
  py(y) { const v = this.view; return this.h - this.pad.b - (y - v.y0) / (v.y1 - v.y0) * (this.h - this.pad.t - this.pad.b); }
  ix(px) { const v = this.view; return v.x0 + (px - this.pad.l) / (this.w - this.pad.l - this.pad.r) * (v.x1 - v.x0); }
  iy(py) { const v = this.view; return v.y0 + (this.h - this.pad.b - py) / (this.h - this.pad.t - this.pad.b) * (v.y1 - v.y0); }

  // ---------------------------------------------------------------- drawing
  draw() {
    if (!this.view) return;
    const dpr = window.devicePixelRatio || 1, W = this.w, Hh = this.h;
    if (!W || !Hh) return;
    const c = this.canvas;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, Hh);
    const fg = cssVar('--fg'), muted = cssVar('--muted'), line = cssVar('--line');
    const v = this.view, P = this.pad;
    g.font = '11.5px Inter, system-ui, sans-serif';
    // grid + ticks
    const xs = niceStep(v.x1 - v.x0, Math.max(3, W / 110)), ys = niceStep(v.y1 - v.y0, Math.max(3, Hh / 55));
    g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = muted;
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let x = Math.ceil(v.x0 / xs) * xs; x <= v.x1; x += xs) {
      const X = Math.round(this.px(x)) + 0.5;
      g.globalAlpha = 0.5; g.beginPath(); g.moveTo(X, P.t); g.lineTo(X, Hh - P.b); g.stroke(); g.globalAlpha = 1;
      g.fillText(this.o.xFormat ? this.o.xFormat(x, xs) : String(+x.toFixed(6)), X, Hh - P.b + 6);
    }
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let y = Math.ceil(v.y0 / ys) * ys; y <= v.y1; y += ys) {
      const Y = Math.round(this.py(y)) + 0.5;
      g.globalAlpha = Math.abs(y) < ys / 1e6 ? 1 : 0.5; g.beginPath(); g.moveTo(P.l, Y); g.lineTo(W - P.r, Y); g.stroke(); g.globalAlpha = 1;
      g.fillText(this.o.yFormat ? this.o.yFormat(y, ys) : String(+y.toFixed(6)), P.l - 6, Y);
    }
    if (this.o.yLabel) {
      g.save(); g.translate(12, (P.t + Hh - P.b) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillStyle = muted; g.fillText(this.o.yLabel, 0, 0); g.restore();
    }
    g.save();
    g.beginPath(); g.rect(P.l, P.t, W - P.l - P.r, Hh - P.t - P.b); g.clip();
    for (const a of this.annotations) this._drawAnnotation(g, a, fg);
    for (const s of this.series) this._drawSeries(g, s);
    if (this.brush) {
      g.fillStyle = cssVar('--gold'); g.globalAlpha = 0.18;
      const a = this.px(this.brush.x0), b = this.px(this.brush.x1);
      g.fillRect(Math.min(a, b), P.t, Math.abs(b - a), Hh - P.t - P.b); g.globalAlpha = 1;
    }
    g.restore();
  }

  _drawAnnotation(g, a, fg) {
    const v = this.view, P = this.pad, W = this.w, Hh = this.h;
    g.save();
    g.strokeStyle = a.color || fg; g.fillStyle = a.color || fg; g.lineWidth = a.width || 1;
    if (a.dash) g.setLineDash(a.dash);
    if (a.type === 'hline') { const Y = this.py(a.y); g.globalAlpha = a.alpha ?? 0.8; g.beginPath(); g.moveTo(P.l, Y); g.lineTo(W - P.r, Y); g.stroke(); if (a.label) { g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(a.label, P.l + 4, Y - 2); } }
    if (a.type === 'vline') { const X = this.px(a.x); g.globalAlpha = a.alpha ?? 0.8; g.beginPath(); g.moveTo(X, P.t); g.lineTo(X, Hh - P.b); g.stroke(); if (a.label) { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(a.label, X + 3, P.t + 2 + (a.labelRow || 0) * 14); } }
    if (a.type === 'xspan') { g.globalAlpha = a.alpha ?? 0.12; g.fillRect(this.px(a.x0), P.t, this.px(a.x1) - this.px(a.x0), Hh - P.t - P.b); if (a.label) { g.globalAlpha = 0.9; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(a.label, this.px(a.x0) + 4, P.t + 4); } }
    if (a.type === 'yspan') { g.globalAlpha = a.alpha ?? 0.12; g.fillRect(P.l, this.py(a.y1), W - P.l - P.r, this.py(a.y0) - this.py(a.y1)); if (a.label) { g.globalAlpha = 0.9; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText(a.label, W - P.r - 4, this.py(a.y1) + 3); } }
    g.restore();
    void v;
  }

  _range(s) {
    const v = this.view;
    const i0 = Math.max(0, lowerBound(s.x, v.x0) - 1), i1 = Math.min(s.x.length, lowerBound(s.x, v.x1) + 1);
    return [i0, i1];
  }

  _drawSeries(g, s) {
    if (s.hidden || !s.x || !s.x.length) return;
    const color = s.color || cssVar('--gold');
    const [i0, i1] = this._range(s);
    const n = i1 - i0;
    const plotW = this.w - this.pad.l - this.pad.r;
    g.save();
    g.globalAlpha = s.alpha ?? 1;
    if (s.type === 'band') {
      g.fillStyle = color; g.globalAlpha = s.alpha ?? 0.22;
      g.beginPath();
      const step = Math.max(1, Math.floor(n / (plotW * 2)));
      for (let i = i0; i < i1; i += step) { const X = this.px(s.x[i]), Y = this.py(s.hi[i]); i === i0 ? g.moveTo(X, Y) : g.lineTo(X, Y); }
      for (let i = i1 - 1; i >= i0; i -= step) g.lineTo(this.px(s.x[i]), this.py(s.lo[i]));
      g.closePath(); g.fill();
    } else if (s.type === 'line') {
      g.strokeStyle = color; g.lineWidth = s.width || 1.6;
      if (s.dash) g.setLineDash(s.dash);
      g.beginPath();
      if (n > plotW * 3) { // min/max per pixel column
        let col = -1, mn = 0, mx = 0, first = true;
        for (let i = i0; i < i1; i++) {
          const X = Math.floor(this.px(s.x[i])), y = s.y[i];
          if (!Number.isFinite(y)) continue;
          if (X !== col) {
            if (col >= 0) { if (first) { g.moveTo(col, this.py(mn)); first = false; } g.lineTo(col, this.py(mn)); g.lineTo(col, this.py(mx)); }
            col = X; mn = mx = y;
          } else { if (y < mn) mn = y; if (y > mx) mx = y; }
        }
        if (col >= 0) { g.lineTo(col, this.py(mn)); g.lineTo(col, this.py(mx)); }
      } else {
        let pen = false;
        for (let i = i0; i < i1; i++) {
          const y = s.y[i];
          if (!Number.isFinite(y)) { pen = false; continue; }
          const X = this.px(s.x[i]), Y = this.py(y);
          if (!pen) { g.moveTo(X, Y); pen = true; } else g.lineTo(X, Y);
        }
      }
      g.stroke();
    } else if (s.type === 'bars') {
      g.fillStyle = color;
      const bw = Math.max(1, Math.abs(this.px(s.x[0] + (s.barWidth || 1)) - this.px(s.x[0])) * 0.8);
      for (let i = i0; i < i1; i++) {
        const X = this.px(s.x[i]), Y = this.py(s.y[i]), Y0 = this.py(0);
        g.fillRect(X - bw / 2, Math.min(Y, Y0), bw, Math.abs(Y0 - Y));
      }
    } else { // points
      g.fillStyle = color;
      if (n > plotW * 4) {
        // vertical min/max strokes per pixel column, drawn as thin rects
        let col = -1, mn = 0, mx = 0;
        const flush = () => { if (col >= 0) { const a = this.py(mx), b = this.py(mn); g.fillRect(col, a, 1, Math.max(1, b - a)); } };
        for (let i = i0; i < i1; i++) {
          const y = s.y[i]; if (!Number.isFinite(y)) continue;
          const X = Math.floor(this.px(s.x[i]));
          if (X !== col) { flush(); col = X; mn = mx = y; } else { if (y < mn) mn = y; if (y > mx) mx = y; }
        }
        flush();
      } else {
        const r = s.radius || (n < plotW / 3 ? 2.6 : 1.6);
        for (let i = i0; i < i1; i++) {
          const y = s.y[i]; if (!Number.isFinite(y)) continue;
          if (s.colorFn) g.fillStyle = s.colorFn(i) || color;
          g.beginPath(); g.arc(this.px(s.x[i]), this.py(y), r, 0, 6.2832); g.fill();
        }
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------- interaction
  nearest(px, py) {
    let best = null, bd = 24 * 24;
    for (const s of this.series) {
      if (!s.hover || s.hidden || !s.x || !s.y) continue;
      const xv = this.ix(px);
      const i = lowerBound(s.x, xv);
      const spanPx = 30, dx = (this.view.x1 - this.view.x0) * spanPx / (this.w - this.pad.l - this.pad.r);
      const a = lowerBound(s.x, xv - dx), b = Math.min(s.x.length, lowerBound(s.x, xv + dx) + 1);
      const lim = 4000; // cap the scan
      const step = Math.max(1, Math.floor((b - a) / lim));
      for (let j = Math.max(0, a); j < b; j += step) {
        if (!Number.isFinite(s.y[j])) continue;
        const ddx = this.px(s.x[j]) - px, ddy = this.py(s.y[j]) - py, d = ddx * ddx + ddy * ddy;
        if (d < bd) { bd = d; best = { s, i: j }; }
      }
      void i;
    }
    return best;
  }

  _bind() {
    const c = this.canvas;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [x, y] = pos(e); const f = Math.exp(e.deltaY * 0.0015);
      const v = this.view;
      if (e.shiftKey && this.o.yZoom !== false) {
        const yv = this.iy(y);
        this.setView({ y0: yv - (yv - v.y0) * f, y1: yv + (v.y1 - yv) * f });
      } else {
        const xv = this.ix(x);
        this._setX(xv - (xv - v.x0) * f, xv + (v.x1 - xv) * f);
      }
    }, { passive: false });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const p = pos(e);
      this.pointers.set(e.pointerId, p);
      this.dragStart = { p, view: { ...this.view }, moved: false, t: Date.now() };
      if (this.mode === 'brush' && this.pointers.size === 1) this.brush = { x0: this.ix(p[0]), x1: this.ix(p[0]) };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.abs(a[0] - b[0]) || 1, mid: this.ix((a[0] + b[0]) / 2), view: { ...this.view } };
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pos(e);
      if (!this.pointers.has(e.pointerId)) { this._hover(p); return; }
      this.pointers.set(e.pointerId, p);
      const ds = this.dragStart;
      if (Math.abs(p[0] - ds.p[0]) + Math.abs(p[1] - ds.p[1]) > 4) ds.moved = true;
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.abs(a[0] - b[0]) || 1, f = this.pinch.d / d, v = this.pinch.view, m = this.pinch.mid;
        this._setX(m - (m - v.x0) * f, m + (v.x1 - m) * f);
        return;
      }
      if (this.mode === 'brush' && this.brush) { this.brush.x1 = this.ix(p[0]); this.draw(); return; }
      const v = ds.view, dxv = (p[0] - ds.p[0]) / (this.w - this.pad.l - this.pad.r) * (v.x1 - v.x0);
      const dyv = (p[1] - ds.p[1]) / (this.h - this.pad.t - this.pad.b) * (v.y1 - v.y0);
      this._setX(v.x0 - dxv, v.x1 - dxv, false);
      if (this.o.yZoom !== false) this.view.y0 = v.y0 + dyv, this.view.y1 = v.y1 + dyv;
      this.draw();
    });
    const up = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      const ds = this.dragStart;
      if (this.mode === 'brush' && this.brush) {
        const { x0, x1 } = this.brush;
        if (Math.abs(this.px(x1) - this.px(x0)) > 6 && this.o.onBrush) this.o.onBrush(Math.min(x0, x1), Math.max(x0, x1));
        else this.brush = null;
        this.draw();
        return;
      }
      if (ds && !ds.moved && this.pointers.size === 0) {
        const near = this.nearest(...pos(e));
        if (near && this.o.onClick) this.o.onClick(near.s, near.i);
      } else if (this.o.onView) this.o.onView(this.view);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.tip.style.display = 'none'; });
    c.addEventListener('dblclick', () => this.reset());
    c.addEventListener('keydown', (e) => {
      const v = this.view, span = v.x1 - v.x0;
      if (e.key === 'ArrowLeft') this._setX(v.x0 - span * 0.1, v.x1 - span * 0.1);
      else if (e.key === 'ArrowRight') this._setX(v.x0 + span * 0.1, v.x1 + span * 0.1);
      else if (e.key === '+' || e.key === '=') this._setX(v.x0 + span * 0.15, v.x1 - span * 0.15);
      else if (e.key === '-') this._setX(v.x0 - span * 0.2, v.x1 + span * 0.2);
      else if (e.key === '0') this.reset();
      else return;
      e.preventDefault();
    });
  }

  _setX(x0, x1, notify = true) {
    const lo = this.o.xMin ?? -Infinity, hi = this.o.xMax ?? Infinity;
    const span = Math.min(x1 - x0, hi - lo);
    if (x0 < lo) { x0 = lo; x1 = lo + span; }
    if (x1 > hi) { x1 = hi; x0 = hi - span; }
    if (span < (this.o.minSpan || 1e-9)) return;
    this.view.x0 = x0; this.view.x1 = x1;
    this.draw();
    if (notify && this.o.onView) { clearTimeout(this._vt); this._vt = setTimeout(() => this.o.onView(this.view), 150); }
  }

  _hover([x, y]) {
    const near = this.nearest(x, y);
    if (!near || !this.o.tipFormat) { this.tip.style.display = 'none'; return; }
    this.tip.innerHTML = this.o.tipFormat(near.s, near.i);
    this.tip.style.display = 'block';
    const tw = this.tip.offsetWidth, X = this.px(near.s.x[near.i]), Y = this.py(near.s.y[near.i]);
    this.tip.style.left = `${Math.min(this.w - tw - 4, Math.max(4, X + 10))}px`;
    this.tip.style.top = `${Math.max(4, Y - 40)}px`;
  }
}

/** Format a decimal year for axes. */
export function yearTick(era = 'bce') {
  return (y, step) => {
    const v = Math.round(y);
    if (step < 1) return y.toFixed(1);
    if (era === 'astro') return String(v);
    return v <= 0 ? `${1 - v} BCE` : String(v);
  };
}
