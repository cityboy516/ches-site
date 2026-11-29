import {
  shell, hero, el, $, UrlState, settingsPanel, ready, href, downloadCSV, csvButton, cssVar, segmented,
} from '../ui/common.js';
import { Chart, yearTick } from '../ui/chart.js';
import { conjunctionMeta, moladForK, trueConjTT, meanConjTT } from '../engine/conj.js';
import { molad, yearMonthFromAbsolute, monthNames } from '../engine/hebrew.js';
import { utFromTt, newMoonJDE } from '../engine/astro.js';
import { decimalYear, formatInstant, formatHours, formatYear } from '../engine/dates.js';
import { deltaTSigma } from '../engine/deltat.js';

shell('deviation');
const main = $('#app');
main.before(hero('deviation.svg', 'Deviation Explorer', 'The molad minus the real new moon, in hours, for every month from 4000 BCE to 10,000 CE. Positive means the molad comes later than the real new moon.'));

const state = new UrlState({ dt: 'em2006', era: 'bce', f: 'all', dec: false, x0: -800, x1: 2300, band: true, c: 0 });
if (state.get('c')) state.set({ x0: state.get('c') - 60, x1: state.get('c') + 60, c: 0 });

const MONTH_FILTERS = { all: 'All months', Tishrei: 'Tishrei', Cheshvan: 'Cheshvan', Kislev: 'Kislev', Tevet: 'Tevet', Shevat: 'Shevat', Adar: 'Adar (Adar II in leap years)', Nisan: 'Nisan', Iyar: 'Iyar', Sivan: 'Sivan', Tammuz: 'Tammuz', Av: 'Av', Elul: 'Elul' };

const filterS = el('select', { 'aria-label': 'Which months' }, Object.entries(MONTH_FILTERS).map(([v, t]) => el('option', { value: v, selected: state.get('f') === v ? true : null }, t)));
const decC = el('input', { type: 'checkbox', checked: state.get('dec') ? true : null });
const bandC = el('input', { type: 'checkbox', checked: state.get('band') ? true : null });
const modeSeg = segmented({ pan: 'Pan & zoom', brush: 'Find peaks in a window' }, 'pan', (m) => { chart.mode = m; chart.brush = null; chart.draw(); }, 'Chart mode');
const settings = settingsPanel(state, ['dt', 'era'], () => { compute(); update(); });

const box = el('div', { class: 'chartbox' });
const info = el('div', { class: 'status', 'aria-live': 'polite' }, 'Scroll or pinch to zoom, drag to pan, double-click to reset. Tap a point for its details.');
const picked = el('div');
const peaks = el('div');
const centuries = el('div');
main.append(el('section', { class: 'card' },
  el('div', { class: 'controls' },
    el('label', { class: 'field' }, el('span', {}, 'Months'), filterS),
    el('label', { class: 'check' }, decC, 'Break it into parts'),
    el('label', { class: 'check' }, bandC, 'Century band'),
    el('div', { class: 'field' }, el('span', {}, 'Chart mode'), modeSeg)),
  settings,
  box, info, picked,
  el('div', { class: 'legend', id: 'legend' }),
  el('div', { class: 'toolbar' }, csvButton('Download visible months (CSV)', exportVisible), el('span', { class: 'spacer' }),
    el('button', { class: 'btn small', onclick: () => chart.reset() }, 'Show everything'),
    el('button', { class: 'btn small', onclick: () => chart.setView({ x0: 1890, x1: 2110 }) }, '1900–2100'),
    el('button', { class: 'btn small', onclick: () => chart.setView({ x0: -100, x1: 500 }) }, 'Mishnah & Talmud era')),
), el('section', { class: 'card' }, el('h3', {}, 'Peaks in the selected window'), peaks),
el('section', { class: 'card' }, el('h3', {}, 'Century by century'), centuries),
el('section', { class: 'card' }, el('h3', {}, 'What you are looking at'),
  el('p', {}, 'Each dot is one month. The molad is a mean value: it moves forward by exactly 29 days, 12 hours and 793 parts every month. The real new moon wobbles around its own mean by up to about 14 hours either way, mostly because the moon speeds up and slows down along its elliptical orbit. That gives the big spread of the dots.'),
  el('p', {}, 'The sun matters too. The Earth moves fastest in early January, so the real new moons near Tishrei tend to come early and the ones near Nisan tend to come late. Since the plot is molad minus real, Tishrei dots sit high (molad late) and Nisan dots sit low (molad early). Try the month filter to see it.'),
  el('p', {}, 'Underneath it all is a slow drift: the molad was almost spot on against the mean new moon between about 300 BCE and 100 CE, and is now about two hours late on average. The Drift Lab explains why. The shaded ribbon around the drift line is the uncertainty from the Earth\'s rotation (ΔT); it grows fast as you go back in time and into the future.'),
));

