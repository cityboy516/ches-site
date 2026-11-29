import {
  shell, hero, el, $, UrlState, ready, href, downloadCSV, csvButton, makeWorker, progressUI, segmented,
} from '../ui/common.js';
import { WorldMap } from '../ui/map.js';
import { CAT_COLOURS, YALLOP, ODEH, yallopCategory, odehCategory, PLACES, makeStateProvider, eveningOfDay, morningOfDay } from '../engine/sky.js';
import { moladVsConj } from '../engine/conj.js';
import { hebrewFromRd, absoluteMonth, monthNames, JER_LON, yearMonthFromAbsolute } from '../engine/hebrew.js';
import { meridianFromH, MARKERS } from '../engine/meridian.js';
import { DT_MODELS } from '../engine/deltat.js';
import { RD2JD, formatDate, formatInstant, jdFromCivil, civilFromJd, rdFromJd, MONTHS } from '../engine/dates.js';

shell('visibility-map');
const main = $('#app');
main.before(hero('visibility-map.svg', 'Crescent Visibility Map', 'Where on Earth the new crescent could be seen on a given evening, or the old crescent on a given morning. This is why Jerusalem, Babylon and the diaspora could see things differently, and why modern moon-sighting arguments happen.'));

// default: the first evening after the most recent new moon
const nowRd = rdFromJd(Date.now() / 86400000 + 2440587.5);
const h = hebrewFromRd(nowRd);
const mv0 = moladVsConj(absoluteMonth(h.year, h.month));
/** UT date (as JD of 0h) of the first evening after a new moon, as seen around the Middle East. */
const eveningAfter = (conjUT) => Math.floor(conjUT + 0.25) + 0.5;
/** The lunation whose molad is nearest a date. */
function nearestL(jd) {
  const hh = hebrewFromRd(rdFromJd(jd));
  let L = absoluteMonth(hh.year, hh.month);
  while (Math.abs(moladVsConj(L + 1).molad.jdUT - jd) < Math.abs(moladVsConj(L).molad.jdUT - jd)) L++;
  while (Math.abs(moladVsConj(L - 1).molad.jdUT - jd) < Math.abs(moladVsConj(L).molad.jdUT - jd)) L--;
  return L;
}
const defJd = eveningAfter(mv0.conjUT);
const state = new UrlState({ jd: defJd, kind: 'evening', crit: 'yallop', dt: 'em2006', step: 2, mer: true, era: 'bce' });

const dI = el('input', { type: 'number', min: 1, max: 31, 'aria-label': 'Day', style: { width: '70px' } });
const mS = el('select', { 'aria-label': 'Month' }, MONTHS.map((t, i) => el('option', { value: i + 1 }, t)));
const yI = el('input', { type: 'number', 'aria-label': 'Year (astronomical: 0 = 1 BCE)' });
const kindSeg = segmented({ evening: 'Evening (new crescent)', morning: 'Morning (old crescent)' }, state.get('kind'), (k) => { state.set({ kind: k }); run(); }, 'Evening or morning');
const critSeg = segmented({ yallop: 'Yallop', odeh: 'Odeh' }, state.get('crit'), (c) => { state.set({ crit: c }); draw(); }, 'Criterion');
const dtS = el('select', { 'aria-label': 'ΔT model' }, Object.entries(DT_MODELS).map(([k, m]) => el('option', { value: k, selected: state.get('dt') === k ? true : null }, m.label)));
const stepS = el('select', { 'aria-label': 'Grid' }, [[3, '3° (fast)'], [2, '2°'], [1, '1° (slow)']].map(([v, t]) => el('option', { value: v, selected: +state.get('step') === v ? true : null }, t)));
const merC = el('input', { type: 'checkbox', checked: state.get('mer') ? true : null });
const prevB = el('button', { class: 'btn', onclick: () => shiftDay(-1), 'aria-label': 'Previous day' }, '◀ day');
const nextB = el('button', { class: 'btn', onclick: () => shiftDay(1), 'aria-label': 'Next day' }, 'day ▶');
const mapBox = el('div', { class: 'mapbox' });
const p = progressUI();
const legend = el('div', { class: 'legend' });
const title = el('h2');
const places = el('div');
main.append(el('section', { class: 'card' },
  el('div', { class: 'controls' },
    el('label', { class: 'field' }, el('span', {}, 'Date (UT)'), el('div', { class: 'controls' }, dI, mS, yI)), prevB, nextB,
    el('button', { class: 'btn', onclick: () => setDate(eveningAfter(moladVsConj(nearestL(state.get('jd')) + 1).conjUT)) }, 'Next new moon')),
  el('div', { class: 'controls', style: { marginTop: '8px' } }, kindSeg, critSeg,
    el('label', { class: 'field' }, el('span', {}, 'ΔT model'), dtS), el('label', { class: 'field' }, el('span', {}, 'Grid'), stepS),
    el('label', { class: 'check' }, merC, 'Meridian Map lines')),
  title, mapBox, p.bar, p.status, legend,
  el('div', { class: 'toolbar' }, csvButton('Download grid (CSV)', exportGrid))),
el('section', { class: 'card' }, el('h3', {}, 'At the reference places'), places),
el('section', { class: 'card' }, el('h3', {}, 'How it works'),
  el('p', {}, 'For every point on a grid, the page finds local sunset (or sunrise), then moonset (or moonrise), and works out the crescent at the "best time", four ninths of the way from sunset to moonset. Yallop\'s q and Odeh\'s V both compare how high the moon is above the sun with how wide the lit crescent is. Places where the moon sets before the sun are dark grey. The grid stops at 60° north and south because near the poles twilight goes on too long for these criteria.'),
  el('p', {}, 'The line between "can see" and "cannot see" usually runs from west to east, so places further west see the crescent first, since they get their sunset later when the moon is older. That is why a crescent can be visible in the Americas on an evening when nobody in the Middle East could see it.')));

