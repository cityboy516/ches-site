import { shell, hero, el, $, ready, href, makeWorker, progressUI, cssVar } from '../ui/common.js';
import { Chart, yearTick } from '../ui/chart.js';
import { conjunctionMeta, moladVsConj } from '../engine/conj.js';
import * as H from '../engine/hebrew.js';
import { RD2JD, jdFromCalendar, calendarFromJd } from '../engine/dates.js';
import { makeStateProvider, sunsetUT, eveningOfDay, PLACES } from '../engine/sky.js';
import { hLimits, meridianFromH } from '../engine/meridian.js';
import { DT_MODELS, deltaT, deltaTSigma } from '../engine/deltat.js';
import { moonApparent, newMoonJDE } from '../engine/astro.js';

shell('methods');
const main = $('#app');
main.before(hero('methods.svg', 'Methods and Sources', 'How every number on these pages is worked out, what it assumes, how far you can trust it, and where it comes from.'));

const S = (html) => el('section', { class: 'card', html });

main.append(S(`
<h2>The short version</h2>
<p>Everything runs in your browser. The only data downloaded are the new moon table (about 690 KB, worked out once from NASA JPL's DE441 ephemeris), a coastline file for the maps, and the Hebrew texts, which come live from Sefaria. The calendar arithmetic is exact. The new moons are good to a few seconds in uniform time (TT). The biggest uncertainty by far is the Earth's rotation, ΔT, which turns uniform time into clock time. Every page shows which ΔT model it is using and draws its uncertainty.</p>
<p>The validation table further down runs the checks again, live, each time you open this page.</p>`));

main.append(S(`
<h2>1. The fixed Hebrew calendar</h2>
<p>The arithmetic follows Reingold and Dershowitz, <i>Calendrical Calculations</i>. Days are counted as RD numbers (RD 1 is Monday 1 January 1 CE, proleptic Gregorian; the Julian Day at the midnight starting an RD day is RD + 1721424.5). 1 Tishrei AM 1 is RD −1,373,427, a Monday.</p>
<ul>
<li>Months before Tishrei of year <i>y</i>: ⌊(235<i>y</i> − 234) / 19⌋. Leap years are years 3, 6, 8, 11, 14, 17 and 19 of the cycle.</li>
<li>The molad is kept as a whole number of parts (1080 to the hour, 25,920 to the day). Molad BaHaRaD is Monday 5h 204p, counted from 6 pm Sunday, which is Sunday 6 October 3761 BCE at 23:11:20 Jerusalem time (proleptic Julian). Each month adds 765,433 parts (29d 12h 793p). Because everything is whole parts, nothing drifts from rounding, even 14,000 years out.</li>
<li>Rosh Hashana uses the Reingold and Dershowitz "elapsed days" and "new year delay" functions. The Postponement Machine works through molad zaken, GaTaRaD, BeTU'TaKPaT and lo ADU one at a time instead; the tests check the two methods agree for every year from −2000 to AM 12,000.</li>
<li>The molad's clock is Jerusalem local mean time, at longitude <b>35.2345° E</b>, which is UT + 2h 20m 56s. This is a named constant in the code.</li>
<li>Year counts: AM from molad BaHaRaD (no year 0, earlier years are proleptic); counting from molad WeYaD (Friday 14h 0p, the molad of Tishrei AM 2) is AM − 1; the Seleucid era (minyan shetarot) is AM − 3449. "From the destruction" is offered as three variants (AM − 3828, − 3829, − 3830) and labelled as such because sources differ.</li>
<li>Civil dates are Julian before 15 October 1582 and Gregorian after, unless you choose one of them throughout. BCE years have no year 0; the astronomical numbering (with a year 0) is available in the settings. The traditional and conventional chronologies of the Persian period differ by about 165 years. That affects how events are placed in history, not the AM arithmetic.</li>
</ul>`));