let D = null;
const chart = new Chart(box, {
  ariaLabel: 'Molad minus true new moon in hours, by year',
  yLabel: 'molad − true new moon (hours)',
  xFormat: (v, s) => yearTick(state.get('era'))(v, s),
  yFormat: (v) => `${v > 0 ? '+' : ''}${v}`,
  xMin: -4100, xMax: 10100, minSpan: 0.5,
  onView: (v) => state.set({ x0: +v.x0.toFixed(2), x1: +v.x1.toFixed(2) }),
  onBrush: (a, b) => showPeaks(a, b),
  onClick: (s, i) => showPicked(s.idx ? s.idx[i] : i),
  tipFormat: (s, i) => tip(s.idx ? s.idx[i] : i),
});

function compute() {
  const meta = conjunctionMeta();
  const dt = { model: state.get('dt') };
  const k0 = meta ? meta.k0 : -74211, k1 = meta ? meta.k1 : 98948;
  const n = k1 - k0 + 1;
  const x = new Float64Array(n), hT = new Float32Array(n), hM = new Float32Array(n), mo = new Float32Array(n), su = new Float32Array(n), ot = new Float32Array(n);
  const name = new Array(n), yr = new Int32Array(n), L = new Int32Array(n);
  const D2R = Math.PI / 180;
  for (let j = 0; j < n; j++) {
    const k = k0 + j, m = moladForK(k);
    const ml = molad(m);
    const tt = trueConjTT(k), mt = meanConjTT(k);
    const cut = utFromTt(tt, dt.model), mut = utFromTt(mt, dt.model);
    x[j] = decimalYear(ml.jdUT);
    hT[j] = (ml.jdUT - cut) * 24; hM[j] = (ml.jdUT - mut) * 24;
    // decomposition with the leading Meeus ch. 49 terms
    const T = k / 1236.85, E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = (2.5534 + 29.10535670 * k) * D2R, Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * D2R;
    const moonT = -0.40720 * Math.sin(Mp) + 0.01608 * Math.sin(2 * Mp) - 0.00042 * Math.sin(3 * Mp) + 0.00002 * Math.sin(4 * Mp);
    const sunT = 0.17241 * E * Math.sin(M) + 0.00208 * E * E * Math.sin(2 * M) + 0.00004 * Math.sin(3 * M);
    mo[j] = -24 * moonT; su[j] = -24 * sunT; ot[j] = hT[j] - hM[j] - mo[j] - su[j];
    const ym = yearMonthFromAbsolute(m);
    const nm = monthNames(ym.year)[ym.month];
    name[j] = nm === 'Adar II' ? 'Adar' : nm; yr[j] = ym.year; L[j] = m;
  }
  D = { n, x, hT, hM, mo, su, ot, name, yr, L, dt };
  void newMoonJDE;
}

function filtered() {
  const f = state.get('f');
  if (f === 'all') return null;
  const idx = [];
  for (let j = 0; j < D.n; j++) if (D.name[j] === f) idx.push(j);
  return Int32Array.from(idx);
}

function pick(arr, idx) { if (!idx) return arr; const o = new Float64Array(idx.length); for (let i = 0; i < idx.length; i++) o[i] = arr[idx[i]]; return o; }

