// Calendar rules, observation chains and the statistics used by the Sandbox and the Case Files.
import { RD2JD, decimalYear } from './dates.js';
import {
  molad, monthsElapsed, isLeapYear, roshHashanaRd, monthStartRd, nisanIndex, yearMonthFromAbsolute,
} from './hebrew.js';
import { weekdayOfRd } from './dates.js';
import { trueConjTT, kForMolad } from './conj.js';
import { utFromTt, sunApparent, ttFromUt } from './astro.js';
import {
  makeStateProvider, sunsetUT, sunriseUT, eveningCrescent, morningCrescent, isVisible, certainlyInvisible,
} from './sky.js';

/** Shared context: place, ΔT and visibility settings, with caches of evenings and mornings. */
export function makeContext({ place, dt = { model: 'em2006' }, criterion = 'yallop', level = 'C', certainQ = -0.232 }) {
  const stateAt = makeStateProvider(dt.model, dt.opts);
  const eve = new Map(), morn = new Map(), ssMap = new Map();
  const ctx = {
    place, dt, criterion, level, certainQ, stateAt,
    sunset(rd) { let v = ssMap.get(rd); if (v === undefined) { v = sunsetUT(stateAt, rd, place.lat, place.lon); ssMap.set(rd, v); } return v; },
    /** Crescent on the evening ending civil day rd. */
    evening(rd) {
      let v = eve.get(rd);
      if (!v) { v = eveningCrescent(stateAt, ctx.sunset(rd), place.lat, place.lon); eve.set(rd, v); }
      return v;
    },
    morning(rd) {
      let v = morn.get(rd);
      if (!v) { v = morningCrescent(stateAt, sunriseUT(stateAt, rd, place.lat, place.lon), place.lat, place.lon); morn.set(rd, v); }
      return v;
    },
    visible(rd) { return isVisible(ctx.evening(rd), criterion, level); },
    /** Next-night style test: certainly not seen, under any weather. */
    certainlyNot(rd) {
      const e = ctx.evening(rd);
      if (criterion === 'yallop') return !e || e.q === null || e.q <= certainQ;
      return certainlyInvisible(e, criterion);
    },
    conjUT(L) { return utFromTt(trueConjTT(kForMolad(L)), dt.model, dt.opts); },
  };
  return ctx;
}

/** Civil day (local mean time at the place) containing a UT instant. */
const localDay = (jdUT, lon) => Math.floor(jdUT + lon / 360 - RD2JD);

/** First evening (rd) after the conjunction of lunation L on which the crescent is visible. */
export function firstVisibleEvening(L, ctx, maxEvenings = 5) {
  const cj = ctx.conjUT(L);
  let d = localDay(cj, ctx.place.lon) - 1;
  for (let n = 0; n < maxEvenings + 2; n++, d++) {
    const ss = ctx.sunset(d);
    if (ss === null || ss < cj) continue;
    if (ctx.visible(d)) return d;
  }
  return d; // nothing seen within the window: fall back to the last evening tried
}

export const DEFAULT_RULE = {
  decl: 'moladDay', // 'moladDay' | 'moladAge' | 'conjAge' | 'observe'
  X: 6, // hours, for moladAge / conjAge
  adu: true, zaken: true, zakenParts: 18 * 1080, gatarad: true, betu: true,
};

/**
 * Day 1 (RD) of lunation L under a rule. Postponements apply to Tishrei only, as in the fixed calendar.
 * Returns {rd, declEvening} where declEvening is the evening (rd − 1) that begins day 1.
 */
