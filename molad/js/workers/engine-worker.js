// Web Worker for the heavy sweeps. Messages: {type:'init', table, meta} and {type:'run', id, task, params}.
import { setConjunctionTable, trueConjTT, kForMolad } from '../engine/conj.js';
import { makeContext, runRule, seasonalRows, findBellyCandidates, firstVisibleEvening } from '../engine/rules.js';
import { makeWindowProvider, eveningCrescent, morningCrescent, sunsetUT, sunriseUT, PLACES } from '../engine/sky.js';
import { utFromTt, topocentricEcliptic } from '../engine/astro.js';
import { molad, monthsElapsed, yearMonthFromAbsolute, monthNames, JER_LON, monthStartRd as rdOfMonthStart } from '../engine/hebrew.js';
import { RD2JD } from '../engine/dates.js';

const tasks = {
  rule(p, progress) {
    const ctx = makeContext(p.ctx);
    return runRule(p, ctx, progress);
  },
  seasonal(p) {
    const ctx = makeContext(p.ctx);
    return seasonalRows(p.y0, p.y1, p.rule, ctx, p.step || 1);
  },
  belly(p, progress) {
    const ctx = makeContext(p.ctx);
    return findBellyCandidates(p, ctx, progress);
  },
  /** Visibility over a lat/lon grid for the evening (or morning) of a UT calendar date. */
  vismap(p, progress) {
    const { jd0, kind = 'evening', step = 2, dt = { model: 'em2006' } } = p;
    const stateAt = makeWindowProvider(jd0 - 0.7, jd0 + 1.8, dt.model, dt.opts, 10);
    const lats = [], lons = [];
    for (let lat = -60; lat <= 60 + 1e-9; lat += step) lats.push(lat);
    for (let lon = -180 + step / 2; lon < 180; lon += step) lons.push(lon);
    const q = new Float32Array(lats.length * lons.length), v = new Float32Array(lats.length * lons.length);
    const rd = Math.floor(jd0 - RD2JD);
    for (let i = 0; i < lats.length; i++) {
      for (let j = 0; j < lons.length; j++) {
        const lat = lats[i], lon = lons[j];
        let r;
        if (kind === 'evening') r = eveningCrescent(stateAt, sunsetUT(stateAt, rd, lat, lon), lat, lon);
        else r = morningCrescent(stateAt, sunriseUT(stateAt, rd, lat, lon), lat, lon);
        const idx = i * lons.length + j;
        if (!r) { q[idx] = NaN; v[idx] = NaN; } else if (r.q === null) { q[idx] = -9; v[idx] = -99; } else { q[idx] = r.q; v[idx] = r.v; }
      }
      progress((i + 1) / lats.length);
    }
    return { lats, lons, q, v, step };
  },
  /**
   * Topocentric meridian curve: for each latitude, the longitudes where the local mean time of the
   * topocentric conjunction equals the molad's clock value. dateLine: '180' or 'opposite'.
   */
  topo(p, progress) {
    const { m, dt = { model: 'em2006' }, dlat = 2.5, dlon = 2, dateLine = '180' } = p;
    const mo = molad(m);
    const M = mo.lmtRd + RD2JD; // the molad's clock reading, as a JD-like number
    const conjUT = utFromTt(trueConjTT(kForMolad(m)), dt.model, dt.opts);
    const stateAt = makeWindowProvider(conjUT - 0.3, conjUT + 0.3, dt.model, dt.opts, 5);
    const west = dateLine === 'opposite' ? JER_LON - 180 : -180, east = west + 360;
    const diff = (t, lat, lon) => {
      const s = stateAt(t);
      const tp = topocentricEcliptic(s.mLam, s.mBet, s.mDist, lat, lon, s.gast, s.eps);
      return ((tp.lambda - s.sLam + 540) % 360) - 180;
    };
    const topoConj = (lat, lon) => {
      let t = conjUT;
      for (let i = 0; i < 6; i++) {
        const d0 = diff(t, lat, lon), d1 = diff(t + 0.01, lat, lon);
        const step = -d0 / ((d1 - d0) / 0.01);
        t += step;
        if (Math.abs(step) < 1e-6) break;
      }
      return t;
    };
    const rows = [];
    let shiftMax = 0;
    for (let lat = -75; lat <= 75 + 1e-9; lat += dlat) {
      const pts = [];
      let prevF = null, prevLon = null;
      for (let lon = west; lon <= east + 1e-9; lon += dlon) {
        const tc = topoConj(lat, lon);
        shiftMax = Math.max(shiftMax, Math.abs(tc - conjUT) * 24);
        const F = tc + lon / 360 - M;
        if (prevF !== null && Math.sign(F) !== Math.sign(prevF)) {
          const x = prevLon + (lon - prevLon) * (prevF / (prevF - F));
          pts.push(x);
        }
        prevF = F; prevLon = lon;
      }
      rows.push({ lat, pts });
      progress((lat + 75) / 150);
    }
    // join row crossings into segments
    const segments = [];
    let cur = [];
    for (const r of rows) {
      if (r.pts.length === 1) cur.push([r.pts[0], r.lat]);
      else { if (cur.length > 1) segments.push(cur); cur = []; }
    }
    if (cur.length > 1) segments.push(cur);
    const covered = rows.filter((r) => r.pts.length === 1).length / rows.length;
    return { segments, covered, shiftMax, geoLon: JER_LON + 15 * (mo.jdUT - conjUT) * 24 };
  },
  /**
   * "Morning in the east, evening in the west": for each lunation, the last morning the old moon is
   * visible and the first evening the new crescent is visible, and the gap between them.
   */
  oldnew(p, progress) {
    const ctx = makeContext(p.ctx);
    const out = [];
    const L0 = monthsElapsed(p.y0), L1 = monthsElapsed(p.y1 + 1);
    const lon = ctx.place.lon;
    for (let L = L0; L < L1; L++) {
      const cj = ctx.conjUT(L);
      const cday = Math.floor(cj + lon / 360 - RD2JD);
      let lastMorning = null;
      for (let d = cday; d >= cday - 4; d--) {
        const mr = ctx.morning(d);
        if (mr && mr.sunrise < cj && mr.q !== null && (p.criterion === 'odeh' ? mr.v >= -0.96 : mr.q > p.threshold)) { lastMorning = { d, t: mr.sunrise, q: mr.q }; break; }
      }
      const fe = firstVisibleEvening(L, ctx, 6);
      const ev = ctx.evening(fe);
      out.push({ L, conjUT: cj, lastMorning, firstEvening: { d: fe, t: ev.sunset, q: ev.q }, gapH: lastMorning ? (ev.sunset - lastMorning.t) * 24 : null, sameDay: lastMorning ? lastMorning.d === fe : false });
      if ((L - L0) % 10 === 0) progress((L - L0) / (L1 - L0));
    }
    return out;
  },
  /** R. Chiya's clod: is the old moon visible on the morning of the 29th day of the (fixed-calendar) month? */
  chiya(p, progress) {
    const ctx = makeContext(p.ctx);
    const out = [];
    for (let y = p.y0; y <= p.y1; y++) {
      const n = monthNames(y).length;
      for (let i = 0; i < n; i++) {
        const L = monthsElapsed(y) + i + 1; // the coming new moon is the next month's
        const day29 = rdOfMonthStart(y, i) + 28;
        const r = ctx.morning(day29);
        const cj = ctx.conjUT(L);
        out.push({ y, i, day29, q: r ? r.q : null, before: r ? r.sunrise < cj : false, ageToConj: r ? (cj - r.sunrise) * 24 : null });
      }
      progress((y - p.y0) / (p.y1 - p.y0 + 1));
    }
    return out;
  },
  /** Moon age at the first visible evening after each conjunction, for a range of years. */
  firstvis(p, progress) {
    const ctx = makeContext(p.ctx);
    const out = [];
    const L0 = monthsElapsed(p.y0), L1 = monthsElapsed(p.y1 + 1);
    for (let L = L0; L < L1; L++) {
      const d = firstVisibleEvening(L, ctx, 6);
      const ss = ctx.sunset(d), cj = ctx.conjUT(L);
      const ym = yearMonthFromAbsolute(L);
      out.push({ L, year: ym.year, month: ym.month, name: monthNames(ym.year)[ym.month], age: (ss - cj) * 24, conjUT: cj });
      if ((L - L0) % 20 === 0) progress((L - L0) / (L1 - L0));
    }
    return out;
  },
};

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'init') { setConjunctionTable(msg.table, msg.meta); return; }
  if (msg.type !== 'run') return;
  const { id, task, params } = msg;
  const progress = (f) => self.postMessage({ id, type: 'progress', data: f });
  try {
    const result = tasks[task](params, progress);
    self.postMessage({ id, type: 'result', data: result });
  } catch (err) {
    self.postMessage({ id, type: 'error', data: String(err && err.stack || err) });
  }
};

void PLACES;
export { tasks };
