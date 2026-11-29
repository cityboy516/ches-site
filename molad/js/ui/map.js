// Equirectangular world map on a canvas: land, graticule, meridian lines, bands, grids and markers.
import { cssVar } from './common.js';

let landPromise = null;
export function loadLand() {
  if (!landPromise) landPromise = fetch(new URL('../../assets/data/land-110m.json', import.meta.url)).then((r) => r.json()).then((j) => j.rings);
  return landPromise;
}

export class WorldMap {
  constructor(box, opts = {}) {
    this.box = box; this.o = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', opts.ariaLabel || 'World map');
    this.tip = document.createElement('div'); this.tip.className = 'tooltip';
    box.append(this.canvas, this.tip);
    this.layers = { lines: [], bands: [], curves: [], markers: [], grid: null, trail: [] };
    this.rings = null;
    loadLand().then((r) => { this.rings = r; this.draw(); });
    new ResizeObserver(() => this.draw()).observe(box);
    window.addEventListener('themechange', () => this.draw());
    this.canvas.addEventListener('pointermove', (e) => this._hover(e));
    this.canvas.addEventListener('pointerleave', () => { this.tip.style.display = 'none'; });
    this.canvas.addEventListener('click', (e) => {
      const m = this._markerAt(e);
      if (m) { this._showTip(m, e); return; }
      if (this.o.onClick) { const [lon, lat] = this._lonlat(e); this.o.onClick(lon, lat); }
    });
  }
  set(layers) { Object.assign(this.layers, layers); this.draw(); }
  X(lon) { return (lon + 180) / 360 * this.box.clientWidth; }
  Y(lat) { return (90 - lat) / 180 * this.box.clientHeight; }
  _lonlat(e) { const r = this.canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 360 - 180, 90 - (e.clientY - r.top) / r.height * 180]; }

  draw() {
    const W = this.box.clientWidth, H = this.box.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!W || !H) return;
    const c = this.canvas;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    g.fillStyle = light ? '#cfe0ef' : '#0d1a33'; g.fillRect(0, 0, W, H);
    const L = this.layers;
    // grid overlay (e.g. visibility zones) under the land outline
    if (L.grid) this._drawGrid(g, L.grid);
    if (this.rings) {
      g.fillStyle = L.grid ? 'rgba(0,0,0,0)' : (light ? '#efe3c4' : '#2b3550');
      g.strokeStyle = light ? '#8d7a52' : '#6b7aa6'; g.lineWidth = 0.7;
      for (const r of this.rings) {
        g.beginPath();
        for (let i = 0; i < r.length; i += 2) { const x = this.X(r[i]), y = this.Y(r[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath();
        if (!L.grid) g.fill();
        g.stroke();
      }
    }
    // graticule
    g.strokeStyle = light ? 'rgba(60,50,20,.25)' : 'rgba(180,190,230,.16)'; g.lineWidth = 1;
    g.fillStyle = light ? '#5d5236' : '#9aa6c8'; g.font = '10.5px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = Math.round(this.X(lon)) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      if (lon % 30 === 0 && lon > -180 && lon < 180 && W > 420) g.fillText(`${Math.abs(lon)}°${lon < 0 ? 'W' : lon > 0 ? 'E' : ''}`, x, H - 2);
    }
    for (let lat = -60; lat <= 60; lat += 30) { const y = Math.round(this.Y(lat)) + 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // date line emphasis
    g.strokeStyle = light ? 'rgba(150,40,20,.5)' : 'rgba(255,140,120,.45)'; g.setLineDash([4, 4]);
    for (const lon of (L.dateLines || [-180, 180])) { const x = this.X(lon); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    g.setLineDash([]);
    // bands
    for (const b of L.bands) {
      const a = Math.max(-180, b.lon - b.half), z = Math.min(180, b.lon + b.half);
      if (z <= a) continue;
      g.fillStyle = b.color; g.globalAlpha = b.alpha ?? 0.22;
      g.fillRect(this.X(a), 0, this.X(z) - this.X(a), H);
      g.globalAlpha = 1;
    }
    // trail
    for (const t of L.trail) {
      g.strokeStyle = t.color; g.globalAlpha = t.alpha; g.lineWidth = 1.5;
      const x = this.X(t.lon); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }
    g.globalAlpha = 1;
    // curves (topocentric)
    for (const cv of L.curves) {
      g.strokeStyle = cv.color; g.lineWidth = cv.width || 2.5; g.setLineDash(cv.dash || []);
      for (const seg of cv.segments) {
        g.beginPath();
        seg.forEach(([lon, lat], i) => { const x = this.X(lon), y = this.Y(lat); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.stroke();
      }
      g.setLineDash([]);
    }
    // lines
    for (const ln of L.lines) {
      const x = this.X(ln.lon);
      g.save();
      g.shadowColor = ln.color; g.shadowBlur = ln.glow ? 10 : 0;
      g.strokeStyle = ln.color; g.lineWidth = ln.width || 2.5; g.setLineDash(ln.dash || []);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      g.restore();
      if (ln.label) {
        g.font = '600 12px Inter, system-ui, sans-serif'; g.textBaseline = 'top';
        const tw = g.measureText(ln.label).width;
        const right = x + tw + 10 < W;
        g.textAlign = right ? 'left' : 'right';
        const lx = right ? x + 5 : x - 5, ly = 6 + (ln.row || 0) * 18;
        g.fillStyle = light ? 'rgba(255,250,240,.85)' : 'rgba(10,15,31,.75)';
        g.fillRect(right ? lx - 2 : lx - tw - 2, ly - 1, tw + 4, 16);
        g.fillStyle = ln.color; g.fillText(ln.label, lx, ly);
      }
    }
    // markers
    g.font = '11px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
    for (const m of L.markers) {
      const x = this.X(m.lon), y = this.Y(m.lat);
      g.fillStyle = light ? '#7a1f10' : '#ffe2a8'; g.strokeStyle = light ? '#fff' : '#111'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, 3.6, 0, 6.283); g.fill(); g.stroke();
      if (m.label && W > 520) { g.textAlign = m.labelLeft ? 'right' : 'left'; g.fillText(m.label, m.labelLeft ? x - 6 : x + 6, y + (m.dy || 0)); }
    }
  }

  _drawGrid(g, G) {
    // G: {lat0, lon0, dlat, dlon, nLat, nLon, colour(i, j) → css colour or null}
    const W = this.box.clientWidth, H = this.box.clientHeight;
    for (let i = 0; i < G.nLat; i++) {
      for (let j = 0; j < G.nLon; j++) {
        const col = G.colour(i, j);
        if (!col) continue;
        const lat = G.lat0 + i * G.dlat, lon = G.lon0 + j * G.dlon;
        const x0 = this.X(lon - G.dlon / 2), x1 = this.X(lon + G.dlon / 2), y0 = this.Y(lat + G.dlat / 2), y1 = this.Y(lat - G.dlat / 2);
        g.fillStyle = col; g.fillRect(Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0) + 1, Math.ceil(y1 - y0) + 1);
      }
    }
    void W; void H;
  }

  _markerAt(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return this.layers.markers.find((m) => Math.hypot(this.X(m.lon) - x, this.Y(m.lat) - y) < 12);
  }
  _showTip(m, e) {
    const r = this.canvas.getBoundingClientRect();
    this.tip.innerHTML = `<b>${m.name}</b><br>${m.note || ''}`;
    this.tip.style.whiteSpace = 'normal'; this.tip.style.maxWidth = '240px';
    this.tip.style.display = 'block';
    this.tip.style.left = `${Math.min(r.width - 250, Math.max(4, e.clientX - r.left + 10))}px`;
    this.tip.style.top = `${Math.max(4, e.clientY - r.top - 50)}px`;
  }
  _hover(e) {
    const m = this._markerAt(e);
    if (m) this._showTip(m, e);
    else if (this.o.hoverText) {
      const [lon, lat] = this._lonlat(e);
      const t = this.o.hoverText(lon, lat);
      if (!t) { this.tip.style.display = 'none'; return; }
      const r = this.canvas.getBoundingClientRect();
      this.tip.innerHTML = t; this.tip.style.display = 'block';
      this.tip.style.left = `${Math.min(r.width - 200, Math.max(4, e.clientX - r.left + 12))}px`;
      this.tip.style.top = `${Math.max(4, e.clientY - r.top - 44)}px`;
    } else this.tip.style.display = 'none';
  }
}

/** Short colour helpers */
export const GOLD = () => cssVar('--gold');
export const BLUE = () => cssVar('--blue');
