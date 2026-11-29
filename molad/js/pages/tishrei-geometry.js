import { shell, hero, el, $, UrlState, ready, href, makeWorker, progressUI, cssVar, downloadCSV, csvButton } from '../ui/common.js';
import { Chart } from '../ui/chart.js';
import { geoState, eclToEq, altAz } from '../engine/astro.js';
import { makeStateProvider, sunsetUT, sunriseUT, PLACES } from '../engine/sky.js';
import { drawCrescent } from '../ui/horizon.js';
import { RD2JD, jdFromCalendar, formatDate, MONTHS } from '../engine/dates.js';

shell('tishrei-geometry');
const main = $('#app');
main.before(hero('tishrei-geometry.svg', 'Why Tishrei Is Different', 'In autumn the evening crescent lies low and flat along the horizon, so it often needs a day and a half before anyone can see it. At dawn the old moon stands up high. In spring it is the other way round.'));

const state = new UrlState({ d: 265, play: false });
const place = PLACES.jerusalem;
const YEAR = 2025;
const dayI = el('input', { type: 'range', min: 0, max: 364, value: state.get('d'), 'aria-label': 'Day of the year' });
const dayL = el('b');
const playB = el('button', { class: 'btn small primary' }, '▶ Play the year');
const cvE = el('canvas', { 'aria-label': 'Western sky at sunset with the ecliptic' });
const cvM = el('canvas', { 'aria-label': 'Eastern sky at sunrise with the ecliptic' });
const readout = el('div', { class: 'status', 'aria-live': 'polite' });
const angleBox = el('div', { class: 'chartbox short' });
const ageBox = el('div', { class: 'chartbox short' });
const p = progressUI();
const ageInfo = el('div');
main.append(el('section', { class: 'card' },
  el('label', { class: 'field grow' }, el('span', {}, 'Date: ', dayL), dayI), el('div', { class: 'toolbar' }, playB,
    el('button', { class: 'btn small', onclick: () => setDay(264) }, 'Rosh Hashana time (late Sept)'), el('button', { class: 'btn small', onclick: () => setDay(85) }, 'Pesach time (late March)')),
  el('div', { class: 'grid two' },
    el('div', { class: 'hz' }, cvE, el('div', { class: 'cap' }, el('b', {}, 'Evening, looking west. '), 'The new crescent at 12, 24, 36 and 48 hours old.')),
    el('div', { class: 'hz' }, cvM, el('div', { class: 'cap' }, el('b', {}, 'Morning, looking east. '), 'The old moon 12, 24, 36 and 48 hours before the new moon.'))),
  readout,
  el('p', { class: 'muted' }, 'Jerusalem. The moon is drawn on the ecliptic, ignoring its own tilt of up to 5° above or below, which can help or hurt in any given month. Crescents are drawn much bigger than life.')),
el('section', { class: 'card' }, el('h3', {}, 'Angle of the ecliptic to the horizon, through the year'), angleBox,
  el('div', { class: 'legend' }, el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'at sunset (western sky)'), el('span', {}, el('i', { style: { background: 'var(--blue)' } }), 'at sunrise (eastern sky)'))),
el('section', { class: 'card' }, el('h3', {}, 'How old is the moon when it is first seen?'),
  el('p', {}, 'Using the real sky at Jerusalem from 1940 to 2040: the age of the moon at sunset on the first evening it could be seen (Yallop C or better), for each Hebrew month.'),
  el('div', { class: 'toolbar' }, el('button', { class: 'btn primary', onclick: runAges }, 'Work it out')), p.bar, p.status, ageBox, ageInfo),
el('section', { class: 'card' }, el('h3', {}, 'And the old moon on Rosh Hashana morning?'),
  el('p', {}, 'Because the dawn ecliptic is steep in autumn, you might expect the old moon to be easy to catch on the morning of Rosh Hashana. It never is. Molad zaken means the molad is before noon on the first day, and in Tishrei the real new moon comes at most about 5½ hours after the molad. So by sunrise on Rosh Hashana the new moon is at most about half a day away, and the old crescent rises only 25 minutes or so before the sun. Across 2,500 years the best Yallop q is about −0.49, far below even the telescope limit.'),
  el('p', {}, 'You can check it yourself in the ', el('a', { href: href('sandbox') }, 'Calendar Sandbox'), ' ("old moon visible on the first morning") or in ', el('a', { href: href('cases') }, 'the Case Files'), '.')));

