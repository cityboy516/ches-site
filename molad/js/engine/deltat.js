// ΔT = TT − UT models, in seconds. Year arguments are decimal astronomical years.
import { SMH_TABLE } from './smh-table.js';

/** Espenak & Meeus (2006) polynomials, as used on the NASA eclipse site. */
export function deltaTEspenakMeeus(y) {
  let u, t;
  if (y < -500) { u = (y - 1820) / 100; return -20 + 32 * u * u; }
  if (y < 500) {
    u = y / 100;
    return 10583.6 - 1014.41 * u + 33.78311 * u ** 2 - 5.952053 * u ** 3 - 0.1798452 * u ** 4 + 0.022174192 * u ** 5 + 0.0090316521 * u ** 6;
  }
  if (y < 1600) {
    u = (y - 1000) / 100;
    return 1574.2 - 556.01 * u + 71.23472 * u ** 2 + 0.319781 * u ** 3 - 0.8503463 * u ** 4 - 0.005050998 * u ** 5 + 0.0083572073 * u ** 6;
  }
  if (y < 1700) { t = y - 1600; return 120 - 0.9808 * t - 0.01532 * t * t + t ** 3 / 7129; }
  if (y < 1800) { t = y - 1700; return 8.83 + 0.1603 * t - 0.0059285 * t * t + 0.00013336 * t ** 3 - t ** 4 / 1174000; }
  if (y < 1860) {
    t = y - 1800;
    return 13.72 - 0.332447 * t + 0.0068612 * t * t + 0.0041116 * t ** 3 - 0.00037436 * t ** 4 + 0.0000121272 * t ** 5 - 0.0000001699 * t ** 6 + 0.000000000875 * t ** 7;
  }
  if (y < 1900) { t = y - 1860; return 7.62 + 0.5737 * t - 0.251754 * t * t + 0.01680668 * t ** 3 - 0.0004473624 * t ** 4 + t ** 5 / 233174; }
  if (y < 1920) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y < 1941) { t = y - 1920; return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t ** 3; }
  if (y < 1961) { t = y - 1950; return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547; }
  if (y < 1986) { t = y - 1975; return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718; }
  if (y < 2005) {
    t = y - 2000;
    return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
  }
  if (y < 2050) { t = y - 2000; return 62.92 + 0.32217 * t + 0.005589 * t * t; }
  if (y < 2150) return -20 + 32 * ((y - 1820) / 100) ** 2 - 0.5628 * (2150 - y);
  u = (y - 1820) / 100; return -20 + 32 * u * u;
}

// --- Stephenson, Morrison & Hohenkerk (2016), with the 2020 update of their spline ---
const SMH_LO = SMH_TABLE[0][0], SMH_HI = SMH_TABLE[SMH_TABLE.length - 1][1];

function smhSpline(y) {
  // linear scan is fine: 58 rows
  let r = SMH_TABLE[0];
  for (let i = 0; i < SMH_TABLE.length; i++) { if (y < SMH_TABLE[i][1]) { r = SMH_TABLE[i]; break; } r = SMH_TABLE[i]; }
  const t = (y - r[0]) / (r[1] - r[0]);
  return ((r[2] * t + r[3]) * t + r[4]) * t + r[5];
}
function smhSplineDeriv(y) {
  const h = 0.01; return (smhSpline(y + h) - smhSpline(y - h)) / (2 * h);
}
const smhParabola = (y) => -320 + 32.5 * ((y - 1825) / 100) ** 2;
const smhParabolaDeriv = (y) => 2 * 32.5 * (y - 1825) / 10000;
const msParabola = (y) => -20 + 32 * ((y - 1820) / 100) ** 2;
const msParabolaDeriv = (y) => 2 * 32 * (y - 1820) / 10000;

/** Cubic Hermite patch on [x0, x1] matching values and slopes at both ends. */
function hermite(x, x0, x1, f0, d0, f1, d1) {
  const h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * f0 + (t3 - 2 * t2 + t) * h * d0 + (-2 * t3 + 3 * t2) * f1 + (t3 - t2) * h * d1;
}

