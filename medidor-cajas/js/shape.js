// Dense boundary points (mm, in the sheet's own axes) -> the few straight lines and arcs a box is drawn with.
// Vocabulary from the FEFCO code: edges square to the sheet, slots, flaps and glue tabs cut at 10-60 degrees, rounded corners,
// half-round notches, stacking tabs, and round, oblong or rectangular cutouts.
// Paths are lists of [x, y, b]: b is the DXF bulge (tan of a quarter of the sweep) of the piece that starts there; 0 or missing = straight.

/** Half of the usual +/-3 mm manufacturing tolerance: smaller departures are board, not design. */
export const LOOSE = 1.5, MIN = 3;
const ANGLES = [0, 10, 15, 30, 45, 60, 75, 80, 90], rad = Math.PI / 180;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const pct = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

/** The arc from a to b with bulge k: centre, radius, start angle and signed sweep. */
export function arcOf(a, b, k) {
  const L = dist(a, b), s = 4 * Math.atan(k), r = L / 2 / Math.abs(Math.sin(s / 2)), h = L / 2 / Math.tan(s / 2), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const c = [(a[0] + b[0]) / 2 - u[1] * h, (a[1] + b[1]) / 2 + u[0] * h]; return { c, r, a0: Math.atan2(a[1] - c[1], a[0] - c[0]), s };
}
/** Path with its arcs turned into short chords. */
export function flatten(P, closed = true, step = 0.1) {
  const o = []; P.forEach((p, i) => {
    o.push([p[0], p[1]]); const q = P[(i + 1) % P.length]; if (!p[2] || (!closed && i === P.length - 1) || dist(p, q) < 1e-6) return;
    const { c, r, a0, s } = arcOf(p, q, p[2]), n = Math.max(4, Math.ceil(Math.abs(s) / step)); for (let k = 1; k < n; k++) o.push([c[0] + r * Math.cos(a0 + s * k / n), c[1] + r * Math.sin(a0 + s * k / n)]);
  });
  return o;
}
export function toPath(P, d) { // distance from a point to a closed polyline
  let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], x = b[0] - a[0], y = b[1] - a[1], u = Math.max(0, Math.min(1, ((d[0] - a[0]) * x + (d[1] - a[1]) * y) / (x * x + y * y || 1))), e = (a[0] + u * x - d[0]) ** 2 + (a[1] + u * y - d[1]) ** 2; if (e < m) m = e; }
  return Math.sqrt(m);
}
export const areaOf = P => P.reduce((s, p, i) => s + cross(p, P[(i + 1) % P.length]), 0) / 2;

