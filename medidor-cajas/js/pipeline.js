// Photo -> outline in millimetres.
import { CARD, FRAME } from './card.js';
import { solveCamera, solveTogether, solveLinear, lowerPlane, cameraTilt, foot, rise } from './solve.js';
import { fitPath, fitHole, flatten, resample, smooth } from './shape.js';
import { symmetric, symmetricHoles } from './symmetry.js';
import { toGray, detectCards, segment, blurAt, edgeAt } from './vision.js';

export function simplify(P, eps) {
  if (P.length < 4) return P.map((_, i) => i);
  const far = i => { let b = 0, m = -1; P.forEach((p, j) => { const d = Math.hypot(p[0] - P[i][0], p[1] - P[i][1]); if (d > m) { m = d; b = j; } }); return b; };
  const a = far(0), b = far(a), n = P.length, keep = new Set([a, b]), st = [[a, b < a ? b + n : b], [b, a < b ? a + n : a]];
  while (st.length) {
    const [i, j] = st.pop(), p = P[i % n], q = P[j % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; let m = eps, k = -1;
    for (let t = i + 1; t < j; t++) { const r = P[t % n], d = Math.abs((r[0] - p[0]) * dy - (r[1] - p[1]) * dx) / L; if (d > m) { m = d; k = t; } }
    if (k > 0) { keep.add(k % n); st.push([i, k], [k, j]); }
  }
  return [...keep].sort((x, y) => x - y);
}

const wrap90 = a => { a %= Math.PI / 2; return a > Math.PI / 4 ? a - Math.PI / 2 : a < -Math.PI / 4 ? a + Math.PI / 2 : a; };
const deg = Math.PI / 180;
export const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);

/** Sub-pixel edge samples (photo px) along the segment a-b (mm), whose outside is on its left. */
function sampleEdge(img, cam, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [d[1], -d[0]];
  const px = cam.mmPerPx(...cam.toPx(a[0], a[1])), count = Math.min(80, Math.floor(L / Math.max(1.5 * px, 1))), trim = Math.min(5, L * 0.18);
  if (count < 6 || L < 14 * px) return [];
  const { data: D, width: w, height: h } = img;
  const rgb = (x, y) => {
    x = Math.min(w - 1.001, Math.max(0, x - 0.5)); y = Math.min(h - 1.001, Math.max(0, y - 0.5));
    const u = x | 0, v = y | 0, s = x - u, t = y - v, i = (v * w + u) * 4, j = i + w * 4;
    return [0, 1, 2].map(c => (D[i + c] * (1 - s) + D[i + 4 + c] * s) * (1 - t) + (D[j + c] * (1 - s) + D[j + 4 + c] * s) * t);
  };
  const at = (t, o) => cam.toPx(a[0] + d[0] * t + n[0] * o, a[1] + d[1] * t + n[1] * o), soft = img.blur || 1, reach = Math.max(2.5, 4 * px, Math.min(3.5, 2.5 * soft * px));
  const T = Array.from({ length: count }, (_, i) => trim + (L - 2 * trim) * i / (count - 1));
  const med = o => { const S = T.map(t => rgb(...at(t, o))); return [0, 1, 2].map(c => S.map(s => s[c]).sort((p, q) => p - q)[S.length >> 1]); };
  const I = med(-reach), O = med(reach), v = O.map((c, i) => c - I[i]), m = Math.hypot(...v);
  if (m < 12) return [];
  const val = (x, y) => { const c = rgb(x, y); return (c[0] * v[0] + c[1] * v[1] + c[2] * v[2]) / m; }, out = [];
  for (const t of T) {
    const p = at(t, 0), q = at(t, 1), s = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / s, (q[1] - p[1]) / s];
    const o = edgeAt(val, p[0], p[1], u[0], u[1], reach * s, m * Math.min(0.35, 0.4 / soft), 1);
    if (o !== null) out.push([p[0] + u[0] * o, p[1] + u[1] * o]);
  }
  return out.length >= count * 0.5 ? out : [];
}

function outline(img, cam, contour) {
  const P = contour.map(p => cam.toMM(...p)), px = cam.mmPerPx(img.width / 2, img.height / 2) * Math.max(1, Math.max(img.width, img.height) / 1600);
  return edges(simplify(P, Math.max(1.3, 1.5 * px)).map(i => P[i]));
}
function edges(V) {
  return V.map((a, i) => { const b = V[(i + 1) % V.length]; return { a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), pts: [] }; });
}
const mainAngle = E => { let s = 0, c = 0; for (const e of E) { s += e.L * Math.sin(4 * e.ang); c += e.L * Math.cos(4 * e.ang); } return Math.atan2(s, c) / 4; };

