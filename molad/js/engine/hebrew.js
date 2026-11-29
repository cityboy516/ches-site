// Fixed Hebrew calendar arithmetic (after Reingold & Dershowitz, Calendrical Calculations).
// All molad values are exact integers of parts (1 day = 25920 parts, 1 hour = 1080 parts).
import { mod } from './util.js';
import { RD2JD, weekdayOfRd } from './dates.js';

export const PARTS_PER_DAY = 25920;
export const PARTS_PER_HOUR = 1080;
/** 29d 12h 793p in parts. */
export const MONTH_PARTS = 29 * 25920 + 12 * 1080 + 793; // 765433
export const MOLAD_MONTH_DAYS = MONTH_PARTS / PARTS_PER_DAY; // 29.530594135802...
/** RD of 1 Tishrei AM 1 (a Monday). */
export const EPOCH_RD = -1373427;
/** Molad BaHaRaD: Monday 5h 204p, counted in parts from 6 pm Sunday (start of the Hebrew Monday). */
export const BAHARAD_PARTS = 5 * 1080 + 204; // 5604
/** The molad's reference meridian: Jerusalem local mean time. Documented constant (degrees east). */
export const JER_LON = 35.2345;
export const JER_LAT = 31.778;
/** Jerusalem mean time minus UT, in days (2h 20m 56.3s). */
export const JER_OFF = JER_LON / 360;

export const isLeapYear = (y) => mod(7 * y + 1, 19) < 7;
export const monthsElapsed = (y) => Math.floor((235 * y - 234) / 19);
export const monthsInYear = (y) => (isLeapYear(y) ? 13 : 12);

/** Days from the epoch to the molad-based new year before the year-length delays (R&D). */
export function elapsedDays(y) {
  const m = monthsElapsed(y);
  const parts = 12084 + 13753 * m;
  let d = 29 * m + Math.floor(parts / 25920);
  if (mod(3 * (d + 1), 7) < 3) d += 1;
  return d;
}

export function newYearDelay(y) {
  const a = elapsedDays(y - 1), b = elapsedDays(y), c = elapsedDays(y + 1);
  if (c - b === 356) return 2;
  if (b - a === 382) return 1;
  return 0;
}

export const roshHashanaRd = (y) => EPOCH_RD + elapsedDays(y) + newYearDelay(y);
export const yearLength = (y) => roshHashanaRd(y + 1) - roshHashanaRd(y);

/** Month names for a year, Tishrei first. */
export function monthNames(y) {
  return isLeapYear(y)
    ? ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar I', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul']
    : ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul'];
}

/** Index of Nisan within the Tishrei-first list. */
export const nisanIndex = (y) => (isLeapYear(y) ? 7 : 6);

export function monthLengths(y) {
  const len = yearLength(y);
  const cheshvan = len % 10 === 5 ? 30 : 29;
  const kislev = len % 10 === 3 ? 29 : 30;
  const base = [30, cheshvan, kislev, 29, 30];
  const rest = [30, 29, 30, 29, 30, 29]; // Nisan..Elul... (Nisan 30, Iyar 29, Sivan 30, Tammuz 29, Av 30, Elul 29)
  return isLeapYear(y) ? [...base, 30, 29, ...rest] : [...base, 29, ...rest];
}

/** RD of the 1st of month i (Tishrei = 0) in year y. */
export function monthStartRd(y, i) {
  const lens = monthLengths(y);
  let rd = roshHashanaRd(y);
  for (let k = 0; k < i; k++) rd += lens[k];
  return rd;
}

/** Rosh Chodesh days (RD list) for month i of year y. Tishrei gives the two days of Rosh Hashana. */
export function roshChodeshDays(y, i) {
  const start = monthStartRd(y, i);
  if (i === 0) return [start, start + 1];
  const prevLens = monthLengths(y);
  return prevLens[i - 1] === 30 ? [start - 1, start] : [start];
}

/** Hebrew date for an RD day. */
export function hebrewFromRd(rd) {
  let y = Math.floor((rd - EPOCH_RD) / 365.2468) + 1;
  while (roshHashanaRd(y + 1) <= rd) y++;
  while (roshHashanaRd(y) > rd) y--;
  const lens = monthLengths(y);
  let start = roshHashanaRd(y), i = 0;
  while (i < lens.length - 1 && start + lens[i] <= rd) { start += lens[i]; i++; }
  return { year: y, month: i, day: rd - start + 1, monthName: monthNames(y)[i] };
}

/** Absolute month number (months elapsed since Tishrei AM 1) of month i of year y. */
export const absoluteMonth = (y, i) => monthsElapsed(y) + i;

export function yearMonthFromAbsolute(m) {
  let y = Math.floor((19 * m) / 235) + 1;
  while (monthsElapsed(y + 1) <= m) y++;
  while (monthsElapsed(y) > m) y--;
  return { year: y, month: m - monthsElapsed(y) };
}

/**
 * Exact molad of absolute month m.
 * rd: the civil day (midnight-based RD) whose Hebrew day (from 6 pm the evening before) contains the molad.
 * weekday: 0 = Sunday. hours (0–23, counted from 6 pm), parts (0–1079).
 * lmtRd: fractional RD in Jerusalem local mean time. jdUT: Julian Day (UT).
 */
