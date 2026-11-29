import { shell, hero, el, $, UrlState, ready, href, downloadCSV, csvButton, cssVar } from '../ui/common.js';
import { Chart, yearTick } from '../ui/chart.js';
import { DT_MODELS, deltaT, deltaTRate, deltaTSigma, excessLodMs } from '../engine/deltat.js';
import { MEAN_T2, meanNewMoonJDE } from '../engine/astro.js';
import { MOLAD_MONTH_DAYS, monthsElapsed, molad, yearMonthFromAbsolute } from '../engine/hebrew.js';
import { kForMolad } from '../engine/conj.js';
import { decimalYear, formatYear, formatHours } from '../engine/dates.js';

shell('drift-lab');
const main = $('#app');
main.before(hero('drift-lab.svg', 'Drift Lab', 'The molad month never changes. The real month, counted in days, slowly does. Here is why, and what it adds up to.'));

const state = new UrlState({ dt: 'em2006', lod: 1.75, ndot: -25.86, era: 'bce' });
const NDOT0 = -25.858;
/** T² coefficient of the mean lunation for a given tidal acceleration ṅ (″/cy²). See the Methods page. */
const c2For = (ndot) => MEAN_T2 * (-(ndot / 2 + 6.16)) / 6.775;

const dtS = el('select', { 'aria-label': 'ΔT model' }, Object.entries(DT_MODELS).map(([k, m]) => el('option', { value: k, selected: state.get('dt') === k ? true : null }, m.label)));
const lodI = el('input', { type: 'range', min: 1.0, max: 2.6, step: 0.05, value: state.get('lod'), 'aria-label': 'Lengthening of the day, ms per century' });
const ndI = el('input', { type: 'range', min: -30, max: -20, step: 0.1, value: state.get('ndot'), 'aria-label': 'Lunar tidal acceleration, arcseconds per century squared' });
const lodL = el('b'), ndL = el('b');
const box1 = el('div', { class: 'chartbox short' }), box2 = el('div', { class: 'chartbox short' });
const table = el('div'), side = el('div'), events = el('div');
main.append(
  el('section', { class: 'card' },
    el('p', {}, 'The molad month is fixed at 29 days 12 hours and 793 parts, which is 29.530594 days. It is counted in ordinary days (sunrise to sunrise, near enough). The real average month has changed over time for two reasons, both caused by the tides:'),
    el('ol', {},
      el('li', {}, 'The moon is slowly moving away from the Earth, so its orbit takes longer. Measured in uniform atomic-style time (TT), the month gets a little longer each century.'),
      el('li', {}, 'The Earth\'s spin is slowing down, so the day gets longer. A longer day means fewer days in a month, and this effect is bigger than the first.')),
    el('p', {}, 'Two thousand years ago the month in uniform time was about 0.4 seconds shorter than now, but the days were shorter too and that more than made up for it. The two effects cancelled out between roughly 200 BCE and 500 CE, which is why the molad looks so good in that era. Since then the days have lengthened, so the real month has fewer of them, and the fixed molad has gradually fallen behind.'),
    el('div', { class: 'controls' },
      el('label', { class: 'field' }, el('span', {}, 'Earth rotation (ΔT) model'), dtS),
      el('label', { class: 'field grow', id: 'lodf' }, el('span', {}, 'Lengthening of the day (tidal model only): ', lodL), lodI),
      el('label', { class: 'field grow' }, el('span', {}, 'Moon\'s tidal acceleration ṅ: ', ndL), ndI)),
    el('h3', {}, 'Molad month minus the real mean month (seconds per month)'), box1,
    el('div', { class: 'legend' }, el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'total: molad minus the real month in days'),
      el('span', {}, el('i', { style: { background: 'var(--blue)' } }), 'from the moon\'s orbit (month in uniform time)'),
      el('span', {}, el('i', { style: { background: 'var(--rose)' } }), 'from the length of the day')),
    el('h3', {}, 'What it adds up to: the molad against the mean new moon (hours)'), box2,
    el('div', { class: 'legend' }, el('span', {}, el('i', { style: { background: 'var(--teal)' } }), 'molad minus mean new moon, with ΔT 1σ band')),
    events,
    el('div', { class: 'toolbar' }, csvButton('Download (CSV)', exportCSV), el('a', { class: 'btn small', href: href('meridian-map', { mode: 'mean' }) }, 'See the mean line on the map'))),
  el('section', { class: 'card' }, el('h3', {}, 'Table'), table),
  el('section', { class: 'card' }, el('h3', {}, 'Historical month lengths'), side),
);

let S = null;
const c1 = new Chart(box1, { ariaLabel: 'Drift per month', yLabel: 'seconds per month', xFormat: (v, s) => yearTick(state.get('era'))(v, s), yFormat: (v) => `${v > 0 ? '+' : ''}${v}`, xMin: -4000, xMax: 10000,
  tipFormat: (s, i) => `${formatYear(Math.floor(S.x[i]), state.get('era'))}: ${S.total[i].toFixed(2)} s/month<br>day ${S.lod[i] >= 0 ? '+' : ''}${S.lod[i].toFixed(1)} ms`,
  onView: (v) => c2.setView({ x0: v.x0, x1: v.x1 }, false) });
