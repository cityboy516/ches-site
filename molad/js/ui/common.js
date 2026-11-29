// Shared page furniture: navigation, URL state, settings, CSV, workers.
import { loadConjunctions, tableBuffer, conjunctionMeta } from '../engine/conj.js';
import { PLACES } from '../engine/sky.js';
import { DT_MODELS } from '../engine/deltat.js';
import { YEAR_COUNTS } from '../engine/hebrew.js';

export const ROOT = new URL('../../', import.meta.url); // the /molad/ folder
export const IMG = new URL('assets/img/', ROOT);

export const MODULES = [
  { id: 'hub', path: '', title: 'Molad', nav: 'Home' },
  { id: 'time-machine', path: 'time-machine/', title: 'Time Machine', blurb: 'Any month from AM 1 onwards: the molad, the real new moon, sunsets and the crescent on the horizon.' },
  { id: 'deviation', path: 'deviation/', title: 'Deviation Explorer', blurb: 'How far the molad is from the real new moon, for every month across fourteen thousand years.' },
  { id: 'drift-lab', path: 'drift-lab/', title: 'Drift Lab', blurb: 'Why the molad slowly runs late: the moon moving away and the Earth slowing down.' },
  { id: 'meridian-map', path: 'meridian-map/', title: 'Meridian Map', blurb: 'Whose clock is the molad keeping? The meridian where the molad and the real new moon agree.' },
  { id: 'sandbox', path: 'sandbox/', title: 'Calendar Sandbox', blurb: 'Build your own rule for starting the month and run it over any range of years.' },
  { id: 'cases', path: 'cases/', title: 'Case Files', blurb: 'Mishnah, Gemara and history: test the stories against the sky.' },
  { id: 'visibility-map', path: 'visibility-map/', title: 'Visibility Map', blurb: 'Where on Earth the new crescent could be seen on a given evening.' },
  { id: 'postponements', path: 'postponements/', title: 'Postponement Machine', blurb: 'Step through lo ADU, molad zaken, GaTaRaD and BeTU\'TaKPaT for any year.' },
  { id: 'tishrei-geometry', path: 'tishrei-geometry/', title: 'Why Tishrei Is Different', blurb: 'The angle of the ecliptic at sunset, and why the autumn crescent is so hard to see.' },
  { id: 'announcer', path: 'announcer/', title: 'Molad Announcer', blurb: 'The molad for any month, the way it is announced in shul, with the real new moon alongside.' },
  { id: 'methods', path: 'methods/', title: 'Methods & Sources', blurb: 'Every algorithm, model, assumption and source, with the validation results.' },
];

export const href = (id, params) => {
  const m = MODULES.find((x) => x.id === id);
  const u = new URL(m.path, ROOT);
  if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null) u.searchParams.set(k, v); });
  return u.pathname + u.search;
};

/** Little hyperscript helper. */
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export const $ = (s, r = document) => r.querySelector(s);

const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

function applyTheme(t) {
  if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');
}
(() => { try { applyTheme(localStorage.getItem('molad-theme') || 'dark'); } catch { /* private mode */ } })();

/** Build the top bar, module navigation and footer around <main>. */
export function shell(activeId) {
  const mod = MODULES.find((m) => m.id === activeId);
  const top = el('div', { class: 'mtop' },
    el('div', { class: 'crumbs' }, el('a', { href: '/' }, 'ches.uk'), ' › ',
      el('a', { href: href('hub') }, el('b', {}, 'Molad')), activeId !== 'hub' ? ` › ${mod.title}` : ''),
  );
  const themeBtn = el('button', { class: 'iconbtn', 'aria-label': 'Switch light or dark', title: 'Light / dark' });
  const setIcon = () => { themeBtn.innerHTML = document.documentElement.getAttribute('data-theme') === 'light' ? MOON : SUN; };
  setIcon();
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next); setIcon();
    try { localStorage.setItem('molad-theme', next); } catch { /* ignore */ }
    window.dispatchEvent(new Event('themechange'));
  });
  top.append(themeBtn);
  const nav = el('nav', { class: 'mnav', 'aria-label': 'Molad modules' },
    MODULES.map((m) => el('a', { href: href(m.id), 'aria-current': m.id === activeId ? 'page' : null }, m.nav || m.title)));
  document.body.prepend(top, nav);
  const cur = nav.querySelector('[aria-current]');
  if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  document.body.append(el('footer', { class: 'mfoot' },
    el('p', {}, 'Built on ches.uk. All the maths runs in your browser. New moons from JPL DE441; see ',
      el('a', { href: href('methods') }, 'Methods & Sources'), ' for models, assumptions and limits.'),
    el('p', {}, 'Every chart and map remembers its settings in the address bar, so you can bookmark or share the exact view.')));
}

