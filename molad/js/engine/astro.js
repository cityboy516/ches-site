// Sun and moon positions, new moons, sidereal time and coordinate transforms.
// Algorithms: Jean Meeus, Astronomical Algorithms (2nd ed.), chapters 12, 13, 22, 25, 40, 47, 49.
import { D2R, R2D, norm360, norm180 } from './util.js';
import { deltaT } from './deltat.js';
import { decimalYear } from './dates.js';

const sin = Math.sin, cos = Math.cos;

// ---------------------------------------------------------------- new moons (ch. 49)
export const MEAN_LUNATION = 29.530588861;
export const K_EPOCH_JDE = 2451550.09766;
/** Default T² coefficient of the mean lunation (days). Encodes the secular acceleration of the moon. */
export const MEAN_T2 = 0.00015437;

/** Mean new moon (mean conjunction) number k, in TT (JDE). c2 lets the Drift Lab change the T² term. */
export function meanNewMoonJDE(k, c2 = MEAN_T2) {
  const T = k / 1236.85;
  return K_EPOCH_JDE + MEAN_LUNATION * k + c2 * T * T - 0.000000150 * T ** 3 + 0.00000000073 * T ** 4;
}

/** True new moon number k (Meeus ch. 49 periodic and planetary terms), in TT (JDE). */
export function newMoonJDE(k) {
  const T = k / 1236.85;
  const jde = meanNewMoonJDE(k);
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.10535670 * k - 0.0000014 * T * T - 0.00000011 * T ** 3) * D2R;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4) * D2R;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4) * D2R;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3) * D2R;
  const c = -0.40720 * sin(Mp) + 0.17241 * E * sin(M) + 0.01608 * sin(2 * Mp) + 0.01039 * sin(2 * F)
    + 0.00739 * E * sin(Mp - M) - 0.00514 * E * sin(Mp + M) + 0.00208 * E * E * sin(2 * M)
    - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F) + 0.00056 * E * sin(2 * Mp + M)
    - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
    - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(Om) - 0.00007 * sin(Mp + 2 * M)
    + 0.00004 * sin(2 * Mp - 2 * F) + 0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F)
    + 0.00003 * sin(2 * Mp + 2 * F) - 0.00003 * sin(Mp + M + 2 * F) + 0.00003 * sin(Mp - M + 2 * F)
    - 0.00002 * sin(Mp - M - 2 * F) - 0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
  const A = [299.77 + 0.107408 * k - 0.009173 * T * T, 251.88 + 0.016321 * k, 251.83 + 26.651886 * k,
    349.42 + 36.412478 * k, 84.66 + 18.206239 * k, 141.74 + 53.303771 * k, 207.14 + 2.453732 * k,
    154.84 + 7.306860 * k, 34.52 + 27.261239 * k, 207.19 + 0.121824 * k, 291.34 + 1.844379 * k,
    161.72 + 24.198154 * k, 239.56 + 25.513099 * k, 331.55 + 3.592518 * k];
  const co = [325, 165, 164, 126, 110, 62, 60, 56, 47, 42, 40, 37, 35, 23];
  let pl = 0;
  for (let i = 0; i < 14; i++) pl += co[i] * 1e-6 * sin(A[i] * D2R);
  return jde + c + pl;
}

/** Lunation number k of the mean new moon nearest to a JDE. */
export const kNear = (jde) => Math.round((jde - K_EPOCH_JDE) / MEAN_LUNATION);

// ---------------------------------------------------------------- time scales
export function deltaTDays(jd, model = 'em2006', opts) {
  return deltaT(decimalYear(jd), model, opts) / 86400;
}
export const ttFromUt = (jdUT, model, opts) => jdUT + deltaTDays(jdUT, model, opts);
/** UT from TT. ΔT changes slowly, so one fixed-point step is plenty. */
export function utFromTt(jde, model, opts) {
  let ut = jde - deltaTDays(jde, model, opts);
  ut = jde - deltaTDays(ut, model, opts);
  return ut;
}

// ---------------------------------------------------------------- nutation, obliquity (ch. 22)
export function nutation(T) {
  const Om = (125.04452 - 1934.136261 * T) * D2R;
  const L = (280.4665 + 36000.7698 * T) * D2R;
  const Lp = (218.3165 + 481267.8813 * T) * D2R;
  const dpsi = (-17.20 * sin(Om) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lp) + 0.21 * sin(2 * Om)) / 3600;
  const deps = (9.20 * cos(Om) + 0.57 * cos(2 * L) + 0.10 * cos(2 * Lp) - 0.09 * cos(2 * Om)) / 3600;
  return { dpsi, deps }; // degrees
}

/** Mean obliquity, Laskar's expression (Meeus 22.3), valid over ±10 000 years. Degrees. */
export function meanObliquity(T) {
  const U = T / 100;
  const s = 21.448 - 4680.93 * U - 1.55 * U ** 2 + 1999.25 * U ** 3 - 51.38 * U ** 4 - 249.67 * U ** 5
    - 39.05 * U ** 6 + 7.12 * U ** 7 + 27.87 * U ** 8 + 5.79 * U ** 9 + 2.45 * U ** 10;
  return 23 + 26 / 60 + s / 3600;
}