const meeusTable = el('div');
main.append(el('section', { class: 'card' }, el('div', { html: `
<h2>2. New moons</h2>
<p>A new moon (conjunction) here means the instant when the moon and the sun have the same <b>apparent geocentric ecliptic longitude</b>, in the ecliptic and equinox of date. Precession does not matter because both bodies are in the same frame.</p>
<p><b>Production data:</b> all 173,160 new moons from 4000 BCE to 10,000 CE were worked out once from JPL DE441 (the files <code>de441_part-1.bsp</code> and <code>de441_part-2.bsp</code>) with the Skyfield library, starting from Meeus's estimate and iterating until each step was under 0.01 seconds. They are stored in TT as float32 seconds relative to the Meeus mean new moon of the same lunation. The script is <code>molad/tools/precompute_conjunctions.py</code>; the ephemeris itself (3.3 GB) is not in the repository.</p>
<p><b>Fallback:</b> Meeus, <i>Astronomical Algorithms</i>, chapter 49 (true phases with periodic and planetary terms), used automatically if the table cannot be loaded or a date falls outside it. The table below compares the two by millennium (Meeus minus DE441). Meeus is excellent near the present and drifts slowly as you go further away, mainly because its long-term terms for the moon's acceleration differ from DE441's.</p>
<p><b>Mean new moon:</b> the Meeus chapter 49 mean lunation, JDE = 2451550.09766 + 29.530588861k + 0.00015437T² − 0.000000150T³ + 0.00000000073T⁴, with T = k / 1236.85 and no periodic terms. The T² term carries the moon's tidal acceleration; the Drift Lab lets you change it.</p>` }), meeusTable));

const dtBox = el('div', { class: 'chartbox short' });
main.append(el('section', { class: 'card' }, el('div', { html: `
<h2>3. The Earth's rotation (ΔT)</h2>
<p>ΔT is TT minus UT: how far the Earth, as a clock, has fallen behind uniform time. Everything that depends on clock time (the molad comparison, sunsets, visibility, meridians) is recomputed whenever you change the model, which is why the new moons are stored in TT.</p>
<ul>
<li><b>Espenak and Meeus (2006):</b> the polynomials from the NASA eclipse site. The default, and the model behind the findings in the original research.</li>
<li><b>Stephenson, Morrison and Hohenkerk (2016), updated 2020:</b> their spline (Table S15) from 720 BCE to 2019, joined with 800-year cubic patches to their long-term parabola −320 + 32.5((year − 1825)/100)² s.</li>
<li><b>Morrison and Stephenson (2004):</b> the parabola −20 + 32u² s (u in centuries from 1820), with the observed values used from 1600 to 2019.</li>
<li><b>Pure tidal model:</b> a constant lengthening of the day, so ΔT is a parabola. 1.75 ms per century gives the same curve as Morrison and Stephenson. Used in the Drift Lab.</li>
</ul>
<p><b>Uncertainty:</b> the 1σ band is σ ≈ 0.8u² seconds, the simple approximation to the Morrison and Stephenson (2004) standard errors (about 4 minutes at 0 CE, 11 minutes at 1000 BCE, 41 minutes at the epoch). For the future the same curve is used, labelled as extrapolation; real future values depend on changes in the Earth's rotation that cannot be predicted. Outside the range covered by eclipse records (before about 720 BCE) and after today, pages say that ΔT is extrapolated. The spread between models is a second, independent warning, which is why the Meridian Map can overlay two models.</p>` }), dtBox, el('div', { class: 'legend', id: 'dtlegend' })));

main.append(S(`
<h2>4. Sun and moon positions, rising and setting</h2>
<ul>
<li><b>Moon:</b> Meeus chapter 47 (the truncated ELP-2000/82: 60 terms each for longitude and distance, 60 for latitude, plus the additive terms). Good to a few arcminutes near the present, which is plenty for the visibility criteria.</li>
<li><b>Sun:</b> Meeus chapter 25 with the low-accuracy nutation of chapter 22 and Laskar's obliquity. Aberration and nutation are applied to both bodies the same way.</li>
<li>These series lose accuracy far from the present. Pages warn outside 2000 BCE to 4000 CE. (The new moon times themselves come from DE441 and do not have this problem.)</li>
<li><b>Topocentric:</b> the moon's parallax (about 1°) is applied with Meeus chapter 40.</li>
<li><b>Rising and setting:</b> standard altitude −0.833° for the sun (refraction plus semi-diameter) and 0.7275π − 0.5667° for the moon, using geocentric altitudes. No elevation correction (Jerusalem is about 750 m up; this is noted rather than modelled).</li>
<li><b>A bug worth knowing about:</b> if "local midnight" is already in UT, you must not subtract the longitude again when finding local noon. The first version of the research code did, and every sunset came out 2h 21m early. A test now checks Jerusalem sunset on 5 September 2013 is about 16:00 UT.</li>
</ul>`));