let worker = null, data = null;
const map = new WorldMap(mapBox, {
  ariaLabel: 'World map of crescent visibility',
  hoverText: (lon, lat) => {
    if (!data) return null;
    const i = Math.round((lat - data.lats[0]) / data.step), j = Math.round((lon - data.lons[0]) / data.step);
    if (i < 0 || i >= data.lats.length || j < 0 || j >= data.lons.length) return null;
    const q = data.q[i * data.lons.length + j], v = data.v[i * data.lons.length + j];
    if (Number.isNaN(q)) return `${lat.toFixed(0)}°, ${lon.toFixed(0)}°: no sunset`;
    if (q <= -9) return `${lat.toFixed(0)}°, ${lon.toFixed(0)}°: moon below the horizon`;
    return `${lat.toFixed(0)}°, ${lon.toFixed(0)}°<br>Yallop q ${q.toFixed(2)} (${yallopCategory(q)}) · Odeh V ${v.toFixed(2)} (${odehCategory(v)})`;
  },
});

function setInputs() { const c = civilFromJd(state.get('jd'), 'gregorian'); dI.value = Math.floor(c.day); mS.value = c.month; yI.value = c.year; }
function setDate(jd) { state.set({ jd }); setInputs(); run(); }
function shiftDay(n) { setDate(state.get('jd') + n); }
[dI, mS, yI].forEach((c) => c.addEventListener('change', () => setDate(jdFromCivil(+yI.value, +mS.value, +dI.value, 'gregorian'))));
dtS.addEventListener('change', () => { state.set({ dt: dtS.value }); run(); });
stepS.addEventListener('change', () => { state.set({ step: +stepS.value }); run(); });
merC.addEventListener('change', () => { state.set({ mer: merC.checked }); draw(); });

const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

function run() {
  worker = worker || makeWorker();
  worker.cancelAll();
  p.set(0, 'Working out the crescent across the globe…');
  const jd0 = state.get('jd');
  worker.run('vismap', { jd0, kind: state.get('kind'), step: +state.get('step'), dt: { model: state.get('dt') } }, (f) => p.set(f)).then((r) => {
    data = r; p.done(''); draw();
  }).catch(() => {});
  renderPlaces();
}

