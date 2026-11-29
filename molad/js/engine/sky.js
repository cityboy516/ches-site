// Rise/set times and crescent visibility (Yallop 1997, Odeh 2006).
import { D2R, R2D } from './util.js';
import { RD2JD } from './dates.js';
import { geoState, altAz, elongation, moonParallax } from './astro.js';

export const SUN_H0 = -0.833;
/** Standard altitude for moonrise/moonset with geocentric altitudes (Meeus ch. 15). */
export const moonH0 = (parDeg) => 0.7275 * parDeg - 0.5667;

/** Places used across the site. */
export const PLACES = {
  jerusalem: { name: 'Jerusalem', lat: 31.778, lon: 35.2345, note: 'The molad is reckoned on Jerusalem mean time.' },
  yavneh: { name: 'Yavneh', lat: 31.877, lon: 34.739, note: 'Seat of the Sanhedrin under Rabban Gamliel II after 70 CE.' },
  usha: { name: 'Usha', lat: 32.80, lon: 35.11, note: 'Seat of the Sanhedrin after the Bar Kokhba revolt.' },
  tiberias: { name: 'Tiberias', lat: 32.79, lon: 35.53, note: 'Last seat of the Sanhedrin; Hillel II\'s court.' },
  nehardea: { name: 'Nehardea', lat: 33.37, lon: 43.75, note: 'Babylonian academy town on the Euphrates.' },
  babylon: { name: 'Babylon', lat: 32.54, lon: 44.42, note: 'Home of Babylonian lunar astronomy.' },
  alexandria: { name: 'Alexandria', lat: 31.20, lon: 29.92, note: 'Ptolemy\'s city; large Jewish community.' },
};

/** A state provider that remembers recent results (sunset and moonset searches revisit times). */
export function makeStateProvider(dtModel = 'em2006', dtOpts) {
  const cache = new Map();
  return function stateAt(jd) {
    const key = Math.round(jd * 1e6);
    let s = cache.get(key);
    if (!s) {
      s = geoState(jd, dtModel, dtOpts);
      if (cache.size > 5000) cache.clear();
      cache.set(key, s);
    }
    return s;
  };
}

/**
 * Interpolating window: geocentric states sampled every stepMin minutes over [jd0, jd1].
 * Much faster than computing the series when many locations share the same instants (maps).
 */
export function makeWindowProvider(jd0, jd1, dtModel = 'em2006', dtOpts, stepMin = 10) {
  const step = stepMin / 1440;
  const n = Math.ceil((jd1 - jd0) / step) + 2;
  const keys = ['mLam', 'mBet', 'mDist', 'mRa', 'mDec', 'sLam', 'sRa', 'sDec', 'gast', 'eps', 'jde'];
  const wrap = { mLam: 1, mRa: 1, sLam: 1, sRa: 1, gast: 1 };
  const arr = {};
  keys.forEach((k) => { arr[k] = new Float64Array(n); });
  for (let i = 0; i < n; i++) {
    const s = geoState(jd0 + i * step, dtModel, dtOpts);
    keys.forEach((k) => {
      let v = s[k];
      if (wrap[k] && i > 0) { // unwrap angles so linear interpolation works
        const prev = arr[k][i - 1];
        while (v - prev > 180) v -= 360;
        while (v - prev < -180) v += 360;
      }
      arr[k][i] = v;
    });
  }
  return function stateAt(jd) {
    let x = (jd - jd0) / step;
    if (x < 0) x = 0;
    if (x > n - 1.000001) x = n - 1.000001;
    const i = Math.floor(x), f = x - i;
    const o = { jdUT: jd };
    for (let j = 0; j < keys.length; j++) { const a = arr[keys[j]]; o[keys[j]] = a[i] + (a[i + 1] - a[i]) * f; }
    return o;
  };
}

export function sunAltAz(st, lat, lon) { return altAz(lat, lon, st.sRa, st.sDec, st.gast); }
export function moonAltAz(st, lat, lon) { return altAz(lat, lon, st.mRa, st.mDec, st.gast); }