/** Sub-pixel boundary along a pixel contour: { p: photo px, ok }. The sheet lies to the right of the walk, whether the contour is its outline or a cutout. */
function trueEdge(img, contour, k) {
  const { data: D, width: w, height: h } = img, P = resample(smooth(contour, 3), 1.5 * k), n = P.length, reach = Math.max(2.5, 2.6 * k, 2 * (img.blur || 1)), soft = img.blur || 1;
  const rgb = (x, y) => { x = Math.min(w - 1.001, Math.max(0, x - 0.5)); y = Math.min(h - 1.001, Math.max(0, y - 0.5)); const u = x | 0, v = y | 0, s = x - u, t = y - v, i = (v * w + u) * 4, j = i + w * 4; return [0, 1, 2].map(c => (D[i + c] * (1 - s) + D[i + 4 + c] * s) * (1 - t) + (D[j + c] * (1 - s) + D[j + 4 + c] * s) * t); };
  const nrm = P.map((_, i) => { const a = P[(i + n - 2) % n], b = P[(i + 2) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; }); // away from the sheet
  const side = s => P.map((p, i) => rgb(p[0] + nrm[i][0] * reach * s, p[1] + nrm[i][1] * reach * s)), I = side(-1), O = side(1), med = (A, i) => [0, 1, 2].map(c => { const v = []; for (let k = -4; k <= 4; k++) v.push(A[(i + k + n) % n][c]); return v.sort((a, b) => a - b)[4]; });
  const off = P.map((p, i) => { const a = med(I, i), v = med(O, i).map((c, q) => c - a[q]), m = Math.hypot(...v); if (m < 12) return null; return edgeAt((x, y) => { const c = rgb(x, y); return (c[0] * v[0] + c[1] * v[1] + c[2] * v[2]) / m; }, p[0], p[1], nrm[i][0], nrm[i][1], reach, m * Math.min(0.35, 0.4 / soft), 1); });
  return P.map((p, i) => { const v = []; for (let k = -2; k <= 2; k++) { const o = off[(i + k + n) % n]; if (o !== null) v.push(o); } const m = v.length ? v.sort((a, b) => a - b)[v.length >> 1] : 0, o = off[i] !== null && Math.abs(off[i] - m) < 0.8 * k ? off[i] : m; return { p: [p[0] + nrm[i][0] * o, p[1] + nrm[i][1] * o], ok: v.length > 0 }; });
}

/** One photo: finds the card and the sheet and solves the camera. */
function look(img, opts, picks, progress) {
  const G = toGray(img), found = opts.cards || detectCards(img, G);
  if (!found.length) return { error: 'nocard' };
  img.blur = Math.max(...found.map(c => blurAt(G, c.H))); // soft edges need a gentler threshold
  const cards = found.map(c => {
    const size = opts.frame; if (!size) return { img: c.img, ref: c.ref };
    const x = CARD.w / 2, y = CARD.h / 2, [w, h] = size;
    return { img: c.img, free: true, ref: c.ref.map((p, i) => i < 4 ? [x + Math.sign(p[0] - x) * w / 2, y + Math.sign(p[1] - y) * h / 2] : p) };
  });
  const F = opts.exif, r = Math.max(img.width, img.height) / Math.min(img.width, img.height), whole = [4 / 3, 3 / 2, 16 / 9].some(v => Math.abs(r / v - 1) < 0.01); // a cropped photo no longer tells where the lens pointed
  const prior = { f35: F, known: F && whole, slack: opts.frame && opts.measured !== false ? 0.002 : 0.004 }; let sol = solveCamera(img.width, img.height, cards, [], null, 0, prior);
  progress('outline');
  const seg = segment(img, found, opts.tolerance || null, { ...opts, picks }), out = { img, cards: found, refs: cards, prior, blur: img.blur, seg };
  if (!seg || seg.contour.length < 40) return { ...out, solve: sol, theta: sol.theta, E: null };
  let E = null, squared = false;
  for (const gate of opts.square === false ? [0] : [10, 4, 2, 1.2]) {
    E = outline(img, sol.cam, seg.contour); E.forEach(e => { e.pts = sampleEdge(img, sol.cam, e.a, e.b); });
    if (!gate) break;
    const th = mainAngle(E), use = E.filter(e => e.pts.length > 7 && e.L > 25 && Math.abs(wrap90(e.ang - th)) < gate * deg);
    const run = use.filter(e => e.L > 0.12 * Math.max(...use.map(u => u.L)));
    if (run.length > 3) squared = true, sol = solveCamera(img.width, img.height, cards, run.map(e => ({ pts: e.pts, axis: Math.abs(Math.cos(e.ang - th)) > 0.7 ? 0 : 1 })), sol.cam, th, prior);
    progress('refine');
  }
  E = outline(img, sol.cam, seg.contour); E.forEach(e => { e.pts = sampleEdge(img, sol.cam, e.a, e.b); });
  return { ...out, solve: sol, theta: squared ? sol.theta : mainAngle(E), E };
}

const turn = (a, p) => [Math.cos(a) * p[0] + Math.sin(a) * p[1], -Math.sin(a) * p[0] + Math.cos(a) * p[1]];
/** Of the sheet's four directions, the one that points right in the photo. */
function upright(img, cam, th) {
  const c = cam.toMM(img.width / 2, img.height / 2), right = a => { const p = cam.toPx(...c), q = cam.toPx(c[0] + Math.cos(a), c[1] + Math.sin(a)); return q[0] - p[0]; };
  let t = th; for (let k = 1; k < 4; k++) if (right(th + k * Math.PI / 2) > right(t)) t = th + k * Math.PI / 2; return t;
}

/** Lines up photo v's outline with the reference outline R (mm). Returns the quarter turn and the affine map, or null when it is not the same box. */
function align(v, R, ref) {
  const n = R.length, flat = v.seg.contour.map(p => v.solve.cam.toMM(...p)), S = resample(flat, size(flat).w / 110), out = [], big = Math.max(size(R).w, size(R).h);
  const near = p => { let b = null, m = 1e12; for (let i = 0; i < n; i++) { const a = R[i], q = R[(i + 1) % n], x = q[0] - a[0], y = q[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))), X = a[0] + u * x, Y = a[1] + u * y, d = (X - p[0]) ** 2 + (Y - p[1]) ** 2; if (d < m) { m = d; const l = Math.hypot(x, y) || 1; b = [X, Y, y / l, -x / l]; } } return [b, Math.sqrt(m)]; };
  const card = (m, th) => turn(th, m.solve.cam.toMM(...m.cards[0].img[0]));
  for (let k = 0; k < 4; k++) {
    const th = v.angle + k * Math.PI / 2, Q = S.map(p => turn(th, p)), a = size(Q), b = size(R), sx = b.w / a.w, sy = b.h / a.h; if (Math.abs(sx - 1) > 0.08 || Math.abs(sy - 1) > 0.08) continue;
    let A = [sx, 0, b.x0 - a.x0 * sx, 0, sy, b.y0 - a.y0 * sy]; const go = p => [A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5]]; let d = [];
    for (let it = 0; it < 8; it++) {
      const M = Q.map(p => [p, ...near(go(p))]); d = M.map(m => m[2]).sort((x, y) => x - y); const lim = Math.max(2, d[Math.floor(d.length * 0.8)] * 1.5), N = Array.from({ length: 6 }, () => Array(6).fill(0)), g = Array(6).fill(0);
      for (const [p, q, e] of M) if (e < lim) { const J = [q[2] * p[0] / big, q[2] * p[1] / big, q[2], q[3] * p[0] / big, q[3] * p[1] / big, q[3]], r = q[2] * q[0] + q[3] * q[1]; for (let i = 0; i < 6; i++) { g[i] += J[i] * r; for (let j = 0; j < 6; j++) N[i][j] += J[i] * J[j]; } }
      for (let i = 0; i < 6; i++) N[i][i] += 1e-6; const s = solveLinear(N, g); if (!s) break; A = [s[0] / big, s[1] / big, s[2], s[3] / big, s[4] / big, s[5]];
    }
    // Boxes are often symmetric: the card, which should not have moved, settles which way round.
    const c = go(card(v, th)), c0 = card(ref, ref.angle), moved = Math.hypot(c[0] - c0[0], c[1] - c0[1]); out.push({ k, th, A, go, mid: d[d.length >> 1], tail: d[Math.floor(d.length * 0.9)], moved });
  }
  const good = out.filter(o => o.mid < 1.5 + big * 0.002 && o.tail < 4 + big * 0.012); if (!good.length) return null;
  const m = Math.min(...good.map(o => o.mid)); return good.filter(o => o.mid < m * 1.6 + 0.8).sort((a, b) => (a.moved > 25) - (b.moved > 25) || (a.moved > 25 ? a.mid - b.mid : a.moved - b.moved))[0];
}