main.append(S(`
<h2>5. Crescent visibility</h2>
<p><b>Yallop (1997), NAO Technical Note 69.</b> Best time T<sub>b</sub> = sunset + 4/9 × (moonset − sunset) (mirrored for the morning with moonrise and sunrise). If the moon sets before the sun, it cannot be seen. At T<sub>b</sub>: ARCV is the airless geocentric altitude difference between moon and sun, ARCL the elongation, and the topocentric crescent width W′ = SD′(1 − cos ARCL) arcminutes, with SD = 0.27245π and SD′ = SD(1 + sin h sin π). Then</p>
<p class="mono">q = (ARCV − (11.8371 − 6.3226W′ + 0.7319W′² − 0.1018W′³)) / 10</p>
<p>Categories: A (q &gt; +0.216) easily visible; B (&gt; −0.014) visible in perfect conditions; C (&gt; −0.160) may need optical aid to find; D (&gt; −0.232) needs optical aid; E (&gt; −0.293) not visible even with a telescope; F below the Danjon limit.</p>
<p><b>Odeh (2006):</b> V = ARCV − (−0.1018W³ + 0.7319W² − 6.3226W + 7.1651), with topocentric ARCV, zones at 5.65, 2.00 and −0.96.</p>
<p><b>Defaults:</b> "could be seen" means Yallop C or better (the strict version is B). "Certainly not seen", which rules out clouds as an explanation, means q ≤ −0.232 (E or worse). Category colours are the Okabe and Ito colour-blind safe set, and every category is also shown as a letter.</p>`));

main.append(S(`
<h2>6. The meridian</h2>
<p>With h = molad minus new moon in hours (molad on Jerusalem mean time), the meridian whose local mean time reads the molad's clock value at the instant of the new moon is L = 35.2345° + 15h. Using local mean time with the date line on 180°, a match needs −14.35 h ≤ h ≤ +9.65 h. Outside that range the page draws nothing and says so; it never draws a line a day out on the far side of the date line. The alternative setting puts the date line opposite Jerusalem (144.77° W), giving a symmetric ±12 hours.</p>
<p>The month line uses that month's true new moon; the mean line uses the mean new moon. The band is ±15° × σ(ΔT) / 3600, clipped at the edges of the map, and the page reports the share of a Gaussian with that σ that falls off the map.</p>
<p><b>Topocentric mode:</b> for each point of a 2.5° × 2° grid, Newton's method finds when the topocentric apparent longitude of the moon equals the sun's, starting from the geocentric new moon. Then for each latitude the zero crossing of topoConj(UT) + longitude/360 − molad clock is found along the row and joined into a curve. This is a row-by-row version of contouring; because the function is close to monotonic in longitude it gives the same line as marching squares. The sun's parallax (9″) is ignored.</p>`));

main.append(S(`
<h2>7. Rules, chains and the Sandbox</h2>
<ul>
<li>"Evening of day d" means the sunset that ends civil day d, which begins Hebrew day d + 1.</li>
<li>Observation: day 1 follows the first evening after the real new moon on which the crescent is visible under the chosen criterion.</li>
<li>The observation chain starts from a real first sighting and then runs month by month: if the crescent is visible on the night of the 30th, the month had 29 days; if not, it had 30. In our runs this changes the results by less than half a percent.</li>
<li>Postponements apply to Tishrei only. The fixed-calendar style rule with all four postponements and a noon cut-off reproduces the fixed calendar exactly.</li>
<li>Seasons: the equinoxes are found from the sun's apparent longitude (0° and 180°).</li>
</ul>`));

const valBox = el('div');
const p = progressUI();
main.append(el('section', { class: 'card' }, el('h2', {}, '8. Validation'),
  el('p', {}, 'These targets come from the original research, which used Meeus for the new moons, Espenak and Meeus for ΔT and Yallop at Jerusalem (31.778° N, 35.2345° E, sea level). A rebuild on DE441 should match times to within minutes and statistics to within a few percent. The same checks run as automated tests in the repository (molad/tests).'),
  valBox, el('div', { class: 'toolbar' }, el('button', { class: 'btn', id: 'heavy' }, 'Also run the 200-year statistics (a few seconds)')), p.bar, p.status));

