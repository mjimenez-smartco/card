// Image processing on plain arrays: card detection, sub-pixel edges, sheet segmentation.
import { CARD, CODES, OUTER, INNER, cellRect } from './card.js';
import { homography, apply } from './solve.js';

export function toGray({ data, width: w, height: h }) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  return { g, w, h };
}

/** Box-average RGBA down so the long side is at most `max`. */
export function shrink(img, max) {
  const s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s);
  if (s === 1) return img;
  const d = new Uint8ClampedArray(w * h * 4), S = img.data, W = img.width;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * img.height / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * img.height / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * W / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * W / w));
      let r = 0, g = 0, b = 0, n = 0;
      for (let v = y0; v < y1; v++) for (let u = x0, k = (v * W + x0) * 4; u < x1; u++, k += 4) { r += S[k]; g += S[k + 1]; b += S[k + 2]; n++; }
      const o = (y * w + x) * 4; d[o] = r / n; d[o + 1] = g / n; d[o + 2] = b / n; d[o + 3] = 255;
    }
  }
  return { data: d, width: w, height: h };
}

const area = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function hull(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = Q => { const o = []; for (const p of Q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(P), ...half([...P].reverse())];
}
export function meet(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], k = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(k) < 1e-9 * Math.hypot(...r) * Math.hypot(...s)) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / k;
  return [a[0] + r[0] * t, a[1] + r[1] * t, t];
}
/** Smallest-growth reduction of a convex polygon to four corners. */
function toQuad(P) {
  P = P.map(p => [...p]);
  while (P.length > 4) {
    let best = null; const n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n], x = meet(a, b, d, c);
      if (!x || x[2] <= 1) continue;
      const cost = Math.abs(area([b, x, c])); if (!best || cost < best.cost) best = { cost, i, x };
    }
    if (!best) return null;
    P[best.i] = best.x.slice(0, 2); P.splice((best.i + 1) % n, 1);
  }
  return P.length === 4 ? P : null;
}

function darkComponents({ g, w, h }, win, minW) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  const B = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - win), b = Math.min(h, y + win + 1);
    for (let x = 0; x < w; x++) {
      const c = Math.max(0, x - win), d = Math.min(w, x + win + 1), m = (I[b * (w + 1) + d] - I[a * (w + 1) + d] - I[b * (w + 1) + c] + I[a * (w + 1) + c]) / ((b - a) * (d - c));
      if (g[y * w + x] < m * 0.82 - 4) B[y * w + x] = 1;
    }
  }
  const out = [], st = new Int32Array(w * h);
  for (let s = 0; s < B.length; s++) if (B[s] === 1) {
    let n = 0, cnt = 0; const lo = new Map(), hi = new Map(); st[n++] = s; B[s] = 2;
    while (n) {
      const p = st[--n], x = p % w, y = (p - x) / w; cnt++;
      if (!(lo.get(y) <= x)) lo.set(y, x); if (!(hi.get(y) >= x)) hi.set(y, x);
      if (x && B[p - 1] === 1) { B[p - 1] = 2; st[n++] = p - 1; } if (x < w - 1 && B[p + 1] === 1) { B[p + 1] = 2; st[n++] = p + 1; }
      if (y && B[p - w] === 1) { B[p - w] = 2; st[n++] = p - w; } if (y < h - 1 && B[p + w] === 1) { B[p + w] = 2; st[n++] = p + w; }
    }
    if (cnt < minW * 4 || lo.size < minW / 3) continue;
    const P = []; for (const [y, x] of lo) P.push([x, y], [x, y + 1]); for (const [y, x] of hi) P.push([x + 1, y], [x + 1, y + 1]);
    out.push({ hull: hull(P), cnt });
  }
  return out;
}

export const bilinear = ({ g, w, h }, x, y) => {
  x = Math.min(w - 1.001, Math.max(0, x - 0.5)); y = Math.min(h - 1.001, Math.max(0, y - 0.5));
  const a = x | 0, b = y | 0, u = x - a, v = y - b, i = b * w + a;
  return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v;
};