const st = makeStateProvider();
function dateOf(d) { return jdFromCalendar(YEAR, 1, 1, true) + d; }
function setDay(d) { dayI.value = d; state.set({ d }); draw(); }

function scene(kind, d) {
  const rd = Math.floor(dateOf(d) - RD2JD);
  const t = kind === 'evening' ? sunsetUT(st, rd, place.lat, place.lon) : sunriseUT(st, rd, place.lat, place.lon);
  const s = geoState(t);
  const sun = altAz(place.lat, place.lon, s.sRa, s.sDec, s.gast);
  const pts = [];
  for (const age of [-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 3, 4]) {
    const lam = s.sLam + 12.19 * age;
    const eq = eclToEq(lam, 0, s.eps);
    pts.push({ age, ...altAz(place.lat, place.lon, eq.ra, eq.dec, s.gast) });
  }
  // ecliptic angle at the horizon: from the sun towards the moon's side
  const side = kind === 'evening' ? 1 : -1;
  const eq1 = eclToEq(s.sLam + side * 10, 0, s.eps);
  const p1 = altAz(place.lat, place.lon, eq1.ra, eq1.dec, s.gast);
  const daz = ((p1.az - sun.az + 540) % 360) - 180;
  const angle = Math.atan2(p1.alt - sun.alt, Math.abs(daz) * Math.cos(sun.alt * Math.PI / 180)) * 180 / Math.PI;
  return { t, sun, pts, angle };
}