// ---------------------------------------------------------------- sun (ch. 25)
/** Apparent geometric longitude of the sun (degrees, equinox of date) and distance (AU). */
export function sunApparent(jde) {
  const T = (jde - 2451545) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const trueLon = L0 + C;
  const nu = M + C * D2R;
  const R = 1.000001018 * (1 - e * e) / (1 + e * cos(nu));
  const { dpsi } = nutation(T);
  const lambda = norm360(trueLon - 0.00569 + dpsi); // aberration + nutation in longitude
  return { lambda, beta: 0, R };
}

// ---------------------------------------------------------------- moon (ch. 47)
// [D, M, M', F, Σl (1e-6 deg), Σr (1e-3 km)]
const LT = [[0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743], [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831], [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322],
  [2, -2, 0, 0, 2236, -9884], [0, 1, 2, 0, -2120, 5751], [0, 2, 0, 0, -2069, 0], [2, -2, -1, 0, 2048, -4950],
  [2, 0, 1, -2, -1773, 4130], [2, 0, 0, 2, -1595, 0], [4, -1, -1, 0, 1215, -3958], [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258], [2, 1, 1, 0, -810, 2616], [4, -1, -2, 0, 759, -1897], [0, 2, -1, 0, -713, -2117],
  [2, 2, -1, 0, -700, 2354], [2, 1, -2, 0, 691, 0], [2, -1, 0, -2, 596, 0], [4, 0, 1, 0, 549, -1423], [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571], [1, 0, -2, 0, -487, -1739], [2, 1, 0, -2, -399, 0], [0, 0, 2, -2, -381, -4421],
  [1, 1, 1, 0, 351, 0], [3, 0, -2, 0, -340, 0], [4, 0, -3, 0, 330, 0], [2, -1, 2, 0, 327, 0], [0, 2, 1, 0, -323, 1165],
  [1, 1, -1, 0, 299, 0], [2, 0, 3, 0, 294, 0], [2, 0, -1, -2, 0, 8752]];
// [D, M, M', F, Σb (1e-6 deg)]
const BT = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475], [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107], [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
  [0, 0, 1, -3, 777], [4, 0, -2, 1, 671], [2, 0, 0, -3, 607], [2, 0, 2, -1, 596], [2, -1, 1, -1, 491],
  [2, 0, -2, 1, -451], [0, 0, 3, -1, 439], [2, 0, 2, 1, 422], [2, 0, -3, -1, 421], [2, 1, -1, 1, -366],
  [2, 1, 0, 1, -351], [4, 0, 0, 1, 331], [2, -1, 1, 1, 315], [2, -2, 0, -1, 302], [0, 0, 1, 3, -283],
  [2, 1, 1, -1, -229], [1, 1, 0, -1, 223], [1, 1, 0, 1, 223], [0, 1, -2, -1, -220], [2, 1, -1, -1, -220],
  [1, 0, 1, 1, -185], [2, -1, -2, -1, 181], [0, 1, 2, 1, -177], [4, 0, -2, -1, 176], [4, -1, -1, -1, 166],
  [1, 0, 1, -1, -164], [4, 0, 1, -1, 132], [1, 0, -1, -1, -119], [4, -1, 0, -1, 115], [2, -2, 0, 1, 107]];

/** Apparent geocentric ecliptic longitude/latitude (degrees, equinox of date) and distance (km) of the moon. */
export function moonApparent(jde) {
  const T = (jde - 2451545) / 36525;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T ** 3 / 538841 - T ** 4 / 65194000;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T ** 3 / 545868 - T ** 4 / 113065000;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + T ** 3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T ** 3 / 69699 - T ** 4 / 14712000;
  const F = 93.2720950 + 483202.0175233 * T - 0.0036539 * T * T - T ** 3 / 3526000 + T ** 4 / 863310000;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T, E2 = E * E;
  const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.290 * T, A3 = 313.45 + 481266.484 * T;
  const d = D * D2R, m = M * D2R, mp = Mp * D2R, f = F * D2R;
  let sl = 0, sr = 0, sb = 0;
  for (let i = 0; i < LT.length; i++) {
    const r = LT[i];
    const arg = r[0] * d + r[1] * m + r[2] * mp + r[3] * f;
    const e = r[1] === 0 ? 1 : (r[1] === 1 || r[1] === -1 ? E : E2);
    if (r[4]) sl += r[4] * e * sin(arg);
    if (r[5]) sr += r[5] * e * cos(arg);
  }
  for (let i = 0; i < BT.length; i++) {
    const r = BT[i];
    const arg = r[0] * d + r[1] * m + r[2] * mp + r[3] * f;
    const e = r[1] === 0 ? 1 : (r[1] === 1 || r[1] === -1 ? E : E2);
    sb += r[4] * e * sin(arg);
  }
  sl += 3958 * sin(A1 * D2R) + 1962 * sin((Lp - F) * D2R) + 318 * sin(A2 * D2R);
  sb += -2235 * sin(Lp * D2R) + 382 * sin(A3 * D2R) + 175 * sin((A1 - F) * D2R) + 175 * sin((A1 + F) * D2R)
    + 127 * sin((Lp - Mp) * D2R) - 115 * sin((Lp + Mp) * D2R);
  const { dpsi } = nutation(T);
  return { lambda: norm360(Lp + sl / 1e6 + dpsi), beta: sb / 1e6, dist: 385000.56 + sr / 1000 };
}

