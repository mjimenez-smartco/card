// Which known structure is this outline? By shape, not size: both outlines are stretched to the same box first.
import { flatten } from './shape.js';
import { STRUCTURES } from './structures.js';

const N = 160; // rows and columns of the comparison
export const LIMITS = { iou: 0.952, edge: 0.0105, aspect: 1.25 };
const box = P => { const X = P.map(p => p[0]), Y = P.map(p => p[1]), x = Math.min(...X), y = Math.min(...Y); return { x, y, w: Math.max(...X) - x, h: Math.max(...Y) - y }; };
const unit = P => { const b = box(P); return P.map(p => [(p[0] - b.x) / b.w, (p[1] - b.y) / b.h]); };
/** Filled cells of an outline drawn in the unit square. */
function fill(P) {
  const g = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) {
    const y = (r + 0.5) / N, xs = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil(xs[k] * N - 0.5)); c < N && (c + 0.5) / N < xs[k + 1]; c++) g[r * N + c] = 1;
  }
  return g;
}
/** Points every 1/N along the outline. */
const along = P => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * N)); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
function gap(A, B) { let s = 0; for (const p of A) { let m = 9; for (const q of B) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < m) m = d; } s += Math.sqrt(m); } return s / A.length; }
const TURNS = [p => p, ([x, y]) => [1 - x, y], ([x, y]) => [x, 1 - y], ([x, y]) => [1 - x, 1 - y], ([x, y]) => [y, x], ([x, y]) => [1 - y, x], ([x, y]) => [y, 1 - x], ([x, y]) => [1 - y, 1 - x]];

/** How alike an outline and a structure are, in the best of its cuts and of the 8 turns and mirror images. */
export function compare(poly, s) {
  const P = flatten(poly), b = box(P), U = unit(P), G = fill(U); let best = { iou: -1 };
  for (const outline of s.outlines) { const T = unit(outline); TURNS.forEach((f, turn) => { const Q = T.map(f), H = fill(Q); let a = 0, o = 0; for (let i = 0; i < G.length; i++) { a += G[i] & H[i]; o += G[i] | H[i]; } if (a / o > best.iou) best = { iou: a / o, turn, Q, t: box(outline) }; }); }
  const A = along(U), B = along(best.Q), ratio = (best.turn > 3 ? b.h / b.w : b.w / b.h) / (best.t.w / best.t.h);
  return { iou: best.iou, edge: (gap(A, B) + gap(B, A)) / 2, aspect: Math.max(ratio, 1 / ratio) };
}
/** The structure that matches, or null. */
export function match(poly, list = STRUCTURES) {
  const all = list.map(s => ({ structure: s, ...compare(poly, s) })).sort((a, b) => b.iou - a.iou), m = all[0];
  return m && m.iou >= LIMITS.iou && m.edge <= LIMITS.edge && m.aspect <= LIMITS.aspect ? m : null;
}
