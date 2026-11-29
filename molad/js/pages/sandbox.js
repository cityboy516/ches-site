import {
  shell, hero, el, $, UrlState, COMMON_DEFAULTS, settingsPanel, placeOf, dtOf, ready, href, downloadCSV, csvButton, makeWorker, progressUI, cssVar,
} from '../ui/common.js';
import { Chart } from '../ui/chart.js';
import { RD2JD, civilFromJd, formatYear, formatDate } from '../engine/dates.js';

shell('sandbox');
const main = $('#app');
main.before(hero('sandbox.svg', 'Calendar Sandbox', 'Make up a rule for when the month starts, run it over any range of years at any place, and compare it with the fixed calendar and with pure observation.'));

const state = new UrlState({
  ...COMMON_DEFAULTS, decl: 'moladAge', X: 6, adu: true, zak: true, zh: 18, gat: true, betu: true, chain: false, leap: false, y0: 5660, y1: 5860,
});

const declS = el('select', { 'aria-label': 'Declaration rule' },
  [['moladDay', 'Fixed-calendar style: the day of the molad, then postponements'], ['moladAge', 'First evening when the molad is at least X hours old at sunset'], ['conjAge', 'First evening when the real new moon is at least X hours old at sunset'], ['observe', 'Pure observation: first evening the crescent is visible']]
    .map(([v, t]) => el('option', { value: v, selected: state.get('decl') === v ? true : null }, t)));
const X = el('input', { type: 'range', min: 0, max: 24, step: 0.5, value: state.get('X'), 'aria-label': 'Hours' });
const XL = el('b');
const cb = (key, label) => { const c = el('input', { type: 'checkbox', checked: state.get(key) ? true : null }); c.addEventListener('change', () => { state.set({ [key]: c.checked }); sync(); }); return [c, el('label', { class: 'check' }, c, label)]; };
const [, aduL] = cb('adu', 'Lo ADU (Tishrei)');
const [zakC, zakL] = cb('zak', 'Molad zaken');
const [gatC, gatL] = cb('gat', 'GaTaRaD');
const [betuC, betuL] = cb('betu', 'BeTU\'TaKPaT');
const [, chainL] = cb('chain', 'Observation chain (29/30-day months)');
const [, leapL] = cb('leap', 'Leap-month uncertainty (test the lunation before and after)');
const zh = el('input', { type: 'range', min: 12, max: 24, step: 0.25, value: state.get('zh'), 'aria-label': 'Molad zaken cut-off, hours from 6 pm' });
const zhL = el('b');
const y0 = el('input', { type: 'number', value: state.get('y0'), 'aria-label': 'From year AM' });
const y1 = el('input', { type: 'number', value: state.get('y1'), 'aria-label': 'To year AM' });
const runB = el('button', { class: 'btn primary' }, 'Run');
const p = progressUI();
const results = el('div'), histBox = el('div', { class: 'chartbox short' }), seasonBox = el('div', { class: 'chartbox short' }), seasonInfo = el('div');

function sync() {
  const d = declS.value;
  XL.textContent = `${X.value} h`;
  const hrs = +zh.value; const clock = (18 + hrs) % 24;
  zhL.textContent = `${Math.floor(hrs)}h ${Math.round((hrs % 1) * 1080)}p (${String(Math.floor(clock)).padStart(2, '0')}:${String(Math.round((clock % 1) * 60)).padStart(2, '0')})`;
  X.disabled = !(d === 'moladAge' || d === 'conjAge');
  [zakC, gatC, betuC, zh].forEach((c) => { c.disabled = d !== 'moladDay'; });
  state.set({ decl: d, X: +X.value, zh: +zh.value, y0: +y0.value, y1: +y1.value });
}
[declS, X, zh, y0, y1].forEach((c) => c.addEventListener('input', sync));

