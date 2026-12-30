// Most boxes are the same left and right, top and bottom, or both. The parts that should match are averaged, and the drawing comes out exactly symmetric.
// Modes: 'x' = left and right match, 'y' = top and bottom match, 'xy' = both. Paths as in shape.js.
import { MIN, arcOf, flatten, resample, toPath } from './shape.js';

const AXES = { x: [0], y: [1], xy: [0, 1], none: [] };
const flip = (p, k, c) => k ? [p[0], 2 * c - p[1], ...p.slice(2)] : [2 * c - p[0], p[1], ...p.slice(2)];
const box = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
/** Mirror image of a closed path, still walked in the same direction. */
export const mirror = (P, k, c) => P.map((_, j) => { const n = P.length, q = flip(P[n - 1 - j], k, c), b = P[(2 * n - 2 - j) % n][2]; return b ? [q[0], q[1], b] : [q[0], q[1]]; });

/** Middle line of the sheet along axis k, and how much of the outline matches its mirror image. */
function middle(F, S, k, tol) {
  const b = box(F), at = c => S.map(p => toPath(F, flip(p, k, c))), cost = c => at(c).reduce((s, d) => s + Math.min(d, 4), 0); let c = (b[k] + b[k + 2]) / 2;
  for (const step of [1, 0.2, 0.05]) { let best = c, m = Infinity; for (let i = -5; i <= 5; i++) { const v = cost(c + i * step); if (v < m) { m = v; best = c + i * step; } } c = best; }
  const d = at(c); let run = 0, worst = 0; for (let i = 0; i < 2 * d.length; i++) { run = d[i % d.length] > tol ? run + 1 : 0; worst = Math.max(worst, Math.min(run, d.length)); }
  return { c, same: d.filter(v => v <= tol).length / d.length, run: worst / d.length };
}

/** Adds a point wherever the path crosses the middle line. */
function cross(P, k, c) {
  const o = [], n = P.length, Q = P.map(p => Math.abs(p[k] - c) < MIN / 2 ? p.map((v, i) => i === k ? c : v) : p);
  Q.forEach((a, i) => {
    const b = Q[(i + 1) % n], w = a[2] || 0; if (!w) { o.push(a); if ((a[k] - c) * (b[k] - c) < 0) { const t = (c - a[k]) / (b[k] - a[k]), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; q[k] = c; o.push(q); } return; }
    const A = arcOf(a, b, w), h = c - A.c[k], T = []; if (Math.abs(h) < A.r) for (const s of [-1, 1]) {
      const v = s * Math.sqrt(A.r * A.r - h * h), g = k ? Math.atan2(h, v) : Math.atan2(v, h); let u = (A.s > 0 ? g - A.a0 : A.a0 - g) % (2 * Math.PI); if (u < 0) u += 2 * Math.PI; const t = u / Math.abs(A.s); if (t > 1e-4 && t < 1 - 1e-4) { const q = [0, 0]; q[k] = c; q[1 - k] = A.c[1 - k] + v; T.push([t, q]); }
    }
    T.sort((x, y) => x[0] - y[0]); let from = 0, p = a; for (const [t, q] of [...T, [1, null]]) { o.push([p[0], p[1], Math.tan(Math.atan(w) * (t - from))]); from = t; p = q; }
  });
  return o;
}
/** Keeps one side of the path and draws the other as its mirror image. */
function fold(P, k, c, side) {
  const Q = cross(P, k, c), n = Q.length, on = Q.map((q, i) => q[k] === c ? i : -1).filter(i => i >= 0); if (on.length !== 2) return null;
  for (const [i, j] of [on, [on[1], on[0]]]) {
    const run = []; for (let t = i; ; t = (t + 1) % n) { run.push(Q[t]); if (t === j) break; } const inner = run.slice(1, -1); if (!inner.length || !inner.every(p => (p[k] - c) * side > 0)) continue;
    const m = run.length, back = run.slice(1).reverse().map((q, u) => { const f = flip(q, k, c), b = run[m - 2 - u][2]; return b ? [f[0], f[1], b] : [f[0], f[1]]; });
    let R = [...run.slice(0, -1), ...back];
    // The point on the middle line is not a corner when both sides go straight on, or are halves of one arc.
    for (const at of [m - 1, 0]) {
      const a = R[at], e = (at + R.length - 1) % R.length, p = R[e], h = Math.abs(p[k] - c), s = Math.abs(a[1 - k] - p[1 - k]);
      if (!p[2] && !a[2]) { if (s < 2) R.splice(at, 1); }
      else if (p[2] && a[2] && Math.abs(arcOf(p, a, p[2]).c[k] - c) < 1 && h > MIN / 2) { R[e] = [p[0], p[1], Math.sign(p[2]) * s / h]; R.splice(at, 1); }
    }
    return R;
  }
  return null;
}

