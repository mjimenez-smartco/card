// Photo -> outline in millimetres.
import { CARD, FRAME } from './card.js';
import { solveCamera, lowerPlane, cameraTilt } from './solve.js';
import { toGray, detectCards, segment, blurAt, edgeAt, fitLine, meet } from './vision.js';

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

/**
 * opts: frame = [w, h] measured black frame; thickness = card thickness, mm; f35 = focal length (35 mm terms); square = the sheet has square corners;
 * tolerance = colour tolerance (null = automatic); cards = manual cards; picks = [{ x, y, keep }] photo points whose colour the user added to or took off the sheet; auto = false skips the floor check.
 */
export function measure(img, opts = {}, progress = () => {}) {
  const G = toGray(img), found = opts.cards || detectCards(img, G);
  if (!found.length) return { error: 'nocard' };
  img.blur = Math.max(...found.map(c => blurAt(G, c.H))); // soft edges need a gentler threshold
  const cards = found.map(c => {
    const size = opts.frame; if (!size) return { img: c.img, ref: c.ref };
    const x = CARD.w / 2, y = CARD.h / 2, [w, h] = size;
    return { img: c.img, free: true, ref: c.ref.map((p, i) => i < 4 ? [x + Math.sign(p[0] - x) * w / 2, y + Math.sign(p[1] - y) * h / 2] : p) };
  });
  let sol = solveCamera(img.width, img.height, cards);
  progress('outline');
  const seg = segment(img, found, opts.tolerance || null, opts);
  const flat = s => { const l = lowerPlane(s.cam, opts.thickness ?? 0, opts.f35 || 26); return { ...s, cam: l.cam, height: l.Z }; };
  const out = { cards: found, blur: img.blur, seg, solve: sol, opts };
  if (!seg || seg.contour.length < 40) { sol = flat(sol); return { ...out, solve: sol, ...frame(img, sol, sol.theta, null), poly: null }; }
  let E = null, squared = false;
  for (const gate of opts.square === false ? [0] : [10, 4, 2, 1.2]) {
    E = outline(img, sol.cam, seg.contour); E.forEach(e => { e.pts = sampleEdge(img, sol.cam, e.a, e.b); });
    if (!gate) break;
    const th = mainAngle(E), use = E.filter(e => e.pts.length > 7 && e.L > 25 && Math.abs(wrap90(e.ang - th)) < gate * deg);
    const run = use.filter(e => e.L > 0.12 * Math.max(...use.map(u => u.L)));
    if (run.length > 3) squared = true, sol = solveCamera(img.width, img.height, cards, run.map(e => ({ pts: e.pts, axis: Math.abs(Math.cos(e.ang - th)) > 0.7 ? 0 : 1 })), sol.cam, th);
    progress('refine');
  }
  sol = flat(sol);
  E = outline(img, sol.cam, seg.contour); E.forEach(e => { e.pts = sampleEdge(img, sol.cam, e.a, e.b); });
  const th = squared ? sol.theta : mainAngle(E), f = frame(img, sol, th, E);
  return { ...out, solve: sol, ...f, scale: sol.cam.mmPerPx(img.width / 2, img.height / 2) };
}

