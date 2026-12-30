// Camera solve: photo pixels -> millimetres on the plane of the sheet.
// Unknowns: homography (8), one radial lens term, the pose of every extra card, and the sheet's angle.
// Constraints: the known card geometry, and that long sheet edges are straight, parallel or square.

export function solveLinear(A, b) {
  const n = b.length; A = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-14) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = A[r][n]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

/** Least-squares homography mapping src[i] -> dst[i], as 9 numbers with h[8] = 1. */
export function homography(src, dst) {
  const norm = P => {
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    return [cx, cy, P.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / P.length || 1];
  };
  const [ax, ay, as] = norm(src), [bx, by, bs] = norm(dst);
  const M = Array.from({ length: 8 }, () => Array(8).fill(0)), v = Array(8).fill(0);
  src.forEach((p, i) => {
    const x = (p[0] - ax) / as, y = (p[1] - ay) / as, X = (dst[i][0] - bx) / bs, Y = (dst[i][1] - by) / bs;
    for (const [r, t] of [[[x, y, 1, 0, 0, 0, -X * x, -X * y], X], [[0, 0, 0, x, y, 1, -Y * x, -Y * y], Y]])
      for (let a = 0; a < 8; a++) { v[a] += r[a] * t; for (let b = 0; b < 8; b++) M[a][b] += r[a] * r[b]; }
  });
  const h = solveLinear(M, v); if (!h) return null;
  const T1 = [1 / as, 0, -ax / as, 0, 1 / as, -ay / as, 0, 0, 1], T2 = [bs, 0, bx, 0, bs, by, 0, 0, 1];
  const H = mul(T2, mul([...h, 1], T1));
  return H.map(q => q / H[8]);
}
export const mul = (A, B) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => A[r * 3] * B[c] + A[r * 3 + 1] * B[c + 3] + A[r * 3 + 2] * B[c + 6]));
export const apply = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
export function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / D);
}

/**
 * A real camera cannot stretch one side of the sheet more than the other: with its focal length known, the photo itself fixes the
 * ratio of width to length, which otherwise hangs on the card's short side alone. h: photo -> mm, f: focal length in half diagonals.
 * Returns how far the two axes of the sheet are from square and from equally long, as seen by that camera; 0, 0 when they fit.
 */
function lens(h, f) {
  const m = invert([...h.slice(0, 8), 1]), a = [m[0] / f, m[3] / f, m[6]], b = [m[1] / f, m[4] / f, m[7]], A = Math.hypot(...a), B = Math.hypot(...b);
  return [(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / A / B, Math.log(A / B)];
}
const LENS = 0.003; // the lens axis is not exactly at the middle of the photo
/** prior: { f35, known, slack }: focal length and whether the photo states it; slack = how far the printed card's proportions may be off. */
const priors = q => ({ f: (q?.f35 || 26) / 43.27 * 2, sf: q?.known ? 0.03 : 0.15, slack: q?.slack ?? 0.004 });

/** Camera model: p = [h0..h7 on normalised image coordinates, k1]. */
export class Camera {
  constructor(W, H, h, k1 = 0) { this.W = W; this.Hh = H; this.R = Math.hypot(W, H) / 2; this.h = h; this.k1 = k1; this.inv = invert([...h, 1]); }
  toMM(x, y) {
    let u = (x - this.W / 2) / this.R, v = (y - this.Hh / 2) / this.R; const k = 1 + this.k1 * (u * u + v * v);
    return apply([...this.h, 1], u * k, v * k);
  }
  toPx(X, Y) {
    const [ud, vd] = apply(this.inv, X, Y); let u = ud, v = vd;
    if (this.k1) for (let i = 0; i < 6; i++) { const k = 1 + this.k1 * (u * u + v * v); u = ud / k; v = vd / k; }
    return [u * this.R + this.W / 2, v * this.R + this.Hh / 2];
  }
  mmPerPx(x, y) { const a = this.toMM(x, y), b = this.toMM(x + 1, y), c = this.toMM(x, y + 1); return Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))); }
}

/**
 * Height of the camera over the plane, mm. f35 = focal length in 35 mm terms. It only feeds the
 * card-thickness correction, where even a 20 % error in the focal length is about 0.1 mm per metre.
 */