/** Hero header with one of the generated images. */
export function hero(img, title, text, small = true) {
  return el('header', { class: 'hero' + (small ? ' small' : '') },
    el('img', { src: new URL(img, IMG).href, alt: '', loading: 'eager', decoding: 'async' }),
    el('div', { class: 'inner' }, el('h1', {}, title), text ? el('p', {}, text) : null));
}

// ------------------------------------------------------------------ URL state
export class UrlState {
  constructor(defaults) {
    this.defaults = defaults;
    this.v = { ...defaults };
    const p = new URLSearchParams(location.search);
    for (const k of Object.keys(defaults)) {
      if (!p.has(k)) continue;
      const d = defaults[k], s = p.get(k);
      this.v[k] = typeof d === 'number' ? (Number.isFinite(+s) ? +s : d) : typeof d === 'boolean' ? s === '1' : s;
    }
  }
  get(k) { return this.v[k]; }
  set(obj, push = false) {
    Object.assign(this.v, obj);
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(this.v)) {
      if (val === this.defaults[k]) continue;
      p.set(k, typeof val === 'boolean' ? (val ? '1' : '0') : String(val));
    }
    const url = location.pathname + (p.toString() ? '?' + p : '');
    (push ? history.pushState : history.replaceState).call(history, null, '', url);
  }
}

/** Defaults for the settings most pages share. */
export const COMMON_DEFAULTS = { dt: 'em2006', loc: 'jerusalem', lat: 31.778, lon: 35.2345, cal: 'auto', era: 'bce', yc: 'am', crit: 'yallop', lvl: 'C' };

export function placeOf(state) {
  if (state.get('loc') === 'custom') return { name: `${(+state.get('lat')).toFixed(2)}°, ${(+state.get('lon')).toFixed(2)}°`, lat: +state.get('lat'), lon: +state.get('lon') };
  return PLACES[state.get('loc')] || PLACES.jerusalem;
}
export const dtOf = (state) => ({ model: state.get('dt') });

function selectField(label, key, options, state, onChange) {
  const s = el('select', { 'aria-label': label },
    Object.entries(options).map(([v, t]) => el('option', { value: v, selected: state.get(key) === v ? true : null }, t)));
  s.addEventListener('change', () => { state.set({ [key]: s.value }); onChange(key); });
  return el('label', { class: 'field' }, el('span', {}, label), s);
}

