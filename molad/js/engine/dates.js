// Civil dates, Julian Day numbers and display helpers.
// Years are astronomical internally (year 0 = 1 BCE, -1 = 2 BCE).
import { mod } from './util.js';

/** JD of midnight at the start of RD day. RD 1 = Monday 1 Jan 1 CE (proleptic Gregorian). */
export const RD2JD = 1721424.5;
/** First Gregorian day: 15 Oct 1582 (midnight UT). */
export const GREGORIAN_START_JD = 2299160.5;

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Meeus ch. 7. gregorian=true for the Gregorian calendar, false for Julian. Day may be fractional. */
export function jdFromCalendar(year, month, day, gregorian) {
  let Y = year, M = month;
  if (M <= 2) { Y -= 1; M += 12; }
  let B = 0;
  if (gregorian) { const A = Math.floor(Y / 100); B = 2 - A + Math.floor(A / 4); }
  return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + day + B - 1524.5;
}

/** Inverse of jdFromCalendar. Returns {year, month, day (fractional)}. */
export function calendarFromJd(jd, gregorian) {
  const Z = Math.floor(jd + 0.5), F = jd + 0.5 - Z;
  let A = Z;
  if (gregorian) {
    const alpha = Math.floor((Z - 1867216.25) / 36524.25);
    A = Z + 1 + alpha - Math.floor(alpha / 4);
  }
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const D = Math.floor(365.25 * C);
  const E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + F;
  const month = E < 14 ? E - 1 : E - 13;
  const year = month > 2 ? C - 4716 : C - 4715;
  return { year, month, day };
}

/** calendar: 'auto' (Julian before 15 Oct 1582), 'julian' or 'gregorian'. */
export function usesGregorian(jd, calendar) {
  if (calendar === 'julian') return false;
  if (calendar === 'gregorian') return true;
  return jd >= GREGORIAN_START_JD;
}

export function civilFromJd(jd, calendar = 'auto') {
  const greg = usesGregorian(jd, calendar);
  const c = calendarFromJd(jd, greg);
  return { ...c, gregorian: greg };
}

export function jdFromCivil(year, month, day, calendar = 'auto') {
  if (calendar === 'julian') return jdFromCalendar(year, month, day, false);
  if (calendar === 'gregorian') return jdFromCalendar(year, month, day, true);
  const g = jdFromCalendar(year, month, day, true);
  return g >= GREGORIAN_START_JD ? g : jdFromCalendar(year, month, day, false);
}

/** Weekday index (0 = Sunday) of the civil day containing jd (UT or any local time scale). */
export const weekdayOfJd = (jd) => mod(Math.floor(jd + 1.5), 7);
/** Weekday of an RD day (0 = Sunday). */
export const weekdayOfRd = (rd) => mod(rd, 7);

export const rdFromJd = (jd) => Math.floor(jd - RD2JD);

/** Year display. era: 'bce' (1 BCE / 1 CE, no year 0) or 'astro' (0, -1, ...). */
export function formatYear(y, era = 'bce') {
  if (era === 'astro') return String(y);
  return y <= 0 ? `${1 - y} BCE` : `${y} CE`;
}

/** Decimal year (for ΔT etc.), from JD. Close enough for ΔT purposes. */
export const decimalYear = (jd) => 2000 + (jd - 2451545.0) / 365.25;
export const jdFromDecimalYear = (y) => 2451545.0 + (y - 2000) * 365.25;

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** Split a fractional day into h:m(:s). */
export function hms(fracDay, withSeconds = false) {
  let s = Math.round(mod(fracDay, 1) * 86400);
  if (s >= 86400) s -= 86400;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (withSeconds) return `${pad(h)}:${pad(m)}:${pad(sec)}`;
  // round to the minute
  let mm = Math.round((s % 3600) / 60), hh = h;
  if (mm === 60) { mm = 0; hh = (hh + 1) % 24; }
  return `${pad(hh)}:${pad(mm)}`;
}

/**
 * Format an instant. jd is a JD on some time scale; offsetDays is added first
 * (for example +35.2345/360 for Jerusalem mean time from UT).
 */
export function formatInstant(jd, { offsetDays = 0, calendar = 'auto', era = 'bce', weekday = true, seconds = false, time = true } = {}) {
  const local = jd + offsetDays;
  const c = civilFromJd(local, calendar);
  const dayInt = Math.floor(c.day);
  let s = '';
  if (weekday) s += WEEKDAYS_SHORT[weekdayOfJd(local)] + ' ';
  s += `${dayInt} ${MONTHS[c.month - 1]} ${formatYear(c.year, era)}`;
  if (time) s += ', ' + hms(c.day - dayInt, seconds);
  return s;
}

export function formatDate(jd, opts = {}) {
  return formatInstant(jd, { ...opts, time: false });
}

/** Signed hours as "+2h 05m" or "−13h 20m". */
export function formatHours(h, { sign = true } = {}) {
  if (h === null || h === undefined || Number.isNaN(h)) return '–';
  const neg = h < 0;
  let totalMin = Math.round(Math.abs(h) * 60);
  const hh = Math.floor(totalMin / 60), mm = totalMin % 60;
  const body = `${hh}h ${pad(mm)}m`;
  if (!sign) return (neg ? '−' : '') + body;
  return (neg ? '−' : '+') + body;
}

export { pad };