/** Evenly spaced copy of a closed polyline. */
export function resample(P, step) {
  const n = P.length, S = [0]; for (let i = 0; i < n; i++) S.push(S[i] + dist(P[i], P[(i + 1) % n])); const N = Math.max(12, Math.round(S[n] / step)), o = [];
  for (let k = 0, i = 0; k < N; k++) { const t = S[n] * k / N; while (S[i + 1] < t) i++; const u = (t - S[i]) / (S[i + 1] - S[i] || 1), a = P[i], b = P[(i + 1) % n]; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
  return o;
}
/** Rolling mean along a closed polyline. */
export function smooth(P, r) { const n = P.length; return P.map((_, i) => { let x = 0, y = 0, w = 0; for (let k = -r; k <= r; k++) { const q = P[(i + k + n) % n], g = r + 1 - Math.abs(k); x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; }); }

function corners(P, eps) { // Douglas-Peucker indices of a closed polyline
  const n = P.length, far = i => { let b = 0, m = -1; P.forEach((p, j) => { const d = dist(p, P[i]); if (d > m) { m = d; b = j; } }); return b; }, a = far(0), b = far(a), keep = new Set([a, b]), st = [[a, b < a ? b + n : b], [b, a < b ? a + n : a]];
  while (st.length) { const [i, j] = st.pop(), p = P[i % n], d = sub(P[j % n], p), L = Math.hypot(...d) || 1; let m = eps, k = -1; for (let t = i + 1; t < j; t++) { const e = Math.abs(cross(d, sub(P[t % n], p))) / L; if (e > m) { m = e; k = t; } } if (k > 0) { keep.add(k % n); st.push([i, k], [k, j]); } }
  return { keep };
}

function fitLine(Q) {
  let W = Q.map(() => 1), c, d; for (let it = 0; it < 4; it++) {
    let x = 0, y = 0, w = 0; Q.forEach((p, i) => { x += p[0] * W[i]; y += p[1] * W[i]; w += W[i]; }); c = [x / w, y / w]; let a = 0, b = 0, e = 0; Q.forEach((p, i) => { const u = p[0] - c[0], v = p[1] - c[1]; a += u * u * W[i]; b += u * v * W[i]; e += v * v * W[i]; });
    const t = 0.5 * Math.atan2(2 * b, a - e); d = [Math.cos(t), Math.sin(t)]; W = Q.map(p => 1 / (1 + (cross(d, sub(p, c)) / 0.8) ** 2));
  }
  if (dot(d, sub(Q.at(-1), Q[0])) < 0) d = [-d[0], -d[1]]; return { c, d };
}
function fitCircle(Q) {
  const m = Q.reduce((s, p) => [s[0] + p[0] / Q.length, s[1] + p[1] / Q.length], [0, 0]); let c = null, r = 0;
  { let a = 0, b = 0, d = 0, e = 0, f = 0; for (const p of Q) { const u = p[0] - m[0], v = p[1] - m[1], z = u * u + v * v; a += u * u; b += u * v; d += v * v; e += u * z; f += v * z; } const D = a * d - b * b; if (Math.abs(D) < 1e-9) return null; c = [m[0] + (e * d - f * b) / D / 2, m[1] + (f * a - e * b) / D / 2]; r = Math.sqrt(Q.reduce((s, p) => s + dist(p, c) ** 2, 0) / Q.length); }
  for (let it = 0; it < 12; it++) { // geometric fit, outliers held back
    let N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g = [0, 0, 0]; for (const p of Q) { const l = dist(p, c) || 1e-9, e = l - r, J = [-(p[0] - c[0]) / l, -(p[1] - c[1]) / l, -1], w = 1 / (1 + (e / 0.8) ** 2); for (let i = 0; i < 3; i++) { g[i] -= w * J[i] * e; for (let j = 0; j < 3; j++) N[i][j] += w * J[i] * J[j]; } }
    const [A, B, C] = N, det = A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]); if (Math.abs(det) < 1e-12) break;
    const col = k => { const M = N.map((row, i) => row.map((v, j) => j === k ? g[i] : v)), [a, b, e] = M; return (a[0] * (b[1] * e[2] - b[2] * e[1]) - a[1] * (b[0] * e[2] - b[2] * e[0]) + a[2] * (b[0] * e[1] - b[1] * e[0])) / det; }, s = [col(0), col(1), col(2)];
    c = [c[0] + s[0], c[1] + s[1]]; r += s[2]; if (Math.hypot(...s) < 1e-4) break;
  }
  return r > 0 && r < 1e5 ? { c, r } : null;
}

/** Best split of a closed boundary into lines and arcs: least misfit plus a price for every piece. */
function split(Q, step) {
  const n = Q.length, { keep } = corners(Q, 0.55); let a = 0;
  { const k = [...keep].sort((x, y) => x - y); let m = -1; k.forEach((v, i) => { const w = (k[(i + 1) % k.length] - v + n) % n || n; if (w > m) { m = w; a = (v + (w >> 1)) % n; } }); } // start in the middle of the longest straight run
  const P = [...Q.slice(a), ...Q.slice(0, a), Q[a]], K = new Set([0, n]);
  const w = Math.max(1, Math.round(2.5 / step)); for (const i of keep) for (const d of [-w, 0, w]) K.add(Math.min(n, Math.max(0, (i - a + n) % n + d)));
  const c = [...K].sort((x, y) => x - y), idx = []; c.forEach((v, i) => { idx.push(v); const g = (c[i + 1] ?? v) - v, m = Math.floor(g * step / 25); for (let k = 1; k <= Math.min(m, 6); k++) idx.push(v + Math.round(g * k / (Math.min(m, 6) + 1))); });
  const o = P[0], S = Array.from({ length: 9 }, () => new Float64Array(n + 2));
  P.forEach((p, i) => { const x = p[0] - o[0], y = p[1] - o[1], z = x * x + y * y; [x, y, x * x, x * y, y * y, z * x, z * y, z, z * z].forEach((v, k) => { S[k][i + 1] = S[k][i] + v; }); });
  const unit = step / (0.45 * 0.45 * 5), LINE = 9, ARC = 13, best = new Float64Array(idx.length).fill(Infinity), from = new Int32Array(idx.length), kind = new Uint8Array(idx.length); best[0] = 0;
  for (let j = 1; j < idx.length; j++) for (let i = j - 1; i >= 0; i--) {
    if (best[i] + LINE >= best[j]) continue; const p = idx[i], q = idx[j], N = q - p + 1, s = S.map(v => v[q + 1] - v[p]), mx = s[0] / N, my = s[1] / N;
    const A = s[2] - N * mx * mx, B = s[3] - N * mx * my, D = s[4] - N * my * my, e = Math.max(0, (A + D - Math.hypot(A - D, 2 * B)) / 2), cl = best[i] + LINE + e * unit; if (cl < best[j]) { best[j] = cl; from[j] = i; kind[j] = 0; }
    if (N < 6 || e * unit < 4) continue;
    // Circle x^2+y^2 = 2ax + 2by + c from the running sums, about the centroid.
    const zu = s[5] - 2 * mx * s[2] - 2 * my * s[3] + (mx * mx + my * my) * s[0] - mx * (s[7] - 2 * mx * s[0] - 2 * my * s[1] + N * (mx * mx + my * my)), zv = s[6] - 2 * mx * s[3] - 2 * my * s[4] + (mx * mx + my * my) * s[1] - my * (s[7] - 2 * mx * s[0] - 2 * my * s[1] + N * (mx * mx + my * my)), det = A * D - B * B; if (det < 1e-6 * A * D) continue;
    const u = (zu * D - zv * B) / det / 2, v = (zv * A - zu * B) / det / 2, r = Math.sqrt(u * u + v * v + (A + D) / N); if (r < 3.5 || r > 350) continue;
    const C = [mx + u + o[0], my + v + o[1]]; let sse = 0, m = 0; const st = Math.max(1, Math.floor(N / 40)); for (let t = p; t <= q; t += st) { const d = dist(P[t], C) - r; sse += d * d; m++; } sse *= N / m; const len = (N - 1) * step; if (len / r < 0.45 || len / r > 5.6 || r * (1 - Math.cos(Math.min(Math.PI, len / r) / 2)) < 1.2) continue;
    const ca = best[i] + ARC + sse * unit; if (ca < best[j]) { best[j] = ca; from[j] = i; kind[j] = 1; }
  }
  const out = []; for (let j = idx.length - 1; j > 0; j = from[j]) out.push({ arc: !!kind[j], q: P.slice(idx[from[j]], idx[j] + 1) }); return out.reverse();
}