main.append(S(`
<h2>9. Where we differ from the original notes</h2>
<ul>
<li><b>Molad Tishrei 5786</b> is Monday 18h 187p, which is 12:10:23 Jerusalem time. The notes said "about 12:14". The arithmetic is exact, so 12:10 is right.</li>
<li><b>The molad at the epoch.</b> Dr Bromberg gives the molad as about 9⅓ hours late on average at AM 1. This engine gives about 7.4 hours against the Meeus mean new moon, or about 6.8 hours if you average the DE441 new moons over the first century, using Espenak and Meeus ΔT. The four ΔT models here only spread that by about half an hour. We have not tracked down the remaining two hours or so; the long-term ΔT and the moon's long-term mean motion used by each source are the obvious places to look, and both are very uncertain 5,800 years ago. Either way the mean line starts far to the east, around 140° to 150° E.</li>
<li><b>ΔT uncertainty at the epoch.</b> The notes say several hours. The published approximation used here gives about 41 minutes (1σ); the models themselves differ by more than that. The band on the Meridian Map shows the published σ; overlay a second model to see the disagreement.</li>
<li><b>"Belly" candidates.</b> Molad ages on the claimed nights are a little larger here (for example 8.0 rather than 7.4 hours for 93 CE) because this engine uses the real sunset each evening, where the research code used a fixed 17:45. The candidate years are the same: 93, 94 and 110 CE inside Rabban Gamliel's probable term, then 130 and 147 CE.</li>
<li><b>Rambam on molad zaken.</b> In Hilchot Kiddush HaChodesh 7:7–8 the Rambam explains the postponements as a way of landing on the day of the true conjunction, because the calculation follows the mean motion. His proof is from the crescent not being seen. The common explanation of molad zaken (the crescent cannot be seen on the evening of a molad after noon) is presented as just that.</li>
</ul>`));

main.append(S(`
<h2>10. Limits</h2>
<ul>
<li>Visibility criteria are statistical summaries of real sightings. They say what is likely in a clear sky, not what any one observer saw.</li>
<li>No weather, no elevation, no local horizon. Jerusalem is high, and the real western horizon matters.</li>
<li>Everything before about 700 BCE and after today depends on an extrapolated ΔT. The future is labelled as such everywhere.</li>
<li>The leap-year pattern used for ancient years is the fixed 19-year cycle. In the 1st century leap years were declared year by year; the Case Files and Sandbox let you test the lunation before and after.</li>
</ul>`));

main.append(S(`
<h2>11. Sources</h2>
<h3>Primary texts</h3>
<ul>
<li>Mishnah Rosh Hashanah 2:8–9; Bavli Rosh Hashanah 24b–25a (Rabbi Chiya's clod; Rabban Gamliel's family tradition)</li>
<li>Berakhot 27b–28a; Yerushalmi Berakhot 4:1; Bekhorot 36a</li>
<li>Rambam, Hilchot Kiddush HaChodesh, chapters 6–8 (molad, postponements) and 11–17 (visibility calculation)</li>
<li>Hebrew texts are loaded from <a href="https://www.sefaria.org/">Sefaria</a> (public domain editions, attribution shown with each). English summaries are our own.</li>
</ul>
<h3>History</h3>
<ul>
<li>Sacha Stern, <i>Calendar and Community</i> (2001), and his work on the Saadia and Ben Meir dispute</li>
<li>Rav Hai Gaon, via Rabbi Avraham bar Chiyya, <i>Sefer HaIbbur</i> (Hillel II, 4119)</li>
<li>The Cairo Geniza calendar letter of 835/6</li>
</ul>
<h3>Astronomy</h3>
<ul>
<li>Jean Meeus, <i>Astronomical Algorithms</i>, 2nd edition, chapters 7, 12, 22, 25, 40, 47 and 49</li>
<li>JPL DE440/DE441: R. S. Park et al. (2021), <i>The Astronomical Journal</i> 161:105</li>
<li><a href="https://rhodesmill.org/skyfield/">Skyfield</a> (Brandon Rhodes), used offline for the DE441 new moons</li>
<li>F. Espenak and J. Meeus (2006), polynomial expressions for ΔT, NASA eclipse web site</li>
<li>L. V. Morrison and F. R. Stephenson (2004), <i>Journal for the History of Astronomy</i> 35</li>
<li>F. R. Stephenson, L. V. Morrison and C. Y. Hohenkerk (2016), <i>Proc. R. Soc. A</i> 472; and the 2020 update of their spline (Morrison et al. 2021)</li>
<li>B. D. Yallop (1997), NAO Technical Note 69</li>
<li>M. Odeh (2006), <i>Experimental Astronomy</i> 18</li>
</ul>
<h3>Calendar</h3>
<ul><li>E. M. Reingold and N. Dershowitz, <i>Calendrical Calculations</i></li></ul>
<h3>Secondary and web</h3>
<ul>
<li>Dr Irv Bromberg, <a href="http://kalendis.free.nf/hebrew/">Kalendis: Hebrew Calendar Studies</a> (originally at individual.utoronto.ca/kalendis/hebrew/). His independent figures corroborate ours; we link to them rather than copy them. Thank you.</li>
<li>Richard Fiedler, "Daf Yomi – Modern Science illuminates some of the Hidden Secrets of the Talmud", Times of Israel blogs, 28 May 2014. A personal theory, tested in the Case Files.</li>
<li>Coastlines: Natural Earth 1:110m land (public domain), via the world-atlas package.</li>
</ul>
<h3>Reproducing the data</h3>
<p>In the repository, <code>molad/tools/</code> has the DE441 script, the coastline script, the artwork generator and the page generator. <code>node --test molad/tests/engine.test.mjs</code> runs the tests.</p>`));

