import {
  shell, hero, el, $, UrlState, COMMON_DEFAULTS, settingsPanel, placeOf, dtOf, ready, href, downloadCSV, csvButton,
} from '../ui/common.js';
import { drawHorizon } from '../ui/horizon.js';
import {
  monthsInYear, monthNames, absoluteMonth, moladTraditional, moladClock, roshChodeshDays, hebrewFromRd,
  postponementSteps, JER_OFF, formatHebrewYear, yearMonthFromAbsolute,
} from '../engine/hebrew.js';
import { moladVsConj } from '../engine/conj.js';
import { makeContext, firstVisibleEvening } from '../engine/rules.js';
import { sunriseUT, catText, CAT_COLOURS } from '../engine/sky.js';
import { deltaTSigma, isDeltaTExtrapolated } from '../engine/deltat.js';
import {
  RD2JD, formatInstant, formatDate, formatHours, decimalYear, jdFromCivil, rdFromJd, WEEKDAYS_SHORT, civilFromJd, MONTHS, formatYear, weekdayOfJd, hms,
} from '../engine/dates.js';

shell('time-machine');
const main = $('#app');
main.before(hero('time-machine.svg', 'Time Machine', 'Pick any month from AM 1 (3761 BCE) onwards. See the molad, the mean and the real new moon, the sunsets, and whether the crescent was on the horizon.'));

const todayHeb = hebrewFromRd(rdFromJd(Date.now() / 86400000 + 2440587.5));
const state = new UrlState({ ...COMMON_DEFAULTS, y: todayHeb.year, m: todayHeb.month });

// ------------------------------------------------------------------ inputs
const yearI = el('input', { type: 'number', value: state.get('y'), min: -3000, max: 13760, 'aria-label': 'Hebrew year (AM)' });
const monthS = el('select', { 'aria-label': 'Hebrew month' });
const prevB = el('button', { class: 'btn', 'aria-label': 'Previous month' }, '◀');
const nextB = el('button', { class: 'btn', 'aria-label': 'Next month' }, '▶');
const cy = el('input', { type: 'number', value: 2025, 'aria-label': 'Civil year' });
const cera = el('select', { 'aria-label': 'Era' }, el('option', { value: 'ce' }, 'CE'), el('option', { value: 'bce' }, 'BCE'));
const cm = el('select', { 'aria-label': 'Civil month' }, MONTHS.map((t, i) => el('option', { value: i + 1 }, t)));
const cd = el('input', { type: 'number', value: 22, min: 1, max: 31, 'aria-label': 'Day', style: { width: '70px' } });
const goB = el('button', { class: 'btn' }, 'Go to date');

function fillMonths() {
  const y = +yearI.value;
  monthS.replaceChildren(...monthNames(y).map((n, i) => el('option', { value: i, selected: i === state.get('m') ? true : null }, n)));
}
function setMonth(y, m) { state.set({ y, m }); yearI.value = y; fillMonths(); render(); }
yearI.addEventListener('change', () => { const y = Math.round(+yearI.value); const m = Math.min(state.get('m'), monthsInYear(y) - 1); setMonth(y, m); });
monthS.addEventListener('change', () => setMonth(+yearI.value, +monthS.value));
prevB.addEventListener('click', () => { const L = absoluteMonth(state.get('y'), state.get('m')) - 1; const ym = yearMonthFromAbsolute(L); setMonth(ym.year, ym.month); });
nextB.addEventListener('click', () => { const L = absoluteMonth(state.get('y'), state.get('m')) + 1; const ym = yearMonthFromAbsolute(L); setMonth(ym.year, ym.month); });
goB.addEventListener('click', () => {
  let y = Math.round(+cy.value); if (cera.value === 'bce') y = 1 - y;
  const jd = jdFromCivil(y, +cm.value, +cd.value, state.get('cal'));
  const h = hebrewFromRd(rdFromJd(jd + 0.5));
  setMonth(h.year, h.month);
});

const settings = settingsPanel(state, ['loc', 'dt', 'crit', 'cal', 'era', 'yc'], () => render());
main.append(
  el('section', { class: 'card' },
    el('div', { class: 'controls' },
      el('label', { class: 'field' }, el('span', {}, 'Hebrew year (AM)'), yearI),
      el('label', { class: 'field' }, el('span', {}, 'Month'), monthS),
      el('div', { class: 'field' }, el('span', {}, ' '), el('div', { class: 'controls' }, prevB, nextB)),
    ),
    el('div', { class: 'controls', style: { marginTop: '10px' } },
      el('label', { class: 'field' }, el('span', {}, 'Or a civil date'), el('div', { class: 'controls' }, cd, cm, cy, cera)),
      el('div', { class: 'field' }, el('span', {}, ' '), goB)),
    settings),
);
const out = el('div');
main.append(out);
fillMonths();