function update() {
  const idx = filtered();
  const gold = cssVar('--gold'), blue = cssVar('--blue'), teal = cssVar('--teal'), rose = cssVar('--rose'), muted = cssVar('--muted');
  const xs = pick(D.x, idx);
  const series = [];
  const dec = state.get('dec');
  // uncertainty ribbon around the drift line (sampled)
  const step = 40;
  const rx = [], rlo = [], rhi = [], dline = [];
  for (let j = 0; j < D.n; j += step) { const s = deltaTSigma(D.x[j]) / 3600; rx.push(D.x[j]); rlo.push(D.hM[j] - s); rhi.push(D.hM[j] + s); dline.push(D.hM[j]); }
  if (dec) {
    series.push({ type: 'points', x: xs, y: pick(D.mo, idx), color: blue, alpha: 0.55, name: 'moon' });
    series.push({ type: 'points', x: xs, y: pick(D.su, idx), color: rose, alpha: 0.6, name: 'sun' });
    series.push({ type: 'points', x: xs, y: pick(D.ot, idx), color: muted, alpha: 0.6, name: 'other' });
  } else {
    series.push({ type: 'points', x: xs, y: pick(D.hT, idx), color: gold, alpha: 0.75, hover: true, idx, name: 'h' });
  }
  if (state.get('band') && !dec) {
    const cs = centuryStats(idx);
    series.push({ type: 'band', x: Float64Array.from(cs.map((c) => c.c + 50)), lo: Float64Array.from(cs.map((c) => c.min)), hi: Float64Array.from(cs.map((c) => c.max)), color: gold, alpha: 0.1, noFit: true });
    series.push({ type: 'line', x: Float64Array.from(cs.map((c) => c.c + 50)), y: Float64Array.from(cs.map((c) => c.mean)), color: gold, width: 1.2, dash: [4, 3], noFit: true });
  }
  series.push({ type: 'band', x: Float64Array.from(rx), lo: Float64Array.from(rlo), hi: Float64Array.from(rhi), color: teal, alpha: 0.28, noFit: true });
  series.push({ type: 'line', x: Float64Array.from(rx), y: Float64Array.from(dline), color: teal, width: 2, noFit: true, hover: dec });
  const v = chart.view ? { ...chart.view } : null;
  chart.setSeries(series, { keepView: !!v });
  if (!v) chart.setView({ x0: state.get('x0'), x1: state.get('x1') }, false);
  chart.setAnnotations([
    { type: 'xspan', x0: -4100, x1: -720, color: muted, alpha: 0.08, label: 'ΔT from a long-term fit' },
    { type: 'xspan', x0: 2026, x1: 10100, color: muted, alpha: 0.08, label: 'future: ΔT extrapolated' },
    { type: 'hline', y: 0, color: muted, alpha: 0.6 },
  ]);
  $('#legend').replaceChildren(...(dec
    ? [['var(--teal)', 'drift of the molad against the mean new moon (with ΔT uncertainty)'], ['var(--blue)', 'the moon\'s own speeding up and slowing down'], ['var(--rose)', 'the sun (Earth\'s orbit): Tishrei late, Nisan early'], ['var(--muted)', 'everything else (smaller lunar terms, planets, DE441 corrections)']]
    : [['var(--gold)', 'one dot per month'], ['var(--teal)', 'mean offset (drift) with ΔT uncertainty'], ['color-mix(in srgb, var(--gold) 40%, transparent)', 'century range and mean']]
  ).map(([c, t]) => el('span', {}, el('i', { style: { background: c } }), t)));
  renderCenturies(idx);
}

function centuryStats(idx) {
  const map = new Map();
  const len = idx ? idx.length : D.n;
  for (let q = 0; q < len; q++) {
    const j = idx ? idx[q] : q;
    const c = Math.floor(D.x[j] / 100) * 100;
    let s = map.get(c);
    if (!s) { s = { c, min: Infinity, max: -Infinity, sum: 0, n: 0, jmin: 0, jmax: 0 }; map.set(c, s); }
    const h = D.hT[j];
    if (h < s.min) { s.min = h; s.jmin = j; }
    if (h > s.max) { s.max = h; s.jmax = j; }
    s.sum += h; s.n++;
  }
  return [...map.values()].sort((a, b) => a.c - b.c).map((s) => ({ ...s, mean: s.sum / s.n }));
}

function monthLabel(j) { return `${D.name[j]} AM ${D.yr[j]}`; }
function tip(j) {
  return `<b>${monthLabel(j)}</b><br>${formatInstant(molad(D.L[j]).jdUT, { era: state.get('era'), time: false })}<br>molad − true: ${formatHours(D.hT[j])}<br>molad − mean: ${formatHours(D.hM[j])}`;
}
function tmLink(j) { const ym = yearMonthFromAbsolute(D.L[j]); return href('time-machine', { y: ym.year, m: ym.month, dt: state.get('dt') }); }
function showPicked(j) {
  picked.replaceChildren(el('div', { class: 'note' }, el('b', {}, monthLabel(j)), ` · molad − true new moon ${formatHours(D.hT[j])}, molad − mean ${formatHours(D.hM[j])}. `, el('a', { href: tmLink(j) }, 'Open in the Time Machine')));
}