function readCard(G, quad) {
  const [a, b, c, d] = OUTER, mid = CARD.band / 2 + CARD.margin, e = CARD.margin / 2, k = CARD.margin + CARD.band + CARD.quiet / 2;
  const ring = o => { const P = []; for (let t = 0.05; t < 1; t += 0.1) { const X = o + t * (CARD.w - 2 * o), Y = o + t * (CARD.h - 2 * o); P.push([X, o], [X, CARD.h - o], [o, Y], [CARD.w - o, Y]); } return P; };
  let best = null;
  for (let r = 0; r < 4; r++) {
    const H = homography([a, b, c, d], [0, 1, 2, 3].map(i => quad[(i + r) % 4])); if (!H) continue;
    const at = P => P.map(p => bilinear(G, ...apply(H, ...p))), mean = V => V.reduce((s, v) => s + v, 0) / V.length;
    const dark = at(ring(mid)), out = at(ring(e)), inn = at(ring(k)), D = mean(dark), L = (mean(out) + mean(inn)) / 2, T = (D + L) / 2;
    if (L - D < 35) continue;
    const good = (dark.filter(v => v < T).length + inn.filter(v => v > T).length + out.filter(v => v > T).length) / (dark.length * 3);
    if (good < 0.9) continue;
    let code = ''; for (let i = 0; i < 18; i++) { const [x, y, w, h] = cellRect(i); code += mean(at([[x + w * .5, y + h * .5], [x + w * .3, y + h * .3], [x + w * .7, y + h * .7]])) < T ? '1' : '0'; }
    CODES.forEach((q, id) => { let miss = 0; for (let i = 0; i < 18; i++) miss += q[i] !== code[i]; if (miss <= 1 && (!best || miss < best.miss)) best = { id, miss, H }; });
  }
  return best;
}

/** Strongest edge along a normal, in px from the start point. Null when there is no clear step. */
export function edgeAt(val, x, y, nx, ny, half, minStep, sign = 0) {
  const st = 0.5, n = Math.round(half / st), v = [];
  for (let i = -n - 2; i <= n + 2; i++) v.push(val(x + nx * i * st, y + ny * i * st));
  let bi = -1, bv = 0; const d = i => v[i + 2] - v[i - 2];
  for (let i = 2; i < v.length - 2; i++) { const g = sign ? d(i) * sign : Math.abs(d(i)); if (g > bv) { bv = g; bi = i; } }
  if (bi < 0 || bv < minStep) return null;
  let s = 0, t = 0; const sg = Math.sign(d(bi));
  for (let i = Math.max(2, bi - 5); i <= Math.min(v.length - 3, bi + 5); i++) { const g = Math.max(0, d(i) * sg - bv * 0.15); s += g * i; t += g; }
  return (s / t - n - 2) * st;
}

/** Robust total-least-squares line: { c: point, d: unit direction, rms, n }. */
export function fitLine(P, tol) {
  let w = P.map(() => 1), L = null;
  for (let it = 0; it < 12; it++) {
    let s = 0, cx = 0, cy = 0; P.forEach((p, i) => { s += w[i]; cx += w[i] * p[0]; cy += w[i] * p[1]; }); cx /= s; cy /= s;
    let a = 0, b = 0, c = 0; P.forEach((p, i) => { const x = p[0] - cx, y = p[1] - cy; a += w[i] * x * x; b += w[i] * x * y; c += w[i] * y * y; });
    const t = Math.atan2(2 * b, a - c) / 2, d = [Math.cos(t), Math.sin(t)], r = P.map(p => Math.abs((p[1] - cy) * d[0] - (p[0] - cx) * d[1]));
    const k = Math.max(tol, [...r].sort((p, q) => p - q)[r.length >> 1] * 1.5);
    w = r.map(v => 1 / (1 + (v / k) ** 4)); const inl = r.filter(v => v < 2 * k);
    L = { c: [cx, cy], d, n: inl.length, rms: Math.sqrt(inl.reduce((q, v) => q + v * v, 0) / (inl.length || 1)) };
  }
  return L;
}

