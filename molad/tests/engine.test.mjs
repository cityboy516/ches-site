// Run with: node --test molad/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as H from '../js/engine/hebrew.js';
import * as D from '../js/engine/dates.js';
import * as A from '../js/engine/astro.js';
import * as S from '../js/engine/sky.js';
import * as C from '../js/engine/conj.js';
import * as M from '../js/engine/meridian.js';
import * as DT from '../js/engine/deltat.js';

const dataDir = new URL('../assets/data/', import.meta.url);
const buf = fs.readFileSync(new URL('conj-de441.f32', dataDir));
C.setConjunctionTable(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  JSON.parse(fs.readFileSync(new URL('conj-de441.json', dataDir), 'utf8')));

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
const rdOf = (y, m, d, greg = true) => Math.floor(D.jdFromCalendar(y, m, d, greg) - D.RD2JD);

// Reingold & Dershowitz, Calendrical Calculations, Appendix C (RD -> Hebrew y, m, d with Nisan = 1).
const RD_VECTORS = [
  [-214193, 3174, 5, 10], [-61387, 3593, 9, 25], [25469, 3831, 7, 3], [49217, 3896, 7, 9], [171307, 4230, 10, 18],
  [210155, 4336, 3, 4], [253427, 4455, 8, 13], [369740, 4773, 2, 6], [400085, 4856, 2, 23], [434355, 4950, 1, 7],
  [452605, 5000, 13, 8], [470160, 5048, 1, 21], [473837, 5058, 2, 7], [507850, 5151, 4, 1], [524156, 5196, 11, 7],
  [544676, 5252, 1, 3], [567118, 5314, 7, 1], [569477, 5320, 12, 27], [601716, 5408, 3, 20], [613424, 5440, 4, 3],
  [626596, 5476, 5, 5], [645554, 5528, 4, 4], [664224, 5579, 5, 11], [671401, 5599, 1, 12], [694799, 5663, 1, 22],
  [704424, 5689, 5, 19], [708842, 5702, 7, 8], [709409, 5703, 1, 14], [709580, 5704, 7, 8], [727274, 5752, 13, 12],
  [728714, 5756, 12, 5], [744313, 5799, 8, 12], [764652, 5854, 5, 5],
];
function rdMonthNumber(y, i) { // Tishrei-first index -> R&D numbering
  const names = H.monthNames(y);
  const map = { Nisan: 1, Iyar: 2, Sivan: 3, Tammuz: 4, Av: 5, Elul: 6, Tishrei: 7, Cheshvan: 8, Kislev: 9, Tevet: 10, Shevat: 11, Adar: 12, 'Adar I': 12, 'Adar II': 13 };
  return map[names[i]];
}

test('Hebrew dates match Reingold & Dershowitz test vectors', () => {
  for (const [rd, y, m, d] of RD_VECTORS) {
    const h = H.hebrewFromRd(rd);
    assert.deepEqual([h.year, rdMonthNumber(h.year, h.month), h.day], [y, m, d], `RD ${rd}`);
  }
});

test('step-by-step postponements agree with the R&D formula for 14,000 years', () => {
  for (let y = -2000; y < 12000; y++) {
    assert.equal(H.postponementSteps(y).rd, H.roshHashanaRd(y), `year ${y}`);
    assert.ok([353, 354, 355, 383, 384, 385].includes(H.yearLength(y)), `length ${y}`);
  }
});

test('molad BaHaRaD and WeYaD', () => {
  const m1 = H.molad(0);
  assert.deepEqual([m1.weekday, m1.hours, m1.parts], [1, 5, 204]);
  const civ = D.civilFromJd(m1.jdLmt);
  assert.deepEqual([civ.year, civ.month, Math.floor(civ.day)], [-3760, 10, 6]); // 6 Oct 3761 BCE, Sunday 23:11
  assert.equal(D.weekdayOfJd(m1.jdLmt), 0);
  const m2 = H.molad(12);
  assert.deepEqual([m2.weekday, m2.hours, m2.parts], [5, 14, 0]);
});

