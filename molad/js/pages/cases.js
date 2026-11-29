import {
  shell, hero, el, $, UrlState, ready, href, downloadCSV, csvButton, makeWorker, progressUI, cssVar,
} from '../ui/common.js';
import { Chart } from '../ui/chart.js';
import { makeContext } from '../engine/rules.js';
import { PLACES } from '../engine/sky.js';
import { trueConjTT, kForMolad } from '../engine/conj.js';
import { utFromTt } from '../engine/astro.js';
import {
  monthsElapsed, molad, roshHashanaRd, MOLAD_MONTH_DAYS, postponementSteps, isLeapYear, monthNames, yearMonthFromAbsolute,
} from '../engine/hebrew.js';
import { RD2JD, formatDate, formatInstant, formatHours, civilFromJd, decimalYear, weekdayOfRd, WEEKDAYS } from '../engine/dates.js';

shell('cases');
const main = $('#app');
main.before(hero('cases.svg', 'Case Files', 'Stories from the Mishnah, the Gemara and later history about the new moon. Each one comes with a way to test it against the sky.'));
const state = new UrlState({ open: '' });
let worker = null;
const W = () => (worker = worker || makeWorker());
const jer = PLACES.jerusalem;

// ------------------------------------------------------------------ Sefaria texts (public-domain Hebrew)
async function sefaria(ref, box) {
  const link = `https://www.sefaria.org/${encodeURIComponent(ref.replace(/ /g, '_'))}`;
  box.replaceChildren(el('div', { class: 'muted' }, 'Loading the text from Sefaria…'));
  try {
    const r = await fetch(`https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=hebrew`);
    const j = await r.json();
    const v = j.versions && j.versions[0];
    if (!v || /copyright/i.test(v.license || '')) throw new Error('no licensed text');
    const flat = (t) => (Array.isArray(t) ? t.flat(Infinity) : [t]);
    const div = document.createElement('div');
    const parts = flat(v.text).map((s) => { div.innerHTML = s; return div.textContent; });
    box.replaceChildren(el('div', { class: 'heb', lang: 'he' }, parts.join(' ')),
      el('div', { class: 'attr' }, `${ref} · ${v.versionTitle} · ${v.license} · via `, el('a', { href: link, target: '_blank', rel: 'noopener' }, 'Sefaria')));
  } catch {
    box.replaceChildren(el('a', { href: link, target: '_blank', rel: 'noopener' }, `Read ${ref} on Sefaria`));
  }
}
const sourceBox = (ref) => { const b = el('div', { class: 'source' }); sefaria(ref, b); return b; };
const sefLink = (ref, text) => el('a', { href: `https://www.sefaria.org/${ref.replace(/ /g, '_')}`, target: '_blank', rel: 'noopener' }, text || ref);

function card(id, title, ...kids) {
  const d = el('details', { class: 'card case', id, open: state.get('open') === id || !state.get('open') ? true : null },
    el('summary', {}, el('h2', { style: { display: 'inline', margin: 0 } }, title)), el('div', { style: { marginTop: '10px' } }, ...kids));
  return d;
}
const tm = (y, m) => href('time-machine', { y, m });
const prog = () => progressUI();

