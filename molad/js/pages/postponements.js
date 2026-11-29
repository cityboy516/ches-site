import { shell, hero, el, $, UrlState, href, ready } from '../ui/common.js';
import {
  postponementSteps, monthsElapsed, molad, isLeapYear, HEB_DAY_NAMES, moladTraditional, yearLength, hebrewFromRd,
} from '../engine/hebrew.js';
import { RD2JD, formatDate, formatInstant, weekdayOfRd, rdFromJd } from '../engine/dates.js';

shell('postponements');
const main = $('#app');
main.before(hero('postponements.svg', 'Postponement Machine', 'How the fixed calendar gets from the molad of Tishrei to the day of Rosh Hashana. Pick a year and step through the four rules.'));

const thisYear = hebrewFromRd(rdFromJd(Date.now() / 86400000 + 2440587.5)).year;
const state = new UrlState({ y: thisYear });

function findYear(test, from) { for (let d = 0; d < 400; d++) { for (const y of [from + d, from - d]) if (test(postponementSteps(y))) return y; } return from; }
const ex = {
  5785: 'molad in the first night',
  5774: 'molad on the first morning',
  5786: 'molad zaken',
  [findYear((p) => p.steps[1].applies, thisYear)]: 'GaTaRaD',
  [findYear((p) => p.steps[2].applies, thisYear)]: 'BeTU\'TaKPaT',
};

const yI = el('input', { type: 'number', value: state.get('y'), 'aria-label': 'Hebrew year' });
const stepB = el('button', { class: 'btn primary' }, 'Next step ▶');
const resetB = el('button', { class: 'btn' }, 'Start again');
const allB = el('button', { class: 'btn' }, 'Show all');
const stage = el('div', { class: 'strip' });
const narr = el('ol', { class: 'steps' });
const inside = el('div');
main.append(el('section', { class: 'card' },
  el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'Year (AM)'), yI), stepB, allB, resetB),
  el('div', { class: 'toolbar' }, el('span', { class: 'muted' }, 'Examples:'), ...Object.entries(ex).map(([y, t]) => el('button', { class: 'btn small', onclick: () => load(+y) }, `${y}: ${t}`))),
  stage, narr, inside));

main.append(el('section', { class: 'card' }, el('h3', {}, 'The molad can fall inside Rosh Hashana'),
  el('p', {}, 'It is easy to assume Rosh Hashana always starts after the molad. It does not. With no postponement, Rosh Hashana is the day of the molad, and a Hebrew day starts the evening before. So the molad can fall anywhere from 6 pm on the evening Rosh Hashana begins up to noon on the first day. After noon, molad zaken pushes Rosh Hashana to the next day.'),
  el('ul', {},
    el('li', {}, '5785 (2024): molad about 3:21 am on Thursday 3 October, during the first night.'),
    el('li', {}, '5774 (2013): molad at 10:46 am on Thursday 5 September, the first morning.'),
    el('li', {}, '5786 (2025): molad at about 12:10 pm on Monday 22 September, just after noon, so molad zaken moved Rosh Hashana to Tuesday.'))),
el('section', { class: 'card' }, el('h3', {}, 'Why the rules exist'),
  el('p', {}, 'Lo ADU (Rosh Hashana never on Sunday, Wednesday or Friday) keeps Yom Kippur off Friday and Sunday and Hoshana Rabba off Shabbat. Molad zaken ("an old molad") is often explained by the crescent: if the molad is after noon, the new crescent cannot be seen that evening, so the month is started the next day. GaTaRaD and BeTU\'TaKPaT are not separate ideas. They stop a year being 356 or 382 days long, which would happen because of the other two rules.'),
  el('p', {}, 'The Rambam in Hilchot Kiddush HaChodesh chapter 7 gives a broader reason. The calculation uses the mean motion of the sun and moon, not their true positions, so the court built in days of fixing and days of postponement to land on the day of the true conjunction. His proof is from the crescent: when the molad is on Tuesday night and Rosh Hashana is pushed to Thursday, the moon is often not seen on Thursday night or even Friday night, which shows the real conjunction was only on Thursday.'),
  el('div', { class: 'source', id: 'ram' }),
  el('p', {}, el('a', { href: href('time-machine', { m: 0 }) }, 'See any Rosh Hashana against the real sky in the Time Machine'), '.')));

let cur = 0, P = null;
const names = { zaken: 'Molad zaken', gatarad: 'GaTaRaD', betutakpat: 'BeTU\'TaKPaT', adu: 'Lo ADU' };