const inner = q => { const t = Math.min(Math.floor(q.length * 0.2), 3); return q.length - 2 * t > 4 ? q.slice(t, q.length - t) : q; };
function refit(e) {
  e.a = e.q[0]; e.b = e.q.at(-1); e.L = 0; for (let i = 1; i < e.q.length; i++) e.L += dist(e.q[i], e.q[i - 1]);
  if (e.arc) { const f = fitCircle(inner(e.q)); if (f && f.r > 2 && f.r < 600) { Object.assign(e, f); const u = sub(e.q[0], e.c), v = sub(e.q[e.q.length >> 1], e.c); e.dir = Math.sign(cross(u, v)) || 1; } else e.arc = false; }
  if (!e.arc) Object.assign(e, e.q.length > 2 ? fitLine(inner(e.q)) : { c: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], d: sub(e.b, e.a).map(v => v / (e.L || 1)) }); return e;
}
const meet = (p, q) => { const k = cross(p.d, q.d); if (Math.abs(k) < 0.12) return null; const t = cross(sub(q.c, p.c), q.d) / k; return [p.c[0] + p.d[0] * t, p.c[1] + p.d[1] * t]; };
const off = (l, p) => Math.abs(cross(l.d, sub(p, l.c)));

/** Drops pieces that are only board fuzz or camera blur, and joins the straight ones that belong together. */
function clean(F) {
  for (let again = true; again && F.length > 3;) {
    again = false; const n = F.length, at = i => F[(i + n) % n], take = (i, k, e) => { const drop = new Set(Array.from({ length: k }, (_, j) => at(i + j))), pos = at(i); F = F.map(f => f === pos ? e : f).filter(f => f === e || !drop.has(f)); again = true; };
    for (let i = 0; i < n && !again; i++) for (let k = Math.min(4, n - 3); k > 1; k--) { // one line over 2 to 4 pieces
      const E = Array.from({ length: k }, (_, j) => at(i + j)); if (E[0].arc || E.at(-1).arc || dot(E[0].d, E.at(-1).d) < 0.985 && k > 2 || k === 2 && dot(E[0].d, E[1].d) < 0.96) continue;
      const e = refit({ arc: false, q: E.flatMap(f => f.q) }), D = e.q.map(p => off(e, p)), Lm = Math.max(...E.map(f => f.L)); if (dist(e.a, e.b) < 0.93 * e.L && k > 2 && e.L < 60) continue;
      // Long edges bow with the board and the lens, so they are allowed the full tolerance.
      const lim = e.L > 150 ? 2.6 : LOOSE + 0.2; if (pct(D, 0.93) < lim && Math.max(...D) < 3 && Math.max(...E.map(f => pct(f.q.map(p => off(e, p)), 0.5))) < (e.L > 150 ? 2.2 : 1.6) && Lm) { take(i, k, e); break; }
    }
    for (let i = 0; i < n && !again; i++) { // a short cut across a corner that the corner itself explains
      const e = at(i), p = at(i - 1), q = at(i + 1); if (p === q || p.arc || q.arc || e.L > 14) continue; const x = meet(p, q); if (!x) continue;
      if (Math.max(...e.q.map(v => Math.min(off(p, v), off(q, v)))) < 1.1 && dist(x, e.q[e.q.length >> 1]) < 3 && p.L > 4 && q.L > 4) { const h = e.q.length >> 1; p.q = [...p.q, ...e.q.slice(1, h)]; q.q = [...e.q.slice(h), ...q.q]; F.splice(F.indexOf(e), 1); again = true; }
    }
    for (let i = 0; i < n && !again; i++) { // narrow slots end square
      for (let k = 2; k < 5 && k < n - 2; k++) {
        const p = at(i), q = at(i + k), M = Array.from({ length: k - 1 }, (_, j) => at(i + 1 + j)); if (p.arc || q.arc || dot(p.d, q.d) > -0.99) continue; const w = off(p, q.c); if (w > 9 || p.L < 1.5 * w || q.L < 1.5 * w || k === 2 && M[0].square || M.reduce((s, e) => s + e.L, 0) > 3 * w + 6) continue;
        const V = M.flatMap(e => e.q), T = V.map(v => dot(p.d, sub(v, p.c))), t = pct(T, 0.8), g = l => { const u = (t - dot(p.d, sub(l.c, p.c))) / dot(p.d, l.d); return [l.c[0] + l.d[0] * u, l.c[1] + l.d[1] * u]; }, a = g(p), b = g(q), L = dist(a, b);
        if (Math.max(...V.map(v => dot(p.d, sub(v, p.c)))) - t > 4) continue;
        take(i + 1, k - 1, { arc: false, square: true, q: [a, b], a, b, L, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }); break;
      } if (again) break;
    }
  }
  return F;
}