export function cameraHeight(cam, f35) {
  const f = f35 / 43.27 * 2, m = cam.inv, c = i => [m[i] / f, m[i + 3] / f, m[i + 6]], [a, b, t] = [c(0), c(1), c(2)], L = (Math.hypot(...a) + Math.hypot(...b)) / 2;
  return Math.abs((a[1] * b[2] - a[2] * b[1]) * t[0] + (a[2] * b[0] - a[0] * b[2]) * t[1] + (a[0] * b[1] - a[1] * b[0]) * t[2]) / L ** 3;
}
/** The point of the sheet straight below the camera, and its height. */
export function foot(cam, f35) { return under(cam.inv, f35 / 43.27 * 2); }
function under(m, f) {
  const c = i => [m[i] / f, m[i + 3] / f, m[i + 6]], [a, b, t] = [c(0), c(1), c(2)], L = (Math.hypot(...a) + Math.hypot(...b)) / 2, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return { x: -dot(a, t) / L ** 2, y: -dot(b, t) / L ** 2, Z: Math.abs((a[1] * b[2] - a[2] * b[1]) * t[0] + (a[2] * b[0] - a[0] * b[2]) * t[1] + (a[0] * b[1] - a[1] * b[0]) * t[2]) / L ** 3 };
}
/** Height of the board over the floor at a point: flat in the middle, rising towards the edges that spring up. h: [left, right, top, bottom] in mm. */
export function rise(h, box, x, y) { const u = Math.max(-1.05, Math.min(1.05, (x - box.cx) / box.hw)), v = Math.max(-1.05, Math.min(1.05, (y - box.cy) / box.hh)); return (u < 0 ? h[0] : h[1]) * u * u + (v < 0 ? h[2] : h[3]) * v * v; }

/** Camera tilt away from straight down, degrees, and where to move the phone: unit vector in the photo (x right, y down). */
export function cameraTilt(cam, f35) {
  const f = f35 / 43.27 * 2, m = cam.inv, a = [m[0] / f, m[3] / f, m[6]], b = [m[1] / f, m[4] / f, m[7]];
  let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const L = Math.hypot(...n) * Math.sign(n[2]); n = n.map(v => v / L);
  const s = Math.hypot(n[0], n[1]) || 1; return { deg: Math.acos(Math.min(1, n[2])) * 180 / Math.PI, move: [-n[0] / s, -n[1] / s] };
}
/** The card's pattern sits `t` mm above the sheet; seen from height Z the sheet is (Z + t) / Z larger than it seems. */
export function lowerPlane(cam, t, f35) {
  const Z = cameraHeight(cam, f35), s = 1 + t / Z;
  return { cam: new Camera(cam.W, cam.Hh, cam.h.map((v, i) => i < 6 ? v * s : v), cam.k1), Z };
}

/**
 * cards: [{ img: [[x,y]..], ref: [[X,Y]..], free }]; the first one fixes the origin.
 * free: the outer frame size was measured, so the inner corners (ref[4..7]) take an unknown size of their own.
 * edges: [{ pts: [[x,y]..], axis: 0|1 }] edges parallel to the sheet's x (0) or y (1) axis; theta is the sheet's angle.
 */