main.append(el('section', { class: 'card' },
  el('h3', {}, 'The rule'),
  el('label', { class: 'field grow' }, el('span', {}, 'How is the first day declared?'), declS),
  el('label', { class: 'field grow', style: { marginTop: '8px' } }, el('span', {}, 'X = ', XL), X),
  el('div', { class: 'controls', style: { marginTop: '8px' } }, aduL, zakL, gatL, betuL),
  el('label', { class: 'field grow', style: { marginTop: '8px' } }, el('span', {}, 'Molad zaken cut-off (from 6 pm the evening before; 18h is noon): ', zhL), zh),
  el('div', { class: 'controls', style: { marginTop: '8px' } }, chainL, leapL),
  el('h3', {}, 'Where and when'),
  el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'From year (AM)'), y0), el('label', { class: 'field' }, el('span', {}, 'To year (AM)'), y1),
    el('button', { class: 'btn small', onclick: () => { y0.value = 5660; y1.value = 5860; sync(); } }, '1900–2100'),
    el('button', { class: 'btn small', onclick: () => { y0.value = 3721; y1.value = 4300; sync(); } }, '40 BCE–540 CE'),
    el('button', { class: 'btn small', onclick: () => { y0.value = 3800; y1.value = 3920; sync(); } }, 'Rabban Gamliel\'s century')),
  settingsPanel(state, ['loc', 'crit', 'dt'], () => {}),
  el('div', { class: 'toolbar' }, runB), p.bar, p.status),
el('section', { class: 'card' }, el('h3', {}, 'Results'), results, el('h3', {}, 'Your rule minus observation (days)'), histBox),
el('section', { class: 'card' }, el('h3', {}, 'Seasonal drift'), el('p', { class: 'muted' }, 'Days from the equinox to Rosh Hashana (autumn) and to 15 Nisan (spring), year by year.'), seasonBox,
  el('div', { class: 'legend' }, el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'Rosh Hashana after the autumn equinox, your rule'), el('span', {}, el('i', { style: { background: 'var(--blue)' } }), '15 Nisan after the spring equinox, your rule'), el('span', {}, el('i', { style: { background: 'var(--muted)' } }), 'fixed calendar')),
  seasonInfo),
el('section', { class: 'card' }, el('h3', {}, 'What the numbers mean'),
  el('ul', {},
    el('li', {}, 'Your rule minus observation: how many days your Rosh Hashana is before (negative) or after the first visible crescent.'),
    el('li', {}, '"Belly between her teeth": the declared night and the next night both moonless, with the next night certainly moonless (not visible even with a telescope). That is the Mishnah\'s case with clouds ruled out.'),
    el('li', {}, 'Before the new moon: the evening that starts Rosh Hashana comes before the real new moon.'),
    el('li', {}, 'Old moon on the first morning: could the old crescent still be seen at dawn on Rosh Hashana? Under the fixed calendar the answer is never.'),
    el('li', {}, 'The observation chain runs month after month from a real first sighting: if the crescent is seen on the night of the 30th the month had 29 days, otherwise it gets 30. Without it, each month is judged on its own.'),
    el('li', {}, 'Postponements apply to Tishrei only, as in the fixed calendar. Molad zaken, GaTaRaD and BeTU\'TaKPaT only make sense with the fixed-calendar style rule.'))),
);

let worker = null;
const histChart = new Chart(histBox, { ariaLabel: 'Histogram of rule minus observation', yLabel: 'share of years', xFormat: (v) => (Number.isInteger(v) ? `${v > 0 ? '+' : ''}${v}` : ''), yFormat: (v) => `${Math.round(v * 100)}%`, yZoom: false });
const seasonChart = new Chart(seasonBox, { ariaLabel: 'Days after the equinox', yLabel: 'days after equinox', xFormat: (v) => formatYear(Math.round(v), state.get('era')) });