/** A corner is sharp, cut straight or rounded: round it when an arc tangent to both edges follows the points better. */
function rounded(F) {
  for (let i = 0; i < F.length && F.length > 3; i++) for (let k = 3; k >= 0; k--) {
    const n = F.length, at = j => F[(j + n) % n], p = at(i - 1), q = at(i + k), M = Array.from({ length: k }, (_, j) => at(i + j)); if (n - k < 3 || p === q || p.arc || q.arc || p.square || q.square || M.some(e => e.square || e.tan)) continue;
    const c = cross(p.d, q.d), len = M.reduce((s, e) => s + e.L, 0); if (Math.abs(c) < 0.5 || len > 80 || p.L < len * 0.3 || q.L < len * 0.3) continue; const x = meet(p, q); if (!x || M.length && Math.max(...M.map(e => e.arc ? 0 : dist(x, e.c))) > 60) continue;
    if (M.some(e => !e.arc && (Math.sign(cross(p.d, e.d)) !== Math.sign(c) || Math.sign(cross(e.d, q.d)) !== Math.sign(c)))) continue;
    const Lz = Math.max(len, 10), near = l => l.q.filter(v => dist(v, x) < 1.3 * Lz), V = [...near(p), ...M.flatMap(e => e.q), ...near(q)], th = Math.atan2(Math.abs(c), dot(p.d, q.d)), b = [q.d[0] - p.d[0], q.d[1] - p.d[1]], bl = Math.hypot(...b), rms = d => Math.sqrt(V.reduce((s, v) => s + d(v) ** 2, 0) / V.length);
    const lim = Math.min(p.L, q.L) + len; let best = null; for (let r = 4; r < 100; r += 0.5) { const T = r * Math.tan(th / 2), l = r / Math.cos(th / 2), C = [x[0] + b[0] / bl * l, x[1] + b[1] / bl * l]; if (T > lim) break; const s = rms(v => { const u = sub(v, x); return dot(p.d, u) < -T ? off(p, v) : dot(q.d, u) > T ? off(q, v) : dist(v, C) - r; }); if (!best || s < best.s) best = { s, c: C, r }; }
    if (!best) continue; const now = rms(v => Math.min(...[p, ...M, q].map(e => e.arc ? Math.abs(dist(v, e.c) - e.r) : e === p || e === q ? off(e, v) : off(e, v) + Math.max(0, Math.abs(dot(e.d, sub(v, e.c))) - e.L / 2 - 1))));
    if (best.s > 1 || (k === 0 ? best.s > 0.6 * now || best.s > now - (Math.abs(c) > 0.975 ? 0.18 : 0.4) : best.s > now + (k > 1 || M[0].arc ? 0.3 : 0.02))) continue;
    const Q = k ? M.flatMap(e => e.q) : [p.q.at(-1), x, q.q[0]], e = { arc: true, tan: true, q: Q, a: Q[0], b: Q.at(-1), L: len, c: best.c, r: best.r, dir: Math.sign(c) }; if (k) F = F.map(f => f === M[0] ? e : f).filter(f => f === e || !M.includes(f)); else F.splice(i % n, 0, e); break;
  }
  return F;
}