export function solveCamera(W, H, cards, edges = [], prev = null, theta = 0, prior = null) {
  const Q0 = priors(prior);
  const R = Math.hypot(W, H) / 2, n = p => [(p[0] - W / 2) / R, (p[1] - H / 2) / R];
  const cs = cards.map(c => ({ img: c.img.map(n), ref: c.ref, free: c.free })), es = edges.map(e => ({ ...e, p: e.pts.map(n) }));
  let cam = prev || new Camera(W, H, homography(cs[0].img, cs[0].ref).slice(0, 8));
  const p = [...cam.h, cam.k1, theta];
  for (const c of cs.slice(1)) {
    const Q = c.img.map(([x, y]) => apply([...cam.h, 1], x, y)), a = Q[0], b = Q[1], r = c.ref;
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]);
    const mean = P => P.reduce((s, v) => [s[0] + v[0] / P.length, s[1] + v[1] / P.length], [0, 0]), mq = mean(Q), mr = mean(r);
    p.push(t, mq[0] - (Math.cos(t) * mr[0] - Math.sin(t) * mr[1]), mq[1] - (Math.sin(t) * mr[0] + Math.cos(t) * mr[1]));
  }
  // Printers spread or shrink the ink, so a measured outer frame says nothing exact about the inner one.
  const F = p.length, fc = cs.find(c => c.free);
  if (fc) p.push((fc.ref[5][0] - fc.ref[4][0]) / 2, (fc.ref[7][1] - fc.ref[4][1]) / 2);
  const Z = p.length; p.push(0, 0); // focal length (log of the ratio to the stated one) and stretch of the card
  const refAt = (p, c, j) => {
    let q = c.ref[j]; if (c.free && j > 3) { const [a, , b] = c.ref; q = [(a[0] + b[0]) / 2 + (j === 5 || j === 6 ? 1 : -1) * p[F], (a[1] + b[1]) / 2 + (j > 5 ? 1 : -1) * p[F + 1]]; }
    return [q[0] * (1 + p[Z + 1] / 2), q[1] * (1 - p[Z + 1] / 2)];
  };
  const mm = cam.mmPerPx(...cards[0].img[0]), sc = 0.12 * mm, w = es.map(e => e.p.map(() => 1));
  const map = (p, [u, v]) => { const k = 1 + p[8] * (u * u + v * v), x = u * k, y = v * k, d = p[6] * x + p[7] * y + 1; return [(p[0] * x + p[1] * y + p[2]) / d, (p[3] * x + p[4] * y + p[5]) / d]; };
  const edgeRes = (p, e, i) => {
    const a = p[9] + (e.axis ? 0 : Math.PI / 2), nx = Math.cos(a), ny = Math.sin(a);
    const d = e.p.map(q => { const m = map(p, q); return m[0] * nx + m[1] * ny; });
    let s = 0, t = 0; d.forEach((v, j) => { s += v * w[i][j]; t += w[i][j]; });
    return d.map(v => v - s / (t || 1));
  };
  // Cardboard edges are wavy, so neighbouring samples are not independent: cap each edge's weight.
  const se = es.map(e => 0.8 * mm * Math.sqrt(Math.max(1, e.p.length / 8)));
  const residuals = p => {
    const r = [];
    cs.forEach((c, i) => c.img.forEach((q, j) => {
      const m = map(p, q); let [X, Y] = refAt(p, c, j);
      if (i) { const o = 10 + (i - 1) * 3, C = Math.cos(p[o]), S = Math.sin(p[o]); [X, Y] = [C * X - S * Y + p[o + 1], S * X + C * Y + p[o + 2]]; }
      r.push((m[0] - X) / sc, (m[1] - Y) / sc);
    }));
    es.forEach((e, i) => edgeRes(p, e, i).forEach((d, j) => r.push(d * Math.sqrt(w[i][j]) / se[i])));
    r.push(p[8] / 0.01, es.length ? 0 : p[9] - theta, ...lens(p, Q0.f * Math.exp(p[Z])).map(v => v / LENS), p[Z] / Q0.sf, p[Z + 1] / Q0.slack);
    return r;
  };
  const step = p.map((v, i) => i === 6 || i === 7 ? 1e-6 : i === 8 ? 1e-6 : i === 9 || (i > 9 && i < F && (i - 10) % 3 === 0) || i >= Z ? 1e-6 : 1e-4);
  const normal = (p, r) => {
    const J = p.map((v, i) => { const q = [...p]; q[i] += step[i]; const s = residuals(q); return s.map((x, k) => (x - r[k]) / step[i]); });
    return [J.map(a => J.map(b => { let s = 0; for (let k = 0; k < r.length; k++) s += a[k] * b[k]; return s; })), J.map(a => { let s = 0; for (let k = 0; k < r.length; k++) s += a[k] * r[k]; return s; })];
  };
  let r = residuals(p), cost = r.reduce((s, v) => s + v * v, 0), lam = 1e-3;
  for (let it = 0; it < 40; it++) {
    const [N, g] = normal(p, r); let ok = false, gain = 0;
    for (let t = 0; t < 8 && !ok; t++) {
      // Scale to unit diagonal: the unknowns differ by many orders of magnitude.
      const d = N.map((x, i) => Math.sqrt(x[i]) || 1);
      const y = solveLinear(N.map((x, i) => x.map((v, j) => v / d[i] / d[j] + (i === j ? lam : 0))), g.map((v, i) => -v / d[i]));
      const q = y && p.map((v, i) => v + y[i] / d[i]), s = q && residuals(q), c = s ? s.reduce((a, v) => a + v * v, 0) : Infinity;
      if (c < cost) { gain = (cost - c) / cost; p.splice(0, p.length, ...q); r = s; cost = c; lam = Math.max(lam / 8, 1e-12); ok = true; } else lam = Math.max(lam, 1e-9) * 6;
    }
    if (!ok || gain < 1e-7) { if (it > 4) break; }
    es.forEach((e, i) => { const d = edgeRes(p, e, i); w[i] = d.map(v => 1 / (1 + (v / (2.5 * mm)) ** 2)); });
    r = residuals(p); cost = r.reduce((s, v) => s + v * v, 0);
  }
  const [N] = normal(p, r), d = N.map((x, i) => Math.sqrt(x[i]) || 1), C = N.map((x, i) => x.map((v, j) => v / d[i] / d[j] + (i === j ? 1e-12 : 0)));
  const s2 = Math.max(1, cost / Math.max(1, r.length - p.length));
  const out = new Camera(W, H, p.slice(0, 8), p[8]);
  const nc = cs.reduce((s, c) => s + c.img.length * 2, 0);
  return {
    cam: out, theta: p[9], focal: Math.exp(p[Z]), stretch: p[Z + 1], cardRms: Math.sqrt(r.slice(0, nc).reduce((s, v) => s + (v * sc) ** 2, 0) / (nc / 2)),
    /** 1-sigma of the distance between two photo points, from the solve alone. */
    sigma(a, b) {
      const f = q => { const A = map(q, n(a)), B = map(q, n(b)); return Math.hypot(A[0] - B[0], A[1] - B[1]); }, f0 = f(p);
      const g = p.map((v, i) => { const q = [...p]; q[i] += step[i]; return (f(q) - f0) / step[i] / d[i]; }), x = solveLinear(C, g);
      return x ? Math.sqrt(Math.max(0, s2 * g.reduce((s, v, i) => s + v * x[i], 0))) : Infinity;
    },
  };
}