function load(y) {
  y = Math.round(y);
  state.set({ y }); yI.value = y; P = postponementSteps(y); cur = 0; draw();
}
function draw() {
  const p = P, mo = p.molad;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt !== undefined) e.textContent = txt; return e; };
  const W = 840, H = 190, cw = W / 8;
  // show a week starting on the Sunday before the molad
  const sunday = mo.rd - weekdayOfRd(mo.rd);
  const col = (rd) => (rd - sunday) * cw + 10;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'A week, the molad and Rosh Hashana' });
  for (let k = 0; k < 8; k++) {
    const rd = sunday + k, wd = weekdayOfRd(rd), adu = wd === 0 || wd === 3 || wd === 5;
    svg.append(s('rect', { x: col(rd), y: 40, width: cw - 4, height: 100, rx: 8, fill: adu ? 'color-mix(in srgb, var(--rose) 16%, var(--surface2))' : 'var(--surface2)', stroke: 'var(--line)' }));
    svg.append(s('rect', { x: col(rd), y: 40, width: (cw - 4) / 2, height: 100, rx: 8, fill: 'var(--bg)', opacity: 0.5 }));
    svg.append(s('text', { x: col(rd) + cw / 2 - 2, y: 30, 'text-anchor': 'middle', 'font-size': 13, fill: 'var(--muted)' }, HEB_DAY_NAMES[wd]));
    svg.append(s('text', { x: col(rd) + 4, y: 154, 'font-size': 10, fill: 'var(--muted)' }, '6pm'));
    svg.append(s('text', { x: col(rd) + (cw - 4) / 2, y: 154, 'font-size': 10, fill: 'var(--muted)', 'text-anchor': 'middle' }, '6am'));
    if (adu) svg.append(s('text', { x: col(rd) + cw / 2 - 2, y: 132, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--rose)' }, 'ADU'));
  }
  // noon line in the molad's day
  const noonX = col(mo.rd) + (cw - 4) * 0.75;
  svg.append(s('line', { x1: noonX, x2: noonX, y1: 40, y2: 140, stroke: 'var(--muted)', 'stroke-dasharray': '3 3' }));
  svg.append(s('text', { x: noonX, y: 168, 'font-size': 10, fill: 'var(--muted)', 'text-anchor': 'middle' }, 'noon (18h)'));
  // molad marker
  const mx = col(mo.rd) + (cw - 4) * mo.partsInDay / 25920;
  const g = s('g', { class: 'drop' });
  g.append(s('line', { x1: mx, x2: mx, y1: 40, y2: 140, stroke: 'var(--gold)', 'stroke-width': 3 }));
  g.append(s('circle', { cx: mx, cy: 40, r: 6, fill: 'var(--gold)' }));
  g.append(s('text', { x: mx, y: 186, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--gold)' }, `molad ${mo.hours}h ${mo.parts}p`));
  svg.append(g);
  // Rosh Hashana box after `cur` steps
  let rd = mo.rd;
  for (let i = 0; i < cur && i < p.steps.length; i++) rd = p.steps[i].to;
  const rh = s('rect', { x: col(rd) - 2, y: 36, width: cw, height: 108, rx: 10, fill: 'none', stroke: 'var(--teal)', 'stroke-width': 3 });
  rh.style.transition = 'x .5s';
  svg.append(rh);
  svg.append(s('text', { x: col(rd) + cw / 2 - 2, y: 98, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--teal)' }, cur >= 4 ? 'Rosh Hashana' : 'candidate'));
  stage.replaceChildren(svg);
  // narrative
  narr.replaceChildren(
    el('li', {}, el('b', {}, 'The molad drops onto the week. '), `Molad Tishrei ${state.get('y')}: ${moladTraditional(mo)}, which is ${formatInstant(mo.jdLmt, { seconds: true })} Jerusalem mean time. This is a ${isLeapYear(state.get('y')) ? 'leap' : 'common'} year, and the year before was ${isLeapYear(state.get('y') - 1) ? 'a leap year' : 'a common year'}.`),
    ...p.steps.map((st, i) => el('li', { style: { opacity: i < cur ? 1 : 0.35 } }, el('b', {}, `${names[st.rule]}: ${st.applies ? 'applies' : 'no change'}. `), i < cur ? st.note : '')));
  const done = cur >= 4;
  stepB.disabled = done;
  inside.replaceChildren(done ? el('div', { class: 'note' },
    `Rosh Hashana ${state.get('y')} is ${formatDate(p.rd + RD2JD)}. It begins the evening before. `,
    p.rd === mo.rd ? 'No postponement, so the molad falls inside Rosh Hashana itself.' : `It was moved ${p.rd - mo.rd} day${p.rd - mo.rd > 1 ? 's' : ''} after the day of the molad.`,
    ` The year is ${yearLength(state.get('y'))} days long. `, el('a', { href: href('time-machine', { y: state.get('y'), m: 0 }) }, 'Compare with the real sky')) : '');
}

stepB.addEventListener('click', () => { cur = Math.min(4, cur + 1); draw(); });
resetB.addEventListener('click', () => { cur = 0; draw(); });
allB.addEventListener('click', () => { cur = 4; draw(); });
yI.addEventListener('change', () => load(+yI.value));

(async () => {
  try {
    const r = await fetch('https://www.sefaria.org/api/v3/texts/' + encodeURIComponent('Mishneh Torah, Sanctification of the New Month 7.7-8') + '?version=hebrew');
    const j = await r.json(); const v = j.versions[0];
    const div = document.createElement('div');
    const txt = v.text.map((t) => { div.innerHTML = t; return div.textContent; }).join(' ');
    $('#ram').replaceChildren(el('div', { class: 'heb', lang: 'he' }, txt), el('div', { class: 'attr' }, `Rambam, Hilchot Kiddush HaChodesh 7:7–8 · ${v.versionTitle} · ${v.license} · via `, el('a', { href: 'https://www.sefaria.org/Mishneh_Torah,_Sanctification_of_the_New_Month.7.7', target: '_blank', rel: 'noopener' }, 'Sefaria')));
  } catch { $('#ram').replaceChildren(el('a', { href: 'https://www.sefaria.org/Mishneh_Torah,_Sanctification_of_the_New_Month.7', target: '_blank', rel: 'noopener' }, 'Read Hilchot Kiddush HaChodesh chapter 7 on Sefaria')); }
})();

await ready();
load(state.get('y'));
void monthsElapsed; void molad;