const c2 = new Chart(box2, { ariaLabel: 'Accumulated offset', yLabel: 'hours', xFormat: (v, s) => yearTick(state.get('era'))(v, s), xMin: -4000, xMax: 10000,
  tipFormat: (s, i) => `${formatYear(Math.floor(S.x[i]), state.get('era'))}: molad ${formatHours(S.acc[i])} against the mean`,
  onView: (v) => c1.setView({ x0: v.x0, x1: v.x1 }, false) });

function compute() {
  const model = state.get('dt'), lod = +state.get('lod'), nd = +state.get('ndot');
  const opts = { lodRate: lod };
  const c2v = c2For(nd);
  const n = 140;
  const x = [], total = [], orbit = [], day = [], lodA = [], acc = [], lo = [], hi = [];
  for (let am = -238; am <= 13750; am += 1) {
    const L = monthsElapsed(am), k = kForMolad(L);
    const mo = molad(L);
    const yr = decimalYear(mo.jdUT);
    const T = k / 1236.85;
    const monthTT = 29.530588861 + (2 * c2v * T - 3 * 0.000000150 * T * T + 4 * 0.00000000073 * T ** 3) / 1236.85;
    const rate = deltaTRate(yr, model, opts); // s per year
    const dayPart = rate * monthTT / 365.25; // seconds of ΔT gained per month
    const monthUT = monthTT - dayPart / 86400;
    x.push(yr);
    orbit.push((MOLAD_MONTH_DAYS - monthTT) * 86400);
    day.push(dayPart);
    total.push((MOLAD_MONTH_DAYS - monthUT) * 86400);
    lodA.push(excessLodMs(yr, model, opts));
    const meanUT = meanNewMoonJDE(k, c2v) - deltaT(yr, model, opts) / 86400;
    const h = (mo.jdUT - meanUT) * 24;
    const s = deltaTSigma(yr) / 3600;
    acc.push(h); lo.push(h - s); hi.push(h + s);
  }
  void n;
  S = { x: Float64Array.from(x), total: Float64Array.from(total), orbit: Float64Array.from(orbit), day: Float64Array.from(day), lod: Float64Array.from(lodA), acc: Float64Array.from(acc), lo: Float64Array.from(lo), hi: Float64Array.from(hi) };
}

function update() {
  lodL.textContent = `${(+state.get('lod')).toFixed(2)} ms per century`;
  ndL.textContent = `${(+state.get('ndot')).toFixed(1)}″ per century² (standard ${NDOT0})`;
  $('#lodf').style.opacity = state.get('dt') === 'tidal' ? 1 : 0.4;
  lodI.disabled = state.get('dt') !== 'tidal';
  compute();
  const v1 = c1.view && { ...c1.view };
  c1.setSeries([
    { type: 'line', x: S.x, y: S.orbit, color: cssVar('--blue'), width: 1.4 },
    { type: 'line', x: S.x, y: S.day, color: cssVar('--rose'), width: 1.4 },
    { type: 'line', x: S.x, y: S.total, color: cssVar('--gold'), width: 2.4, hover: true },
  ]);
  // zero-drift era: |total| < 0.1 s
  let z0 = null, z1 = null;
  for (let i = 0; i < S.x.length; i++) if (Math.abs(S.total[i]) < 0.1 && S.x[i] > -1500 && S.x[i] < 1500) { if (z0 === null) z0 = S.x[i]; z1 = S.x[i]; }
  c1.setAnnotations([{ type: 'hline', y: 0, color: cssVar('--muted') }, z0 !== null ? { type: 'xspan', x0: z0, x1: z1, color: cssVar('--teal'), alpha: 0.15, label: 'drift under 0.1 s a month' } : null].filter(Boolean));
  c2.setSeries([{ type: 'band', x: S.x, lo: S.lo, hi: S.hi, color: cssVar('--teal'), alpha: 0.25 }, { type: 'line', x: S.x, y: S.acc, color: cssVar('--teal'), width: 2.2, hover: true }]);
  // round numbers
  const marks = [0.5, 1, 1.5, 2, 3, 6, 9.65, 12];
  const ann = [{ type: 'hline', y: 0, color: cssVar('--muted') }, { type: 'hline', y: 9.65, color: cssVar('--rose'), dash: [5, 4], label: 'mean line leaves the map (9h 39m)' }];
  const found = [];
  for (const m of marks) {
    for (let i = 1; i < S.x.length; i++) if (S.x[i] > 0 && S.acc[i - 1] < m && S.acc[i] >= m) { found.push([m, S.x[i]]); if (m !== 9.65) ann.push({ type: 'vline', x: S.x[i], color: cssVar('--muted'), alpha: 0.5, dash: [2, 4] }); break; }
  }
  c2.setAnnotations(ann);
  if (v1) { c1.setView({ x0: v1.x0, x1: v1.x1 }, false); c2.setView({ x0: v1.x0, x1: v1.x1 }, false); } else { c1.setView({ x0: -1500, x1: 3500 }, false); c2.setView({ x0: -1500, x1: 3500 }, false); }
  const era = state.get('era');
  const minI = S.acc.reduce((b, v, i) => (S.x[i] > -2000 && S.x[i] < 2000 && v < S.acc[b] ? i : b), S.acc.findIndex((_, i) => S.x[i] > -2000));
  events.replaceChildren(el('div', { class: 'note' },
    z0 !== null ? `With these settings the drift is under a tenth of a second a month from about ${formatYear(Math.round(z0), era)} to ${formatYear(Math.round(z1), era)}. ` : '',
    `The molad was closest to the mean new moon around ${formatYear(Math.round(S.x[minI]), era)}, about ${Math.round(S.acc[minI] * 60)} minutes late. `,
    found.length ? 'After that it reaches ' + found.map(([m, y]) => `${m === 9.65 ? '9h 39m (the mean line leaves the map)' : formatHours(m, { sign: false })} in about ${formatYear(Math.round(y), era)}`).join(', ') + '.' : '',
    ' Anything after today is an extrapolation.'));
  // table
  const years = [-499, -199, 100, 500, 1000, 1500, 2025]; // astronomical years: -499 is 500 BCE
  table.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', {}, 'Year'), el('th', { class: 'num' }, 'Length of a day vs. 86,400 s'), el('th', { class: 'num' }, 'Molad minus real month'), el('th', { class: 'num' }, 'Molad minus mean new moon'))),
    el('tbody', {}, years.map((y) => {
      const i = S.x.findIndex((v) => v >= y);
      return el('tr', {}, el('td', {}, y === 2025 ? 'Today' : formatYear(y, era)), el('td', { class: 'num' }, `${S.lod[i] >= 0 ? '+' : ''}${S.lod[i].toFixed(0)} ms`), el('td', { class: 'num' }, `${S.total[i] >= 0 ? '+' : ''}${S.total[i].toFixed(2)} s`), el('td', { class: 'num' }, formatHours(S.acc[i])));
    })))),
  el('p', { class: 'muted' }, `Dr Irv Bromberg finds the mean month today is about 0.6 s shorter than the molad interval, with about 1h 37m of drift since AM 4119. Here: ${S.total[S.x.findIndex((v) => v >= 2025)].toFixed(2)} s, and ${formatHours(S.acc[S.x.findIndex((v) => v >= 2025)] - S.acc[S.x.findIndex((v) => v >= 358)], { sign: false })} since 4119.`));
}