/** Sub-pixel corners of a card's black frame. Outer and inner edges are both used so that ink spread cancels out. */
export function refineCard(G, H0) {
  let H = H0, img = null; const ref = [...OUTER, ...INNER];
  for (let it = 0; it < 3; it++) {
    const lines = [OUTER, INNER].map(Q => Q.map((a, i) => {
      const b = Q[(i + 1) % 4], P = [], nrm = [a[1] - b[1], b[0] - a[0]], L = Math.hypot(...nrm);
      for (let t = 0.06; t < 0.945; t += 0.02) {
        const X = a[0] + (b[0] - a[0]) * t, Y = a[1] + (b[1] - a[1]) * t, p = apply(H, X, Y), q = apply(H, X + nrm[0] / L, Y + nrm[1] / L);
        const s = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[0] - p[0]) / s, (q[1] - p[1]) / s];
        const o = edgeAt((x, y) => bilinear(G, x, y), p[0], p[1], n[0], n[1], Math.max(2.5, (it ? 1.2 : 2.2) * s), 18);
        if (o !== null) P.push([p[0] + n[0] * o, p[1] + n[1] * o]);
      }
      return P.length > 12 ? fitLine(P, 0.15) : null;
    }));
    if (lines.flat().some(l => !l)) return null;
    const pt = l => [l.c, [l.c[0] + l.d[0], l.c[1] + l.d[1]]];
    img = lines.flatMap(S => [0, 1, 2, 3].map(i => meet(...pt(S[(i + 3) % 4]), ...pt(S[i])))); if (img.some(p => !p)) return null;
    img = img.map(p => p.slice(0, 2)); H = homography(ref, img); if (!H) return null;
  }
  const err = Math.sqrt(ref.reduce((s, p, i) => { const q = apply(H, ...p); return s + (q[0] - img[i][0]) ** 2 + (q[1] - img[i][1]) ** 2; }, 0) / ref.length);
  return { H, img, ref, err };
}

/** Blur of the photo at the card, as the sigma in px of its frame's inner edges; the worse of both directions, so motion blur shows. */
export function blurAt(G, H) {
  const med = a => a.sort((p, q) => p - q)[a.length >> 1];
  return Math.max(...[0, 1].map(k => med([0, 2].flatMap(o => {
    const a = INNER[k + o], b = INNER[(k + o + 1) % 4], n = [b[1] - a[1], a[0] - b[0]], L = Math.hypot(...n), out = [];
    for (let t = 0.08; t < 0.93; t += 0.03) {
      const X = a[0] + (b[0] - a[0]) * t, Y = a[1] + (b[1] - a[1]) * t, v = [];
      const p = apply(H, X - n[0] / L * 3.5, Y - n[1] / L * 3.5), q = apply(H, X + n[0] / L * 3.5, Y + n[1] / L * 3.5), D = Math.hypot(q[0] - p[0], q[1] - p[1]), N = Math.ceil(D * 2);
      for (let i = 0; i <= N; i++) v.push(bilinear(G, p[0] + (q[0] - p[0]) * i / N, p[1] + (q[1] - p[1]) * i / N));
      let g = 0; for (let i = 1; i < N; i++) g = Math.max(g, Math.abs(v[i + 1] - v[i - 1]) / (2 * D / N));
      if (g) out.push(Math.abs(v[N] - v[0]) / g / Math.sqrt(2 * Math.PI));
    }
    return out;
  }))));
}