export function ruleDayOne(L, rule, ctx) {
  const { year, month } = yearMonthFromAbsolute(L);
  const isTishrei = month === 0;
  const mo = molad(L);
  let rd;
  if (rule.decl === 'moladDay') {
    rd = mo.rd;
    if (isTishrei) {
      const zaken = rule.zaken && mo.partsInDay >= rule.zakenParts;
      if (zaken) rd += 1;
      if (!zaken && rule.gatarad && !isLeapYear(year) && mo.weekday === 2 && mo.partsInDay >= 9 * 1080 + 204) rd += 1;
      if (!zaken && rule.betu && isLeapYear(year - 1) && mo.weekday === 1 && mo.partsInDay >= 15 * 1080 + 589) rd += 1;
    }
  } else if (rule.decl === 'moladAge' || rule.decl === 'conjAge') {
    const t0 = rule.decl === 'moladAge' ? mo.jdUT : ctx.conjUT(L);
    let d = localDay(t0, ctx.place.lon) - 1;
    for (let n = 0; n < 6; n++, d++) {
      const ss = ctx.sunset(d);
      if (ss !== null && (ss - t0) * 24 >= rule.X) break;
    }
    rd = d + 1;
  } else {
    rd = firstVisibleEvening(L, ctx) + 1;
  }
  if (isTishrei && rule.adu) {
    const wd = weekdayOfRd(rd);
    if (wd === 0 || wd === 3 || wd === 5) rd += 1;
  }
  return rd;
}

/** Observation chain: months of 29 or 30 days, decided by a sighting on the night of the 30th. */
export function observationChain(L0, nMonths, ctx) {
  // start from a genuine first sighting after the conjunction of lunation L0
  let day1 = firstVisibleEvening(L0, ctx) + 1;
  const out = [];
  for (let i = 0; i < nMonths; i++) {
    const e30 = day1 + 28; // sunset ending day 29 = the night of the 30th
    const seen = ctx.visible(e30);
    out.push({ day1, seen30: seen });
    day1 += seen ? 29 : 30;
  }
  return out;
}

/** Time of the sun's apparent longitude reaching targetDeg, near jdGuess (UT). */
export function solarLongitudeTime(targetDeg, jdGuess, dt = { model: 'em2006' }) {
  let jd = jdGuess;
  for (let i = 0; i < 6; i++) {
    const lam = sunApparent(ttFromUt(jd, dt.model, dt.opts)).lambda;
    const diff = ((targetDeg - lam + 540) % 360) - 180;
    jd += diff / 0.9856;
    if (Math.abs(diff) < 1e-5) break;
  }
  return jd;
}

/**
 * Run a rule over a range of Hebrew years. Returns per-year rows and summary statistics.
 * opts: {y0, y1, rule, chain, leapUncertainty, oldMoonLevel}
 */
export function runRule(opts, ctx, progress) {
  const { y0, y1, rule, chain = false, leapUncertainty = false } = opts;
  const offs = leapUncertainty ? [-1, 0, 1] : [0];
  let chainStarts = null;
  if (chain) {
    const months = Math.ceil((y1 - y0 + 2) * 12.37) + 4;
    const ch = observationChain(monthsElapsed(y0) - 2, months, ctx);
    chainStarts = ch.map((c) => c.day1);
  }
  const rows = [];
  const fixed = { ...DEFAULT_RULE };
  for (let y = y0; y <= y1; y++) {
    for (const off of offs) {
      const L = monthsElapsed(y) + off;
      const rd = ruleDayOne(L, rule, ctx);
      let obs;
      if (chainStarts) {
        // the chain month that starts nearest the molad
        const target = molad(L).rd;
        let best = chainStarts[0];
        for (const s of chainStarts) if (Math.abs(s - target) < Math.abs(best - target)) best = s;
        obs = best;
      } else {
        obs = firstVisibleEvening(L, ctx) + 1;
      }
      const cj = ctx.conjUT(L);
      const declEve = ctx.evening(rd - 1), nextEve = ctx.evening(rd);
      const sr = sunriseUT(ctx.stateAt, rd, ctx.place.lat, ctx.place.lon);
      const oldMoon = sr !== null && sr < cj ? ctx.morning(rd) : null;
      const row = {
        y, off, L, rd, obs, diff: rd - obs,
        fixedRd: off === 0 ? roshHashanaRd(y) : ruleDayOne(L, fixed, ctx),
        declVisible: ctx.visible(rd - 1),
        nextCertainlyNot: ctx.certainlyNot(rd),
        declQ: declEve && declEve.q, nextQ: nextEve && nextEve.q,
        beforeConj: ctx.sunset(rd - 1) < cj,
        oldMoonQ: oldMoon ? oldMoon.q : null,
        oldMoonVisible: oldMoon ? isVisible(oldMoon, ctx.criterion, ctx.level) : false,
        conjUT: cj, moladUT: molad(L).jdUT,
      };
      rows.push(row);
    }
    if (progress && (y - y0) % 10 === 0) progress((y - y0) / (y1 - y0 + 1));
  }
  return { rows, summary: summarise(rows) };
}