function renderSide() {
  const mol = MOLAD_MONTH_DAYS;
  const bab = 29 + 31 / 60 + 50 / 3600 + 8 / 216000 + 20 / 12960000;
  const row = (name, val, note) => el('tr', {}, el('td', {}, name), el('td', { class: 'num mono' }, val.toFixed(9)), el('td', { class: 'num' }, `${((mol - val) * 86400).toFixed(2)} s`), el('td', {}, note));
  side.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', {}, 'Source'), el('th', { class: 'num' }, 'Days'), el('th', { class: 'num' }, 'Molad longer by'), el('th', {}, 'Note'))),
    el('tbody', {},
      row('Molad: 29d 12h 793p', mol, 'Fixed Hebrew calendar'),
      row('Babylonian (System B): 29;31,50,8,20', bab, 'Sexagesimal; the same number'),
      row('Hipparchus and Ptolemy', bab, 'Taken over from the Babylonians'),
      row('Rabban Gamliel\'s family tradition (RH 25a)', 29 + 12 / 24 + (2 / 3) / 24 + 73 / 25920, '"Not less than" 29½ days, ⅔ hour and 73 parts'),
      row('Mean synodic month, J2000 (uniform time)', 29.530588861, 'Meeus / ELP'),
      row('Mean synodic month today, in ordinary days', 29.530588861 - (deltaTRate(2025, state.get('dt')) * 29.53 / 365.25) / 86400, 'Counted in days of the Earth\'s rotation')))),
  el('p', { class: 'muted' }, 'The ṅ slider changes how fast the month lengthens in uniform time (the T² term of the mean lunation). It does not move the real new moons from DE441; it is there to show the size of the effect.'));
}

function exportCSV() {
  downloadCSV('molad-drift.csv', ['decimal_year', 'molad_minus_real_s_per_month', 'orbit_part_s', 'day_part_s', 'excess_lod_ms', 'molad_minus_mean_h', 'sigma_h'],
    Array.from(S.x, (x, i) => [x, S.total[i], S.orbit[i], S.day[i], S.lod[i], S.acc[i], S.hi[i] - S.acc[i]]));
}

dtS.addEventListener('change', () => { state.set({ dt: dtS.value }); update(); renderSide(); });
lodI.addEventListener('input', () => { state.set({ lod: +lodI.value }); update(); });
ndI.addEventListener('input', () => { state.set({ ndot: +ndI.value }); update(); });
await ready();
update();
renderSide();
void yearMonthFromAbsolute;