export function detectCards(img, G) {
  const found = [], mid = f => apply(f.H, CARD.w / 2, CARD.h / 2);
  for (const [size, div] of [[1800, 14], [1800, 40], [3200, 24]]) {
    if (found.length && size > 1800) break;
    const s = shrink(img, size), g = toGray(s), k = img.width / s.width, big = Math.max(s.width, s.height);
    for (const c of darkComponents(g, Math.round(big / div), 24)) {
      const A = Math.abs(area(c.hull)); if (A < 350 || A > 0.5 * s.width * s.height) continue;
      let q = toQuad(c.hull); if (!q || Math.abs(area(q)) > A * 1.12) continue;
      if (area(q) < 0) q = q.reverse();
      const r = readCard(g, q); if (!r) continue;
      const H = r.H.map((v, i) => i < 6 ? v * k : v), f = refineCard(G, H);
      if (!f || f.err >= 3) continue;
      // Cards are identical, so a repeat is the same card only when it sits in the same place.
      const p = mid(f), near = Math.hypot(f.img[1][0] - f.img[0][0], f.img[1][1] - f.img[0][1]) / 2, i = found.findIndex(o => { const q = mid(o); return Math.hypot(p[0] - q[0], p[1] - q[1]) < near; });
      if (i < 0) found.push(f); else if (found[i].err > f.err) found[i] = f;
    }
  }
  return found.sort((a, b) => a.err - b.err);
}

/** Card from four hand-marked corners of the black frame (any order). */
export function cardFromCorners(G, pts) {
  let q = hull(pts.map(p => [...p])); if (q.length !== 4) return null; if (area(q) < 0) q.reverse();
  const r = readCard(G, q); let H = r?.H;
  if (!H) { const l = i => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]); if (l(0) + l(2) < l(1) + l(3)) q = [...q.slice(1), q[0]]; H = homography(OUTER, q); }
  const f = H && refineCard(G, H); return f && f.err < 6 ? f : null;
}