/** Turns the solved plane into the sheet's own axes: x to the right in the photo, origin at the top-left. */
function frame(img, sol, th, E) {
  const { cam } = sol, c = cam.toMM(img.width / 2, img.height / 2), right = a => { const p = cam.toPx(...c), q = cam.toPx(c[0] + Math.cos(a), c[1] + Math.sin(a)); return q[0] - p[0]; };
  let t = th; for (let k = 1; k < 4; k++) if (right(th + k * Math.PI / 2) > right(t)) t = th + k * Math.PI / 2;
  const C = Math.cos(t), S = Math.sin(t), rot = p => [C * p[0] + S * p[1], -S * p[0] + C * p[1]];
  let poly = null, o = [0, 0];
  if (E) {
    // Once the corners are clean, the short edges (slot ends) can be measured again along their full length.
    for (let k = 0; k < 3; k++) {
      poly = build(E.map(e => ({ ...e, a: rot(e.a), b: rot(e.b), mm: e.pts.map(p => rot(cam.toMM(...p))) })));
      poly = tidy(poly);
      E = edges(poly.map(p => [C * p[0] - S * p[1], S * p[0] + C * p[1]])); E.forEach(e => { e.pts = sampleEdge(img, cam, e.a, e.b); });
    }
    o = [Math.min(...poly.map(p => p[0])), Math.min(...poly.map(p => p[1]))]; poly = poly.map(p => [p[0] - o[0], p[1] - o[1]]);
  } else { const q = rot(c); o = [q[0] - 300, q[1] - 200]; }
  const toMM = (x, y) => { const p = rot(cam.toMM(x, y)); return [p[0] - o[0], p[1] - o[1]]; };
  const toPx = (X, Y) => { X += o[0]; Y += o[1]; return cam.toPx(C * X - S * Y, S * X + C * Y); };
  return { poly, toMM, toPx, angle: t };
}

/** Drops vertices that are noise rather than cardboard: slivers under 0.7 mm, and ripples under 1.7 mm made of short pieces. */
function tidy(P) {
  const fine = new Set(simplify(P, 0.7)), coarse = new Set(simplify(P, 1.7)), n = P.length, L = i => Math.hypot(P[(i + 1) % n][0] - P[i % n][0], P[(i + 1) % n][1] - P[i % n][1]);
  return P.filter((_, i) => fine.has(i) && (coarse.has(i) || Math.min(L(i), L(i + n - 1)) > 7));
}