function drawScene(cv, sc, kind) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 320, H = cv.clientHeight || 240;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const altMax = 26, altMin = -6, span = 60;
  const wrap = (a) => ((a + 540) % 360) - 180;
  const ref = sc.pts.find((q) => q.age === (kind === 'evening' ? 1.5 : -1.5));
  const cAz = sc.sun.az + wrap(ref.az - sc.sun.az) / 2; // centre the view between the sun and the 36-hour moon
  const X = (az) => W / 2 + wrap(az - cAz) / span * W;
  const Y = (alt) => H - (alt - altMin) / (altMax - altMin) * H;
  const sky = g.createLinearGradient(0, 0, 0, Y(0));
  sky.addColorStop(0, '#0d1433'); sky.addColorStop(1, kind === 'evening' ? '#b76b45' : '#c98c86');
  g.fillStyle = sky; g.fillRect(0, 0, W, Y(0));
  g.fillStyle = '#0b0a12'; g.fillRect(0, Y(0), W, H);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '10px Inter, system-ui, sans-serif';
  for (let a = 5; a <= 25; a += 5) { g.beginPath(); g.moveTo(0, Y(a)); g.lineTo(W, Y(a)); g.stroke(); g.fillText(`${a}°`, 3, Y(a) - 2); }
  // ecliptic
  const line = sc.pts.slice().sort((a, b) => a.age - b.age);
  g.strokeStyle = '#e3b65e'; g.lineWidth = 1.5; g.setLineDash([5, 4]);
  g.beginPath(); line.forEach((q, i) => { const x = X(q.az), y = Y(q.alt); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
  // sun
  g.fillStyle = '#ffcf7a'; g.beginPath(); g.arc(X(sc.sun.az), Y(sc.sun.alt), 6, 0, 6.283); g.fill();
  // crescents
  for (const q of sc.pts) {
    if (kind === 'evening' ? !(q.age > 0 && q.age <= 2) : !(q.age < 0 && q.age >= -2)) continue;
    const x = X(q.az), y = Y(q.alt);
    if (q.alt < -3) continue;
    const th = Math.atan2(Y(sc.sun.alt) - y, X(sc.sun.az) - x);
    drawCrescent(g, x, y, 7, 0.08 + Math.abs(q.age) * 0.05, th, q.alt > 0 ? '#fff3cf' : 'rgba(255,243,207,.35)');
    g.fillStyle = 'rgba(255,255,255,.8)'; g.textAlign = 'center'; g.fillText(`${Math.abs(q.age * 24)}h`, x, y - 11);
  }
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(`ecliptic ${sc.angle.toFixed(0)}° to the horizon`, W - 6, 14);
}

function draw() {
  const d = +dayI.value;
  const jd = dateOf(d);
  dayL.textContent = formatDate(jd, { weekday: false }).replace(` ${YEAR} CE`, '');
  const e = scene('evening', d), m = scene('morning', d);
  drawScene(cvE, e, 'evening'); drawScene(cvM, m, 'morning');
  const e24 = e.pts.find((q) => q.age === 1), m24 = m.pts.find((q) => q.age === -1);
  readout.textContent = `At 24 hours old the evening moon is ${e24.alt.toFixed(1)}° up at sunset; 24 hours before the new moon the morning moon is ${m24.alt.toFixed(1)}° up at sunrise.`;
}

function angleChart() {
  const xs = [], ev = [], mo = [];
  for (let d = 0; d < 365; d += 3) { xs.push(d); ev.push(scene('evening', d).angle); mo.push(scene('morning', d).angle); }
  const c = new Chart(angleBox, { ariaLabel: 'Ecliptic angle through the year', yLabel: 'degrees', xFormat: (v) => { const i = Math.floor(v / 30.44); return i >= 0 && i < 12 && Math.abs(v - i * 30.44) < 16 ? MONTHS[i] : ''; }, yZoom: false });
  c.setSeries([{ type: 'line', x: Float64Array.from(xs), y: Float64Array.from(ev), color: cssVar('--gold'), width: 2 }, { type: 'line', x: Float64Array.from(xs), y: Float64Array.from(mo), color: cssVar('--blue'), width: 2 }]);
  c.setAnnotations([{ type: 'xspan', x0: 244, x1: 288, color: cssVar('--gold'), alpha: 0.12, label: 'Tishrei' }, { type: 'xspan', x0: 70, x1: 115, color: cssVar('--teal'), alpha: 0.12, label: 'Nisan' }]);
}

let worker = null, ageChart = null;
function runAges() {
  worker = worker || makeWorker();
  p.set(0, 'Finding the first visible crescent for every month from 1940 to 2040…');
  worker.run('firstvis', { ctx: { place, criterion: 'yallop', level: 'C' }, y0: 5700, y1: 5800 }, (f) => p.set(f)).then((rows) => {
    p.done('');
    const order = ['Tishrei', 'Cheshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul'];
    const by = new Map(order.map((n) => [n, []]));
    for (const r of rows) { const n = r.name.startsWith('Adar') ? 'Adar' : r.name; by.get(n).push(r.age); }
    const mean = order.map((n) => { const a = by.get(n); return a.reduce((s, v) => s + v, 0) / a.length; });
    const max = order.map((n) => Math.max(...by.get(n)));
    ageChart = ageChart || new Chart(ageBox, { ariaLabel: 'Moon age at first sighting by month', yLabel: 'hours', xFormat: (v) => order[Math.round(v)] && Math.abs(v - Math.round(v)) < 0.01 ? order[Math.round(v)].slice(0, 3) : '', yZoom: false });
    ageChart.setSeries([
      { type: 'bars', x: Float64Array.from(order, (_, i) => i), y: Float64Array.from(mean), color: cssVar('--gold'), barWidth: 0.7 },
      { type: 'points', x: Float64Array.from(order, (_, i) => i), y: Float64Array.from(max), color: cssVar('--rose'), radius: 4 },
    ]);
    ageChart.setView({ x0: -0.8, x1: 11.8, y0: 0 });
    ageInfo.replaceChildren(el('div', { class: 'legend' }, el('span', {}, el('i', { style: { background: 'var(--gold)' } }), 'average age'), el('span', {}, el('i', { style: { background: 'var(--rose)' } }), 'oldest first sighting')),
      el('p', {}, `Tishrei averages ${mean[0].toFixed(0)} hours, Nisan ${mean[6].toFixed(0)} hours.`),
      csvButton('Download (CSV)', () => downloadCSV('first-sighting-ages.csv', ['hebrew_year', 'month', 'age_at_first_sighting_h'], rows.map((r) => [r.year, r.name, r.age]))));
  });
}

let timer = null;
playB.addEventListener('click', () => {
  if (timer) { clearInterval(timer); timer = null; playB.textContent = '▶ Play the year'; return; }
  playB.textContent = '❚❚ Pause';
  timer = setInterval(() => setDay((+dayI.value + 2) % 365), 90);
});
dayI.addEventListener('input', () => { state.set({ d: +dayI.value }); draw(); });
window.addEventListener('resize', draw);
await ready();
draw();
angleChart();