test('Section 7.1 calendar spot checks', () => {
  const rh = (y) => D.calendarFromJd(H.roshHashanaRd(y) + D.RD2JD, y > 5000);
  const ymd = (c) => [c.year, c.month, Math.floor(c.day)];
  assert.deepEqual(ymd(rh(5784)), [2023, 9, 16]);
  assert.deepEqual(ymd(rh(5785)), [2024, 10, 3]);
  assert.deepEqual(ymd(rh(5786)), [2025, 9, 23]);
  assert.deepEqual(ymd(rh(5787)), [2026, 9, 12]);
  assert.deepEqual(ymd(rh(5774)), [2013, 9, 5]);
  assert.deepEqual(ymd(rh(4119)), [358, 9, 21]);
  assert.deepEqual(ymd(rh(3881)), [120, 9, 11]);
  const clock = (y) => H.moladClock(H.molad(H.monthsElapsed(y)));
  assert.equal(clock(5785).slice(0, 5), '03:21');
  assert.equal(clock(5774).slice(0, 5), '10:46');
  assert.equal(clock(4119).slice(0, 5), '17:12');
  assert.equal(clock(3881).slice(0, 5), '15:33');
  // 5786 is 18h 187p = 12:10:23 (the brief said "about 12:14"; the exact arithmetic gives 12:10)
  assert.equal(clock(5786), '12:10:23');
  assert.equal(H.postponementSteps(5786).steps[0].applies, true);
});

test('Meeus worked examples (moon ch. 47, sun ch. 25, new moon ch. 49)', () => {
  const m = A.moonApparent(2448724.5);
  near(m.lambda, 133.167265, 0.0002, 'moon longitude');
  near(m.beta, -3.229126, 0.00001, 'moon latitude');
  near(m.dist, 368409.7, 0.1, 'moon distance');
  near(A.sunApparent(2448908.5).lambda, 199.90895, 0.001, 'sun longitude');
  near(A.newMoonJDE(-283), 2443192.65118, 0.00001, 'new moon 1977 Feb');
});

test('true conjunctions (DE441), Section 7.1', () => {
  const c13 = C.moladVsConj(H.monthsElapsed(5774)).conjUT;
  near(c13, D.jdFromCalendar(2013, 9, 5, true) + (11 + 36 / 60) / 24, 1.5 / 1440, 'Sept 2013');
  const c25 = C.moladVsConj(H.monthsElapsed(5786)).conjUT;
  near(c25, D.jdFromCalendar(2025, 9, 21, true) + (19 + 54 / 60) / 24, 1.5 / 1440, 'Sept 2025');
});

test('Jerusalem sunset on 5 Sept 2013 is about 16:00 UT (the longitude bug check)', () => {
  const st = S.makeStateProvider();
  const ss = S.sunsetUT(st, rdOf(2013, 9, 5), H.JER_LAT, H.JER_LON);
  const ut = (ss - D.jdFromCalendar(2013, 9, 5, true)) * 24;
  assert.ok(ut > 15.9 && ut < 16.12, `sunset ${ut} h UT`);
});

test('Yallop q around Rosh Hashana 5786', () => {
  const st = S.makeStateProvider();
  const e22 = S.eveningOfDay(st, rdOf(2025, 9, 22), S.PLACES.jerusalem);
  const e23 = S.eveningOfDay(st, rdOf(2025, 9, 23), S.PLACES.jerusalem);
  assert.ok(e22.q < -0.4, `22 Sept q ${e22.q}`);
  assert.ok(e23.q > 0, `23 Sept q ${e23.q}`);
});

test('meridian validity limits', () => {
  const [lo, hi] = M.hLimits('180');
  near(lo, -14.349, 0.001, 'lower');
  near(hi, 9.651, 0.001, 'upper');
  assert.equal(M.meridianFromH(9.65).valid, true);
  assert.equal(M.meridianFromH(9.66).valid, false);
  assert.equal(M.meridianFromH(-14.34).valid, true);
  assert.equal(M.meridianFromH(-14.36).valid, false);
  near(M.meridianFromH(0).lon, 35.2345, 1e-9, 'h = 0 is Jerusalem');
  const [lo2, hi2] = M.hLimits('opposite');
  near(lo2, -12, 1e-9, 'opposite lo'); near(hi2, 12, 1e-9, 'opposite hi');
});

test('ΔT models', () => {
  near(DT.deltaTEspenakMeeus(2000), 63.86, 0.01, 'E&M 2000');
  near(DT.deltaTSMH(2000), 63.8, 0.6, 'SMH 2000');
  near(DT.deltaTEspenakMeeus(-3760) / 3600, 27.7, 0.3, 'E&M at the epoch, hours');
  // the SMH patch joins without a jump
  near(DT.deltaTSMH(-720.001), DT.deltaTSMH(-719.999), 0.5, 'SMH continuity');
  near(DT.deltaTSMH(2019.001), DT.deltaTSMH(2018.999), 0.1, 'SMH continuity 2019');
});

test('mean molad offset: about 20 minutes in Hillel II\'s time, about 2 hours now', () => {
  const h4119 = C.moladVsConj(H.monthsElapsed(4119)).hMean;
  near(h4119, 0.35, 0.1, 'AM 4119');
  const h5786 = C.moladVsConj(H.monthsElapsed(5786)).hMean;
  near(h5786, 2.05, 0.1, 'AM 5786');
});