/** How much a photo can be trusted: large, sharp card, little tilt, whole sheet in view. Higher is better. */
const trust = (v, f35) => { const c = v.cards[0].img, px = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]); return px / (1 + 0.6 * Math.max(0, v.blur - 1.2)) / (1 + cameraTilt(v.solve.cam, f35).deg / 40) * (v.seg?.touchesBorder ? 0.2 : 1) * (v.E ? 1 : 0.01); };

/**
 * imgs: one photo or several of the same sheet. opts: frame = [w, h] black frame of the card; measured = false when that is only the usual size; thickness = card thickness, mm; f35 = focal length (35 mm terms), one or one per photo; square = the sheet has square corners;
 * tolerance = colour tolerance (null = automatic); cards = manual cards for the first photo; auto = false skips the floor check;
 * sym = 'auto' | 'xy' | 'x' | 'y' | 'none' (default): which halves of the sheet must match, see symmetry.js;
 * picks = [{ x, y, keep }] (one photo) or [{ pts: [[x, y] | null per photo], keep }]: points whose colour the user added to or took off the sheet; shown = photo to use as the base.
 */
export function measure(imgs, opts = {}, progress = () => {}) {
  imgs = Array.isArray(imgs) ? imgs : [imgs]; const f35 = i => (Array.isArray(opts.f35) ? opts.f35[i] : opts.f35) || 26, skipped = [], views = [];
  imgs.forEach((img, i) => {
    progress('card', i); const picks = (opts.picks || []).map(p => p.pts ? p.pts[i] && { x: p.pts[i][0], y: p.pts[i][1], keep: p.keep } : i === 0 && p).filter(Boolean);
    const v = look(img, { ...opts, exif: Array.isArray(opts.f35) ? opts.f35[i] : opts.f35, cards: i === 0 ? opts.cards : null }, picks, s => progress(s, i)); if (v.error) skipped.push({ i, why: v.error }); else views.push({ ...v, i, angle: upright(img, v.solve.cam, v.theta) });
  });
  if (!views.length) return { error: 'nocard' };
  const best = views.find(v => v.i === opts.shown && v.E) || views.reduce((a, b) => trust(b, f35(b.i)) > trust(a, f35(a.i)) ? b : a); let set = [best];
  let R = null;
  if (best.E && views.length > 1) {
    progress('join'); R = resample(best.seg.contour.map(p => turn(best.angle, best.solve.cam.toMM(...p))), 3); best.go = p => p; best.th = best.angle; best.off = [0, 0];
    for (const v of views) if (v !== best) { const a = v.E && align(v, R, best); if (!a) { skipped.push({ i: v.i, why: 'other' }); continue; } v.go = a.go; v.th = a.th; const c = turn(a.th, v.solve.cam.toMM(v.img.width / 2, v.img.height / 2)), d = a.go(c); v.off = [d[0] - c[0], d[1] - c[1]]; set.push(v); }
  }
  let box = null, sol = set.map(v => ({ ...v.solve, theta: v.th ?? v.angle, shift: [0, 0] }));
  if (set.length > 1) {
    // The same edge seen in several photos: same direction, same side, nearly the same place.
    const G = []; for (const v of set) v.lines = v.E.filter(e => e.pts.length > 7 && e.L > 18).map(e => {
      const a = v.go(turn(v.th, e.a)), b = v.go(turn(v.th, e.b)), d = [b[0] - a[0], b[1] - a[1]], axis = Math.abs(d[0]) > Math.abs(d[1]) ? 0 : 1; if (Math.abs(d[1 - axis]) > 0.06 * Math.abs(d[axis])) return null;
      const way = Math.sign(d[axis]), at = (a[1 - axis] + b[1 - axis]) / 2, lo = Math.min(a[axis], b[axis]), hi = Math.max(a[axis], b[axis]); let g = G.findIndex(q => q.axis === axis && q.way === way && Math.abs(q.at - at) < 3.5 && Math.min(q.hi, hi) - Math.max(q.lo, lo) > 0.5 * Math.min(q.hi - q.lo, hi - lo));
      if (g < 0) { g = G.length; G.push({ axis, way, at, lo, hi }); } return { pts: e.pts, axis, g };
    }).filter(Boolean);
    const b = size(R); box = { cx: b.x0 + b.w / 2, cy: b.y0 + b.h / 2, hw: b.w / 2, hh: b.h / 2 };
    if (G.length > 3) sol = solveTogether(set.map(v => ({ W: v.img.width, H: v.img.height, cards: v.refs, prior: v.prior, cam: v.solve.cam, theta: v.th, shift: v.off, edges: v.lines })), G.length, 0.25 + 0.0012 * Math.max(size(R).w, size(R).h), box);
  }
  set.forEach((v, n) => { const s = sol[n], l = lowerPlane(s.cam, opts.thickness ?? 0, f35(v.i)), q = 1 + (opts.thickness ?? 0) / l.Z; v.fin = { ...s, cam: l.cam, height: l.Z }; const sh = s.shift.map(x => x * q); const at = (x, y) => { const p = turn(s.theta, [x, y]); return [p[0] + sh[0], p[1] + sh[1]]; }, h = s.lift, u = h && foot(l.cam, f35(v.i)), F = h && at(u.x, u.y);
    // A raised spot is seen further from the point below the camera than it is.
    v.mm = (x, y) => { const p = at(...l.cam.toMM(x, y)); if (!h) return p; const k = rise(h, box, ...p) / u.Z; return [p[0] - (p[0] - F[0]) * k, p[1] - (p[1] - F[1]) * k]; };
    v.px = (X, Y) => { if (h) { const x = X, y = Y; for (let i = 0; i < 4; i++) { const k = 1 / (1 - rise(h, box, X, Y) / u.Z); X = F[0] + (x - F[0]) * k; Y = F[1] + (y - F[1]) * k; } } return l.cam.toPx(...turn(-s.theta, [X - sh[0], Y - sh[1]])); };
  });

  const snap = opts.square !== false, start = best.mm(best.img.width / 2, best.img.height / 2).map((v, i) => v - [300, 200][i]); let rim = null, cuts = [];
  if (best.E) {
    progress('shape'); for (const v of set) { v.rim = trueEdge(v.img, v.seg.contour, v.seg.step).map(q => v.mm(...q.p)); v.cuts = v.seg.holes.map(c => trueEdge(v.img, c, v.seg.step).map(q => v.mm(...q.p))); }
    rim = merge(best.rim, set.filter(v => v !== best).map(v => v.rim));
    const H = []; for (const v of set) for (const c of v.cuts) { const s = size(c), m = [s.x0 + s.w / 2, s.y0 + s.h / 2], g = H.find(h => !h.from.includes(v) && Math.hypot(h.m[0] - m[0], h.m[1] - m[1]) < 6 && Math.abs(h.s.w - s.w) < 8 && Math.abs(h.s.h - s.h) < 8); if (g) { g.all.push(c); g.from.push(v); } else H.push({ m, s, all: [c], from: [v] }); }
    H.sort((a, b) => b.all.length - a.all.length); const over = (a, b) => Math.min(a.x0 + a.w, b.x0 + b.w) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y0 + a.h, b.y0 + b.h) - Math.max(a.y0, b.y0) > 1;
    cuts = H.filter((h, i) => h.all.length * 2 >= set.length && !H.slice(0, i).some(q => over(q.s, h.s) && q.s.w * q.s.h >= h.s.w * h.s.h * 0.5)).map(h => merge(h.all[0], h.all.slice(1)));
  }
  /** The drawing with the symmetry asked for. Calling it again with another one needs no new look at the photos. */
  const draw = sym => {
    let poly = null, holes = [], o = start, f = null; if (rim) {
    f = symmetric(rim, sym, B => fitPath(B, { snap }), merge); poly = f.pts; holes = symmetricHoles(tidyHoles(cuts.map(c => fitHole(c))), f.mode, f.axes, sym !== 'auto');
    const s = size(poly); o = [s.x0, s.y0]; const move = p => [p[0] - o[0], p[1] - o[1], ...(p[2] ? [p[2]] : [])]; poly = poly.map(move); holes = holes.map(h => h.c ? { ...h, c: move(h.c) } : { ...h, pts: h.pts.map(move) });
    }
  const own = v => ({ toMM: (x, y) => { const p = v.mm(x, y); return [p[0] - o[0], p[1] - o[1]]; }, toPx: (X, Y) => v.px(X + o[0], Y + o[1]) });
  return {
    img: best.img, shown: best.i, used: set.map(v => v.i).sort((a, b) => a - b), skipped, cards: best.cards, blur: best.blur, seg: best.seg, solve: best.fin, opts: { ...opts, sym }, f35: f35(best.i), poly, holes, fit: f?.rms || 0, sym: { ask: sym, got: f?.mode || 'none', match: f?.match, differs: !!f?.differs }, redraw: draw, lift: sol[0].lift || null, ...own(best), angle: best.fin.theta,
    toPxAll: (X, Y) => { const r = imgs.map(() => null); for (const v of set) r[v.i] = v.px(X + o[0], Y + o[1]); return r; }, scale: best.fin.cam.mmPerPx(best.img.width / 2, best.img.height / 2),
  };
  };
  return draw(opts.sym || 'none');
}

