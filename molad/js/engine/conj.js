// Conjunction (new moon) access: the DE441 table when loaded, Meeus ch. 49 otherwise.
import { meanNewMoonJDE, newMoonJDE, kNear, utFromTt } from './astro.js';
import { molad, monthsElapsed } from './hebrew.js';

let table = null; // Float32Array of (true - mean) seconds
let meta = null;

/** Base URL of the data folder, relative to this module. */
const DATA_URL = new URL('../../assets/data/', import.meta.url);

export async function loadConjunctions() {
  if (table) return meta;
  const [bin, js] = await Promise.all([
    fetch(new URL('conj-de441.f32', DATA_URL)).then((r) => { if (!r.ok) throw new Error('conjunction data missing'); return r.arrayBuffer(); }),
    fetch(new URL('conj-de441.json', DATA_URL)).then((r) => r.json()),
  ]);
  setConjunctionTable(bin, js);
  return meta;
}

/** For workers that receive the buffer from the page. */
export function setConjunctionTable(buffer, m) {
  table = new Float32Array(buffer);
  meta = m;
}
export const conjunctionMeta = () => meta;
export const hasTable = () => table !== null;
export const tableBuffer = () => (table ? table.buffer : null);

export function conjSource(k) {
  return table && k >= meta.k0 && k <= meta.k1 ? 'DE441' : 'Meeus';
}

/** True geocentric conjunction for lunation k, TT (JDE). */
export function trueConjTT(k) {
  if (table && k >= meta.k0 && k <= meta.k1) return meanNewMoonJDE(k) + table[k - meta.k0] / 86400;
  return newMoonJDE(k);
}
export const meanConjTT = (k, c2) => meanNewMoonJDE(k, c2);

/** Offset between the molad's month count m and the lunation number k (a constant). */
export const K_OFFSET = (() => {
  const m = monthsElapsed(5786);
  return kNear(molad(m).jdUT + 70 / 86400) - m;
})();
export const kForMolad = (m) => m + K_OFFSET;
export const moladForK = (k) => k - K_OFFSET;

/**
 * Molad of month m against the true and mean conjunctions.
 * dt = {model, opts}. h values are hours, positive = molad later than the conjunction.
 */
export function moladVsConj(m, dt = { model: 'em2006' }) {
  const mo = molad(m);
  const k = kForMolad(m);
  const conjTT = trueConjTT(k), meanTT = meanConjTT(k);
  const conjUT = utFromTt(conjTT, dt.model, dt.opts);
  const meanUT = utFromTt(meanTT, dt.model, dt.opts);
  return {
    molad: mo, k, conjTT, meanTT, conjUT, meanUT,
    hTrue: (mo.jdUT - conjUT) * 24,
    hMean: (mo.jdUT - meanUT) * 24,
    source: conjSource(k),
  };
}

export { kNear };