// ------------------------------------------------------------------ dynamic parts
function renderMeeus() {
  const meta = conjunctionMeta();
  if (!meta) { meeusTable.replaceChildren(el('div', { class: 'banner' }, 'The DE441 table did not load, so this session is using the Meeus fallback for new moons.')); return; }
  const fy = (y) => (y <= 0 ? `${1 - y} BCE` : `${y} CE`);
  meeusTable.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', {}, 'Millennium'), el('th', { class: 'num' }, 'Mean difference'), el('th', { class: 'num' }, 'RMS'), el('th', { class: 'num' }, 'Worst'))),
    el('tbody', {}, meta.meeusMinusDe441ByMillennium.map((r) => el('tr', {}, el('td', {}, `${fy(r.from)} to ${fy(r.to)}`), el('td', { class: 'num' }, `${r.meanDiffMin} min`), el('td', { class: 'num' }, `${r.rmsMin} min`), el('td', { class: 'num' }, `${r.maxAbsMin} min`)))))),
  el('p', { class: 'muted' }, `Table: ${meta.count} lunations, k = ${meta.k0} to ${meta.k1}. Source: ${meta.source}. Generated ${meta.generated}.`));
}

function renderDT() {
  const c = new Chart(dtBox, { ariaLabel: 'ΔT models', yLabel: 'ΔT (hours)', xFormat: (v, s) => yearTick('bce')(v, s), yFormat: (v) => `${v}h`, xMin: -4000, xMax: 10000 });
  const xs = []; for (let y = -4000; y <= 10000; y += 10) xs.push(y);
  const cols = [cssVar('--gold'), cssVar('--blue'), cssVar('--teal'), cssVar('--rose')];
  const ser = [{ type: 'band', x: Float64Array.from(xs), lo: Float64Array.from(xs, (y) => (deltaT(y) - deltaTSigma(y)) / 3600), hi: Float64Array.from(xs, (y) => (deltaT(y) + deltaTSigma(y)) / 3600), color: cols[0], alpha: 0.2 }];
  Object.keys(DT_MODELS).forEach((k, i) => ser.push({ type: 'line', x: Float64Array.from(xs), y: Float64Array.from(xs, (y) => deltaT(y, k) / 3600), color: cols[i], width: 1.6 }));
  c.setSeries(ser);
  c.setView({ x0: -4000, x1: 4000 });
  $('#dtlegend').replaceChildren(...Object.values(DT_MODELS).map((m, i) => el('span', {}, el('i', { style: { background: cols[i] } }), m.label)), el('span', {}, 'band: Espenak and Meeus ± 1σ'));
}