/** One boundary from several photos: the first one's, moved at every point to the middle of what all of them saw. */
function merge(A, others) {
  if (!others.length) return A; const n = A.length, grids = others.map(B => { const g = new Map(); B.forEach((p, i) => { const k = Math.floor(p[0] / 6) + ',' + Math.floor(p[1] / 6); if (!g.has(k)) g.set(k, []); g.get(k).push(i); }); return g; });
  const off = A.map((p, i) => {
    const a = A[(i + n - 2) % n], b = A[(i + 2) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, v = [0];
    others.forEach((B, k) => { let m = 1e9, o = null; const x = Math.floor(p[0] / 6), y = Math.floor(p[1] / 6), N = B.length; for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) for (const j of grids[k].get((x + u) + ',' + (y + w)) || []) { const q = B[j], e = B[(j + 1) % N], f = B[(j + N - 1) % N]; if ((e[0] - f[0]) * (b[0] - a[0]) + (e[1] - f[1]) * (b[1] - a[1]) <= 0) continue; const X = q[0] - p[0], Y = q[1] - p[1], t = Math.abs(X * ny - Y * nx), s = X * nx + Y * ny; if (Math.abs(s) < 5 && t < 2 && t + Math.abs(s) * 0.3 < m) { m = t + Math.abs(s) * 0.3; o = s; } } if (o !== null) v.push(o); });
    v.sort((x, y) => x - y); const h = v.length >> 1; return [nx, ny, v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2];
  });
  return A.map((p, i) => { let s = 0, w = 0; for (let k = -2; k <= 2; k++) { const g = 3 - Math.abs(k); s += off[(i + k + n) % n][2] * g; w += g; } return [p[0] + off[i][0] * s / w, p[1] + off[i][1] * s / w]; });
}