// ------------------------------------------------------------------ 1. Morning in the east, evening in the west
function case1() {
  const p = prog(); const out = el('div');
  const run = () => {
    p.set(0, 'Checking every month from 1900 to 2100 at Jerusalem…');
    W().run('oldnew', { ctx: { place: jer, criterion: 'yallop', level: 'C' }, y0: 5660, y1: 5860, threshold: -0.160 }, (f) => p.set(f)).then((rows) => {
      const g = rows.filter((r) => r.gapH !== null).map((r) => r.gapH);
      const same = rows.filter((r) => r.sameDay).length;
      const min = Math.min(...g), mi = rows.find((r) => r.gapH === min);
      const ym = yearMonthFromAbsolute(mi.L);
      p.done('');
      out.replaceChildren(el('dl', { class: 'kv' },
        el('dt', {}, 'Months checked'), el('dd', {}, String(rows.length)),
        el('dt', {}, 'Same day sightings'), el('dd', {}, el('b', {}, String(same)), ' (old moon in the morning and new crescent that evening)'),
        el('dt', {}, 'Shortest gap'), el('dd', {}, `${min.toFixed(1)} hours, from the last visible old moon to the first visible new crescent (`, el('a', { href: tm(ym.year, ym.month) }, `${monthNames(ym.year)[ym.month]} ${ym.year}`), ')'),
        el('dt', {}, 'Typical gap'), el('dd', {}, `${(g.reduce((a, b) => a + b, 0) / g.length / 24).toFixed(1)} days`)),
      csvButton('Download (CSV)', () => downloadCSV('morning-east-evening-west.csv', ['hebrew_year', 'month', 'last_old_moon_jd', 'first_crescent_jd', 'gap_h'], rows.map((r) => { const a = yearMonthFromAbsolute(r.L); return [a.year, monthNames(a.year)[a.month], r.lastMorning ? r.lastMorning.t : '', r.firstEvening.t, r.gapH]; }))));
    });
  };
  return card('east-west', '1. "Morning in the east, evening in the west"',
    el('p', { class: 'muted' }, 'Mishnah Rosh Hashanah 2:8'), sourceBox('Mishnah Rosh Hashanah 2:8'),
    el('p', {}, 'Two witnesses said they saw the moon in the morning in the east and in the evening in the west. Rabbi Yochanan ben Nuri said they were false witnesses. The old moon is only ever seen low in the east before sunrise, in the last day or two before the new moon. The new crescent is only seen low in the west after sunset, a day or more after the new moon. To get from one to the other the moon has to pass the sun, and that takes well over a day.'),
    el('p', {}, 'The test below takes every month for two hundred years, finds the last morning the old moon could be seen from Jerusalem and the first evening the new crescent could be seen (Yallop category C or better), and measures the gap.'),
    el('button', { class: 'btn primary', onclick: run }, 'Test it'), p.bar, p.status, out);
}