// ---------------------------------------------------------------- coordinates
export function eclToEq(lambda, beta, eps) {
  const l = lambda * D2R, b = beta * D2R, e = eps * D2R;
  const ra = Math.atan2(sin(l) * cos(e) - Math.tan(b) * sin(e), cos(l));
  const dec = Math.asin(sin(b) * cos(e) + cos(b) * sin(e) * sin(l));
  return { ra: norm360(ra * R2D), dec: dec * R2D };
}

/** Apparent Greenwich sidereal time in degrees (Meeus 12.4 plus the equation of the equinoxes). */
export function gast(jdUT, dpsi = 0, eps = 23.44) {
  const T = (jdUT - 2451545) / 36525;
  const g = 280.46061837 + 360.98564736629 * (jdUT - 2451545) + 0.000387933 * T * T - T ** 3 / 38710000;
  return norm360(g + dpsi * Math.cos(eps * D2R));
}

/** Altitude and azimuth (degrees; azimuth from north, eastwards). */
export function altAz(lat, lon, ra, dec, gastDeg) {
  const H = (gastDeg + lon - ra) * D2R, phi = lat * D2R, d = dec * D2R;
  const alt = Math.asin(sin(phi) * sin(d) + cos(phi) * cos(d) * cos(H));
  const az = Math.atan2(-sin(H) * cos(d), sin(d) * cos(phi) - cos(d) * sin(phi) * cos(H));
  return { alt: alt * R2D, az: norm360(az * R2D), H: norm180(H * R2D) };
}

/** Geocentric latitude terms ρ sinφ′, ρ cosφ′ (Meeus ch. 11), height in metres. */
export function observerTerms(lat, heightM = 0) {
  const u = Math.atan(0.99664719 * Math.tan(lat * D2R));
  return {
    rs: 0.99664719 * sin(u) + (heightM / 6378140) * sin(lat * D2R),
    rc: cos(u) + (heightM / 6378140) * cos(lat * D2R),
  };
}

/** Topocentric ecliptic longitude/latitude of the moon (Meeus ch. 40, ecliptic form). */
export function topocentricEcliptic(lambda, beta, dist, lat, lon, gastDeg, eps, heightM = 0) {
  const { rs, rc } = observerTerms(lat, heightM);
  const sp = 6378.14 / dist; // sin π
  const th = (gastDeg + lon) * D2R, l = lambda * D2R, b = beta * D2R, e = eps * D2R;
  const N = cos(l) * cos(b) - rc * sp * cos(th);
  const lt = Math.atan2(sin(l) * cos(b) - sp * (rs * sin(e) + rc * cos(e) * sin(th)), N);
  const bt = Math.atan(cos(lt) * (sin(b) - sp * (rs * cos(e) - rc * sin(e) * sin(th))) / N);
  return { lambda: norm360(lt * R2D), beta: bt * R2D };
}

/**
 * Everything location-independent needed at an instant (UT), for both bodies.
 * dt: {model, opts} for ΔT. Use this through the caching helpers in sky.js.
 */
export function geoState(jdUT, dtModel = 'em2006', dtOpts) {
  const jde = ttFromUt(jdUT, dtModel, dtOpts);
  const T = (jde - 2451545) / 36525;
  const { dpsi, deps } = nutation(T);
  const eps = meanObliquity(T) + deps;
  const mo = moonApparent(jde), su = sunApparent(jde);
  const meq = eclToEq(mo.lambda, mo.beta, eps), seq = eclToEq(su.lambda, 0, eps);
  return {
    jdUT, jde, eps,
    gast: gast(jdUT, dpsi, eps),
    mLam: mo.lambda, mBet: mo.beta, mDist: mo.dist, mRa: meq.ra, mDec: meq.dec,
    sLam: su.lambda, sR: su.R, sRa: seq.ra, sDec: seq.dec,
  };
}

/** Elongation (degrees) between moon and sun, geocentric. */
export function elongation(st) {
  return Math.acos(Math.cos(st.mBet * D2R) * Math.cos((st.mLam - st.sLam) * D2R)) * R2D;
}

/** Horizontal parallax of the moon in degrees. */
export const moonParallax = (distKm) => Math.asin(6378.14 / distKm) * R2D;