/** Cutouts come in sets: near-equal circles get one radius, and centres that almost line up do. */
function tidyHoles(H) {
  const mid = h => { if (h.c) return h.c; const s = size(h.pts); return [s.x0 + s.w / 2, s.y0 + s.h / 2]; }, group = (A, f, tol) => { const S = [...A].sort((a, b) => f(a) - f(b)), out = []; for (const a of S) { const g = out.at(-1); if (g && f(a) - f(g[0]) < tol) g.push(a); else out.push([a]); } return out; };
  for (const g of group(H.filter(h => h.c), h => h.r, 1.2)) { const r = g.reduce((s, h) => s + h.r, 0) / g.length; g.forEach(h => { h.r = r; }); }
  for (const k of [0, 1]) for (const g of group(H, h => mid(h)[k], 1.8)) { const m = g.reduce((s, h) => s + mid(h)[k], 0) / g.length; for (const h of g) { const d = m - mid(h)[k]; if (h.c) h.c = h.c.map((v, i) => i === k ? v + d : v); else h.pts = h.pts.map(p => p.map((v, i) => i === k ? v + d : v)); } }
  // Same shape and nearly the same size: cut with the same tool.
  const box = h => size(h.pts), R = H.filter(h => h.pts && h.pts.length === 4 && h.pts.every((p, i) => { const q = h.pts[(i + 1) % 4]; return Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) < 0.01; }));
  const round = h => h.pts.some(p => p[2]); for (const u of [false, true]) for (const k of ['w', 'h']) for (const g of group(R.filter(h => round(h) === u), h => box(h)[k], 2)) { const v = g.reduce((s, h) => s + box(h)[k], 0) / g.length; for (const h of g) { const b = box(h), i = k === 'w' ? 0 : 1, c = i ? b.y0 + b.h / 2 : b.x0 + b.w / 2, d = (v - b[k]) / 2; if (!u) h.pts = h.pts.map(p => p.map((x, j) => j === i ? x + Math.sign(x - c) * d : x)); } }
  return H;
}