/** Turns each line to the nearest usual angle, as long as its ends stay within the tolerance; lines level with each other become one. */
function regular(F) {
  for (const e of F) if (!e.arc) {
    const t = Math.atan2(e.d[1], e.d[0]) / rad, m = ((t % 180) + 180) % 180, s = m > 90 ? 180 - m : m, g = ANGLES.reduce((a, b) => Math.abs(b - s) < Math.abs(a - s) ? b : a), da = Math.abs(g - s), move = Math.sin(da * rad) * e.L / 2, axis = g === 0 || g === 90;
    e.g = null; if (axis ? move < (da < 0.8 ? 3 : da < 2.5 || e.L < 15 ? 1.2 : 0.7) : move < 1.2 && da < 5.1) { const u = t + (m > 90 ? s - g : g - s); e.d = [Math.cos(u * rad), Math.sin(u * rad)].map(v => Math.abs(v) < 1e-9 ? 0 : v); e.g = g; }
  }
  for (const k of [0, 1]) { // edges at nearly the same height (or side) were drawn on one line
    const E = F.filter(e => !e.arc && (k ? e.g === 0 : e.g === 90)).sort((a, b) => a.c[k] - b.c[k]); let G = [];
    const end = () => { const w = G.reduce((s, e) => s + e.L, 0), v = G.reduce((s, e) => s + e.c[k] * e.L, 0) / w; for (const e of G) e.c = k ? [e.c[0], v] : [v, e.c[1]]; G = []; };
    for (const e of E) { if (G.length && e.c[k] - G[0].c[k] > 1.6) end(); G.push(e); } if (G.length) end();
  }
}

