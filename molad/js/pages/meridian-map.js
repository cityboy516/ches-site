import {
  shell, hero, el, $, UrlState, ready, href, downloadCSV, csvButton, cssVar, segmented, makeWorker, progressUI, debounce,
} from '../ui/common.js';
import { WorldMap } from '../ui/map.js';
import { Chart, yearTick } from '../ui/chart.js';
import { conjunctionMeta, moladForK, kForMolad, trueConjTT, meanConjTT, moladVsConj } from '../engine/conj.js';
import { molad, monthsElapsed, yearMonthFromAbsolute, monthNames, JER_LON, formatHebrewYear } from '../engine/hebrew.js';
import { utFromTt } from '../engine/astro.js';
import { DT_MODELS, deltaTSigma, isDeltaTExtrapolated } from '../engine/deltat.js';
import { meridianFromH, hLimits, DATE_LINES, noMeridianText, noFitProbability, MARKERS, nearestMarker } from '../engine/meridian.js';
import { decimalYear, formatInstant, formatHours, formatYear, RD2JD } from '../engine/dates.js';
import { CAT_COLOURS, yallopCategory } from '../engine/sky.js';

shell('meridian-map');
const main = $('#app');
main.before(hero('meridian-map.svg', 'Whose clock is the molad keeping?', 'The molad is a clock time in Jerusalem. The real new moon happens at one instant everywhere. For each month there is one meridian whose local clock reads the molad\'s time at the instant of the real new moon. This map draws it.'));

const state = new UrlState({
  mode: 'tishrei', L: monthsElapsed(5786), Y: 5786, dt: 'em2006', dt2: 'none', dl: '180', topo: false, vis: false, trail: true, era: 'bce',
  r0: 3761, r1: 4260, f0: 3900, f1: 4300,
});

// ------------------------------------------------------------------ controls
const modeSeg = segmented({ month: 'A specific month', tishrei: 'Tishrei each year', mean: 'Yearly mean only' }, state.get('mode'), (m) => { state.set({ mode: m }); syncSlider(); render(); }, 'Mode');
const slider = el('input', { type: 'range', 'aria-label': 'Time' });
const yearI = el('input', { type: 'number', 'aria-label': 'Hebrew year (AM)', style: { width: '100px' } });
const monthS = el('select', { 'aria-label': 'Month' });
const btn = (t, fn, label) => el('button', { class: 'btn small', onclick: fn, 'aria-label': label || t }, t);
const playB = el('button', { class: 'btn small primary', 'aria-label': 'Play' }, '▶ Play');
const dtS = el('select', { 'aria-label': 'ΔT model' }, Object.entries(DT_MODELS).map(([k, m]) => el('option', { value: k, selected: state.get('dt') === k ? true : null }, m.label)));
const dt2S = el('select', { 'aria-label': 'Second ΔT model to compare' }, el('option', { value: 'none' }, 'None'), Object.entries(DT_MODELS).map(([k, m]) => el('option', { value: k, selected: state.get('dt2') === k ? true : null }, m.label)));
const dlS = el('select', { 'aria-label': 'Date line' }, Object.entries(DATE_LINES).map(([k, d]) => el('option', { value: k, selected: state.get('dl') === k ? true : null }, d.label)));
const chk = (key, label) => { const c = el('input', { type: 'checkbox', checked: state.get(key) ? true : null }); c.addEventListener('change', () => { state.set({ [key]: c.checked }); render(); }); return el('label', { class: 'check' }, c, label); };