export function summarise(rows) {
  const n = rows.length || 1;
  const hist = {};
  for (const r of rows) hist[r.diff] = (hist[r.diff] || 0) + 1;
  const pct = (f) => rows.filter(f).length / n;
  const oldQs = rows.map((r) => r.oldMoonQ).filter((q) => q !== null);
  return {
    n: rows.length,
    hist,
    belly: pct((r) => !r.declVisible && r.nextCertainlyNot),
    nextCertainlyNot: pct((r) => r.nextCertainlyNot),
    beforeConj: pct((r) => r.beforeConj),
    oldMoonVisible: pct((r) => r.oldMoonVisible),
    bestOldMoonQ: oldQs.length ? Math.max(...oldQs) : null,
    earlier: pct((r) => r.diff < 0),
    later: pct((r) => r.diff > 0),
  };
}

/** Seasonal drift: days of Rosh Hashana after the autumn equinox and of 15 Nisan after the spring equinox. */
export function seasonalRows(y0, y1, rule, ctx, step = 1) {
  const out = [];
  for (let y = y0; y <= y1; y += step) {
    const rhRd = rule ? ruleDayOne(monthsElapsed(y), rule, ctx) : roshHashanaRd(y);
    const nis = rule ? ruleDayOne(monthsElapsed(y) + nisanIndex(y), { ...rule, decl: rule.decl }, ctx) : monthStartRd(y, nisanIndex(y));
    const rhJd = rhRd + RD2JD, pesJd = nis + 14 + RD2JD;
    const aeq = solarLongitudeTime(180, rhJd, ctx.dt);
    const veq = solarLongitudeTime(0, pesJd, ctx.dt);
    out.push({ y, year: decimalYear(rhJd), rhAfterEquinox: rhJd - aeq, pesachAfterEquinox: pesJd - veq });
  }
  return out;
}

/**
 * "Her belly between her teeth" candidate finder (Case Files).
 * p: {y0, y1 (AM), offs, seasonFrom, seasonTo (day-of-year Julian), moladMin (h), certainQ}
 */
export function findBellyCandidates(p, ctx, progress) {
  const out = [];
  for (let y = p.y0; y <= p.y1; y++) {
    for (const off of p.offs) {
      const L = monthsElapsed(y) + off;
      const mo = molad(L);
      const cj = ctx.conjUT(L);
      // the claimed night: first evening at which the molad is at least moladMin hours old
      let d = localDay(mo.jdUT, ctx.place.lon) - 1, ss = null;
      for (let n = 0; n < 6; n++, d++) { ss = ctx.sunset(d); if (ss !== null && (ss - mo.jdUT) * 24 >= p.moladMin) break; }
      const next = ctx.evening(d + 1), decl = ctx.evening(d);
      const nq = next.q === null ? -9 : next.q;
      if (nq > p.certainQ) continue;
      out.push({
        y, off, L, declRd: d, declSunset: ss,
        trueAgeDecl: (ss - cj) * 24, trueAgeNext: (ctx.sunset(d + 1) - cj) * 24,
        moladAge: (ss - mo.jdUT) * 24, declQ: decl.q, nextQ: next.q,
      });
    }
    if (progress) progress((y - p.y0) / (p.y1 - p.y0 + 1));
  }
  return out;
}