function draw() {
  const crit = state.get('crit');
  const jd0 = state.get('jd');
  title.textContent = `${state.get('kind') === 'evening' ? 'Evening' : 'Morning'} of ${formatDate(jd0, { calendar: 'gregorian' })} (proleptic Gregorian, local date)`;
  const lines = [];
  if (state.get('mer')) {
    const L = nearestL(jd0), ym = yearMonthFromAbsolute(L);
    const mv = moladVsConj(L, { model: state.get('dt') });
    const a = meridianFromH(mv.hTrue), b = meridianFromH(mv.hMean);
    if (a.valid) lines.push({ lon: a.lon, color: '#e3b65e', width: 2.5, label: `molad month line (${monthNames(ym.year)[ym.month]})`, row: 0 });
    if (b.valid) lines.push({ lon: b.lon, color: '#74aefc', width: 2, label: 'mean line', row: 1 });
  }
  const grid = data ? {
    lat0: data.lats[0], lon0: data.lons[0], dlat: data.step, dlon: data.step, nLat: data.lats.length, nLon: data.lons.length,
    colour: (i, j) => {
      const k = i * data.lons.length + j, q = data.q[k];
      if (Number.isNaN(q)) return 'rgba(0,0,0,.35)';
      if (q <= -9) return hexA(CAT_COLOURS.X, 0.85);
      const c = crit === 'odeh' ? odehCategory(data.v[k]) : yallopCategory(q);
      const col = crit === 'odeh' ? { A: CAT_COLOURS.A, B: CAT_COLOURS.B, C: CAT_COLOURS.D, D: CAT_COLOURS.F }[c] : CAT_COLOURS[c];
      return hexA(col, 0.78);
    },
  } : null;
  map.set({ grid, lines, markers: MARKERS.map((m) => ({ ...m, label: m.name.split(' /')[0], labelLeft: m.lon < 32 && m.name !== 'Rhodes' })) });
  const cats = crit === 'odeh' ? ODEH.map((c) => [{ A: CAT_COLOURS.A, B: CAT_COLOURS.B, C: CAT_COLOURS.D, D: CAT_COLOURS.F }[c.cat], `${c.cat}: ${c.text}`]) : YALLOP.map((c) => [CAT_COLOURS[c.cat], `${c.cat}: ${c.text}`]);
  legend.replaceChildren(...cats.map(([col, t]) => el('span', {}, el('i', { style: { background: col } }), t)), el('span', {}, el('i', { style: { background: CAT_COLOURS.X } }), 'moon below the horizon'));
}

function renderPlaces() {
  const st = makeStateProvider(state.get('dt'));
  const rd = rdFromJd(state.get('jd'));
  const rows = Object.values(PLACES).map((pl) => {
    const r = state.get('kind') === 'evening' ? eveningOfDay(st, rd, pl) : morningOfDay(st, rd, pl);
    if (!r) return el('tr', {}, el('td', {}, pl.name), el('td', { colspan: 3 }, 'no sunset'));
    return el('tr', {}, el('td', {}, pl.name), el('td', {}, formatInstant(r.kind === 'evening' ? r.sunset : r.sunrise, { offsetDays: pl.lon / 360, weekday: false })),
      el('td', { class: 'num' }, r.q === null ? '–' : r.q.toFixed(3)), el('td', {}, el('span', { class: 'cat', style: { background: CAT_COLOURS[r.catY] } }, r.catY === 'X' ? '–' : r.catY)));
  });
  const hh = hebrewFromRd(rd);
  places.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Place'), el('th', {}, state.get('kind') === 'evening' ? 'Sunset (local mean time)' : 'Sunrise (local mean time)'), el('th', { class: 'num' }, 'Yallop q'), el('th', {}, 'Category'))), el('tbody', {}, rows))),
  el('p', {}, el('a', { href: href('time-machine', { y: hh.year, m: hh.month }) }, 'Open this month in the Time Machine')));
}

function exportGrid() {
  if (!data) return;
  const rows = [];
  data.lats.forEach((lat, i) => data.lons.forEach((lon, j) => { const k = i * data.lons.length + j; rows.push([lat, lon, Number.isNaN(data.q[k]) ? '' : data.q[k], Number.isNaN(data.v[k]) ? '' : data.v[k]]); }));
  downloadCSV(`crescent-${civilFromJd(state.get('jd'), 'gregorian').year}.csv`, ['lat', 'lon', 'yallop_q (-9 = moon below horizon)', 'odeh_v'], rows);
}

await ready();
setInputs();
run();
void RD2JD; void JER_LON;