const PATCH = 800; // years, as Skyfield does when joining the spline to the parabola
const SMH_L = { x0: SMH_LO - PATCH, x1: SMH_LO };
const SMH_R = { x0: SMH_HI, x1: SMH_HI + PATCH };

export function deltaTSMH(y) {
  if (y >= SMH_LO && y <= SMH_HI) return smhSpline(y);
  if (y < SMH_L.x0 || y > SMH_R.x1) return smhParabola(y);
  if (y < SMH_LO) {
    return hermite(y, SMH_L.x0, SMH_L.x1, smhParabola(SMH_L.x0), smhParabolaDeriv(SMH_L.x0), smhSpline(SMH_LO), smhSplineDeriv(SMH_LO + 0.02));
  }
  return hermite(y, SMH_R.x0, SMH_R.x1, smhSpline(SMH_HI), smhSplineDeriv(SMH_HI - 0.02), smhParabola(SMH_R.x1), smhParabolaDeriv(SMH_R.x1));
}

/**
 * Morrison & Stephenson (2004) long-term parabola −20 + 32u² (u = centuries from 1820).
 * In the telescopic era (1600–2019) observed values (the SMH spline) are used, joined with 100-year patches.
 */
export function deltaTMS2004(y) {
  const a = 1600, b = SMH_HI, w = 100;
  if (y >= a && y <= b) return smhSpline(y);
  if (y < a - w || y > b + w) return msParabola(y);
  if (y < a) return hermite(y, a - w, a, msParabola(a - w), msParabolaDeriv(a - w), smhSpline(a), smhSplineDeriv(a + 0.02));
  return hermite(y, b, b + w, smhSpline(b), smhSplineDeriv(b - 0.02), msParabola(b + w), msParabolaDeriv(b + w));
}

/**
 * Pure tidal model: a constant lengthening of the day, so ΔT is a parabola c·u² − 20 (u from 1820).
 * c = 18.2625 × (rate of change of the length of day in ms per century). c = 32 ⇔ 1.75 ms/cy.
 */
export function deltaTTidal(y, lodRate = 1.75) {
  const c = 18.2625 * lodRate;
  const u = (y - 1820) / 100;
  return -20 + c * u * u;
}

/**
 * Approximate 1σ uncertainty of ΔT in seconds. σ ≈ 0.8u² s with u in centuries from 1820,
 * the approximation to the Morrison & Stephenson (2004) standard errors. Floored at 0.1 s.
 * For the future the same curve is used and labelled as extrapolation.
 */
export function deltaTSigma(y) {
  const u = (y - 1820) / 100;
  return Math.max(0.1, 0.8 * u * u);
}

export const DT_MODELS = {
  em2006: { label: 'Espenak & Meeus (2006)', short: 'E&M 2006', fn: deltaTEspenakMeeus },
  smh2016: { label: 'Stephenson, Morrison & Hohenkerk (2016/2020)', short: 'SMH 2016', fn: deltaTSMH },
  ms2004: { label: 'Morrison & Stephenson (2004) parabola', short: 'M&S 2004', fn: deltaTMS2004 },
  tidal: { label: 'Pure tidal model (constant LOD increase)', short: 'Tidal', fn: (y, o) => deltaTTidal(y, o && o.lodRate) },
};

/** ΔT in seconds. model: key of DT_MODELS. opts.sigmaShift: add k·σ (for uncertainty bands). */
export function deltaT(y, model = 'em2006', opts) {
  const m = DT_MODELS[model] || DT_MODELS.em2006;
  let v = m.fn(y, opts);
  if (opts && opts.sigmaShift) v += opts.sigmaShift * deltaTSigma(y);
  return v;
}

/** dΔT/dt in seconds per year (numerical). */
export function deltaTRate(y, model = 'em2006', opts) {
  const h = 0.5;
  return (deltaT(y + h, model, opts) - deltaT(y - h, model, opts)) / (2 * h);
}

/** Excess length of day vs 86400 SI s, in milliseconds, implied by the model. */
export const excessLodMs = (y, model, opts) => deltaTRate(y, model, opts) / 365.25 * 1000;

/** Is the year outside the range covered by observations (so ΔT is extrapolated)? */
export const isDeltaTExtrapolated = (y) => y < -720 || y > 2026;