function crossing(g, t0, t1, dir, stepDays = 10 / 1440) {
  // first time in [t0, t1] where g changes sign in direction dir (+1 rising, -1 setting)
  let ta = t0, ga = g(ta);
  for (let t = t0 + stepDays; t <= t1 + 1e-9; t += stepDays) {
    const gb = g(t);
    if ((dir < 0 && ga > 0 && gb <= 0) || (dir > 0 && ga < 0 && gb >= 0)) {
      let a = ta, b = t, fa = ga, fb = gb;
      for (let i = 0; i < 30 && b - a > 1e-6; i++) { // bisection to ~0.1 s
        const m = (a + b) / 2, fm = g(m);
        if ((fa > 0) === (fm > 0)) { a = m; fa = fm; } else { b = m; fb = fm; }
      }
      return (a + b) / 2;
    }
    ta = t; ga = gb;
  }
  return null;
}

/** Last crossing in [t0, t1] (scanning backwards from t1). */
function lastCrossing(g, t0, t1, dir, stepDays = 10 / 1440) {
  let tb = t1, gb = g(tb);
  for (let t = t1 - stepDays; t >= t0 - 1e-9; t -= stepDays) {
    const ga = g(t);
    if ((dir < 0 && ga > 0 && gb <= 0) || (dir > 0 && ga < 0 && gb >= 0)) {
      let a = t, b = tb, fa = ga;
      for (let i = 0; i < 30 && b - a > 1e-6; i++) {
        const m = (a + b) / 2, fm = g(m);
        if ((fa > 0) === (fm > 0)) { a = m; fa = fm; } else { b = m; }
      }
      return (a + b) / 2;
    }
    tb = t; gb = ga;
  }
  return null;
}

const sunG = (stateAt, lat, lon) => (t) => sunAltAz(stateAt(t), lat, lon).alt - SUN_H0;
const moonG = (stateAt, lat, lon) => (t) => {
  const s = stateAt(t);
  return moonAltAz(s, lat, lon).alt - moonH0(moonParallax(s.mDist));
};

/** UT of local mean midnight at the start of civil day rd at longitude lon. */
export const localMidnightUT = (rd, lon) => rd + RD2JD - lon / 360;

/** Sunset (JD UT) on local civil day rd. Null in polar day/night. */
export function sunsetUT(stateAt, rd, lat, lon) {
  const m = localMidnightUT(rd, lon);
  return crossing(sunG(stateAt, lat, lon), m + 0.45, m + 1.02, -1);
}
export function sunriseUT(stateAt, rd, lat, lon) {
  const m = localMidnightUT(rd, lon);
  return crossing(sunG(stateAt, lat, lon), m - 0.02, m + 0.55, +1);
}
export function moonsetAfter(stateAt, jd, lat, lon, span = 1.05) {
  return crossing(moonG(stateAt, lat, lon), jd, jd + span, -1);
}
export function moonriseAfter(stateAt, jd, lat, lon, span = 1.05) {
  return crossing(moonG(stateAt, lat, lon), jd, jd + span, +1);
}

export const YALLOP = [
  { cat: 'A', min: 0.216, text: 'Easily visible' },
  { cat: 'B', min: -0.014, text: 'Visible under perfect conditions' },
  { cat: 'C', min: -0.160, text: 'May need optical aid to find' },
  { cat: 'D', min: -0.232, text: 'Needs optical aid' },
  { cat: 'E', min: -0.293, text: 'Not visible even with a telescope' },
  { cat: 'F', min: -Infinity, text: 'Below the Danjon limit' },
];
export const ODEH = [
  { cat: 'A', min: 5.65, text: 'Visible by naked eye' },
  { cat: 'B', min: 2.00, text: 'Visible with optical aid, maybe naked eye' },
  { cat: 'C', min: -0.96, text: 'Visible with optical aid only' },
  { cat: 'D', min: -Infinity, text: 'Not visible even with optical aid' },
];
/** Colour-blind safe colours (Okabe & Ito) for categories, best to worst. */
export const CAT_COLOURS = { A: '#009E73', B: '#56B4E9', C: '#F0E442', D: '#E69F00', E: '#D55E00', F: '#7f7f8a', X: '#4a4a55' };

export const yallopCategory = (q) => (q === null ? 'X' : YALLOP.find((c) => q > c.min).cat);
export const odehCategory = (v) => (v === null ? 'X' : ODEH.find((c) => v >= c.min).cat);
export const catText = (crit, cat) => {
  if (cat === 'X') return 'Moon below the horizon at sunset (or sunrise)';
  return (crit === 'odeh' ? ODEH : YALLOP).find((c) => c.cat === cat).text;
};

