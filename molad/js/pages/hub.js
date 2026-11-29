import { shell, el, $, MODULES, href, IMG } from '../ui/common.js';

shell('hub');
// the hero is part of the static HTML; move it below the navigation that shell() just added
const heroEl = document.querySelector('header.hero');
const nav = document.querySelector('.mnav');
if (heroEl && nav) nav.after(heroEl);

const order = ['time-machine', 'deviation', 'meridian-map', 'cases', 'drift-lab', 'sandbox', 'postponements', 'visibility-map', 'tishrei-geometry', 'announcer', 'methods'];
$('#tiles').replaceChildren(...order.map((id) => {
  const m = MODULES.find((x) => x.id === id);
  return el('a', { class: 'tile', href: href(id) },
    el('img', { src: new URL(`${id}.svg`, IMG).href, alt: '', loading: 'lazy', decoding: 'async' }),
    el('div', { class: 't' }, el('h3', {}, m.title), el('p', {}, m.blurb)));
}));
