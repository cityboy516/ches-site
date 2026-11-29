// Small maths helpers shared by the engine.
export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

/** Positive modulo (works for negative a). */
export const mod = (a, n) => ((a % n) + n) % n;
export const norm360 = (x) => mod(x, 360);
export const norm180 = (x) => mod(x + 180, 360) - 180;

export const sind = (x) => Math.sin(x * D2R);
export const cosd = (x) => Math.cos(x * D2R);

/** Binary search: index of the last element <= x in a sorted array (or -1). */
export function bisectRight(arr, x) {
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= x) lo = mid + 1; else hi = mid;
  }
  return lo - 1;
}

/** Find a root of f between a and b (f(a), f(b) of opposite sign) by bisection + secant. */
export function findRoot(f, a, b, fa, fb, tol = 1e-7, maxIter = 60) {
  if (fa === undefined) fa = f(a);
  if (fb === undefined) fb = f(b);
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (fa * fb > 0) return null;
  for (let i = 0; i < maxIter; i++) {
    // false position with bisection safeguard
    let m = b - fb * (b - a) / (fb - fa);
    if (!(m > Math.min(a, b) && m < Math.max(a, b))) m = (a + b) / 2;
    const fm = f(m);
    if (Math.abs(b - a) < tol || fm === 0) return m;
    if (fa * fm < 0) { b = m; fb = fm; } else { a = m; fa = fm; }
    // keep shrinking even when false position stalls
    const mid = (a + b) / 2, fmid = f(mid);
    if (fa * fmid < 0) { b = mid; fb = fmid; } else { a = mid; fa = fmid; }
    if (Math.abs(b - a) < tol) return (a + b) / 2;
  }
  return (a + b) / 2;
}