/** Joins the pieces end to end. */
function assemble(F) {
  const n = F.length, on = (e, p) => { if (e.arc) { const u = sub(p, e.c), l = Math.hypot(...u) || 1; return [e.c[0] + u[0] / l * e.r, e.c[1] + u[1] / l * e.r]; } const t = dot(e.d, sub(p, e.c)); return [e.c[0] + e.d[0] * t, e.c[1] + e.d[1] * t]; };
  F.forEach((e, i) => { // arcs between two lines: rounded corner or round end, tangent to both when the points agree
    if (!e.arc) return; const p = F[(i + n - 1) % n], q = F[(i + 1) % n]; if (p === q || p.arc || q.arc) return;
    const rms = Q => Math.sqrt(Q.reduce((s, v) => s + (dist(v, e.c) - e.r) ** 2, 0) / Q.length), k = cross(p.d, q.d), Q = inner(e.q), was = rms(Q);
    if (Math.abs(k) < 0.03 && dot(p.d, q.d) < 0) { // half round between parallel sides
      const w = Math.abs(cross(p.d, sub(q.c, p.c))), m = [(p.c[0] + on(q, p.c)[0]) / 2, (p.c[1] + on(q, p.c)[1]) / 2]; if (Math.abs(w / 2 - e.r) > 0.18 * w || w < MIN) return; const s = Math.max(...e.q.map(v => dot(p.d, sub(v, m)))) - w / 2, c = [m[0] + p.d[0] * s, m[1] + p.d[1] * s]; const old = { c: e.c, r: e.r }; e.c = c; e.r = w / 2; if (rms(Q) > was + 0.9) Object.assign(e, old); else e.tan = true; return;
    }
    const x = Math.abs(k) > 0.12 && meet(p, q); if (!x || dot(p.d, sub(x, p.c)) < 0 || Math.sign(k) !== e.dir) return;
    const th = Math.atan2(Math.abs(k), dot(p.d, q.d)), b = [q.d[0] - p.d[0], q.d[1] - p.d[1]], bl = Math.hypot(...b), at = r => { const l = r / Math.cos(th / 2); return [x[0] + b[0] / bl * l, x[1] + b[1] / bl * l]; };
    if (e.tan) { e.c = at(e.r); return; }
    let best = null; for (let r = MIN; r < Math.min(400, e.r * 2 + 5); r += 0.5) { const c = at(r), s = Math.sqrt(Q.reduce((u, v) => u + (dist(v, c) - r) ** 2, 0) / Q.length); if (!best || s < best.s) best = { s, c, r }; }
    if (best && best.s < was + 0.7 && best.s < 1.3) { e.c = best.c; e.r = best.r; e.tan = true; }
  });
  const P = []; F.forEach((q, i) => {
    const p = F[(i + n - 1) % n], v = [(p.b[0] + q.a[0]) / 2, (p.b[1] + q.a[1]) / 2]; let x = null;
    if (!p.arc && !q.arc) {
      x = meet(p, q); const far = Math.abs(cross(p.d, q.d)) > 0.6 ? 6 : 10;
      if (!x || dist(x, v) > far) { const a = on(p, v), b = on(q, v); if (dist(a, b) < MIN) x = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; else { P.push([...a, 0]); x = b; } }
    } else if (p.arc !== q.arc) {
      const l = p.arc ? q : p, c = p.arc ? p : q, f = on(l, c.c), h = c.r ** 2 - dist(f, c.c) ** 2; if (c.tan || h <= 0 || h < (0.12 * c.r) ** 2) x = f; else { const s = Math.sqrt(h), A = [f[0] + l.d[0] * s, f[1] + l.d[1] * s], B = [f[0] - l.d[0] * s, f[1] - l.d[1] * s]; x = dist(A, v) < dist(B, v) ? A : B; }
      if (dist(x, v) > (c.tan ? 40 : 8)) x = on(l, v);
    } else x = [(on(p, v)[0] + on(q, v)[0]) / 2, (on(p, v)[1] + on(q, v)[1]) / 2];
    q.at = P.length; P.push([...x, 0]);
  });
  F.forEach(e => { // bulges, from the real ends
    if (!e.arc) return; const a = P[e.at], b = P[(e.at + 1) % P.length], m = on(e, e.q[e.q.length >> 1]), L = dist(a, b); if (L < 0.5) return;
    const u = sub(a, e.c), v = sub(b, e.c); let s = Math.atan2(cross(u, v), dot(u, v)); if (e.dir > 0 && s < 0) s += 2 * Math.PI; if (e.dir < 0 && s > 0) s -= 2 * Math.PI; const h = Math.abs(cross(sub(b, a), sub(m, a))) / L; if (h < 1) return; a[2] = Math.tan(Math.max(-5.8, Math.min(5.8, s)) / 4);
  });
  return P;
}
/** No two points closer than the tolerance, and no point in the middle of a straight run. */
function thin(P) {
  for (let again = true; again && P.length > 3;) {
    again = false; const n = P.length;
    for (let i = 0; i < n; i++) {
      const o = P[(i + n - 1) % n], a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
      if (!a[2] && !o[2] && n > 4 && Math.abs(cross(sub(a, o), sub(b, o))) / (dist(o, b) || 1) < 0.35 && dot(sub(a, o), sub(b, a)) > 0) { P.splice(i, 1); again = true; break; }
      if (dist(a, b) >= MIN - 0.02 || n < 5 || (a[2] && Math.abs(a[2]) > 0.9)) continue;
      const u = sub(a, o), v = sub(c, b), k = cross(u, v) / ((Math.hypot(...u) * Math.hypot(...v)) || 1), straight = !o[2] && !b[2];
      if (straight && Math.abs(k) > 0.25) { const x = meet({ c: o, d: u.map(t => t / Math.hypot(...u)) }, { c: b, d: v.map(t => t / Math.hypot(...v)) }); if (x && dist(x, a) < 6) { a[0] = x[0]; a[1] = x[1]; a[2] = b[2]; P.splice((i + 1) % n, 1); again = true; break; } }
      if (straight && dot(u, v) < 0) { const L = dist(a, b) || 1, w = (MIN - L) / 2, d = sub(b, a).map(t => t / L); o[0] -= d[0] * w; o[1] -= d[1] * w; a[0] -= d[0] * w; a[1] -= d[1] * w; b[0] += d[0] * w; b[1] += d[1] * w; c[0] += d[0] * w; c[1] += d[1] * w; again = true; break; } // a slot this narrow is drawn at the tolerance
      const w = Math.hypot(...u) >= Math.hypot(...v) ? a : b; a[0] = w[0]; a[1] = w[1]; a[2] = b[2]; P.splice((i + 1) % n, 1); again = true; break;
    }
  }
  return P;
}