function check(name, expected, got, pass) { return { name, expected, got, pass }; }
function quickChecks() {
  const ymd = (rd, greg) => { const c = calendarFromJd(rd + RD2JD, greg); return `${Math.floor(c.day)}/${c.month}/${c.year}`; };
  const clock = (y) => H.moladClock(H.molad(H.monthsElapsed(y))).slice(0, 5);
  const st = makeStateProvider();
  const rdOf = (y, m, d) => Math.floor(jdFromCalendar(y, m, d, true) - RD2JD);
  const out = [];
  out.push(check('Rosh Hashana 5784', '16/9/2023', ymd(H.roshHashanaRd(5784), true), ymd(H.roshHashanaRd(5784), true) === '16/9/2023'));
  out.push(check('Molad Tishrei 5785 and Rosh Hashana', '03:21, 3/10/2024', `${clock(5785)}, ${ymd(H.roshHashanaRd(5785), true)}`, clock(5785) === '03:21' && ymd(H.roshHashanaRd(5785), true) === '3/10/2024'));
  out.push(check('Molad Tishrei 5786 (molad zaken)', '~12:14 (exact 12:10), RH 23/9/2025', `${clock(5786)}, RH ${ymd(H.roshHashanaRd(5786), true)}`, ymd(H.roshHashanaRd(5786), true) === '23/9/2025' && H.postponementSteps(5786).steps[0].applies));
  out.push(check('Rosh Hashana 5787', '12/9/2026', ymd(H.roshHashanaRd(5787), true), ymd(H.roshHashanaRd(5787), true) === '12/9/2026'));
  out.push(check('Molad Tishrei 5774', '10:46, RH 5/9/2013', `${clock(5774)}, RH ${ymd(H.roshHashanaRd(5774), true)}`, clock(5774) === '10:46' && ymd(H.roshHashanaRd(5774), true) === '5/9/2013'));
  const c25 = moladVsConj(H.monthsElapsed(5786)).conjUT, c13 = moladVsConj(H.monthsElapsed(5774)).conjUT;
  const ut = (jd) => { const f = ((jd + 0.5) % 1) * 24; return `${String(Math.floor(f)).padStart(2, '0')}:${String(Math.round((f % 1) * 60)).padStart(2, '0')}`; };
  out.push(check('True new moon, Sept 2025', '21/9/2025 19:54 UT', `${ymd(Math.floor(c25 - RD2JD), true)} ${ut(c25)} UT`, Math.abs(c25 - (jdFromCalendar(2025, 9, 21, true) + 19.9 / 24)) < 2 / 1440));
  out.push(check('True new moon, Sept 2013', '5/9/2013 11:36 UT', `${ut(c13)} UT`, Math.abs(c13 - (jdFromCalendar(2013, 9, 5, true) + 11.6 / 24)) < 2 / 1440));
  out.push(check('Molad Tishrei 4119 (Julian)', 'Sat 19/9/358 17:12, RH Mon 21/9', `${clock(4119)}, RH ${ymd(H.roshHashanaRd(4119), false)}`, clock(4119) === '17:12' && ymd(H.roshHashanaRd(4119), false) === '21/9/358'));
  out.push(check('Molad Tishrei 3881 (Julian)', '15:33, RH Tue 11/9/120', `${clock(3881)}, RH ${ymd(H.roshHashanaRd(3881), false)}`, clock(3881) === '15:33' && ymd(H.roshHashanaRd(3881), false) === '11/9/120'));
  const ss = sunsetUT(st, rdOf(2013, 9, 5), 31.778, 35.2345);
  out.push(check('Jerusalem sunset 5 Sept 2013', 'about 16:00 UT', `${ut(ss)} UT`, Math.abs((ss - jdFromCalendar(2013, 9, 5, true)) * 24 - 16) < 0.12));
  const q22 = eveningOfDay(st, rdOf(2025, 9, 22), PLACES.jerusalem).q, q23 = eveningOfDay(st, rdOf(2025, 9, 23), PLACES.jerusalem).q;
  out.push(check('Yallop q, evenings of 22 and 23 Sept 2025', 'deeply negative, then positive', `${q22.toFixed(2)}, ${q23.toFixed(2)}`, q22 < -0.4 && q23 > 0));
  const [lo, hi] = hLimits('180');
  out.push(check('Meridian validity limits', '−14.35 h to +9.65 h', `${lo.toFixed(2)} h to +${hi.toFixed(2)} h`, Math.abs(lo + 14.35) < 0.01 && Math.abs(hi - 9.65) < 0.01 && !meridianFromH(9.7).valid));
  const m = moonApparent(2448724.5);
  out.push(check('Meeus example 47.a (moon)', 'λ 133.1673°, β −3.2291°', `λ ${m.lambda.toFixed(4)}°, β ${m.beta.toFixed(4)}°`, Math.abs(m.lambda - 133.167265) < 0.0003));
  out.push(check('Meeus example 49.a (new moon 1977)', 'JDE 2443192.65118', newMoonJDE(-283).toFixed(5), Math.abs(newMoonJDE(-283) - 2443192.65118) < 1e-5));
  const h4119 = moladVsConj(H.monthsElapsed(4119)).hMean, hNow = moladVsConj(H.monthsElapsed(5786)).hMean;
  out.push(check('Molad against the mean new moon', '≈ +20 min (4119), ≈ +2 h (today)', `+${Math.round(h4119 * 60)} min, +${hNow.toFixed(2)} h`, Math.abs(h4119 - 0.35) < 0.12 && Math.abs(hNow - 2.05) < 0.12));
  return out;
}