const mapBox = el('div', { class: 'mapbox' });
const banner = el('div');
const readout = el('div');
const prog = progressUI();
const topoInfo = el('div', { class: 'status' });
main.append(el('section', { class: 'card' },
  el('div', { class: 'controls' }, el('div', { class: 'field' }, el('span', {}, 'Show'), modeSeg)),
  el('div', { class: 'controls', style: { marginTop: '10px' } },
    el('label', { class: 'field' }, el('span', {}, 'Year (AM)'), yearI),
    el('label', { class: 'field' }, el('span', {}, 'Month'), monthS),
    el('div', { class: 'field' }, el('span', {}, 'Step'), el('div', { class: 'controls' },
      btn('−100y', () => step(-100, 'y')), btn('−1y', () => step(-1, 'y')), btn('−1m', () => step(-1, 'm'), 'Back one month'),
      btn('+1m', () => step(1, 'm'), 'Forward one month'), btn('+1y', () => step(1, 'y')), btn('+100y', () => step(100, 'y')), playB))),
  el('label', { class: 'field grow', style: { marginTop: '8px' } }, el('span', { id: 'sliderlabel' }, 'Time'), slider),
  banner, mapBox, prog.bar, topoInfo,
  el('div', { class: 'legend' },
    el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'month line: molad against that month\'s real new moon'),
    el('span', {}, el('i', { style: { background: 'var(--blue)' } }), 'mean line: molad against the mean new moon (band = ΔT 1σ)'),
    el('span', {}, el('i', { style: { background: 'rgba(255,140,120,.7)' } }), 'date line')),
  readout,
  el('details', { class: 'settings', open: true }, el('summary', {}, 'Settings and assumptions'),
    el('div', { class: 'controls' },
      el('label', { class: 'field' }, el('span', {}, 'Earth rotation (ΔT) model'), dtS),
      el('label', { class: 'field' }, el('span', {}, 'Compare with a second model'), dt2S),
      el('label', { class: 'field' }, el('span', {}, 'Date line'), dlS),
      chk('trail', 'Fading trail'), chk('topo', 'Topocentric line (where the observer is)'), chk('vis', 'Crescent visibility that evening')),
    el('p', { class: 'muted', style: { marginTop: '10px' } }, 'The rule: local mean time, with the date line on the 180° meridian. A match needs the molad to be between 14h 21m early and 9h 39m late. Outside that, no line is drawn, and the page says so. A line is never drawn a day out on the far side of the date line.')),
));

const statsBox = el('div'), passBox = el('div'), fitBox = el('div');
const curveBox = el('div', { class: 'chartbox short' });
main.append(
  el('section', { class: 'card' }, el('h3', {}, 'The mean line through time'),
    el('p', { class: 'muted' }, 'Longitude of the mean line for every year, with the ΔT uncertainty band. Tap the curve to jump the map to that year.'),
    curveBox, el('div', { class: 'toolbar' }, csvButton('Download yearly lines (CSV)', exportYears))),
  el('section', { class: 'card' }, el('h3', {}, 'When the mean line passed each place'), passBox),
  el('section', { class: 'card' }, el('h3', {}, 'How often is there no meridian at all?'), statsBox),
  el('section', { class: 'card' }, el('h3', {}, 'Fit the meridian to an era'), fitBox),
  el('section', { class: 'card' }, el('h3', {}, 'How to read this'),
    el('p', {}, 'Take h = molad minus real new moon, in hours, with the molad on Jerusalem mean time. Every hour later means 15° further east. So the meridian is at 35.23° + 15° × h. If the molad is two hours late, its clock is the local time of a place 30° east of Jerusalem.'),
    el('p', {}, 'The gold month line swings wildly from month to month, because the real new moon wanders by up to about 14 hours from its mean. Sixteen hours is 240°, so many months have no meridian on Earth at all. The blue mean line is calm: it tracks the molad against the average new moon, so it only moves as the molad slowly drifts. Around the time of Hillel II it sat about 20 minutes (5°) east of Jerusalem, between Jerusalem and Babylon. That is close to Dr Irv Bromberg\'s estimate of a reference meridian about 16 minutes east of Jerusalem. Today it is about two hours east, around Afghanistan, and it keeps moving east faster and faster.'),
    el('p', {}, 'The topocentric option uses the new moon as seen by an observer at each place (the moon\'s parallax shifts it by up to about two hours), so the line bends into a curve. Only the parts that exist are drawn.'),
    el('p', {}, 'Reference markers: tap one on the map for a note on why it is there.')),
);

// ------------------------------------------------------------------ data
let Y = null; // yearly arrays for the main model
let worker = null, topoResult = null, visResult = null, playing = null;
const trail = [];
const AM_MIN = -238, AM_MAX = 13750;

function yearlyArrays(model) {
  const n = AM_MAX - AM_MIN + 1;
  const yrs = new Int32Array(n), x = new Float64Array(n), hTis = new Float64Array(n), hMean = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const y = AM_MIN + j, L = monthsElapsed(y);
    const mv = moladVsConj(L, { model });
    yrs[j] = y; x[j] = decimalYear(mv.molad.jdUT); hTis[j] = mv.hTrue;
    // yearly mean: average over the 12 or 13 months
    const L1 = monthsElapsed(y + 1);
    let s = 0;
    for (let m = L; m < L1; m++) { const k = kForMolad(m); s += (molad(m).jdUT - utFromTt(meanConjTT(k), model)) * 24; }
    hMean[j] = s / (L1 - L);
  }
  return { yrs, x, hTis, hMean };
}