function build(E) {
  const line = e => {
    let c = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], d = [(e.b[0] - e.a[0]) / e.L, (e.b[1] - e.a[1]) / e.L], ok = false;
    if (e.mm.length > 5) { const f = fitLine(e.mm, 0.3); if (f.n > e.mm.length * 0.5 && Math.abs(f.d[0] * d[0] + f.d[1] * d[1]) > 0.985) { c = f.c; d = f.d; ok = true; } }
    if (e.L > 5 && Math.abs(wrap90(Math.atan2(d[1], d[0]))) < (ok ? 1.2 : 6) * deg) d = Math.abs(d[0]) > Math.abs(d[1]) ? [1, 0] : [0, 1];
    return { ...e, c, d, ok };
  };
  let F = E.map(line);
  // A narrow slot ends square: replace whatever stubs join its two sides with one end at the deepest point.
  for (let i = 0; i < F.length && F.length > 6; i++) for (let k = 2; k < 6; k++) {
    const n = F.length, p = F[i], q = F[(i + k) % n]; if (n - k < 4) break;
    const w = Math.abs((q.c[0] - p.c[0]) * p.d[1] - (q.c[1] - p.c[1]) * p.d[0]), mid = Array.from({ length: k - 1 }, (_, j) => F[(i + 1 + j) % n]);
    const dir = [(p.b[0] - p.a[0]) / p.L, (p.b[1] - p.a[1]) / p.L], back = dir[0] * (q.b[0] - q.a[0]) + dir[1] * (q.b[1] - q.a[1]);
    if (w > 14 || back > 0 || p.L < 2 * w || q.L < 2 * w || Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) > 0.05 || mid.some(e => e.L > 1.5 * w)) continue;
    const V = mid.flatMap(e => [e.a, e.b]).map(v => v[0] * dir[0] + v[1] * dir[1]), t = Math.max(...V); if (t - Math.min(...V) > 1.5 * w + 1) continue;
    const at = l => { const g = l.d[0] * dir[0] + l.d[1] * dir[1], u = (t - l.c[0] * dir[0] - l.c[1] * dir[1]) / g; return [l.c[0] + l.d[0] * u, l.c[1] + l.d[1] * u]; }, a = at(p), b = at(q);
    p.b = a; q.a = b; for (const e of [p, q]) e.L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), end = { a, b, L, mm: [], c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] };
    if (k > 2) { mid.forEach(e => F.splice(F.indexOf(e), 1)); F.splice(F.indexOf(p) + 1, 0, end); }
    break;
  }
  // Blur cuts corners: drop a short stub when its neighbours meet right next to it.
  for (let again = true; again && F.length > 4;) {
    again = false;
    for (const e of F.filter(e => e.L < 11).sort((a, b) => a.L - b.L)) {
      const i = F.indexOf(e), n = F.length, p = F[(i + n - 1) % n], q = F[(i + 1) % n], s = Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]);
      const x = s > 0.3 && p.L > e.L && q.L > e.L * 0.6 && meet(p.c, [p.c[0] + p.d[0], p.c[1] + p.d[1]], q.c, [q.c[0] + q.d[0], q.c[1] + q.d[1]]);
      if (!x) continue;
      const u = Math.max(0, Math.min(1, ((x[0] - e.a[0]) * (e.b[0] - e.a[0]) + (x[1] - e.a[1]) * (e.b[1] - e.a[1])) / (e.L * e.L || 1)));
      if (Math.hypot(e.a[0] + u * (e.b[0] - e.a[0]) - x[0], e.a[1] + u * (e.b[1] - e.a[1]) - x[1]) > 2.4) continue;
      p.b = q.a = [x[0], x[1]]; p.L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]); q.L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
      F.splice(i, 1); again = true; break;
    }
  }
  // Remove small bumps (dirt, torn flute) sitting on one straight edge.
  for (let i = 0; i < F.length && F.length > 6; i++) for (let k = 3; k > 1; k--) {
    const n = F.length, p = F[i], q = F[(i + k) % n], mid = Array.from({ length: k - 1 }, (_, j) => F[(i + 1 + j) % n]), dist = v => Math.abs((v[0] - p.c[0]) * p.d[1] - (v[1] - p.c[1]) * p.d[0]);
    if (n - k < 4 || p.L < 15 || q.L < 15 || Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) > 0.03 || (p.b[0] - p.a[0]) * (q.b[0] - q.a[0]) + (p.b[1] - p.a[1]) * (q.b[1] - q.a[1]) < 0) continue;
    if (dist(q.c) > 0.9 || mid.some(e => e.L > 14 || dist(e.a) > 2 || dist(e.b) > 2)) continue;
    p.b = q.a = mid[0].a; mid.forEach(e => F.splice(F.indexOf(e), 1)); i = -1; break;
  }
  // The end of a slot is square to its two sides.
  F.forEach((e, i) => {
    const p = F[(i + F.length - 1) % F.length], q = F[(i + 1) % F.length];
    if (e.L > 25 || p.L < 2 * e.L || q.L < 2 * e.L || Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) > 0.05 || Math.abs(p.d[0] * e.d[0] + p.d[1] * e.d[1]) > 0.5) return;
    const m = e.mm.length > 5 ? e.mm : [e.a, e.b], t = m.map(v => v[0] * p.d[0] + v[1] * p.d[1]).sort((a, b) => a - b)[m.length >> 1], o = e.c[0] * -p.d[1] + e.c[1] * p.d[0];
    e.d = [-p.d[1], p.d[0]]; e.c = [t * p.d[0] - o * p.d[1], t * p.d[1] + o * p.d[0]];
  });
  // Join consecutive pieces of the same straight edge.
  for (let i = 0; F.length > 4 && i < F.length; i++) {
    const p = F[i], q = F[(i + 1) % F.length], s = Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]), off = Math.abs((q.c[0] - p.c[0]) * p.d[1] - (q.c[1] - p.c[1]) * p.d[0]);
    const along = (p.b[0] - p.a[0]) * (q.b[0] - q.a[0]) + (p.b[1] - p.a[1]) * (q.b[1] - q.a[1]);
    if (s < 0.03 && off < 0.9 && along > 0) {
      const e = { a: p.a, b: q.b, mm: [...p.mm, ...q.mm] }; e.L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      F[i] = line(e); F.splice((i + 1) % F.length, 1); i = -1;
    }
  }
  const pt = l => [l.c, [l.c[0] + l.d[0], l.c[1] + l.d[1]]];
  return F.map((q, i) => {
    const p = F[(i + F.length - 1) % F.length], v = q.a, x = Math.abs(p.d[0] * q.d[1] - p.d[1] * q.d[0]) > 0.1 && meet(...pt(p), ...pt(q));
    if (x && Math.hypot(x[0] - v[0], x[1] - v[1]) < 7) return [x[0], x[1]];
    const proj = l => { const t = (v[0] - l.c[0]) * l.d[0] + (v[1] - l.c[1]) * l.d[1]; return [l.c[0] + l.d[0] * t, l.c[1] + l.d[1] * t]; }, a = proj(p), b = proj(q);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
}

export function size(pts) { const x = pts.map(p => p[0]), y = pts.map(p => p[1]); return { x0: Math.min(...x), y0: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; }

/** Expected error (about 95 %) of the overall width and height, mm. */
export function uncertainty(m, W, H) {
  // Cards from one printer share its size error, so more cards do not average it out.
  const tol = m.opts.frame ? 0.1 : 0.25;
  // Blur shifts every edge, the card's included; the factor comes from blurred test photos.
  const soft = Math.max(0, m.blur - 1.5) * m.scale * 4;
  const one = (a, b, L, ang) => 2 * Math.hypot(soft, m.solve.sigma(m.toPx(...a), m.toPx(...b)), 0.3, tol / 1.5 * L * Math.hypot(Math.cos(ang) / FRAME.w, Math.sin(ang) / FRAME.h));
  return [one([0, H / 2], [W, H / 2], W, m.angle), one([W / 2, 0], [W / 2, H], H, m.angle + Math.PI / 2)];
}

/** Photo quality: [{ id, level: 0 good | 1 fair | 2 poor, value, dir }]. It never blocks; it tells the user whether to retake. */
export function checkPhoto(img, m) {
  const out = [], W = img.width, H = img.height, tilt = cameraTilt(m.solve.cam, m.opts.f35 || 26), [x, y] = tilt.move, c = m.seg?.contour, one = m.cards.length === 1;
  out.push({ id: 'tilt', level: tilt.deg > 20 ? 2 : tilt.deg > 12 ? 1 : 0, value: tilt.deg, dir: Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up') });
  if (m.poly && c) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const [u, v] of c) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const fill = Math.max((x1 - x0) / W, (y1 - y0) / H), gap = Math.min(x0 / W, y0 / H, 1 - x1 / W, 1 - y1 / H), cut = m.seg.touchesBorder;
    out.push({ id: cut ? 'cut' : gap < 0.015 ? 'edge' : fill < 0.55 ? 'far' : 'frame', level: cut ? 2 : gap < 0.015 || fill < 0.55 ? 1 : 0, value: fill * 100 });
  }
  const px = Math.max(...m.cards.map(k => Math.hypot(k.img[1][0] - k.img[0][0], k.img[1][1] - k.img[0][1]))); let off = 0;
  if (one && m.poly) { const s = size(m.poly), q = m.cards[0].img.slice(0, 4).map(p => m.toMM(...p)), a = q.reduce((t, p) => [t[0] + p[0] / 4, t[1] + p[1] / 4], [0, 0]); off = Math.hypot(a[0] - s.w / 2, a[1] - s.h / 2) / Math.hypot(s.w, s.h) * 2; }
  out.push(px < 130 ? { id: 'small', level: px < 80 ? 2 : 1, value: px } : off > 0.6 ? { id: 'corner', level: 1, value: off } : { id: 'card', level: 0, value: px });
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