function renderChecks(list) {
  valBox.replaceChildren(el('div', { class: 'tablewrap' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', {}, 'Check'), el('th', {}, 'Expected'), el('th', {}, 'This engine'), el('th', {}, ''))),
    el('tbody', {}, list.map((c) => el('tr', {}, el('td', {}, c.name), el('td', {}, c.expected), el('td', {}, c.got), el('td', {}, el('span', { class: 'pill', style: { borderColor: c.pass ? 'var(--teal)' : 'var(--rose)', color: c.pass ? 'var(--teal)' : 'var(--rose)' } }, c.pass ? 'pass' : 'check'))))))));
}

let checks = [];
$('#heavy')?.addEventListener('click', () => {});
await ready();
renderMeeus();
renderDT();
checks = quickChecks();
renderChecks(checks);
document.getElementById('heavy').addEventListener('click', async (e) => {
  e.target.disabled = true;
  const w = makeWorker();
  p.set(0, 'Running the fixed calendar against the sky, 1900–2100…');
  const ctx = { place: PLACES.jerusalem, criterion: 'yallop', level: 'C' };
  const fixed = { decl: 'moladDay', X: 6, adu: true, zaken: true, zakenParts: 18 * 1080, gatarad: true, betu: true };
  const r = await w.run('rule', { ctx, y0: 5660, y1: 5860, rule: fixed }, (f) => p.set(f * 0.4));
  p.set(0.4, 'Molad ≥ 6 hours rule…');
  const r6 = await w.run('rule', { ctx, y0: 5660, y1: 5860, rule: { ...fixed, decl: 'moladAge', X: 6, adu: false } }, (f) => p.set(0.4 + f * 0.3));
  p.set(0.7, 'Ancient era, old moon on the first morning…');
  const ra = await w.run('rule', { ctx, y0: 3800, y1: 4300, rule: fixed }, (f) => p.set(0.7 + f * 0.3));
  const n2 = r.rows.filter((x) => x.nextCertainlyNot).length;
  const y6 = r6.rows.filter((x) => x.nextCertainlyNot).map((x) => x.y).join(', ');
  checks.push(check('Second night of Rosh Hashana certainly moonless, 1900–2100', '45 of 201', `${n2} of ${r.rows.length}`, Math.abs(n2 - 45) <= 3));
  checks.push(check('Molad ≥ 6 h rule, next night certainly moonless, 1900–2100', 'AM 5676, 5677, 5713, 5774', y6, y6 === '5676, 5677, 5713, 5774'));
  checks.push(check('Fixed Rosh Hashana earlier than observation', 'about 75–80% of years', `${(r.summary.earlier * 100).toFixed(0)}%`, r.summary.earlier > 0.7 && r.summary.earlier < 0.85));
  checks.push(check('Old moon on the first morning of Rosh Hashana', 'never; best q ≈ −0.49', `${(ra.summary.oldMoonVisible * 100).toFixed(0)}% visible; best q ${ra.summary.bestOldMoonQ.toFixed(2)}`, ra.summary.oldMoonVisible === 0));
  checks.push(check('Starts before the real new moon', 'about a third of years', `${(ra.summary.beforeConj * 100).toFixed(0)}% (40 BCE–540 CE), ${(r.summary.beforeConj * 100).toFixed(0)}% (1900–2100)`, ra.summary.beforeConj > 0.2 && ra.summary.beforeConj < 0.4));
  renderChecks(checks);
  p.done('Done.');
  w.terminate();
});
void href;