// ------------------------------------------------------------------ 2. Her belly between her teeth
function case2() {
  const p = prog(); const out = el('div');
  const f = {
    a: el('input', { type: 'number', value: 40, 'aria-label': 'From year CE' }), b: el('input', { type: 'number', value: 160, 'aria-label': 'To year CE' }),
    leap: el('input', { type: 'checkbox', checked: true }), s0: el('input', { type: 'number', value: 1, min: 1, max: 30, 'aria-label': 'Season from (September day)' }),
    s1: el('input', { type: 'number', value: 15, min: 1, max: 31, 'aria-label': 'Season to (October day)' }),
    mol: el('input', { type: 'range', min: 0, max: 18, step: 0.5, value: 6, 'aria-label': 'Molad age needed at sunset, hours' }),
    q: el('select', { 'aria-label': 'How strictly clouds are ruled out' }, el('option', { value: -0.160 }, 'Next night below Yallop C (q ≤ −0.160): not seen without optical aid'), el('option', { value: -0.232, selected: true }, 'Next night Yallop E or worse (q ≤ −0.232): not visible even with a telescope'), el('option', { value: -0.293 }, 'Next night below the Danjon limit (q ≤ −0.293)')),
  };
  const molOut = el('b', {}, '6 h');
  f.mol.addEventListener('input', () => { molOut.textContent = `${f.mol.value} h`; });
  const run = () => {
    const ceToAm = (y) => y + 3760;
    p.set(0, 'Searching…');
    W().run('belly', { ctx: { place: jer }, y0: ceToAm(+f.a.value), y1: ceToAm(+f.b.value), offs: f.leap.checked ? [-1, 0, 1] : [0], moladMin: +f.mol.value, certainQ: +f.q.value }, (x) => p.set(x)).then((rows) => {
      const inSeason = rows.filter((r) => {
        const c = civilFromJd(r.declRd + 1 + RD2JD, 'julian');
        const md = c.month * 100 + Math.floor(c.day);
        return md >= 900 + +f.s0.value && md <= 1000 + +f.s1.value;
      }).sort((x, y) => (x.nextQ ?? -9) - (y.nextQ ?? -9));
      p.done(`${inSeason.length} candidate night${inSeason.length === 1 ? '' : 's'} (out of ${rows.length} before the season filter).`);
      const lab = { '-1': 'Elul lunation', 0: 'fixed-calendar Tishrei', 1: 'Cheshvan lunation' };
      out.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
        el('thead', {}, el('tr', {}, el('th', {}, 'Claimed night (Julian)'), el('th', {}, 'AM'), el('th', {}, 'Lunation'), el('th', { class: 'num' }, 'True age that night → next'), el('th', { class: 'num' }, 'Molad age'), el('th', { class: 'num' }, 'q next night'))),
        el('tbody', {}, inSeason.map((r) => {
          const ym = yearMonthFromAbsolute(r.L);
          return el('tr', {}, el('td', {}, el('a', { href: tm(ym.year, ym.month) }, formatDate(r.declRd + RD2JD, { calendar: 'julian' }))), el('td', {}, String(r.y)), el('td', {}, lab[r.off]),
            el('td', { class: 'num' }, `${r.trueAgeDecl.toFixed(1)} h → ${r.trueAgeNext.toFixed(1)} h`), el('td', { class: 'num' }, `${r.moladAge.toFixed(1)} h`), el('td', { class: 'num' }, r.nextQ === null ? 'moon set first' : r.nextQ.toFixed(2)));
        })))),
      csvButton('Download candidates (CSV)', () => downloadCSV('belly-candidates.csv', ['claimed_night_julian', 'am', 'lunation_offset', 'true_age_h', 'true_age_next_h', 'molad_age_h', 'q_claimed', 'q_next'], inSeason.map((r) => [formatDate(r.declRd + RD2JD, { calendar: 'julian', weekday: false }), r.y, r.off, r.trueAgeDecl, r.trueAgeNext, r.moladAge, r.declQ, r.nextQ]))));
    });
  };
  return card('belly', '2. "Her belly between her teeth"',
    el('p', { class: 'muted' }, 'Mishnah Rosh Hashanah 2:8–9'), sourceBox('Mishnah Rosh Hashanah 2:8-9'),
    el('p', {}, 'Witnesses came and said they had seen the new moon at its proper time, on the night of the 30th. The following night it was not seen. Rabban Gamliel accepted them. Rabbi Dosa ben Harkinas said they were false witnesses: how can they say a woman has given birth when the next day her belly is still between her teeth? Rabbi Yehoshua agreed with him.'),
    el('p', {}, 'Rabban Gamliel then told Rabbi Yehoshua to come to him with his staff and his money on the day that was Yom Kippur by Rabbi Yehoshua\'s count. Rabbi Akiva showed him that the court\'s decision stands, from the verse "which you shall proclaim". Rabbi Dosa said that if we question Rabban Gamliel\'s court we have to question every court since Moshe. Rabbi Yehoshua went. Rabban Gamliel stood, kissed him on the head and said "Come in peace, my teacher and my student".'),
    el('div', { class: 'note' }, 'Two things to be clear about. First, "her belly between her teeth" is about the new moon not being seen the next night, not about the old moon still being seen. Second, the premise here is that Rabbi Yehoshua would not have pushed so hard if clouds could explain the missing crescent. So clouds are ruled out: the next night\'s crescent has to be invisible under any conditions.'),
    el('h3', {}, 'Candidate-year finder'),
    el('p', {}, 'For each year, take the lunation the fixed calendar would call Tishrei (and, if you like, the one before and after, since leap years were declared year by year). The claimed night is the first evening when the molad is old enough to support a sighting. Keep it if the next night is certainly moonless and the date falls in the season window.'),
    el('div', { class: 'controls' },
      el('label', { class: 'field' }, el('span', {}, 'From (CE)'), f.a), el('label', { class: 'field' }, el('span', {}, 'To (CE)'), f.b),
      el('label', { class: 'check' }, f.leap, 'Test the lunation before and after'),
      el('label', { class: 'field' }, el('span', {}, 'Rosh Hashana from Sept'), f.s0), el('label', { class: 'field' }, el('span', {}, 'to Oct'), f.s1)),
    el('div', { class: 'controls', style: { marginTop: '8px' } },
      el('label', { class: 'field grow' }, el('span', {}, 'Molad at least this old at sunset on the claimed night: ', molOut), f.mol),
      el('label', { class: 'field grow' }, el('span', {}, 'How strictly are clouds ruled out?'), f.q)),
    el('div', { class: 'toolbar' }, el('button', { class: 'btn primary', onclick: run }, 'Find candidates')), p.bar, p.status, out,
    el('p', { class: 'muted' }, 'Our own run with the defaults found 93, 94 and 110 CE inside Rabban Gamliel\'s likely term (about 80 to 117 CE), with 93 CE (Tishrei AM 3854) the strongest, plus 130 and 147 CE later on. The sky allows the story roughly once every 15 to 20 years, so it narrows the year down but cannot pin it. For the aftermath see ', sefLink('Berakhot 27b', 'Berakhot 27b–28a'), '.'),
  );
}