function showPeaks(a, b) {
  const idx = filtered();
  const list = [];
  const len = idx ? idx.length : D.n;
  for (let q = 0; q < len; q++) { const j = idx ? idx[q] : q; if (D.x[j] >= a && D.x[j] <= b) list.push(j); }
  list.sort((p, q) => D.hT[q] - D.hT[p]);
  const top = list.slice(0, 8), bot = list.slice(-8).reverse();
  const era = state.get('era');
  const row = (j) => el('tr', {}, el('td', {}, el('a', { href: tmLink(j) }, monthLabel(j))), el('td', {}, formatInstant(molad(D.L[j]).jdUT, { era, time: false })), el('td', { class: 'num' }, formatHours(D.hT[j])));
  peaks.replaceChildren(
    el('p', { class: 'muted' }, `${list.length} months between ${formatYear(Math.floor(a), era)} and ${formatYear(Math.floor(b), era)}.`),
    el('div', { class: 'grid two' },
      el('div', {}, el('b', {}, 'Molad latest'), el('table', {}, el('tbody', {}, top.map(row)))),
      el('div', {}, el('b', {}, 'Molad earliest'), el('table', {}, el('tbody', {}, bot.map(row))))),
    el('div', { class: 'toolbar' }, csvButton('Download this window (CSV)', () => downloadCSV('molad-window.csv', ['hebrew_month', 'year', 'molad_minus_true_h', 'molad_minus_mean_h'], list.map((j) => [monthLabel(j), D.x[j], D.hT[j], D.hM[j]])))),
  );
  peaks.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
peaks.append(el('p', { class: 'muted' }, 'Switch the chart to "Find peaks in a window" and drag across it.'));

function renderCenturies(idx) {
  const cs = centuryStats(idx).filter((c) => c.n > 100);
  const era = state.get('era');
  const pickRows = cs.filter((c) => c.c >= -1000 && c.c <= 2500);
  centuries.replaceChildren(
    el('p', { class: 'muted' }, `Molad minus true new moon, hours, per century (${MONTH_FILTERS[state.get('f')].toLowerCase()}). Showing 1000 BCE to 2500 CE here; the CSV has every century.`),
    el('div', { class: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Century from'), el('th', { class: 'num' }, 'Mean'), el('th', { class: 'num' }, 'Min'), el('th', { class: 'num' }, 'Max'))),
      el('tbody', {}, pickRows.map((c) => el('tr', {}, el('td', {}, formatYear(c.c, era)), el('td', { class: 'num' }, c.mean.toFixed(2)),
        el('td', { class: 'num' }, el('a', { href: tmLink(c.jmin) }, c.min.toFixed(1))), el('td', { class: 'num' }, el('a', { href: tmLink(c.jmax) }, c.max.toFixed(1)))))))),
    el('div', { class: 'toolbar' }, csvButton('Download all centuries (CSV)', () => downloadCSV('molad-centuries.csv', ['century_start_astronomical', 'mean_h', 'min_h', 'max_h', 'months'], cs.map((c) => [c.c, c.mean, c.min, c.max, c.n])))),
  );
}

function exportVisible() {
  const v = chart.view, idx = filtered();
  const rows = [];
  const len = idx ? idx.length : D.n;
  for (let q = 0; q < len; q++) {
    const j = idx ? idx[q] : q;
    if (D.x[j] < v.x0 || D.x[j] > v.x1) continue;
    rows.push([D.yr[j], D.name[j], D.x[j], D.hT[j], D.hM[j], D.mo[j], D.su[j], D.ot[j]]);
    if (rows.length > 60000) break;
  }
  downloadCSV('molad-deviation.csv', ['hebrew_year', 'month', 'decimal_year', 'molad_minus_true_h', 'molad_minus_mean_h', 'moon_term_h', 'sun_term_h', 'other_h'], rows);
}

filterS.addEventListener('change', () => { state.set({ f: filterS.value }); update(); });
decC.addEventListener('change', () => { state.set({ dec: decC.checked }); update(); });
bandC.addEventListener('change', () => { state.set({ band: bandC.checked }); update(); });

await ready();
compute();
update();
chart.setView({ x0: state.get('x0'), x1: state.get('x1') }, false);