/** Thresholds: "visible" means at least this category. */
export function isVisible(res, criterion = 'yallop', level = 'C') {
  if (!res || res.q === null) return false;
  if (criterion === 'odeh') return res.v >= ODEH.find((c) => c.cat === level).min;
  return res.q > YALLOP.find((c) => c.cat === level).min;
}
/** "Certainly not seen": Yallop E or worse, or Odeh zone D. */
export function certainlyInvisible(res, criterion = 'yallop') {
  if (!res || res.q === null) return true;
  if (criterion === 'odeh') return res.v < ODEH[2].min;
  return res.q <= YALLOP[3].min;
}

function crescentAt(stateAt, tb, lat, lon) {
  const st = stateAt(tb);
  const s = sunAltAz(st, lat, lon), m = moonAltAz(st, lat, lon);
  const par = moonParallax(st.mDist); // degrees
  const arcl = elongation(st);
  const arcv = m.alt - s.alt;
  const sd = 0.27245 * par * 60; // arcmin
  const sdTopo = sd * (1 + Math.sin(m.alt * D2R) * Math.sin(par * D2R));
  const w = sdTopo * (1 - Math.cos(arcl * D2R));
  const q = (arcv - (11.8371 - 6.3226 * w + 0.7319 * w * w - 0.1018 * w ** 3)) / 10;
  const moonAltTopo = m.alt - par * Math.cos(m.alt * D2R);
  const arcvTopo = moonAltTopo - s.alt;
  const v = arcvTopo - (-0.1018 * w ** 3 + 0.7319 * w * w - 6.3226 * w + 7.1651);
  const daz = ((s.az - m.az + 540) % 360) - 180;
  return {
    tb, q, v, arcv, arcl, w, daz,
    moonAlt: m.alt, moonAz: m.az, moonAltTopo, sunAlt: s.alt, sunAz: s.az,
    parallax: par, sdArcmin: sdTopo,
    illum: (1 - Math.cos(arcl * D2R)) / 2,
  };
}

/** Evening crescent after a given sunset. Returns the Yallop q and Odeh V with all the inputs. */
export function eveningCrescent(stateAt, sunset, lat, lon) {
  if (sunset === null) return null;
  const g = moonG(stateAt, lat, lon);
  const g0 = g(sunset);
  if (g0 <= 0) {
    return { kind: 'evening', sunset, moonset: null, lag: null, q: null, v: null, catY: 'X', catO: 'X', reason: 'The moon sets before the sun.' };
  }
  const moonset = crossing(g, sunset, sunset + 0.75, -1);
  if (moonset === null) return { kind: 'evening', sunset, moonset: null, lag: null, q: null, v: null, catY: 'X', catO: 'X', reason: 'No moonset found.' };
  const lag = moonset - sunset;
  const c = crescentAt(stateAt, sunset + (4 / 9) * lag, lat, lon);
  return { kind: 'evening', sunset, moonset, lag, ...c, catY: yallopCategory(c.q), catO: odehCategory(c.v) };
}

/** Morning (old) crescent before a given sunrise. */
export function morningCrescent(stateAt, sunrise, lat, lon) {
  if (sunrise === null) return null;
  const g = moonG(stateAt, lat, lon);
  const g0 = g(sunrise);
  if (g0 <= 0) {
    return { kind: 'morning', sunrise, moonrise: null, lag: null, q: null, v: null, catY: 'X', catO: 'X', reason: 'The moon rises after the sun.' };
  }
  const moonrise = lastCrossing(g, sunrise - 0.75, sunrise, +1);
  if (moonrise === null) return { kind: 'morning', sunrise, moonrise: null, lag: null, q: null, v: null, catY: 'X', catO: 'X', reason: 'No moonrise found.' };
  const lag = sunrise - moonrise;
  const c = crescentAt(stateAt, sunrise - (4 / 9) * lag, lat, lon);
  return { kind: 'morning', sunrise, moonrise, lag, ...c, catY: yallopCategory(c.q), catO: odehCategory(c.v) };
}

/** Crescent on the evening that ends civil day rd (that is, the evening beginning Hebrew day rd + 1). */
export function eveningOfDay(stateAt, rd, place) {
  return eveningCrescent(stateAt, sunsetUT(stateAt, rd, place.lat, place.lon), place.lat, place.lon);
}
export function morningOfDay(stateAt, rd, place) {
  return morningCrescent(stateAt, sunriseUT(stateAt, rd, place.lat, place.lon), place.lat, place.lon);
}

export { R2D };