// ------------------------------------------------------------------ 3. Berakhot 27b–28a
function case3() {
  return card('deposition', '3. Rabban Gamliel is removed from office',
    el('p', { class: 'muted' }, sefLink('Berakhot 27b'), ' – ', sefLink('Berakhot 28a'), '; ', sefLink('Jerusalem Talmud Berakhot 4:1'), '; ', sefLink('Bekhorot 36a')),
    el('p', {}, 'The trigger was a question about whether the evening prayer is obligatory. Rabban Gamliel embarrassed Rabbi Yehoshua in front of everyone, and the Gemara lists the earlier times he had done so: the Rosh Hashana episode above, and the case in Bekhorot 36a. The people had had enough. They appointed Rabbi Elazar ben Azariah in his place. Rabban Gamliel later went to apologise to Rabbi Yehoshua and was restored, sharing the role with Rabbi Elazar ben Azariah.'),
    el('p', {}, 'That is why the date of the "belly between her teeth" case matters to historians: it has to fall inside Rabban Gamliel\'s term, before the deposition.'),
  );
}

// ------------------------------------------------------------------ 4. R. Chiya's clod
function case4() {
  const p = prog(); const out = el('div');
  const run = (a, b, label) => {
    p.set(0, `Checking every 29th morning, ${label}…`);
    W().run('chiya', { ctx: { place: jer }, y0: a, y1: b }, (f) => p.set(f)).then((rows) => {
      const ok = rows.filter((r) => r.before && r.q !== null);
      const vis = (th) => ok.filter((r) => r.q > th).length;
      p.done('');
      out.append(el('div', { class: 'note' }, `${label}: ${rows.length} months. The old moon was above the horizon before sunrise on the 29th in ${ok.length} of them. It was visible (Yallop C or better) in ${vis(-0.160)} (${(vis(-0.160) / rows.length * 100).toFixed(0)}%), and easily visible (A) in ${vis(0.216)}.`));
    });
  };
  return card('chiya', '4. Rabbi Chiya\'s clod',
    el('p', { class: 'muted' }, sefLink('Rosh Hashanah 25a')),
    el('p', {}, 'Rabbi Chiya saw the old moon on the morning of the 29th day of the month. He threw a clod of earth at it and said: we want to sanctify you tonight, and you are still here?'),
    el('p', {}, 'How often can you still see the old moon on the morning of the 29th? The test uses the fixed calendar\'s 29th as a stand-in for the day in Rabbi Chiya\'s time.'),
    el('div', { class: 'toolbar' }, el('button', { class: 'btn primary', onclick: () => run(3900, 4000, '140 to 240 CE') }, 'Test it: Rabbi Chiya\'s era'), el('button', { class: 'btn', onclick: () => run(5760, 5800, '2000 to 2040') }, 'Test it: today')),
    p.bar, p.status, out);
}