function toLab(img) {
  const n = img.width * img.height, o = new Float32Array(n * 3), lin = new Float32Array(256), cb = new Float32Array(4097);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  for (let i = 0; i <= 4096; i++) { const t = i / 4096; cb[i] = t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  const f = t => cb[Math.min(4096, Math.max(0, Math.round(t * 4096)))];
  for (let i = 0; i < n; i++) {
    const r = lin[img.data[i * 4]], g = lin[img.data[i * 4 + 1]], b = lin[img.data[i * 4 + 2]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    o[i * 3] = 116 * y - 16; o[i * 3 + 1] = 500 * (x - y); o[i * 3 + 2] = 200 * (y - z);
  }
  return o;
}

/** Grows the sheet outwards from the cardboard that surrounds each card. Returns the outer contour in photo px. */
export function segment(img, cards, tolerance = null) {
  const s = shrink(img, 1600), { width: w, height: h } = s, k = img.width / w, lab = toLab(s), N = w * h;
  const med = a => a.sort((p, q) => p - q)[a.length >> 1], seeds = [], card = new Uint8Array(N), ch = [[], [], []];
  for (const c of cards) {
    const at = (X, Y) => { const p = apply(c.H, X, Y); return [Math.floor(p[0] / k), Math.floor(p[1] / k)]; };
    const put = (X, Y, f) => { const [x, y] = at(X, Y); if (x >= 0 && y >= 0 && x < w && y < h) f(y * w + x); };
    for (let X = -3; X <= CARD.w + 3; X += 0.4) for (let Y = -3; Y <= CARD.h + 3; Y += 0.4) put(X, Y, i => { card[i] = 1; });
    for (let o = 6; o < 16; o += 1) { for (let t = 0; t <= 1; t += 0.02) { const X = -o + t * (CARD.w + 2 * o), Y = -o + t * (CARD.h + 2 * o); for (const p of [[X, -o], [X, CARD.h + o], [-o, Y], [CARD.w + o, Y]]) put(...p, i => { seeds.push(i); for (let q = 0; q < 3; q++) ch[q].push(lab[i * 3 + q]); }); } }
  }
  const M = ch.map(med), D = new Float32Array(N);
  for (let i = 0; i < N; i++) D[i] = Math.hypot((lab[i * 3] - M[0]) * 0.6, lab[i * 3 + 1] - M[1], lab[i * 3 + 2] - M[2]);
  const E = new Float32Array(N);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 3; let g = 0; for (let q = 0; q < 3; q++) g += (lab[i + 3 + q] - lab[i - 3 + q]) ** 2 + (lab[i + 3 * w + q] - lab[i - 3 * w + q]) ** 2; E[y * w + x] = Math.sqrt(g); }
  const st = new Int32Array(N);
  const grow = t => {
    const B = new Uint8Array(N); for (let i = 0; i < N; i++) B[i] = D[i] < t || card[i] ? 1 : 0;
    // Erode by 1 px so that thin leaks into the floor are cut, then grow back.
    const F = new Uint8Array(N);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; F[i] = B[i] && B[i - 1] && B[i + 1] && B[i - w] && B[i + w] ? 1 : 0; }
    let n = 0; const seen = new Uint8Array(N); for (const i of seeds) if (F[i] && !seen[i]) { seen[i] = 1; st[n++] = i; }
    while (n) { const p = st[--n]; for (const q of [p - 1, p + 1, p - w, p + w]) if (F[q] && !seen[q]) { seen[q] = 1; st[n++] = q; } }
    const R = seen.slice(); for (let i = w; i < N - w; i++) if (seen[i]) { for (const q of [i - 1, i + 1, i - w, i + w]) if (B[q]) R[q] = 1; }
    // Everything the outside cannot reach belongs to the sheet: print, tape, the card, hand holes.
    const O = new Uint8Array(N); const push = i => { if (!R[i] && !O[i]) { O[i] = 1; st[n++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push(N - 1 - x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (n) { const p = st[--n], x = p % w; if (x) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < N - w) push(p + w); }
    let e = 0, c = 0, rim = 0, a = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (O[i]) continue; a++; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) { rim++; continue; } if (O[i - 1] || O[i + 1] || O[i - w] || O[i + w]) { c++; e += Math.min(40, E[i]); } }
    return { O, a, rim, score: c ? e / c * (1 - Math.min(1, rim / (c + rim) * 4)) : 0 };
  };
  let best = null, tol = tolerance; const min = card.reduce((p, v) => p + v, 0) * 1.6;
  if (tol) best = grow(tol);
  else for (let t = 5; t <= 44; t += 3) { const r = grow(t); if (r.a > min && r.a < N * 0.97 && r.score > (best?.score || 0) * 1.03) { best = r; tol = t; } }
  if (!best) return null;
  return { contour: trace(best.O, w, h, k), tolerance: tol, touchesBorder: best.rim > 12, contrast: best.score };
}

/** Longest boundary of the non-outside pixels, following pixel cracks. */
function trace(O, w, h, k) {
  const ins = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !O[y * w + x], seen = new Uint8Array(w * h); let best = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ins(x, y) || ins(x, y - 1) || seen[y * w + x]) continue;
    const P = []; let cx = x, cy = y, d = 0; // walking with the sheet on the right-hand side
    do {
      P.push([cx * k, cy * k]); if (d === 0) seen[cy * w + cx] = 1;
      const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][d]; cx += dx; cy += dy;
      const [r, l] = [[[0, 0], [0, -1]], [[-1, 0], [0, 0]], [[-1, -1], [-1, 0]], [[0, -1], [-1, -1]]][d];
      if (ins(cx + l[0], cy + l[1])) d = (d + 3) % 4; else if (!ins(cx + r[0], cy + r[1])) d = (d + 1) % 4;
    } while (cx !== x || cy !== y || d !== 0);
    if (P.length > best.length) best = P;
  }
  return best;
}
