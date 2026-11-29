// "Whose clock is the molad keeping?" The meridian whose local mean time reads the molad's
// clock value at the instant of the conjunction.
import { JER_LON } from './hebrew.js';
import { deltaTSigma } from './deltat.js';
import { decimalYear } from './dates.js';
import { norm180 } from './util.js';

/**
 * Date-line conventions.
 *  '180': local mean time with the date line on the 180° meridian (the default, stated on the page).
 *  'opposite': date line on the meridian opposite Jerusalem (−144.77°).
 */
export const DATE_LINES = {
  180: { label: 'Date line on 180°', west: -180, east: 180 },
  opposite: { label: 'Date line opposite Jerusalem (144.77°W)', west: JER_LON - 180, east: JER_LON + 180 },
};

/** Hours limits for a valid meridian. */
export function hLimits(dateLine = '180') {
  const d = DATE_LINES[dateLine];
  return [(d.west - JER_LON) / 15, (d.east - JER_LON) / 15];
}

/** Meridian longitude for h = molad − conjunction (hours). Returns {lon (−180..180), raw, valid}. */
export function meridianFromH(h, dateLine = '180') {
  const raw = JER_LON + 15 * h;
  const d = DATE_LINES[dateLine];
  const valid = raw >= d.west && raw <= d.east;
  return { raw, lon: norm180(raw), valid };
}

/** Longitude half-width (degrees) of the 1σ band from ΔT uncertainty at the given JD. */
export function bandHalfWidth(jd, k = 1) {
  return 15 * k * deltaTSigma(decimalYear(jd)) / 3600;
}

function erf(x) { // Abramowitz & Stegun 7.1.26
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496735) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/**
 * Share of the ΔT uncertainty (treated as Gaussian, 1σ from deltaTSigma) for which no meridian fits.
 * Note: ΔT larger means UT earlier, which makes h larger, so the band is symmetric in longitude.
 */
export function noFitProbability(raw, sigmaDeg, dateLine = '180') {
  const d = DATE_LINES[dateLine];
  if (sigmaDeg <= 0) return raw >= d.west && raw <= d.east ? 0 : 1;
  const pin = normCdf((d.east - raw) / sigmaDeg) - normCdf((d.west - raw) / sigmaDeg);
  return Math.max(0, Math.min(1, 1 - pin));
}

/** Banner text for a month with no valid meridian. */
export function noMeridianText(h, dateLine = '180') {
  const [lo, hi] = hLimits(dateLine);
  const fmt = (x) => { const a = Math.abs(x); const H = Math.floor(a), M = Math.round((a - H) * 60); return `${H}h ${String(M).padStart(2, '0')}m`; };
  if (h > hi) return `No meridian on Earth fits: the molad is ${fmt(h)} late; the furthest east it can match is ${fmt(hi)} late.`;
  return `No meridian on Earth fits: the molad is ${fmt(h)} early; the furthest west it can match is ${fmt(lo)} early.`;
}

/** Reference markers for the map. */
export const MARKERS = [
  { name: 'Jerusalem', lat: 31.778, lon: 35.2345, note: 'The molad\'s official clock: Jerusalem local mean time.' },
  { name: 'Yavneh', lat: 31.877, lon: 34.739, note: 'Rabban Gamliel\'s court after 70 CE.' },
  { name: 'Babylon / Nehardea / Pumbedita', lat: 33.0, lon: 44.0, note: 'Babylonian astronomy and the great academies. About 35 minutes of clock time east of Jerusalem.' },
  { name: 'Alexandria', lat: 31.20, lon: 29.92, note: 'Ptolemy\'s city, where the Almagest was written.' },
  { name: 'Rhodes', lat: 36.43, lon: 28.22, note: 'Where Hipparchus observed; his month length is the molad\'s.' },
  { name: 'Rome', lat: 41.90, lon: 12.50, note: 'Capital of the empire in the Tannaitic period.' },
  { name: 'Constantinople', lat: 41.01, lon: 28.98, note: 'Capital of the eastern empire in Hillel II\'s time.' },
  { name: 'Kabul', lat: 34.53, lon: 69.17, note: 'Roughly where the mean line sits today (about 2 hours east).' },
];

/** Nearest marker by longitude only (the line is north–south). */
export function nearestMarker(lon) {
  let best = null, bd = Infinity;
  for (const m of MARKERS) { const d = Math.abs(norm180(m.lon - lon)); if (d < bd) { bd = d; best = m; } }
  return { marker: best, distDeg: bd };
}