function rule() {
  return { decl: state.get('decl'), X: +state.get('X'), adu: state.get('adu'), zaken: state.get('zak'), zakenParts: Math.round(+state.get('zh') * 1080), gatarad: state.get('gat'), betu: state.get('betu') };
}
const FIXED = { decl: 'moladDay', X: 6, adu: true, zaken: true, zakenParts: 18 * 1080, gatarad: true, betu: true };
const OBS = { decl: 'observe', X: 0, adu: false, zaken: false, zakenParts: 0, gatarad: false, betu: false };

runB.addEventListener('click', async () => {
  sync();
  worker = worker || makeWorker();
  const ctx = { place: placeOf(state), dt: dtOf(state), criterion: state.get('crit'), level: state.get('lvl') };
  const a = Math.min(+y0.value, +y1.value), b = Math.max(+y0.value, +y1.value);
  if (b - a > 1200) { p.set(0, 'Please pick a range of at most 1200 years.'); return; }
  const base = { ctx, y0: a, y1: b, chain: state.get('chain'), leapUncertainty: state.get('leap') };
  runB.disabled = true;
  try {
    p.set(0, 'Running your rule…');
    const mine = await worker.run('rule', { ...base, rule: rule() }, (f) => p.set(f / 3));
    p.set(1 / 3, 'Running the fixed calendar…');
    const fixed = await worker.run('rule', { ...base, rule: FIXED }, (f) => p.set(1 / 3 + f / 3));
    p.set(2 / 3, 'Running pure observation…');
    const obs = await worker.run('rule', { ...base, rule: OBS }, (f) => p.set(2 / 3 + f / 3));
    showResults(mine, fixed, obs);
    p.set(0.95, 'Working out the seasons…');
    const step = Math.max(1, Math.round((b - a) / 300));
    const [sm, sf] = await Promise.all([worker.run('seasonal', { ctx, y0: a, y1: b, rule: rule(), step }), worker.run('seasonal', { ctx, y0: a, y1: b, rule: null, step })]);
    showSeasons(sm, sf);
    p.done(`Done: ${mine.summary.n} lunations at ${ctx.place.name}, "visible" = ${state.get('crit') === 'odeh' ? 'Odeh' : 'Yallop'} ${state.get('lvl')} or better.`);
  } catch (e) { p.set(0, 'Something went wrong: ' + e.message); }
  runB.disabled = false;
});

function showResults(mine, fixed, obs) {
  const pc = (v) => `${(v * 100).toFixed(1)}%`;
  const rows = [
    ['Earlier than observation', (s) => pc(s.earlier)],
    ['Later than observation', (s) => pc(s.later)],
    ['"Belly between her teeth"', (s) => pc(s.belly)],
    ['Next night certainly moonless', (s) => pc(s.nextCertainlyNot)],
    ['Starts before the real new moon', (s) => pc(s.beforeConj)],
    ['Old moon visible on the first morning', (s) => pc(s.oldMoonVisible)],
    ['Best old-moon q on the first morning', (s) => (s.bestOldMoonQ === null ? '–' : s.bestOldMoonQ.toFixed(2))],
  ];
  const cols = [['Your rule', mine.summary], ['Fixed calendar', fixed.summary], ['Pure observation', obs.summary]];
  const bellyYears = mine.rows.filter((r) => !r.declVisible && r.nextCertainlyNot).map((r) => r.y);
  results.replaceChildren(
    el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, ''), ...cols.map((c) => el('th', { class: 'num' }, c[0])))),
      el('tbody', {}, rows.map(([t, f]) => el('tr', {}, el('td', {}, t), ...cols.map((c) => el('td', { class: 'num' }, f(c[1])))))))),
    bellyYears.length ? el('p', {}, `"Belly" years under your rule: `, ...bellyYears.slice(0, 60).flatMap((y, i) => [i ? ', ' : '', el('a', { href: href('time-machine', { y, m: 0 }) }, String(y))]), bellyYears.length > 60 ? ` … and ${bellyYears.length - 60} more` : '') : el('p', {}, 'No "belly" years under your rule in this range.'),
    el('div', { class: 'toolbar' }, csvButton('Download every year (CSV)', () => downloadCSV('sandbox.csv',
      ['year_am', 'lunation_offset', 'rule_day1', 'observed_day1', 'diff_days', 'fixed_day1', 'declared_night_visible', 'next_night_certainly_moonless', 'q_declared', 'q_next', 'starts_before_new_moon', 'old_moon_q'],
      mine.rows.map((r) => [r.y, r.off, formatDate(r.rd + RD2JD, { weekday: false }), formatDate(r.obs + RD2JD, { weekday: false }), r.diff, formatDate(r.fixedRd + RD2JD, { weekday: false }), r.declVisible, r.nextCertainlyNot, r.declQ, r.nextQ, r.beforeConj, r.oldMoonQ])))));
  const h = mine.summary.hist, keys = Object.keys(h).map(Number).sort((a, b) => a - b), n = mine.summary.n;
  const hf = fixed.summary.hist;
  histChart.setSeries([
    { type: 'bars', x: Float64Array.from(keys, (k) => k - 0.18), y: Float64Array.from(keys, (k) => h[k] / n), color: cssVar('--gold'), barWidth: 0.36 },
    { type: 'bars', x: Float64Array.from(Object.keys(hf).map(Number), (k) => k + 0.18), y: Float64Array.from(Object.keys(hf).map(Number), (k) => hf[k] / n), color: cssVar('--muted'), barWidth: 0.36 },
  ]);
  histChart.setView({ x0: Math.min(...keys, -3) - 0.7, x1: Math.max(...keys, 2) + 0.7, y0: 0 });
}