/** Collapsible settings panel. fields: any of dt, loc, cal, era, yc, crit. */
export function settingsPanel(state, fields, onChange, { open = false, extra = [] } = {}) {
  const box = el('div', { class: 'controls' });
  if (fields.includes('dt')) box.append(selectField('Earth rotation (ΔT) model', 'dt', Object.fromEntries(Object.entries(DT_MODELS).map(([k, m]) => [k, m.label])), state, onChange));
  if (fields.includes('loc')) {
    const opts = Object.fromEntries(Object.entries(PLACES).map(([k, p]) => [k, p.name]));
    opts.custom = 'Custom latitude / longitude';
    const latI = el('input', { type: 'number', step: '0.01', min: -66, max: 66, value: state.get('lat'), 'aria-label': 'Latitude' });
    const lonI = el('input', { type: 'number', step: '0.01', min: -180, max: 180, value: state.get('lon'), 'aria-label': 'Longitude (east positive)' });
    const custom = el('div', { class: 'controls', style: { display: state.get('loc') === 'custom' ? '' : 'none' } },
      el('label', { class: 'field' }, el('span', {}, 'Latitude °N'), latI), el('label', { class: 'field' }, el('span', {}, 'Longitude °E'), lonI));
    const upd = () => { state.set({ lat: +latI.value, lon: +lonI.value }); onChange('loc'); };
    latI.addEventListener('change', upd); lonI.addEventListener('change', upd);
    box.append(selectField('Location', 'loc', opts, state, (k) => { custom.style.display = state.get('loc') === 'custom' ? '' : 'none'; onChange(k); }), custom);
  }
  if (fields.includes('crit')) {
    box.append(selectField('Visibility criterion', 'crit', { yallop: 'Yallop (1997)', odeh: 'Odeh (2006)' }, state, onChange));
    box.append(selectField('"Visible" means at least', 'lvl', { A: 'A: easily visible', B: 'B: perfect conditions', C: 'C: may need optical aid to find', D: 'D: optical aid (Yallop only)' }, state, onChange));
  }
  if (fields.includes('cal')) box.append(selectField('Civil calendar', 'cal', { auto: 'Julian before 15 Oct 1582, then Gregorian', julian: 'Julian (proleptic)', gregorian: 'Gregorian (proleptic)' }, state, onChange));
  if (fields.includes('era')) box.append(selectField('Year numbering', 'era', { bce: 'BCE / CE', astro: 'Astronomical (with a year 0)' }, state, onChange));
  if (fields.includes('yc')) box.append(selectField('Hebrew year count', 'yc', Object.fromEntries(Object.entries(YEAR_COUNTS).map(([k, c]) => [k, c.label])), state, onChange));
  extra.forEach((x) => box.append(x));
  const d = el('details', { class: 'settings', open: open ? true : null }, el('summary', {}, 'Settings and assumptions'), box);
  return d;
}

// ------------------------------------------------------------------ CSV
export function downloadCSV(filename, header, rows) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(6)) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = el('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const csvButton = (label, fn) => el('button', { class: 'btn small', onclick: fn, title: 'Download the data behind this view' }, label || 'Download CSV');

// ------------------------------------------------------------------ engine + workers
let readyPromise = null;
/** Load the DE441 table. Pages fall back to Meeus if it cannot be loaded. */
export function ready() {
  if (!readyPromise) {
    readyPromise = loadConjunctions().catch((e) => { console.warn('Using Meeus new moons:', e); return null; });
  }
  return readyPromise;
}

/** A worker client. run(task, params, onProgress) → Promise of the result. */
export function makeWorker() {
  const w = new Worker(new URL('../workers/engine-worker.js', import.meta.url), { type: 'module' });
  let seq = 0;
  const pending = new Map();
  w.onmessage = (e) => {
    const { id, type, data } = e.data;
    const p = pending.get(id);
    if (!p) return;
    if (type === 'progress') p.onProgress && p.onProgress(data);
    else if (type === 'result') { pending.delete(id); p.resolve(data); }
    else if (type === 'error') { pending.delete(id); p.reject(new Error(data)); }
  };
  const buf = tableBuffer();
  if (buf) w.postMessage({ type: 'init', table: buf.slice(0), meta: conjunctionMeta() });
  return {
    run(task, params, onProgress) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject, onProgress });
        w.postMessage({ type: 'run', id, task, params });
      });
    },
    cancelAll() { for (const [, p] of pending) p.reject(new Error('cancelled')); pending.clear(); },
    terminate() { w.terminate(); },
  };
}

/** A progress bar + status line pair. */
export function progressUI() {
  const bar = el('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('div'));
  const status = el('div', { class: 'status', 'aria-live': 'polite' });
  return {
    bar, status,
    set(f, text) { bar.firstChild.style.width = `${Math.round(f * 100)}%`; bar.setAttribute('aria-valuenow', Math.round(f * 100)); if (text !== undefined) status.textContent = text; },
    done(text) { bar.firstChild.style.width = '100%'; status.textContent = text || ''; },
  };
}

/** Read a CSS variable (for canvas drawing). */
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Debounce. */
export function debounce(fn, ms = 120) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

export function segmented(options, value, onChange, label) {
  const g = el('div', { class: 'seg', role: 'group', 'aria-label': label || '' });
  const btns = Object.entries(options).map(([v, t]) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(v === value) }, t);
    b.addEventListener('click', () => { btns.forEach((x) => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); onChange(v); });
    return b;
  });
  g.append(...btns);
  return g;
}