export function size(P) { const pts = P.some(p => p[2]) ? flatten(P) : P, x = pts.map(p => p[0]), y = pts.map(p => p[1]); return { x0: Math.min(...x), y0: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; }

/** Expected error (about 95 %) of the overall width and height, mm. */
export function uncertainty(m, W, H) {
  // Cards from one printer share its size error, so more cards do not average it out.
  const tol = m.opts.frame && m.opts.measured !== false ? 0.1 : 0.25;
  // Blur shifts every edge, the card's included; the factor comes from blurred test photos.
  const soft = Math.max(0, m.blur - 1.5) * m.scale * 4;
  // Flaps that spring up a few millimetres look larger from above. One photo cannot tell; several from different places correct most of it.
  const up = (m.used.length > 1 ? 1.5 : 6) / m.solve.height / 2;
  const one = (a, b, L, ang) => 2 * Math.hypot(soft, L * up, m.solve.sigma(m.toPx(...a), m.toPx(...b)), 0.3, tol / 1.5 * L * Math.hypot(Math.cos(ang) / FRAME.w, Math.sin(ang) / FRAME.h));
  return [one([0, H / 2], [W, H / 2], W, m.angle), one([W / 2, 0], [W / 2, H], H, m.angle + Math.PI / 2)];
}

/** Photo quality: [{ id, level: 0 good | 1 fair | 2 poor, value, dir }]. It never blocks; it tells the user whether to retake. */
export function checkPhoto(img, m) {
  const out = [], W = img.width, H = img.height, tilt = cameraTilt(m.solve.cam, m.f35), [x, y] = tilt.move, c = m.seg?.contour, one = m.cards.length === 1;
  out.push({ id: 'tilt', level: tilt.deg > 20 ? 2 : tilt.deg > 12 ? 1 : 0, value: tilt.deg, dir: Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up') });
  if (m.poly && c) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const [u, v] of c) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const fill = Math.max((x1 - x0) / W, (y1 - y0) / H), gap = Math.min(x0 / W, y0 / H, 1 - x1 / W, 1 - y1 / H), cut = m.seg.touchesBorder;
    out.push({ id: cut ? 'cut' : gap < 0.015 ? 'edge' : fill < 0.55 ? 'far' : 'frame', level: cut ? 2 : gap < 0.015 || fill < 0.55 ? 1 : 0, value: fill * 100 });
  }
  const px = Math.max(...m.cards.map(k => Math.hypot(k.img[1][0] - k.img[0][0], k.img[1][1] - k.img[0][1]))); let off = 0;
  if (one && m.poly) { const s = size(m.poly), q = m.cards[0].img.slice(0, 4).map(p => m.toMM(...p)), a = q.reduce((t, p) => [t[0] + p[0] / 4, t[1] + p[1] / 4], [0, 0]); off = Math.hypot(a[0] - s.w / 2, a[1] - s.h / 2) / Math.hypot(s.w, s.h) * 2; }
  out.push(px < 130 ? { id: 'small', level: px < 80 ? 2 : 1, value: px } : off > 0.6 ? { id: 'corner', level: 1, value: off } : { id: 'card', level: 0, value: px });
  const h = Math.max(0, ...(m.lift || [])); if (m.poly) out.push(m.used.length < 2 ? { id: 'one', level: 1, value: 1 } : { id: 'flat', level: h > 12 ? 2 : h > 5 ? 1 : 0, value: h });
  const blur = img.blur; out.push({ id: 'sharp', level: blur > 3 ? 2 : blur > 2.2 ? 1 : 0, value: blur });
  return out;
}

/** Score lines implied by the outline: they run between slots, notches and the glue tab. */
export function autoCreases(poly) {
  const n = poly.length, sgn = Math.sign(poly.reduce((s, p, i) => { const q = poly[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
  const reflex = poly.map((p, i) => cross(poly[(i + n - 1) % n], p, poly[(i + 1) % n]) * sgn < -1);
  const inside = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [a, b] = poly[i], [u, v] = poly[j]; if ((b > y) !== (v > y) && x < (u - a) * (y - b) / (v - b) + a) c = !c; } return c; };
  const out = [];
  for (const ax of [0, 1]) { // 0: horizontal lines, 1: vertical lines
    const nodes = [], used = new Set(), k = 1 - ax;
    poly.forEach((p, i) => { const j = (i + 1) % n, q = poly[j]; if (reflex[i] && reflex[j] && Math.abs(p[ax] - q[ax]) < 1.5 && Math.abs(p[k] - q[k]) < 25) { nodes.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); used.add(i).add(j); } });
    poly.forEach((p, i) => { if (reflex[i] && !used.has(i)) nodes.push(p); });
    const seg = [], loose = [];
    for (const p of nodes) for (const dir of [-1, 1]) {
      const at = t => { const q = [...p]; q[ax] += dir * t; return q; };
      if (!inside(...at(2).map((v, i) => i === ax ? v : v + 0.013)) || !inside(...at(2).map((v, i) => i === ax ? v : v - 0.013))) {
        // On a slot's bottom line one side is always open; require at least one side to be board.
        if (!inside(...at(2).map((v, i) => i === ax ? v : v + 0.4)) || !inside(...at(2).map((v, i) => i === ax ? v : v - 0.4))) continue;
      }
      let hit = Infinity;
      for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; if ((a[k] > p[k]) === (b[k] > p[k])) continue; const x = a[ax] + (b[ax] - a[ax]) * (p[k] - a[k]) / (b[k] - a[k]), t = (x - p[ax]) * dir; if (t > 1 && t < hit) hit = t; }
      let to = null, best = hit + 1.5;
      for (const q of nodes) { const t = (q[ax] - p[ax]) * dir; if (q !== p && Math.abs(q[k] - p[k]) < 4 && t > 5 && t < best) { best = t; to = q; } }
      if (to) seg.push([p, to]); else if (hit < Infinity && hit > 5) loose.push([p, at(hit)]);
    }
    const uniq = seg.filter(([a, b]) => a[ax] < b[ax]);
    for (const [a, b] of seg) if (a[ax] > b[ax] && !uniq.some(([c, d]) => c === b && d === a)) uniq.push([b, a]);
    out.push(...uniq, ...loose.filter(([a]) => uniq.some(([c]) => Math.abs(c[k] - a[k]) < 4)));
  }
  return out.map(s => s.map(p => [...p]));
}

/** Top-down picture of the sheet. bounds in mm: [x0, y0, x1, y1]. */
export function rectify(img, m, [x0, y0, x1, y1], pxPerMm) {
  const w = Math.round((x1 - x0) * pxPerMm), h = Math.round((y1 - y0) * pxPerMm), S = 16, gw = Math.ceil(w / S) + 1, gh = Math.ceil(h / S) + 1, g = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g.push(m.toPx(x0 + i * S / pxPerMm, y0 + j * S / pxPerMm));
  const o = new Uint8ClampedArray(w * h * 4), D = img.data, W = img.width, H = img.height;
  for (let y = 0; y < h; y++) {
    const j = y / S | 0, v = y / S - j;
    for (let x = 0; x < w; x++) {
      const i = x / S | 0, u = x / S - i, a = g[j * gw + i], b = g[j * gw + i + 1], c = g[(j + 1) * gw + i], d = g[(j + 1) * gw + i + 1], k = (y * w + x) * 4;
      const X = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (c[0] * (1 - u) + d[0] * u) * v - 0.5, Y = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (c[1] * (1 - u) + d[1] * u) * v - 0.5;
      if (!(X >= 0 && Y >= 0 && X < W - 1 && Y < H - 1)) continue;
      const p = X | 0, q = Y | 0, s = X - p, t = Y - q, z = (q * W + p) * 4, r = z + W * 4;
      for (let n = 0; n < 3; n++) o[k + n] = (D[z + n] * (1 - s) + D[z + 4 + n] * s) * (1 - t) + (D[r + n] * (1 - s) + D[r + 4 + n] * s) * t;
      o[k + 3] = 255;
    }
  }
  return { data: o, width: w, height: h };
}