/** Leaves out every corner the points can do without: they all stay within lim mm of the drawing. */
function fewer(P, Q, lim) {
  const seg = (a, b, d) => { const x = b[0] - a[0], y = b[1] - a[1], u = Math.max(0, Math.min(1, ((d[0] - a[0]) * x + (d[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(a[0] + u * x - d[0], a[1] + u * y - d[1]); };
  const piece = (a, b) => flatten([a, b], false), chain = V => { const o = []; V.forEach((p, i) => { if (i < V.length - 1) { const q = piece(p, V[i + 1]); o.push(...(i ? q : q)); q.length && i < V.length - 2 && o.pop(); } }); return o; };
  const far = (L, d) => { let m = 1e9; for (let i = 1; i < L.length; i++) m = Math.min(m, seg(L[i - 1], L[i], d)); return m; };
  for (let again = true; again && P.length > 4;) {
    again = false; let best = null; const n = P.length;
    for (let i = 0; i < n; i++) {
      const at = k => P[(i + k + n) % n], [o, a, b, c] = [at(-1), at(0), at(1), at(2)], tries = [];
      if (!o[2] && !a[2]) tries.push([[o, a, b], [o, b], () => P.filter(p => p !== a)]);
      if (!o[2] && !b[2] && n > 5) { const u = sub(a, o), v = sub(c, b), lu = Math.hypot(...u), lv = Math.hypot(...v), x = meet({ c: o, d: u.map(t => t / lu) }, { c: b, d: v.map(t => t / lv) }); if (x && dist(x, a) < 14 && dist(x, b) < 14 && dot(sub(x, o), u) > 0 && dot(sub(c, x), v) > 0) { const y = [...x, 0]; tries.push([[o, a, b, c], [o, y, c], () => P.map(p => p === a ? y : p).filter(p => p !== b)]); } }
      if (a[2]) { const y = [a[0], a[1], 0]; tries.push([[a, b], [y, b], () => P.map(p => p === a ? y : p)]); }
      for (const [was, now, make] of tries) {
        const W = chain(was), N = chain(now), x0 = Math.min(...W.map(p => p[0])) - 4, x1 = Math.max(...W.map(p => p[0])) + 4, y0 = Math.min(...W.map(p => p[1])) - 4, y1 = Math.max(...W.map(p => p[1])) + 4; let m = 0, k = 0;
        for (const q of Q) if (q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1) { const w = far(W, q); if (w > 3.5) continue; k++; const e = far(N, q); if (e > w + 0.3 && e > m) m = e; if (m > lim) break; }
        for (const q of N) if (m <= lim) { const e = far(W, q); if (e > lim * 1.7) m = 1e9; } // nothing new may stick out
        // An edge square to the sheet that would come to lean costs more.
        const lean = now.length === 2 && was.length === 3 && [[was[0], was[1]], [was[1], was[2]]].some(([p, q]) => dist(p, q) > 12 && Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) < 0.01) && Math.min(Math.abs(now[0][0] - now[1][0]), Math.abs(now[0][1] - now[1][1])) > 0.7; if (lean) m *= 1.6;
        if (k && m <= lim && (!best || m < best.m)) best = { m, make };
      }
    }
    if (best) { P = best.make(); again = true; }
  }
  return P;
}

/** Takes out what the points do not support: arcs that loop away from them, and tiny corners where the drawing crosses itself. */
export function honest(P, Q) {
  const far = L => Math.max(...L.map(p => toPath(Q, p)));
  P.forEach((a, i) => { if (!a[2]) return; const b = P[(i + 1) % P.length], arc = far(flatten([a, b], false)); if (arc > 3 && far([0, 1, 2, 3, 4].map(t => [a[0] + (b[0] - a[0]) * t / 4, a[1] + (b[1] - a[1]) * t / 4])) < arc) a[2] = 0; });
  for (let again = true; again && P.length > 5;) {
    again = false; const n = P.length;
    for (let i = 0; i < n && !again; i++) for (const m of [2, 3]) { // piece i crosses the one m further on: go straight through the crossing
      const [a, b, c, d] = [P[i], P[(i + 1) % n], P[(i + m) % n], P[(i + m + 1) % n]]; if (a[2] || c[2] || n < m + 3) continue; const u = sub(b, a), v = sub(d, c), k = cross(u, v); if (Math.abs(k) < 1e-9) continue;
      const t = cross(sub(c, a), v) / k, w = cross(sub(c, a), u) / k; if (t <= 0 || t >= 1 || w <= 0 || w >= 1) continue; const x = [a[0] + u[0] * t, a[1] + u[1] * t, 0], gone = new Set(Array.from({ length: m }, (_, q) => P[(i + 1 + q) % n])); if ([...gone].some(p => dist(p, x) > 25)) continue;
      P[(i + 1) % n] = x; gone.delete(b); P = P.filter(p => !gone.has(p)); again = true; break;
    }
  }
  return P;
}

/** Closed boundary -> { pts, rms, worst } with as few lines and arcs as describe it. */
export function fitPath(B, { snap = true } = {}) {
  const per = B.reduce((s, p, i) => s + dist(p, B[(i + 1) % B.length]), 0), step = Math.max(0.5, Math.min(1.2, per / 600)), Q = resample(B, step);
  let F = split(Q, step).map(refit); F = clean(F).map(e => e.square ? e : refit(e)); F = clean(F).map(e => e.square ? e : refit(e));
  F = rounded(F);
  const go = s => { const G = F.map(e => ({ ...e })); if (s) regular(G); const pts = thin(honest(thin(fewer(thin(honest(assemble(G), Q)), Q, 1.8)), Q)), f = flatten(pts), D = Q.map(p => toPath(f, p)); return { pts, rms: Math.sqrt(D.reduce((a, d) => a + d * d, 0) / D.length), worst: pct(D, 0.985) }; };
  const a = go(snap); if (!snap || a.worst < 3.2) return a; const b = go(false); return b.worst < a.worst - 0.5 ? b : a;
}

/** Cutout -> circle, oblong, (rounded) rectangle, or a free path when none of those fits. */
export function fitHole(B) {
  const per = B.reduce((s, p, i) => s + dist(p, B[(i + 1) % B.length]), 0), Q = resample(B, Math.max(0.5, per / 240)), rms = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), O = fitCircle(Q), size = per / 4;
  // Cut edges fray, so small holes are allowed a little more in proportion.
  const ok = Math.min(1.4, 0.5 + size * 0.012); if (O && O.r < size * 0.8 && rms(Q.map(p => dist(p, O.c) - O.r)) < Math.min(ok, 0.12 * O.r) ) return { type: 'circle', c: O.c, r: O.r };
  let mx = 0, my = 0, a = 0, b = 0, d = 0; const A = areaOf(Q); Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], k = cross(p, q); mx += (p[0] + q[0]) * k; my += (p[1] + q[1]) * k; }); mx /= 6 * A; my /= 6 * A;
  for (const p of Q) { const u = p[0] - mx, v = p[1] - my; a += u * u; b += u * v; d += v * v; } let t = 0.5 * Math.atan2(2 * b, a - d); const g = Math.round(t / rad / 90) * 90, near = ANGLES.flatMap(v => [v, -v]).reduce((p, q) => Math.abs(q - t / rad) < Math.abs(p - t / rad) ? q : p);
  let best = null; for (const th of new Set([g * rad, near * rad, t])) {
    const C = Math.cos(th), S = Math.sin(th), U = Q.map(p => [C * (p[0] - mx) + S * (p[1] - my), -S * (p[0] - mx) + C * (p[1] - my)]), ex = k => { const v = U.map(p => p[k]); return [pct(v, 0.02), pct(v, 0.98)]; }, X = ex(0), Y = ex(1);
    let q = [X[0], X[1], Y[0], Y[1], Math.min(X[1] - X[0], Y[1] - Y[0]) / 4]; const miss = ([x0, x1, y0, y1, r]) => { const w = (x1 - x0) / 2, h = (y1 - y0) / 2; if (r < 0 || r > Math.min(w, h) + 1e-6) return 1e9; let s = 0; for (const p of U) { const u = Math.abs(p[0] - (x0 + x1) / 2) - w + r, v = Math.abs(p[1] - (y0 + y1) / 2) - h + r, e = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - r; s += Math.min(e * e, 9); } return Math.sqrt(s / U.length); };
    let m = miss(q); for (let st = 2; st > 0.04; st /= 2) for (let go = true; go;) { go = false; for (let k = 0; k < 5; k++) for (const s of [st, -st]) { const v = [...q]; v[k] += s; const e = miss(v); if (e < m - 1e-6) { m = e; q = v; go = true; } } }
    if (!best || m < best.m - 0.08) best = { m, q, C, S };
  }
  const free = fitPath(B); if (best.m > ok || best.m > free.rms + 0.2) return { type: 'poly', pts: free.pts, rms: free.rms };
  let [x0, x1, y0, y1, r] = best.q; const w = x1 - x0, h = y1 - y0, lim = Math.min(w, h) / 2; if (r > lim * 0.7) r = lim; else if (r < 5) r = 0;
  const k = Math.tan(Math.PI / 8), full = r === lim, P = r === 0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : full && w >= h ? [[x0 + r, y0], [x1 - r, y0, 1], [x1 - r, y1], [x0 + r, y1, 1]] : full ? [[x0, y0 + r, 1], [x1, y0 + r], [x1, y1 - r, 1], [x0, y1 - r]] : [[x0 + r, y0], [x1 - r, y0, k], [x1, y0 + r], [x1, y1 - r, k], [x1 - r, y1], [x0 + r, y1, k], [x0, y1 - r], [x0, y0 + r, k]];
  return { type: 'poly', pts: P.map(p => [best.C * p[0] - best.S * p[1] + mx, best.S * p[0] + best.C * p[1] + my, p[2] || 0]), rms: best.m };
}