/**
 * rim: dense boundary (mm); mode: 'auto' | 'xy' | 'x' | 'y' | 'none'; fit: boundary -> path; merge: the first boundary moved to the middle of all.
 * Returns { pts, rms, mode, axes: [cx, cy] }: mode is the symmetry drawn, 'none' when the box does not have it. A mode the user chose is drawn even if the photo disagrees.
 */
export function symmetric(rim, mode, fit, merge) {
  const plain = { ...fit(rim), mode: 'none', axes: null }; if (mode === 'none') return plain;
  const F = flatten(plain.pts), b = box(F), big = Math.max(b[2] - b[0], b[3] - b[1]), S = resample(rim, Math.max(2, big / 150)), M = [0, 1].map(k => middle(F, S, k, 3 + 0.004 * big));
  const ok = M.map(m => m.same > 0.9 && m.run < 0.02), want = mode === 'auto' ? (ok[0] && ok[1] ? 'xy' : ok[0] ? 'x' : ok[1] ? 'y' : 'none') : mode; plain.match = M; if (want === 'none') return plain;
  const K = AXES[want], axes = M.map(m => m.c); let copies = [rim]; for (const k of K) copies = [...copies, ...copies.map(B => mirror(B, k, axes[k]))];
  const mid = fit(merge(copies[0], copies.slice(1))), T = copies.map(B => resample(B, Math.max(2, big / 120))); let best = null, low = Infinity;
  // Every side or quarter can be the pattern for the rest: the one closest to all of them wins, so a torn corner is not copied.
  for (const sx of K.includes(0) ? [-1, 1] : [0]) for (const sy of K.includes(1) ? [-1, 1] : [0]) {
    let P = mid.pts; if (sx) P = fold(P, 0, axes[0], sx); if (sy && P) P = fold(P, 1, axes[1], sy); if (!P || P.length < 3) continue;
    const f = flatten(P); let s = 0; for (const B of T) for (const p of B) s += Math.min(6, toPath(f, p)); s += P.length * 0.02 * T.length * T[0].length / 100; if (s < low) { low = s; best = P; }
  }
  return best ? { ...mid, pts: best, mode: want, axes, match: M, differs: K.some(k => M[k].run > 0.006) } : plain;
}

/** Cutouts, evened out the same way. One that is missing its twins gets them when most were seen, or when the user chose the symmetry. */
export function symmetricHoles(H, mode, axes, forced) {
  const K = AXES[mode]; if (!K.length || !H.length) return H;
  const image = (h, k) => h.c ? { ...h, c: flip(h.c, k, axes[k]) } : { ...h, pts: mirror(h.pts, k, axes[k]) }, mid = h => { if (h.c) return h.c; const b = box(flatten(h.pts)); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }, wide = h => { if (h.c) return [2 * h.r, 2 * h.r]; const b = box(flatten(h.pts)); return [b[2] - b[0], b[3] - b[1]]; };
  const shift = (h, d) => h.c ? { ...h, c: [h.c[0] + d[0], h.c[1] + d[1]] } : { ...h, pts: h.pts.map(p => [p[0] + d[0], p[1] + d[1], ...p.slice(2)]) }, gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), left = [...H], out = [];
  const spin = h => { let o = [h]; for (const k of K) o = [...o, ...o.map(q => image(q, k))]; return o; };
  while (left.length) {
    const h = left.shift(), all = spin(h), seen = [h], spots = []; for (const q of all) if (!spots.some(s => gap(s, mid(q)) < 4)) spots.push(mid(q));
    let sum = [0, 0], n = 0, R = 0; const add = g => { // where g says that h should be
      const near = spin(g).map(mid).filter(m => gap(m, mid(h)) < 8); for (const m of near) { sum[0] += m[0]; sum[1] += m[1]; n++; } R += g.r || 0; };
    add(h); for (const s of spots.slice(1)) { const i = left.findIndex(g => g.type === h.type && gap(mid(g), s) < 8 && wide(g).every((v, j) => Math.abs(v - wide(h)[j]) < 5)); if (i >= 0) { const g = left.splice(i, 1)[0]; seen.push(g); add(g); } }
    if (!forced && seen.length * 2 <= spots.length && spots.length > 1) { out.push(...seen); continue; }
    let q = shift(h, [sum[0] / n - mid(h)[0], sum[1] / n - mid(h)[1]]); if (q.c) q.r = R / seen.length; const put = []; for (const g of spin(q)) if (!put.some(p => gap(mid(p), mid(g)) < 4)) put.push(g); out.push(...put);
  }
  return out;
}