export function molad(m) {
  const P = BAHARAD_PARTS + m * MONTH_PARTS;
  const dayIdx = Math.floor(P / PARTS_PER_DAY);
  const rem = P - dayIdx * PARTS_PER_DAY;
  const rd = EPOCH_RD + dayIdx;
  const lmtRd = rd - 0.25 + rem / PARTS_PER_DAY;
  return {
    m,
    rd,
    weekday: weekdayOfRd(rd),
    partsInDay: rem,
    hours: Math.floor(rem / PARTS_PER_HOUR),
    parts: rem % PARTS_PER_HOUR,
    lmtRd,
    jdLmt: lmtRd + RD2JD,
    jdUT: lmtRd + RD2JD - JER_OFF,
  };
}

export const moladOfMonth = (y, i) => molad(absoluteMonth(y, i));

/** Traditional "day N" (1 = Sunday ... 7 = Shabbat). */
export const traditionalDay = (weekday) => weekday + 1;
export const HEB_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbat'];

/** "Monday 5h 204p" style string. */
export function moladTraditional(mo) {
  return `${HEB_DAY_NAMES[mo.weekday]}, ${mo.hours}h ${mo.parts}p`;
}

/** Clock time of the molad in Jerusalem mean time, e.g. "23:11:20" on the civil date. */
export function moladClock(mo) {
  const f = mod(mo.lmtRd, 1);
  let s = Math.round(f * 86400);
  const h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(se).padStart(2, '0')}`;
}

/**
 * Rosh Hashana postponements, step by step, for year y.
 * Returns {molad, steps:[{rule, applies, from, to, note}], rd} and is checked against roshHashanaRd in tests.
 */
export function postponementSteps(y) {
  const mo = molad(monthsElapsed(y));
  const leap = isLeapYear(y), prevLeap = isLeapYear(y - 1);
  const steps = [];
  let rd = mo.rd;
  const zaken = mo.hours >= 18;
  steps.push({
    rule: 'zaken', applies: zaken, from: rd, to: zaken ? rd + 1 : rd,
    note: zaken ? `The molad is at ${mo.hours}h ${mo.parts}p, at or after noon (18h), so the new moon is "old" and Rosh Hashana moves to the next day.`
      : `The molad is at ${mo.hours}h ${mo.parts}p, before noon (18h), so this rule does nothing.`,
  });
  if (zaken) rd += 1;
  const gatarad = !zaken && !leap && mo.weekday === 2 && mo.partsInDay >= 9 * 1080 + 204;
  steps.push({
    rule: 'gatarad', applies: gatarad, from: rd, to: gatarad ? rd + 1 : rd,
    note: zaken ? 'Molad zaken has already moved the day, so GaTaRaD is not needed.'
      : leap ? 'This is a leap year, so GaTaRaD cannot apply.'
      : gatarad ? 'Common year, molad on Tuesday at 9h 204p or later. Rosh Hashana on Tuesday would make the year 356 days long, so it moves on.'
        : 'Common year, but the molad is not on Tuesday at 9h 204p or later.',
  });
  if (gatarad) rd += 1;
  const betu = !zaken && prevLeap && mo.weekday === 1 && mo.partsInDay >= 15 * 1080 + 589;
  steps.push({
    rule: 'betutakpat', applies: betu, from: rd, to: betu ? rd + 1 : rd,
    note: zaken ? 'Molad zaken has already moved the day, so BeTU\'TaKPaT is not needed.'
      : !prevLeap ? 'The previous year was not a leap year, so BeTU\'TaKPaT cannot apply.'
      : betu ? 'The year after a leap year, molad on Monday at 15h 589p or later. Without this the previous year would be 382 days long, so Rosh Hashana moves to Tuesday.'
        : 'The year after a leap year, but the molad is not on Monday at 15h 589p or later.',
  });
  if (betu) rd += 1;
  const wd = weekdayOfRd(rd);
  const adu = wd === 0 || wd === 3 || wd === 5;
  steps.push({
    rule: 'adu', applies: adu, from: rd, to: adu ? rd + 1 : rd,
    note: adu ? `That day would be a ${['Sunday', '', '', 'Wednesday', '', 'Friday'][wd]}, which lo ADU forbids, so it moves one more day.`
      : 'The day is not Sunday, Wednesday or Friday, so lo ADU does nothing.',
  });
  if (adu) rd += 1;
  return { molad: mo, leap, prevLeap, steps, rd };
}

/** Alternative year counts. */
export const YEAR_COUNTS = {
  am: { label: 'AM (from molad BaHaRaD)', fromAm: (am) => am, toAm: (n) => n },
  weyad: { label: 'From molad WeYaD (AM − 1)', fromAm: (am) => am - 1, toAm: (n) => n + 1 },
  se: { label: 'Seleucid era (minyan shetarot, AM − 3449)', fromAm: (am) => am - 3449, toAm: (n) => n + 3449 },
  hurban3828: { label: 'From the destruction, variant: AM − 3828', fromAm: (am) => am - 3828, toAm: (n) => n + 3828 },
  hurban3829: { label: 'From the destruction, variant: AM − 3829', fromAm: (am) => am - 3829, toAm: (n) => n + 3829 },
  hurban3830: { label: 'From the destruction, variant: AM − 3830', fromAm: (am) => am - 3830, toAm: (n) => n + 3830 },
};

export function formatHebrewYear(am, count = 'am') {
  const c = YEAR_COUNTS[count] || YEAR_COUNTS.am;
  const n = c.fromAm(am);
  if (count === 'am') return `AM ${am}`;
  const short = { weyad: 'WeYaD', se: 'SE', hurban3828: 'Ḥurban*', hurban3829: 'Ḥurban*', hurban3830: 'Ḥurban*' }[count];
  return `${short} ${n} (AM ${am})`;
}
