import { shell, hero, el, $, UrlState, href, ready, downloadCSV, csvButton } from '../ui/common.js';
import {
  monthNames, monthsInYear, absoluteMonth, molad, yearMonthFromAbsolute, HEB_DAY_NAMES, hebrewFromRd, JER_OFF,
} from '../engine/hebrew.js';
import { moladVsConj } from '../engine/conj.js';
import { formatInstant, rdFromJd, civilFromJd, weekdayOfJd, WEEKDAYS, jdFromCalendar } from '../engine/dates.js';

shell('announcer');
const main = $('#app');
main.before(hero('announcer.svg', 'Molad Announcer', 'The molad for any month the way it is announced in shul, converted to Jerusalem time, Israel clock time and your own time, with the real new moon alongside.'));

const today = hebrewFromRd(rdFromJd(Date.now() / 86400000 + 2440587.5));
const nextMonth = yearMonthFromAbsolute(absoluteMonth(today.year, today.month) + 1);
const state = new UrlState({ y: nextMonth.year, m: nextMonth.month });

const yI = el('input', { type: 'number', value: state.get('y'), 'aria-label': 'Hebrew year' });
const mS = el('select', { 'aria-label': 'Month' });
const out = el('div'), list = el('div');
main.append(el('section', { class: 'card' },
  el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'Year (AM)'), yI), el('label', { class: 'field' }, el('span', {}, 'Month'), mS)), out),
el('section', { class: 'card' }, el('h3', {}, 'The next twelve'), list),
el('section', { class: 'card' }, el('h3', {}, 'Notes'),
  el('p', {}, 'The molad is counted in hours from 6 pm the evening before, and parts (chalakim): 1080 parts to the hour, so one part is 3⅓ seconds and 18 parts make a minute. In shul it is usually given as a clock time plus chalakim, for example "Tuesday night, 11:24 and 7 chalakim". Every molad is a whole number of parts, so the smaller unit (rega) is always zero.'),
  el('p', {}, 'The announced time is Jerusalem mean time, which runs 20 minutes 56 seconds behind Israel Standard Time (UTC+2). Israel clock time here uses today\'s daylight-saving rule, so it is only meaningful for recent years.')));

function fillMonths() {
  const y = +yI.value;
  mS.replaceChildren(...monthNames(y).map((n, i) => el('option', { value: i, selected: i === state.get('m') ? true : null }, n)));
}
function lastSunday(y, month) { // UT JD of 00:00 on the last Sunday of the month (Gregorian)
  let jd = jdFromCalendar(y, month + 1, 1, true) - 1;
  while (weekdayOfJd(jd) !== 0) jd -= 1;
  return jd;
}
function israelOffset(jdUT) {
  const c = civilFromJd(jdUT, 'gregorian');
  if (c.year < 2013) return { h: 2, name: 'IST (daylight saving not modelled before 2013)' };
  const start = lastSunday(c.year, 3) - 2 + 2 / 24 - 2 / 24; // Friday before the last Sunday of March, 02:00 local = 00:00 UT
  const end = lastSunday(c.year, 10) + 2 / 24 - 3 / 24; // last Sunday of October, 02:00 local daylight = 23:00 UT the day before
  return jdUT >= start && jdUT < end ? { h: 3, name: 'IDT (UTC+3)' } : { h: 2, name: 'IST (UTC+2)' };
}

function announcement(mo) {
  const lmtFrac = ((mo.lmtRd % 1) + 1) % 1;
  const h24 = Math.floor(lmtFrac * 24 + 1e-9);
  const minutes = Math.floor(mo.parts / 18), chal = mo.parts % 18;
  const night = mo.hours < 6; // 6 pm to midnight belongs to the next Hebrew day
  const civilDay = night ? HEB_DAY_NAMES[(mo.weekday + 6) % 7] : HEB_DAY_NAMES[mo.weekday];
  const h12 = ((h24 + 11) % 12) + 1, ampm = h24 < 12 ? 'am' : 'pm';
  const part = night ? `${civilDay} night` : h24 < 12 ? `${civilDay} morning` : `${civilDay} afternoon`;
  return `${part}, ${h12}:${String(minutes).padStart(2, '0')} ${ampm} and ${chal} chalak${chal === 1 ? '' : 'im'}`;
}

function render() {
  const y = Math.round(+yI.value), i = Math.min(+mS.value || 0, monthsInYear(y) - 1);
  state.set({ y, m: i });
  const L = absoluteMonth(y, i);
  const mv = moladVsConj(L);
  const mo = mv.molad;
  const isr = israelOffset(mo.jdUT);
  const local = (() => {
    try {
      const d = new Date((mo.jdUT - 2440587.5) * 86400000);
      if (Math.abs(mo.jdUT - 2460000) > 60000) return 'not shown for dates this far from today';
      return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
    } catch { return '–'; }
  })();
  out.replaceChildren(
    el('h2', {}, `Molad ${monthNames(y)[i]} ${y}`),
    el('p', { class: 'big' }, announcement(mo)),
    el('dl', { class: 'kv' },
      el('dt', {}, 'Traditional'), el('dd', {}, `Day ${mo.weekday + 1} (${HEB_DAY_NAMES[mo.weekday]}), ${mo.hours} hours, ${mo.parts} parts`),
      el('dt', {}, 'Jerusalem mean time'), el('dd', {}, formatInstant(mo.jdLmt, { seconds: true })),
      el('dt', {}, 'Israel clock time'), el('dd', {}, `${formatInstant(mo.jdUT + isr.h / 24, { seconds: false })} ${isr.name}`),
      el('dt', {}, 'Your time'), el('dd', {}, local),
      el('dt', {}, 'UT'), el('dd', {}, formatInstant(mo.jdUT)),
      el('dt', {}, 'Real new moon'), el('dd', {}, `${formatInstant(mv.conjUT)} UT, so the molad is ${mv.hTrue >= 0 ? 'later' : 'earlier'} by ${Math.abs(mv.hTrue).toFixed(1)} hours`)),
    el('div', { class: 'toolbar' }, el('a', { class: 'btn small', href: href('time-machine', { y, m: i }) }, 'Open in the Time Machine')));
  const rows = [];
  for (let k = 0; k < 12; k++) {
    const ym = yearMonthFromAbsolute(L + k), m2 = moladVsConj(L + k);
    rows.push([`${monthNames(ym.year)[ym.month]} ${ym.year}`, announcement(m2.molad), formatInstant(m2.molad.jdLmt), formatInstant(m2.conjUT), m2.hTrue]);
  }
  list.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', {}, 'Month'), el('th', {}, 'Announced'), el('th', {}, 'Jerusalem mean time'), el('th', {}, 'Real new moon (UT)'), el('th', { class: 'num' }, 'Molad − real'))),
    el('tbody', {}, rows.map((r) => el('tr', {}, el('td', {}, r[0]), el('td', {}, r[1]), el('td', {}, r[2]), el('td', {}, r[3]), el('td', { class: 'num' }, `${r[4] >= 0 ? '+' : ''}${r[4].toFixed(1)} h`)))))),
  csvButton('Download (CSV)', () => downloadCSV(`molad-${y}-${i + 1}-next12.csv`, ['month', 'announced', 'jerusalem_mean_time', 'true_new_moon_ut', 'molad_minus_true_h'], rows)));
}

yI.addEventListener('change', () => { fillMonths(); render(); });
mS.addEventListener('change', render);
await ready();
fillMonths();
render();
void molad; void JER_OFF; void WEEKDAYS;