/**
 * Several photos of the same sheet, solved at once. Every photo keeps its own camera and card, but they all see the same straight edges:
 * the position of each edge is one shared unknown, so what one photo measures well corrects the others.
 * Flaps that spring up look larger than they are, by an amount that depends on where the camera stood: photos from different places tell how high they are.
 * box: middle and half size of the sheet { cx, cy, hw, hh }.
 * views: [{ W, H, cards, cam, theta, shift: [x, y], edges: [{ pts, axis, g }] }]; g = index of the shared edge. The first view's shift is fixed.
 */
export function solveTogether(views, count, loose = 1, box = null) { // loose: how far the same edge may really differ between photos, mm (board that is not quite flat)
  const V = views.map((v, vi) => {
    const R = Math.hypot(v.W, v.H) / 2, n = p => [(p[0] - v.W / 2) / R, (p[1] - v.H / 2) / R], cs = v.cards.map(c => ({ img: c.img.map(n), ref: c.ref, free: c.free })), p = [...v.cam.h, v.cam.k1, v.theta, ...v.shift];
    for (const c of cs.slice(1)) { const Q = c.img.map(q => { const k = 1 + v.cam.k1 * (q[0] ** 2 + q[1] ** 2); return apply([...v.cam.h, 1], q[0] * k, q[1] * k); }), r = c.ref, t = Math.atan2(Q[1][1] - Q[0][1], Q[1][0] - Q[0][0]) - Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0]), m = P => P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]), a = m(Q), b = m(r); p.push(t, a[0] - Math.cos(t) * b[0] + Math.sin(t) * b[1], a[1] - Math.sin(t) * b[0] - Math.cos(t) * b[1]); }
    const F = p.length, fc = cs.find(c => c.free); if (fc) p.push((fc.ref[5][0] - fc.ref[4][0]) / 2, (fc.ref[7][1] - fc.ref[4][1]) / 2);
    const Z = p.length, Q0 = priors(v.prior); p.push(0, 0);
    const mm = v.cam.mmPerPx(...v.cards[0].img[0]), sc = 0.12 * mm;
    // Neighbouring samples of an edge say the same thing: eight groups are enough.
    const es = v.edges.map(e => { const G = Math.min(8, e.pts.length), o = Array.from({ length: G }, () => [0, 0, 0]); e.pts.forEach((q, i) => { const g = o[Math.floor(i * G / e.pts.length)]; g[0] += q[0]; g[1] += q[1]; g[2]++; }); return { g: e.g, axis: e.axis, p: o.map(a => n([a[0] / a[2], a[1] / a[2]])), w: o.map(() => 1), se: 0.8 * mm * Math.sqrt(Math.max(1, G / 8)) + 0.25 }; });
    const map = (p, [u, w]) => { const k = 1 + p[8] * (u * u + w * w), x = u * k, y = w * k, d = p[6] * x + p[7] * y + 1; return [(p[0] * x + p[1] * y + p[2]) / d, (p[3] * x + p[4] * y + p[5]) / d]; };
    const res = (p, z) => {
      const h = z.slice(count), up = h.some(Boolean) ? under(invert([...p.slice(0, 8), 1]), Q0.f * Math.exp(p[Z])) : null, r = []; cs.forEach((c, i) => c.img.forEach((q, j) => {
        const m = map(p, q); let [X, Y] = c.ref[j]; if (c.free && j > 3) { const [a, , b] = c.ref; X = (a[0] + b[0]) / 2 + (j === 5 || j === 6 ? 1 : -1) * p[F]; Y = (a[1] + b[1]) / 2 + (j > 5 ? 1 : -1) * p[F + 1]; }
        X *= 1 + p[Z + 1] / 2; Y *= 1 - p[Z + 1] / 2; if (i) { const o = 12 + (i - 1) * 3, C = Math.cos(p[o]), S = Math.sin(p[o]); [X, Y] = [C * X - S * Y + p[o + 1], S * X + C * Y + p[o + 2]]; } r.push((m[0] - X) / sc, (m[1] - Y) / sc);
      }));
      const C = Math.cos(p[9]), S = Math.sin(p[9]), at = (x, y) => [C * x + S * y + p[10], -S * x + C * y + p[11]], F0 = up && at(up.x, up.y); for (const e of es) {
        const d = e.p.map(q => { const m = at(...map(p, q)), k = e.axis ? 0 : 1; return up ? m[k] - (m[k] - F0[k]) * rise(h, box, ...m) / up.Z : m[k]; }), W = e.w.reduce((a, b) => a + b, 0), a = d.reduce((t, v, j) => t + v * e.w[j], 0) / W;
        d.forEach((v, j) => r.push((v - a) * Math.sqrt(e.w[j]) / e.se)); r.push((a - z[e.g]) / Math.hypot(loose, e.se / Math.sqrt(W))); // straight within the photo; its place is shared
      }
      r.push(p[8] / 0.01, ...lens(p, Q0.f * Math.exp(p[Z])).map(v => v / LENS), p[Z] / Q0.sf, p[Z + 1] / Q0.slack); return r;
    };
    const nc = cs.reduce((s, c) => s + c.img.length * 2, 0); return { p, es, res, map, n, nc, fixed: vi === 0, step: p.map((_, i) => (i > 5 && i < 10) || (i > 11 && i < F && (i - 12) % 3 === 0) || i >= Z ? 1e-6 : 1e-4) };
  });
  const at = []; let N0 = 0; for (const v of V) { at.push(N0); N0 += v.p.length; } const U = box ? 4 : 0, T = N0 + count + U, z = Array(count + U).fill(0), HIGH = 8, sh = h => h < 0 ? 1.5 : HIGH; // flaps rise by millimetres, and never sink into the floor
  { const s = z.map(() => [0, 0]); for (const v of V) { const r = v.res(v.p, z); let i = v.nc; for (const e of v.es) { i += e.p.length; s[e.g][0] += r[i++] * Math.hypot(loose, e.se / Math.sqrt(e.p.length)); s[e.g][1]++; } } s.forEach((a, i) => { z[i] = a[1] ? a[0] / a[1] : 0; }); }
  const flat = z => z.slice(count).reduce((s, h) => s + (h / sh(h)) ** 2, 0);
  const cost = (P, z) => V.reduce((s, v, i) => s + v.res(P[i], z).reduce((a, x) => a + x * x, 0), 0) + flat(z);
  const normal = () => {
    const N = Array.from({ length: T }, () => new Float64Array(T)), g = new Float64Array(T);
    V.forEach((v, vi) => {
      const r = v.res(v.p, z), J = v.p.map((x, i) => { const q = [...v.p]; q[i] += v.step[i]; const s = v.res(q, z); return s.map((y, k) => (y - r[k]) / v.step[i]); }), m = v.p.length + U, G = i => i < v.p.length ? at[vi] + i : N0 + count + i - v.p.length;
      for (let u = 0; u < U; u++) { const q = [...z]; q[count + u] += 0.01; J.push(v.res(v.p, q).map((y, k) => (y - r[k]) / 0.01)); }
      for (let a = 0; a < m; a++) { for (let b = a; b < m; b++) { let s = 0; for (let k = 0; k < r.length; k++) s += J[a][k] * J[b][k]; N[G(a)][G(b)] += s; if (a !== b) N[G(b)][G(a)] += s; } let s = 0; for (let k = 0; k < r.length; k++) s += J[a][k] * r[k]; g[G(a)] += s; }
      let i = v.nc; for (const e of v.es) { i += e.p.length; const d = -1 / Math.hypot(loose, e.se / Math.sqrt(e.w.reduce((a, b) => a + b, 0))), t = N0 + e.g; N[t][t] += d * d; g[t] += d * r[i]; for (let a = 0; a < m; a++) { const c = d * J[a][i]; N[t][G(a)] += c; N[G(a)][t] += c; } i++; }
      if (v.fixed) for (const a of [10, 11]) { for (let b = 0; b < T; b++) N[G(a)][b] = N[b][G(a)] = 0; N[G(a)][G(a)] = 1; g[G(a)] = 0; }
    });
    for (let u = 0; u < U; u++) { const i = N0 + count + u, h = z[count + u], w = 1 / sh(h) ** 2; N[i][i] += w; g[i] += h * w; }
    for (let i = 0; i < T; i++) if (!N[i][i]) N[i][i] = 1; return [N.map(r => [...r]), [...g]];
  };
  let c = cost(V.map(v => v.p), z), lam = 1e-3;
  for (let it = 0; it < 30; it++) {
    const [N, g] = normal(), d = N.map((x, i) => Math.sqrt(x[i])); let ok = false, gain = 0;
    for (let t = 0; t < 7 && !ok; t++) {
      const y = solveLinear(N.map((x, i) => x.map((v, j) => v / d[i] / d[j] + (i === j ? lam : 0))), g.map((v, i) => -v / d[i])); if (!y) { lam = Math.max(lam, 1e-9) * 6; continue; }
      const P = V.map((v, i) => v.p.map((x, j) => x + y[at[i] + j] / d[at[i] + j])), Z = z.map((x, i) => x + y[N0 + i] / d[N0 + i]), q = cost(P, Z);
      if (q < c) { gain = (c - q) / c; V.forEach((v, i) => { v.p = P[i]; }); Z.forEach((x, i) => { z[i] = x; }); c = q; lam = Math.max(lam / 8, 1e-12); ok = true; } else lam = Math.max(lam, 1e-9) * 6;
    }
    if ((!ok || gain < 1e-6) && it > 3) break;
    for (const v of V) { const r = v.res(v.p, z); let i = v.nc; for (const e of v.es) { for (let j = 0; j < e.p.length; j++) { const x = r[i++] / Math.sqrt(e.w[j]); e.w[j] = 1 / (1 + (x / 2.5) ** 2); } i++; } } c = cost(V.map(v => v.p), z);
  }
  const [N] = normal(), d = N.map((x, i) => Math.sqrt(x[i])), K = N.map((x, i) => x.map((v, j) => v / d[i] / d[j] + (i === j ? 1e-12 : 0))), used = V.reduce((s, v) => s + v.nc + v.es.reduce((a, e) => a + e.p.length + 1, 0), 0), s2 = Math.max(1, c / Math.max(1, used - T));
  return V.map((v, vi) => ({
    cam: new Camera(views[vi].W, views[vi].H, v.p.slice(0, 8), v.p[8]), theta: v.p[9], shift: [v.p[10], v.p[11]], lift: z.slice(count),
    sigma(a, b) {
      const f = q => { const A = v.map(q, v.n(a)), B = v.map(q, v.n(b)); return Math.hypot(A[0] - B[0], A[1] - B[1]); }, f0 = f(v.p), g = Array(T).fill(0); v.p.forEach((x, i) => { const q = [...v.p]; q[i] += v.step[i]; g[at[vi] + i] = (f(q) - f0) / v.step[i] / d[at[vi] + i]; });
      const x = solveLinear(K, g); return x ? Math.sqrt(Math.max(0, s2 * g.reduce((s, w, i) => s + w * x[i], 0))) : Infinity;
    },
  }));
}