// ------------------------------------------------------------------ rendering
const fmtOpts = () => ({ calendar: state.get('cal'), era: state.get('era') });

function render() {
  const y = state.get('y'), i = Math.min(state.get('m'), monthsInYear(y) - 1);
  const L = absoluteMonth(y, i);
  const dt = dtOf(state), place = placeOf(state);
  const lmt = place.lon / 360; // local mean time offset at the place
  const ctx = makeContext({ place, dt, criterion: state.get('crit'), level: state.get('lvl') });
  const mv = moladVsConj(L, dt);
  const mo = mv.molad;
  const conj = mv.conjUT;
  const t0 = Math.min(mo.jdUT, conj);
  const dStart = Math.floor(t0 + lmt - RD2JD) - 1;
  const days = [];
  for (let d = dStart; d <= dStart + 4; d++) {
    days.push({ d, sunrise: sunriseUT(ctx.stateAt, d, place.lat, place.lon), sunset: ctx.sunset(d) });
  }
  const evenings = days.filter((x) => x.sunset && x.sunset > conj).slice(0, 3).map((x) => ({ ...x, res: ctx.evening(x.d) }));
  const mornings = days.filter((x) => x.sunrise && x.sunrise < conj).slice(-2).map((x) => ({ ...x, res: ctx.morning(x.d) }));
  const obsEve = firstVisibleEvening(L, ctx);
  const rc = roshChodeshDays(y, i);
  const name = monthNames(y)[i];
  const yearLabel = formatHebrewYear(y, state.get('yc'));
  const dec = decimalYear(conj);
  const sigma = deltaTSigma(dec); // seconds
  const O = fmtOpts();
  const T = (jd, extra = {}) => formatInstant(jd, { offsetDays: lmt, ...O, ...extra });
  const tishrei = i === 0;
  const firstDay = tishrei ? rc[0] : rc[rc.length - 1]; // the 1st of the month

  out.replaceChildren();
  // summary
  const warn = [];
  if (isDeltaTExtrapolated(dec)) warn.push(dec > 2026 ? 'This date is in the future, so Earth-rotation (ΔT) values are an extrapolation.' : 'This date is before 720 BCE, so ΔT comes from a long-term fit, not from eclipse records.');
  if (dec < -2000 || dec > 4000) warn.push('Moon and sun positions for visibility use Meeus series, which lose accuracy this far from the present (the new moon times themselves come from DE441).');
  out.append(el('section', { class: 'card' },
    el('h2', {}, `${name} ${yearLabel}`),
    el('p', { class: 'big' }, `Molad: ${moladTraditional(mo)}`),
    el('p', {}, `That is ${formatInstant(mo.jdLmt, { ...O, seconds: true })} Jerusalem mean time (${formatInstant(mo.jdUT, O)} UT).`),
    warn.length ? el('div', { class: 'note' }, warn.join(' ')) : null,
    el('dl', { class: 'kv' },
      el('dt', {}, 'True new moon'), el('dd', {}, `${formatInstant(conj, O)} UT  ·  ${T(conj, { weekday: false })} local mean time at ${place.name}`),
      el('dt', {}, 'Mean new moon'), el('dd', {}, `${formatInstant(mv.meanUT, O)} UT`),
      el('dt', {}, 'Molad − true new moon'), el('dd', {}, el('b', {}, formatHours(mv.hTrue)), ` (${mv.hTrue > 0 ? 'molad later' : 'molad earlier'})`),
      el('dt', {}, 'Molad − mean new moon'), el('dd', {}, formatHours(mv.hMean)),
      el('dt', {}, 'Uncertainty'), el('dd', {}, `±${fmtSigma(sigma)} on every UT time (1σ of ΔT, ${dt.model === 'em2006' ? 'Espenak & Meeus' : dt.model}); the new moon in TT is exact to seconds (${mv.source}).`),
      el('dt', {}, 'Fixed calendar Rosh Chodesh'), el('dd', {}, rc.map((r) => formatDate(r + RD2JD, O)).join(' and ') + (tishrei ? ' (Rosh Hashana)' : '')),
      el('dt', {}, 'Observational alternative'), el('dd', {}, `Crescent first seen on the evening of ${formatDate(obsEve + RD2JD, O)}, so day 1 would be ${formatDate(obsEve + 1 + RD2JD, O)}`, obsCompare(obsEve + 1, firstDay)),
    ),
    tishrei ? postponementBox(y) : null,
    el('div', { class: 'toolbar' },
      el('a', { class: 'btn small', href: href('meridian-map', { mode: 'month', L }) }, 'Meridian for this month'),
      el('a', { class: 'btn small', href: href('deviation', { c: dec.toFixed(1) }) }, 'See it in the Deviation Explorer'),
      el('a', { class: 'btn small', href: href('visibility-map', { jd: Math.floor((evenings[0] ? evenings[0].sunset : conj) - 0.25) + 0.5 }) }, 'World visibility that evening'),
      el('a', { class: 'btn small', href: href('announcer', { y, m: i }) }, 'Announce it'),
    ),
  ));

  // timeline strip
  const strip = timeline({ days, mo, mv, rc, obsEve, lmt, ctx, O });
  out.append(el('section', { class: 'card' }, el('h3', {}, 'Timeline'),
    el('p', { class: 'muted' }, `Times on the strip are local mean time at ${place.name}. Shaded bands are night. Hebrew days run from sunset to sunset.`),
    el('div', { class: 'strip' }, strip),
    el('div', { class: 'legend' },
      el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'molad'),
      el('span', {}, el('i', { style: { background: 'var(--blue)' } }), 'true new moon'),
      el('span', {}, el('i', { style: { background: 'var(--teal)' } }), 'mean new moon'),
      el('span', {}, el('i', { style: { background: 'color-mix(in srgb, var(--gold) 45%, transparent)' } }), 'fixed Rosh Chodesh'),
      el('span', {}, el('i', { style: { background: 'color-mix(in srgb, var(--teal) 45%, transparent)' } }), 'first day by observation')),
  ));

  // horizon views
  const hz = el('div', { class: 'horizons' });
  const cards = [...mornings.map((x) => ({ ...x, kind: 'morning' })), ...evenings.map((x) => ({ ...x, kind: 'evening' }))];
  out.append(el('section', { class: 'card' }, el('h3', {}, 'On the horizon'),
    el('p', { class: 'muted' }, 'Old moon on the mornings before the new moon, new crescent on the evenings after. Drawn at the Yallop "best time". The moon is drawn much bigger than life and the lit part is exaggerated so you can see which way it faces; its colour is the visibility category.'),
    hz));
  const csvRows = [];
  for (const c of cards) {
    const r = c.res;
    if (!r) continue;
    const cv = el('canvas', { 'aria-label': `${c.kind} sky on ${formatDate(c.d + RD2JD, O)}` });
    const age = ((c.kind === 'evening' ? c.sunset : c.sunrise) - conj) * 24;
    const cat = r.catY;
    const qline = r.q === null ? r.reason : `q = ${r.q.toFixed(3)} · Odeh V = ${r.v.toFixed(2)} · lag ${Math.round(r.lag * 1440)} min`;
    hz.append(el('div', { class: 'hz' }, cv, el('div', { class: 'cap' },
      el('b', {}, `${c.kind === 'evening' ? 'Evening' : 'Morning'} of ${WEEKDAYS_SHORT[weekdayOfJd(c.d + RD2JD)]} ${formatDate(c.d + RD2JD, { ...O, weekday: false })}`), el('br'),
      `Moon age ${formatHours(age)} at ${c.kind === 'evening' ? 'sunset' : 'sunrise'}`, el('br'),
      el('span', { class: 'cat', style: { background: CAT_COLOURS[cat] } }, cat === 'X' ? '–' : cat), ' ', catText('yallop', cat), el('br'),
      el('small', {}, qline))));
    requestAnimationFrame(() => drawHorizon(cv, r));
    csvRows.push([c.kind, formatDate(c.d + RD2JD, O), age, r.q, r.v, r.lag === null ? '' : r.lag * 1440, cat]);
  }
  if (!cards.length) hz.append(el('p', {}, 'No sunsets or sunrises found at this location (polar day or night).'));

  // events table + CSV
  const events = [
    ['molad', mo.jdUT, moladTraditional(mo) + ' (' + moladClock(mo) + ' Jerusalem)'],
    ['mean new moon', mv.meanUT, ''],
    ['true new moon', conj, mv.source],
    ...days.flatMap((x) => [['sunrise', x.sunrise, ''], ['sunset', x.sunset, '']]),
  ].filter((e) => e[1]).sort((a, b) => a[1] - b[1]);
  const tbody = events.map((e) => el('tr', {}, el('td', {}, e[0]), el('td', {}, formatInstant(e[1], O)), el('td', {}, T(e[1])), el('td', {}, e[2])));
  out.append(el('section', { class: 'card' }, el('h3', {}, 'All the times'),
    el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Event'), el('th', {}, 'UT'), el('th', {}, `Local mean time, ${place.name}`), el('th', {}, 'Note'))), el('tbody', {}, tbody))),
    el('div', { class: 'toolbar' }, csvButton('Download events (CSV)', () => downloadCSV(`molad-${y}-${i + 1}-events.csv`, ['event', 'jd_ut', 'ut', 'local_mean_time', 'note'], events.map((e) => [e[0], e[1], formatInstant(e[1], O), T(e[1]), e[2]]))),
      csvButton('Download crescent data (CSV)', () => downloadCSV(`molad-${y}-${i + 1}-crescent.csv`, ['kind', 'date', 'moon_age_h', 'yallop_q', 'odeh_v', 'lag_min', 'yallop_category'], csvRows))),
  ));
  document.title = `${name} ${y} · Time Machine · Molad`;
}