function currentL() {
  return state.get('mode') === 'month' ? state.get('L') : monthsElapsed(state.get('Y'));
}

function syncSlider() {
  const mode = state.get('mode');
  if (mode === 'month') {
    slider.min = monthsElapsed(AM_MIN); slider.max = monthsElapsed(AM_MAX); slider.value = state.get('L');
    const ym = yearMonthFromAbsolute(state.get('L'));
    yearI.value = ym.year;
    monthS.replaceChildren(...monthNames(ym.year).map((n, i) => el('option', { value: i, selected: i === ym.month ? true : null }, n)));
    monthS.disabled = false;
  } else {
    slider.min = AM_MIN; slider.max = AM_MAX; slider.value = state.get('Y');
    yearI.value = state.get('Y');
    monthS.replaceChildren(el('option', {}, mode === 'mean' ? 'whole year' : 'Tishrei'));
    monthS.disabled = true;
  }
}
function setL(L) { L = Math.max(monthsElapsed(AM_MIN), Math.min(monthsElapsed(AM_MAX), L)); const ym = yearMonthFromAbsolute(L); state.set({ L, Y: ym.year }); syncSlider(); render(); }
function setY(y) { y = Math.max(AM_MIN, Math.min(AM_MAX, y)); state.set({ Y: y, L: monthsElapsed(y) }); syncSlider(); render(); }
function step(n, unit) {
  if (state.get('mode') === 'month') {
    if (unit === 'm') setL(state.get('L') + n);
    else { const ym = yearMonthFromAbsolute(state.get('L')); setL(monthsElapsed(ym.year + n) + Math.min(ym.month, 11)); }
  } else setY(state.get('Y') + (unit === 'm' ? n : n));
}
slider.addEventListener('input', () => { if (state.get('mode') === 'month') setL(+slider.value); else setY(+slider.value); });
yearI.addEventListener('change', () => { const y = Math.round(+yearI.value); if (state.get('mode') === 'month') setL(monthsElapsed(y) + (+monthS.value || 0)); else setY(y); });
monthS.addEventListener('change', () => setL(monthsElapsed(+yearI.value) + +monthS.value));
playB.addEventListener('click', () => {
  if (playing) { clearInterval(playing); playing = null; playB.textContent = '▶ Play'; return; }
  playB.textContent = '❚❚ Pause';
  playing = setInterval(() => step(1, state.get('mode') === 'month' ? 'm' : 'y'), 160);
});
dtS.addEventListener('change', () => { state.set({ dt: dtS.value }); Y = yearlyArrays(dtS.value); fullUpdate(); });
dt2S.addEventListener('change', () => { state.set({ dt2: dt2S.value }); fullUpdate(); });
dlS.addEventListener('change', () => { state.set({ dl: dlS.value }); fullUpdate(); });

const map = new WorldMap(mapBox, { ariaLabel: 'World map with the molad meridian' });