// ------------------------------------------------------------------ 5. Rabban Gamliel's family tradition
function case5() {
  const box = el('div', { class: 'chartbox short' });
  const info = el('div');
  const a = el('input', { type: 'number', value: 0, 'aria-label': 'From year CE' }), b = el('input', { type: 'number', value: 200, 'aria-label': 'To year CE' });
  let chart = null;
  const run = () => {
    const L0 = monthsElapsed(+a.value + 3760), L1 = monthsElapsed(+b.value + 3761);
    const lens = [];
    for (let L = L0; L < L1; L++) lens.push((trueConjTT(kForMolad(L + 1)) - trueConjTT(kForMolad(L))) * 24 - 29 * 24);
    const min = Math.min(...lens), max = Math.max(...lens), mean = lens.reduce((x, y) => x + y, 0) / lens.length;
    const bins = new Map();
    for (const l of lens) { const k = Math.floor(l * 2) / 2; bins.set(k, (bins.get(k) || 0) + 1); }
    const xs = [...bins.keys()].sort((x, y) => x - y);
    chart = chart || new Chart(box, { ariaLabel: 'Histogram of lunation lengths', yLabel: 'months', xFormat: (v) => `29d ${v}h`, yZoom: false });
    chart.setSeries([{ type: 'bars', x: Float64Array.from(xs, (x) => x + 0.25), y: Float64Array.from(xs, (x) => bins.get(x)), barWidth: 0.5, color: cssVar('--gold') }]);
    chart.setAnnotations([{ type: 'vline', x: (MOLAD_MONTH_DAYS - 29) * 24, color: cssVar('--blue'), width: 2, label: 'molad: 29d 12h 793p' }]);
    const fmt = (h) => `29d ${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
    info.replaceChildren(el('p', {}, `${lens.length} real months. Shortest ${fmt(min)}, longest ${fmt(max)}, average ${fmt(mean)}. The molad month is ${fmt((MOLAD_MONTH_DAYS - 29) * 24)}.`));
  };
  queueMicrotask(run);
  return card('family', '5. Rabban Gamliel\'s family tradition',
    el('p', { class: 'muted' }, sefLink('Rosh Hashanah 25a')),
    el('p', {}, 'Rabban Gamliel said: I have it from my father\'s house that the renewal of the moon is not less than twenty-nine and a half days, two thirds of an hour and seventy-three parts. That is 29 days, 12 hours and 793 parts, exactly the molad.'),
    el('p', {}, 'As Dr Irv Bromberg points out, it is the average month, not a minimum. Real months in that era ran from under 29 days 6½ hours to over 29 days 20 hours. You can see the spread here, straight from the DE441 new moons.'),
    el('div', { class: 'controls' }, el('label', { class: 'field' }, el('span', {}, 'From (CE)'), a), el('label', { class: 'field' }, el('span', {}, 'To (CE)'), b), el('button', { class: 'btn', onclick: run }, 'Update')),
    box, info);
}

// ------------------------------------------------------------------ 6. Hillel II
function case6() {
  const mo = molad(monthsElapsed(4119));
  return card('hillel', '6. Hillel II and the fixed calendar (AM 4119)',
    el('p', {}, 'The traditional date for the fixed calendar, AM 4119 (358/9 CE), comes from Rav Hai Gaon, quoted by Rabbi Avraham bar Chiyya in Sefer HaIbbur. Sacha Stern has argued that Rav Hai Gaon only credited Hillel with the 19-year cycle. A letter from the Cairo Geniza dated 835/6 shows dates that do not follow today\'s rules, and the calendar seems to reach its exact modern form only around 922 to 924.'),
    el('p', {}, `The molad of Tishrei 4119 was ${formatInstant(mo.jdLmt, { calendar: 'julian', seconds: true })} Jerusalem time (Julian calendar). Some writers give 20 September, which looks like a proleptic Gregorian date. Rosh Hashana was on ${formatDate(roshHashanaRd(4119) + RD2JD, { calendar: 'julian' })}.`),
    el('p', {}, 'At this point the mean molad was only about 20 minutes off Jerusalem time against the mean new moon, about as good as it ever was. ',
      el('a', { href: tm(4119, 0) }, 'Tishrei 4119 in the Time Machine'), ' · ', el('a', { href: href('meridian-map', { mode: 'tishrei', Y: 4119 }) }, 'the meridian that year')));
}

// ------------------------------------------------------------------ 7. Saadia and Ben Meir
function case7() {
  const sl = el('input', { type: 'range', min: 0, max: 1079, value: 642, 'aria-label': 'Extra parts allowed after noon' });
  const lab = el('b', {}, '642');
  const out = el('div');
  const ruleRH = (y, extra) => {
    // the fixed rules, but molad zaken only from 18h + extra parts; GaTaRaD and BeTU'TaKPaT
    // follow from molad zaken, so their limits move by the same number of parts
    const p = postponementSteps(y), m = p.molad;
    let rd = m.rd;
    const zaken = m.partsInDay >= 18 * 1080 + extra;
    if (zaken) rd++;
    if (!zaken && !isLeapYear(y) && m.weekday === 2 && m.partsInDay >= 9 * 1080 + 204 + extra) rd++;
    if (!zaken && isLeapYear(y - 1) && m.weekday === 1 && m.partsInDay >= 15 * 1080 + 589 + extra) rd++;
    const wd = weekdayOfRd(rd); if (wd === 0 || wd === 3 || wd === 5) rd++;
    return rd;
  };
  const run = () => {
    lab.textContent = sl.value;
    const diffs = [];
    for (let y = 4600; y <= 4800; y++) { const a = roshHashanaRd(y), b = ruleRH(y, +sl.value); if (a !== b) diffs.push({ y, a, b }); }
    out.replaceChildren(el('p', {}, `${diffs.length} years between AM 4600 and 4800 would start on a different day.`),
      el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Year'), el('th', {}, 'Standard Rosh Hashana'), el('th', {}, 'With this threshold'))),
        el('tbody', {}, diffs.map((d) => el('tr', { style: d.y === 4683 ? { background: 'color-mix(in srgb, var(--gold) 18%, transparent)' } : null },
          el('td', {}, el('a', { href: tm(d.y, 0) }, `AM ${d.y}`), d.y === 4683 ? ' (the disputed year)' : ''),
          el('td', {}, formatDate(d.a + RD2JD, { calendar: 'julian' })), el('td', {}, formatDate(d.b + RD2JD, { calendar: 'julian' }))))))));
  };
  sl.addEventListener('input', run);
  queueMicrotask(run);
  return card('saadia', '7. Rav Saadia Gaon and Ben Meir (AM 4682, 921/2 CE)',
    el('p', {}, 'Aaron Ben Meir, head of the academy in the Land of Israel, held that molad zaken only kicks in 642 parts (about 35½ minutes) after noon. The Babylonian authorities, led by Rav Saadia Gaon, held to noon exactly. GaTaRaD and BeTU\'TaKPaT are worked out from molad zaken, so their limits move by the same 642 parts.'),
    el('p', {}, 'That mattered for Tishrei 4683. Its molad was on Tuesday at 9 hours 441 parts. By the standard rule that is past the GaTaRaD limit of 9h 204p, so Rosh Hashana goes to Thursday. By Ben Meir\'s count the limit was 9h 846p, so Rosh Hashana stayed on Tuesday. Two days less in Rosh Hashana 4683 means two days less in the year 4682, so in 922 the two communities kept Pesach two days apart (Sunday against Tuesday). Rav Saadia\'s view won.'),
    el('p', {}, 'Move the slider to change how many parts after noon are allowed before molad zaken applies, and see which years change.'),
    el('label', { class: 'field grow' }, el('span', {}, 'Parts allowed after noon: ', lab), sl), out,
    el('p', { class: 'muted' }, 'The table shows Rosh Hashana only. Moving a Rosh Hashana also changes the length of the year before it, which is what moved Pesach in 922.'));
}

// ------------------------------------------------------------------ 8. Fiedler
function case8() {
  const out = el('div');
  const run = () => {
    const ctx = makeContext({ place: jer });
    const rh = roshHashanaRd(4119);
    const L = monthsElapsed(4119), cj = utFromTt(trueConjTT(kForMolad(L)));
    const rows = [];
    for (let d = rh - 3; d <= rh; d++) {
      const r = ctx.morning(d);
      rows.push(el('tr', {}, el('td', {}, formatDate(d + RD2JD, { calendar: 'julian' })),
        el('td', { class: 'num' }, r.sunrise < cj ? formatHours((cj - r.sunrise) * 24, { sign: false }) + ' before' : 'after the new moon'),
        el('td', { class: 'num' }, r.lag ? `${Math.round(r.lag * 1440)} min` : '–'), el('td', { class: 'num' }, r.q === null || r.sunrise > cj ? '–' : r.q.toFixed(2))));
    }
    const rh2 = roshHashanaRd(3881);
    const e1 = ctx.evening(rh2 - 1), e2 = ctx.evening(rh2);
    out.replaceChildren(
      el('h3', {}, 'Old moon mornings around Rosh Hashana 4119'),
      el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Morning (Julian)'), el('th', { class: 'num' }, 'Time to new moon'), el('th', { class: 'num' }, 'Moon rises before sun'), el('th', { class: 'num' }, 'Yallop q'))), el('tbody', {}, rows))),
      el('p', {}, 'At best a borderline sliver two days before Rosh Hashana, low in bright twilight. Nowhere near bright enough to walk by.'),
      el('h3', {}, 'Tishrei 3881 (120 CE)'),
      el('p', {}, `The evening beginning Rosh Hashana (${formatDate(rh2 - 1 + RD2JD, { calendar: 'julian' })}): q = ${e1.q === null ? 'moon set before the sun' : e1.q.toFixed(2)}, which is impossible to see. The next evening: q = ${e2.q === null ? '–' : e2.q.toFixed(2)}, visible in good conditions. So the next night was not moonless, which does not fit "her belly between her teeth".`),
      el('p', {}, el('a', { href: tm(4119, 0) }, 'Tishrei 4119 in the Time Machine'), ' · ', el('a', { href: tm(3881, 0) }, 'Tishrei 3881')));
  };
  return card('fiedler', '8. Richard Fiedler\'s claims',
    el('div', { class: 'note' }, 'This is a personal theory, published in a Times of Israel blog post (28 May 2014) and in his book Sod Ha\'ibur. It is not academic work. We test it here openly and neutrally.'),
    el('p', {}, 'He suggests there was a very bright old moon around Rosh Hashana 4119, bright enough to walk by, and he places the clash between Rabban Gamliel and Rabbi Yehoshua in Tishrei 3881 (120 CE).'),
    el('button', { class: 'btn primary', onclick: run }, 'Test both'), out);
}

// ------------------------------------------------------------------ 9. Modern echoes
function case9() {
  const p = prog(); const out = el('div');
  const run = () => {
    p.set(0, 'Running the fixed calendar against the sky, 1900 to 2100…');
    W().run('rule', { ctx: { place: jer, criterion: 'yallop', level: 'C' }, y0: 5660, y1: 5860, rule: { decl: 'moladDay', X: 6, adu: true, zaken: true, zakenParts: 18 * 1080, gatarad: true, betu: true } }, (f) => p.set(f)).then((r) => {
      const ys = r.rows.filter((x) => x.nextCertainlyNot);
      p.done('');
      out.replaceChildren(el('p', {}, `${ys.length} of ${r.rows.length} years have the second night of Rosh Hashana certainly moonless (Yallop E or worse):`),
        el('p', {}, ...ys.flatMap((x, i) => [i ? ', ' : '', el('a', { href: tm(x.y, 0) }, String(civilFromJd(x.rd + RD2JD).year))])));
    });
  };
  return card('modern', '9. Modern echoes',
    el('p', {}, 'In 2013 (AM 5774) the real new moon came in the middle of the afternoon on the first day of Rosh Hashana, and on the second night the moon was only about four and a half hours old. Under the fixed calendar this sort of thing is normal. ', el('a', { href: tm(5774, 0) }, 'See 5774 in the Time Machine'), '.'),
    el('p', {}, 'In some years even the second night of Rosh Hashana is certainly moonless: a fixed-calendar "belly between her teeth".'),
    el('button', { class: 'btn primary', onclick: run }, 'List them'), p.bar, p.status, out);
}

await ready();
main.append(el('p', { class: 'muted' }, 'Hebrew texts are loaded live from Sefaria (public domain editions) with their attribution. The English is our own paraphrase. Talmud passages are linked rather than copied.'),
  case1(), case2(), case3(), case4(), case5(), case6(), case7(), case8(), case9());
void decimalYear; void WEEKDAYS;