function fmtSigma(sec) {
  if (sec < 60) return `${sec < 1 ? sec.toFixed(1) : Math.round(sec)} s`;
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  return formatHours(sec / 3600, { sign: false });
}
function obsCompare(obsDay1, firstDay) {
  const d = obsDay1 - firstDay;
  if (d === 0) return ' (the same as the fixed calendar)';
  return ` (${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'later' : 'earlier'} than the fixed calendar's 1st of the month)`;
}

function postponementBox(y) {
  const p = postponementSteps(y);
  const used = p.steps.filter((s) => s.applies);
  const names = { zaken: 'molad zaken', gatarad: 'GaTaRaD', betutakpat: 'BeTU\'TaKPaT', adu: 'lo ADU' };
  return el('div', { class: 'note' },
    used.length ? `Postponements that applied this year: ${used.map((s) => names[s.rule]).join(', ')}. ` : 'No postponements applied this year: Rosh Hashana is on the day of the molad. ',
    el('a', { href: href('postponements', { y }) }, 'Step through them in the Postponement Machine'), '.');
}

function timeline({ days, mo, mv, rc, obsEve, lmt, ctx, O }) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
  const W = 1000, H = 190;
  const ta = days[0].d + RD2JD - lmt, tb = days[days.length - 1].d + 1 + RD2JD - lmt; // UT of local midnights
  const X = (t) => (t - ta) / (tb - ta) * W;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Timeline of the molad, new moons, sunsets and Rosh Chodesh' });
  svg.append(s('rect', { x: 0, y: 30, width: W, height: 60, fill: 'var(--surface2)' }));
  // nights
  for (let k = 0; k < days.length; k++) {
    const ss = days[k].sunset, sr = days[k + 1] && days[k + 1].sunrise;
    if (ss) svg.append(s('rect', { x: X(ss), y: 30, width: Math.max(0, X(sr || tb) - X(ss)), height: 60, fill: 'var(--bg)', opacity: 0.85 }));
  }
  if (days[0].sunrise) svg.append(s('rect', { x: 0, y: 30, width: X(days[0].sunrise), height: 60, fill: 'var(--bg)', opacity: 0.85 }));
  // day labels at local noon
  for (const x of days) {
    const noon = x.d + 0.5 + RD2JD - lmt;
    svg.append(s('text', { x: X(noon), y: 22, 'text-anchor': 'middle', 'font-size': 13, fill: 'var(--muted)' }, `${WEEKDAYS_SHORT[weekdayOfJd(x.d + RD2JD)]} ${Math.floor(civilFromJd(x.d + RD2JD, O.calendar).day)}`));
    svg.append(s('line', { x1: X(x.d + RD2JD - lmt), x2: X(x.d + RD2JD - lmt), y1: 26, y2: 94, stroke: 'var(--line)' }));
  }
  // Rosh Chodesh spans (Hebrew day = sunset before to sunset)
  const span = (rdDay, y, colour, label) => {
    const a = ctx.sunset(rdDay - 1), b = ctx.sunset(rdDay);
    if (!a || !b) return;
    svg.append(s('rect', { x: X(a), y, width: X(b) - X(a), height: 18, rx: 4, fill: colour, opacity: 0.55 }));
    svg.append(s('text', { x: X(a) + 4, y: y + 13, 'font-size': 11.5, fill: 'var(--fg)' }, label));
  };
  rc.forEach((r, k) => span(r, 104, 'var(--gold)', rc.length === 2 ? `Rosh Chodesh day ${k + 1}` : 'Rosh Chodesh'));
  span(obsEve + 1, 126, 'var(--teal)', 'day 1 by observation');
  // markers
  const mark = (t, colour, label, row, dash) => {
    if (t < ta || t > tb) return;
    svg.append(s('line', { x1: X(t), x2: X(t), y1: 30, y2: 150 + row * 14, stroke: colour, 'stroke-width': 2.2, 'stroke-dasharray': dash || '' }));
    const anchor = X(t) > W - 160 ? 'end' : 'start';
    svg.append(s('text', { x: X(t) + (anchor === 'end' ? -4 : 4), y: 160 + row * 14, 'font-size': 12, fill: colour, 'text-anchor': anchor }, `${label} ${hms(t + lmt + 0.5)}`)); // JD days start at noon
  };
  mark(mo.jdUT, 'var(--gold)', 'molad', 0);
  mark(mv.conjUT, 'var(--blue)', 'true new moon', 1);
  mark(mv.meanUT, 'var(--teal)', 'mean new moon', 2, '5 4');
  return svg;
}

await ready();
render();
void formatYear;