// ------------------------------------------------------------------ render the map
function render() {
  const mode = state.get('mode'), dl = state.get('dl');
  const L = currentL();
  const dt = { model: state.get('dt') };
  const mv = moladVsConj(L, dt);
  const ym = yearMonthFromAbsolute(L);
  const dec = decimalYear(mv.conjUT);
  const era = state.get('era');
  $('#sliderlabel').textContent = `${mode === 'month' ? monthNames(ym.year)[ym.month] + ' ' : ''}${formatHebrewYear(ym.year)}  ·  ${formatYear(Math.floor(dec), era)}`;
  const gold = cssVar('--gold'), blue = cssVar('--blue');
  const sigmaDeg = 15 * deltaTSigma(dec) / 3600;
  const lines = [], bands = [], curves = [];
  // mean line
  let hMean = mv.hMean;
  if (mode === 'mean') { const j = ym.year - AM_MIN; if (Y && j >= 0 && j < Y.hMean.length) hMean = Y.hMean[j]; }
  const meanM = meridianFromH(hMean, dl);
  if (meanM.valid) {
    bands.push({ lon: meanM.lon, half: sigmaDeg, color: blue, alpha: 0.2 });
    lines.push({ lon: meanM.lon, color: blue, width: 2.5, label: `mean ${meanM.lon.toFixed(1)}°`, row: 1 });
  }
  const dt2 = state.get('dt2');
  let meanM2 = null;
  if (dt2 !== 'none') {
    const mv2 = moladVsConj(L, { model: dt2 });
    meanM2 = meridianFromH(mv2.hMean, dl);
    if (meanM2.valid) lines.push({ lon: meanM2.lon, color: blue, width: 1.5, dash: [6, 5], label: `${DT_MODELS[dt2].short} ${meanM2.lon.toFixed(1)}°`, row: 2 });
  }
  // month line
  const monthM = meridianFromH(mv.hTrue, dl);
  if (mode !== 'mean' && monthM.valid && !state.get('topo')) lines.push({ lon: monthM.lon, color: gold, width: 3.5, glow: true, label: `month ${monthM.lon.toFixed(1)}°`, row: 0 });
  // trail
  if (state.get('trail') && mode !== 'mean' && monthM.valid) {
    trail.push(monthM.lon); while (trail.length > 30) trail.shift();
  }
  const trailL = state.get('trail') && mode !== 'mean' ? trail.slice(0, -1).map((lon, i, a) => ({ lon, color: gold, alpha: 0.05 + 0.4 * (i / a.length) })) : [];
  // topocentric curve
  if (state.get('topo') && mode !== 'mean' && topoResult && topoResult.L === L) curves.push({ segments: topoResult.segments.map((s) => s.map(([lon, lat]) => [((lon + 540) % 360) - 180, lat])), color: gold, width: 3 });
  // banner
  const msgs = [];
  if (mode !== 'mean' && !monthM.valid) msgs.push(noMeridianText(mv.hTrue, dl));
  if (!meanM.valid) msgs.push('Mean line: ' + noMeridianText(hMean, dl));
  const pNo = noFitProbability(meanM.raw, sigmaDeg, dl);
  if (pNo > 0.01) msgs.push(`In ${(pNo * 100).toFixed(0)}% of the ΔT uncertainty range, no meridian fits the mean line.`);
  banner.replaceChildren(...msgs.map((m) => el('div', { class: 'banner', role: 'status' }, m)));
  const markers = MARKERS.map((m) => ({ ...m, label: m.name.split(' /')[0], labelLeft: m.lon < 32 && m.name !== 'Rhodes', dy: m.name === 'Yavneh' ? 10 : m.name === 'Rhodes' ? -8 : 0 }));
  // visibility overlay
  let grid = null;
  if (state.get('vis') && visResult && visResult.L === L) {
    const v = visResult;
    grid = { lat0: v.lats[0], lon0: v.lons[0], dlat: v.step, dlon: v.step, nLat: v.lats.length, nLon: v.lons.length,
      colour: (i, j) => { const q = v.q[i * v.lons.length + j]; if (Number.isNaN(q)) return null; const c = yallopCategory(q <= -9 ? null : q); return hexA(CAT_COLOURS[c], c === 'X' ? 0.25 : 0.55); } };
  }
  const dlLines = dl === 'opposite' ? [JER_LON - 180] : [-180, 180];
  map.set({ lines, bands, curves, trail: trailL, markers, grid, dateLines: dlLines });
  // readouts
  const lonTxt = (lon) => `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
  const tz = (m) => { const hrs = m.lon / 15; return `UT${hrs >= 0 ? '+' : '−'}${formatHours(Math.abs(hrs), { sign: false })}`; };
  const near = (m) => { const nm = nearestMarker(m.lon); return `${nm.marker.name.split(' /')[0]} (${nm.distDeg.toFixed(1)}° away)`; };
  const [lo, hi] = hLimits(dl);
  readout.replaceChildren(el('dl', { class: 'kv', style: { marginTop: '12px' } },
    el('dt', {}, 'Molad'), el('dd', {}, `${formatInstant(mv.molad.jdLmt, { era })} Jerusalem mean time`),
    el('dt', {}, 'Real new moon'), el('dd', {}, `${formatInstant(mv.conjUT, { era })} UT (${mv.source})`),
    mode !== 'mean' ? [el('dt', {}, 'Month line'), el('dd', {}, monthM.valid ? `${lonTxt(monthM.lon)}, clock ${tz(monthM)}, Jerusalem ${formatHours(mv.hTrue)}; nearest marker ${near(monthM)}` : `none (molad ${formatHours(mv.hTrue)}; valid range ${formatHours(lo)} to ${formatHours(hi)})`)] : null,
    el('dt', {}, 'Mean line'), el('dd', {}, meanM.valid ? `${lonTxt(meanM.lon)} ± ${sigmaDeg.toFixed(1)}°, clock ${tz(meanM)}, the molad is ${formatHours(hMean)} against the mean new moon; nearest marker ${near(meanM)}` : `none (${formatHours(hMean)})`),
    meanM2 ? [el('dt', {}, `Mean line, ${DT_MODELS[dt2].short}`), el('dd', {}, meanM2.valid ? `${lonTxt(meanM2.lon)} (differs by ${Math.abs(meanM2.lon - meanM.lon).toFixed(1)}°)` : 'none')] : null,
    el('dt', {}, 'Assumptions'), el('dd', {}, `${DT_MODELS[state.get('dt')].label}${isDeltaTExtrapolated(dec) ? ' (extrapolated here)' : ''}; ${DATE_LINES[dl].label.toLowerCase()}.`),
    el('dt', {}, 'Open'), el('dd', {}, el('a', { href: href('time-machine', { y: ym.year, m: ym.month, dt: state.get('dt') }) }, 'this month in the Time Machine')),
  ));
  requestTopo(L); requestVis(L, mv);
}

const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

const requestTopo = debounce((L) => {
  if (!state.get('topo') || state.get('mode') === 'mean' || (topoResult && topoResult.L === L)) { if (!state.get('topo')) topoInfo.textContent = ''; return; }
  worker = worker || makeWorker();
  prog.set(0, 'Solving the topocentric new moon on a 2° grid…');
  worker.run('topo', { m: L, dt: { model: state.get('dt') }, dateLine: state.get('dl') }, (f) => prog.set(f)).then((r) => {
    topoResult = { ...r, L };
    prog.done(`Topocentric curve: drawn where it exists (${Math.round(r.covered * 100)}% of latitudes between 75°S and 75°N have a match). Parallax moves the new moon by up to ${formatHours(r.shiftMax, { sign: false })} here.`);
    topoInfo.textContent = '';
    render();
  }).catch(() => {});
}, 250);

const requestVis = debounce((L, mv) => {
  if (!state.get('vis') || (visResult && visResult.L === L)) return;
  worker = worker || makeWorker();
  const jd0 = Math.floor(mv.conjUT + 0.3 - 0.5) + 0.5; // UT date of the first evening after the new moon (Middle East)
  prog.set(0, 'Working out crescent visibility around the world…');
  worker.run('vismap', { jd0, kind: 'evening', step: 3, dt: { model: state.get('dt') } }, (f) => prog.set(f)).then((r) => {
    visResult = { ...r, L };
    prog.done(`Crescent visibility on the evening of ${formatInstant(jd0, { era: state.get('era'), time: false })} (Yallop categories, colours as in the Time Machine).`);
    render();
  }).catch(() => {});
}, 300);

// ------------------------------------------------------------------ mean line curve, passes, stats, fit
const curve = new Chart(curveBox, {
  ariaLabel: 'Mean line longitude by year',
  yLabel: 'mean line longitude (°E)',
  xFormat: (v, s) => yearTick(state.get('era'))(v, s), yFormat: (v) => `${v}°`,
  yFixed: [-180, 180], yZoom: false, xMin: -4000, xMax: 10000,
  onClick: (s, i) => { const yr = Y.yrs[s.idx ? s.idx[i] : i]; if (state.get('mode') === 'month') setL(monthsElapsed(yr)); else setY(yr); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  tipFormat: (s, i) => `${formatHebrewYear(Y.yrs[i])}<br>${formatYear(Math.floor(Y.x[i]), state.get('era'))}: ${(JER_LON + 15 * Y.hMean[i]).toFixed(1)}°`,
});

function fullUpdate() {
  const dl = state.get('dl');
  const blue = cssVar('--blue'), muted = cssVar('--muted');
  const lonArr = new Float64Array(Y.x.length), lo = new Float64Array(Y.x.length), hi = new Float64Array(Y.x.length);
  for (let i = 0; i < Y.x.length; i++) {
    const m = meridianFromH(Y.hMean[i], dl), s = 15 * deltaTSigma(Y.x[i]) / 3600;
    lonArr[i] = m.valid ? m.raw : NaN; lo[i] = Math.max(DATE_LINES[dl].west, m.raw - s); hi[i] = Math.min(DATE_LINES[dl].east, m.raw + s);
  }
  const ser = [{ type: 'band', x: Y.x, lo, hi, color: blue, alpha: 0.22 }, { type: 'line', x: Y.x, y: lonArr, color: blue, width: 2, hover: true }];
  if (state.get('dt2') !== 'none') {
    const m2 = state.get('dt2');
    const y2 = Float64Array.from(Y.yrs, (y, i) => (i % 5 ? NaN : meridianFromH(moladVsConj(monthsElapsed(y), { model: m2 }).hMean, dl).raw));
    const xs = [], ys = [];
    y2.forEach((v, i) => { if (!Number.isNaN(v)) { xs.push(Y.x[i]); ys.push(v); } });
    ser.push({ type: 'line', x: Float64Array.from(xs), y: Float64Array.from(ys), color: blue, width: 1.3, dash: [6, 5] });
  }
  curve.setSeries(ser);
  curve.setAnnotations([
    ...MARKERS.filter((m) => ['Jerusalem', 'Babylon / Nehardea / Pumbedita', 'Kabul'].includes(m.name)).map((m) => ({ type: 'hline', y: m.lon, color: muted, dash: [3, 4], label: m.name.split(' /')[0] })),
    { type: 'yspan', y0: 180, y1: 360, color: muted, alpha: 0.1 },
  ]);
  renderPasses(); renderStats(); renderFit();
  render();
}

function renderPasses() {
  const dl = state.get('dl'), era = state.get('era');
  const rows = [];
  for (const m of MARKERS) {
    const cross = [];
    for (let i = 1; i < Y.x.length; i++) {
      const a = JER_LON + 15 * Y.hMean[i - 1], b = JER_LON + 15 * Y.hMean[i];
      if ((a - m.lon) * (b - m.lon) <= 0 && a !== b) cross.push({ i, dir: b > a ? 'eastward' : 'westward' });
    }
    rows.push(el('tr', {}, el('td', {}, m.name), el('td', {}, `${m.lon.toFixed(1)}°E`),
      el('td', {}, cross.length ? cross.slice(0, 3).map((c) => `${formatYear(Math.floor(Y.x[c.i]), era)} (AM ${Y.yrs[c.i]}, ${c.dir})`).join('; ') : 'never, within 4000 BCE to 10,000 CE')));
  }
  const exitI = Y.hMean.findIndex((h, i) => Y.x[i] > 2000 && !meridianFromH(h, dl).valid);
  passBox.replaceChildren(
    el('p', { class: 'muted' }, `Using ${DT_MODELS[state.get('dt')].label}. At the epoch the mean line starts far to the east, sweeps west to its closest approach to Jerusalem in the late Second Temple and Mishnah period, then heads back east.`),
    el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Marker'), el('th', {}, 'Longitude'), el('th', {}, 'Mean line crosses it'))), el('tbody', {}, rows))),
    el('p', {}, exitI > 0 ? `The mean line leaves the map (the molad more than 9h 39m late on average) in about ${formatYear(Math.floor(Y.x[exitI]), era)} (AM ${Y.yrs[exitI]}). That far ahead it is an extrapolation.` : 'The mean line stays on the map for the whole range.'),
  );
}

function renderStats() {
  const dl = state.get('dl');
  const r0I = el('input', { type: 'number', value: state.get('r0'), 'aria-label': 'From year AM' });
  const r1I = el('input', { type: 'number', value: state.get('r1'), 'aria-label': 'To year AM' });
  const res = el('div');
  const run = () => {
    const a = Math.round(+r0I.value), b = Math.round(+r1I.value);
    state.set({ r0: a, r1: b });
    const dt = { model: state.get('dt') };
    let n = 0, bad = 0, late = 0, nT = 0, badT = 0;
    for (let L = monthsElapsed(a); L < monthsElapsed(b + 1); L++) {
      const mv = moladVsConj(L, dt), ok = meridianFromH(mv.hTrue, dl).valid;
      n++; if (!ok) { bad++; if (mv.hTrue > 0) late++; }
      if (yearMonthFromAbsolute(L).month === 0) { nT++; if (!ok) badT++; }
    }
    res.replaceChildren(el('dl', { class: 'kv' },
      el('dt', {}, 'Months'), el('dd', {}, `${n}: no valid meridian in ${(bad / n * 100).toFixed(1)}% (${bad ? (late / bad * 100).toFixed(0) : 0}% of those because the molad is too late)`),
      el('dt', {}, 'Tishrei only'), el('dd', {}, `${nT}: no valid meridian in ${(badT / Math.max(1, nT) * 100).toFixed(1)}%`)));
  };
  const presets = [['1000–0 BCE', 2761, 3760], ['0–500 CE', 3761, 4260], ['1900–2100', 5660, 5860]];
  statsBox.replaceChildren(
    el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'From AM'), r0I), el('label', { class: 'field' }, el('span', {}, 'To AM'), r1I),
      el('button', { class: 'btn', onclick: run }, 'Count'),
      ...presets.map(([t, a, b]) => el('button', { class: 'btn small', onclick: () => { r0I.value = a; r1I.value = b; run(); } }, t))),
    res);
  run();
}

function renderFit() {
  const f0 = el('input', { type: 'number', value: state.get('f0'), 'aria-label': 'Window start (AM)' });
  const f1 = el('input', { type: 'number', value: state.get('f1'), 'aria-label': 'Window end (AM)' });
  const res = el('div');
  const run = () => {
    const a = Math.round(+f0.value), b = Math.round(+f1.value);
    state.set({ f0: a, f1: b });
    const rows = Object.entries(DT_MODELS).map(([k, m]) => {
      let s = 0, s2 = 0, n = 0;
      for (let L = monthsElapsed(a); L < monthsElapsed(b + 1); L++) { const h = moladVsConj(L, { model: k }).hMean; s += h; s2 += h * h; n++; }
      const mean = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
      const mid = decimalYear(molad(monthsElapsed(Math.round((a + b) / 2))).jdUT);
      const sig = 15 * deltaTSigma(mid) / 3600;
      const lon = JER_LON + 15 * mean;
      return el('tr', {}, el('td', {}, m.label), el('td', { class: 'num' }, `${lon.toFixed(1)}°`), el('td', { class: 'num' }, `±${sig.toFixed(1)}°`), el('td', { class: 'num' }, `${(15 * sd).toFixed(1)}°`), el('td', { class: 'num' }, formatHours(mean)));
    });
    res.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'ΔT model'), el('th', { class: 'num' }, 'Best meridian'), el('th', { class: 'num' }, 'ΔT 1σ'), el('th', { class: 'num' }, 'Drift within window'), el('th', { class: 'num' }, 'Molad − mean'))),
      el('tbody', {}, rows))),
    el('p', { class: 'muted' }, 'The best meridian is the one where the molad matches the average of the mean new moons in the window. "Drift within window" is how much the mean line itself wanders over those years.'));
  };
  fitBox.replaceChildren(
    el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'From AM'), f0), el('label', { class: 'field' }, el('span', {}, 'To AM'), f1), el('button', { class: 'btn', onclick: run }, 'Fit'),
      el('button', { class: 'btn small', onclick: () => { f0.value = 4000; f1.value = 4250; run(); } }, 'Around Hillel II'),
      el('button', { class: 'btn small', onclick: () => { f0.value = 3600; f1.value = 3700; run(); } }, 'Hipparchus\' century')),
    res);
  run();
}

function exportYears() {
  const dl = state.get('dl');
  downloadCSV('molad-meridian-years.csv', ['year_am', 'decimal_year', 'tishrei_h', 'tishrei_meridian_lon', 'yearly_mean_h', 'mean_meridian_lon', 'sigma_deg'],
    Array.from(Y.yrs, (y, i) => { const a = meridianFromH(Y.hTis[i], dl), b = meridianFromH(Y.hMean[i], dl); return [y, Y.x[i], Y.hTis[i], a.valid ? a.lon : '', Y.hMean[i], b.valid ? b.lon : '', 15 * deltaTSigma(Y.x[i]) / 3600]; }));
}

await ready();
Y = yearlyArrays(state.get('dt'));
syncSlider();
fullUpdate();
void conjunctionMeta; void moladForK; void trueConjTT; void RD2JD;