function showSeasons(sm, sf) {
  const yr = (r) => r.year;
  seasonChart.setSeries([
    { type: 'line', x: Float64Array.from(sf, yr), y: Float64Array.from(sf, (r) => r.rhAfterEquinox), color: cssVar('--muted'), width: 1 },
    { type: 'line', x: Float64Array.from(sf, yr), y: Float64Array.from(sf, (r) => r.pesachAfterEquinox), color: cssVar('--muted'), width: 1, dash: [4, 3] },
    { type: 'points', x: Float64Array.from(sm, yr), y: Float64Array.from(sm, (r) => r.rhAfterEquinox), color: cssVar('--gold') },
    { type: 'points', x: Float64Array.from(sm, yr), y: Float64Array.from(sm, (r) => r.pesachAfterEquinox), color: cssVar('--blue') },
  ]);
  const avg = (arr, f) => arr.reduce((s, r) => s + f(r), 0) / arr.length;
  const firstLast = (arr, f) => { const h = Math.max(1, Math.floor(arr.length / 5)); return [avg(arr.slice(0, h), f), avg(arr.slice(-h), f)]; };
  const [a0, a1] = firstLast(sm, (r) => r.rhAfterEquinox), [b0, b1] = firstLast(sm, (r) => r.pesachAfterEquinox);
  const rel = (v, what) => `${Math.abs(v).toFixed(1)} days ${v < 0 ? 'before' : 'after'} the ${what}`;
  seasonInfo.replaceChildren(el('p', {}, `At the start of the range Rosh Hashana averages ${rel(a0, 'autumn equinox')}, and at the end ${rel(a1, 'autumn equinox')}. 15 Nisan goes from ${rel(b0, 'spring equinox')} to ${rel(b1, 'spring equinox')}. The 19-year cycle\'s average year is a little longer than the real solar year, so over the centuries both drift later in the season.`),
    csvButton('Download seasons (CSV)', () => downloadCSV('sandbox-seasons.csv', ['year_am', 'decimal_year', 'rh_after_autumn_equinox_days', 'pesach_after_spring_equinox_days'], sm.map((r) => [r.y, r.year, r.rhAfterEquinox, r.pesachAfterEquinox]))));
}

sync();
await ready();
void civilFromJd;
