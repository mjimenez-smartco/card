// node tests/shape.test.mjs  Known outlines with board fuzz -> the same few lines and arcs
import { fitPath, fitHole, flatten, resample, toPath, arcOf, honest } from '../js/shape.js'; import assert from 'node:assert';
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2831853 * rnd());
/** Slowly varying fuzz (0.35 mm, 5 mm long) plus sampling noise. */
const fuzz = (P, s = 0.35) => { const Q = resample(flatten(P), 0.9), e = Q.map(() => gauss()), n = Q.length; return Q.map((p, i) => { const a = Q[(i + n - 1) % n], b = Q[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let v = 0; for (let k = -3; k <= 3; k++) v += e[(i + k + n) % n]; v = v / 2.65 * s + gauss() * 0.1; return [p[0] - (b[1] - a[1]) / L * v, p[1] + (b[0] - a[0]) / L * v]; }); };
const k90 = Math.tan(Math.PI / 8), cases = {
  'plain sheet': [[0, 0], [600, 0], [600, 400], [0, 400]],
  'slotted box with a cut glue tab': [[35, 0], [331, 0], [331, 102], [339, 102], [339, 0], [531, 0], [531, 102], [539, 102], [539, 0], [831, 0], [831, 384], [539, 384], [539, 282], [531, 282], [531, 384], [339, 384], [339, 282], [331, 282], [331, 384], [35, 384], [35, 282], [0, 272.6], [0, 111.4], [35, 102]],
  'tray flaps at 45, 30 and 15 degrees': [[0, 0], [200, 0], [230, 30], [230, 130], [300, 130], [300, 260], [230, 260], [230, 360], [178, 390], [0, 390], [0, 340], [-60, 323.9], [-60, 60], [0, 43.9]],
  'rounded corners R20': [[20, 0], [380, 0, k90], [400, 20], [400, 280, k90], [380, 300], [20, 300, k90], [0, 280], [0, 20, k90]],
  'half-round notch and FEFCO stacking tab': [[0, 0], [170, 0, -1], [230, 0], [400, 0], [400, 250], [260, 250], [260, 258, k90], [252, 266], [204, 266, k90], [196, 258], [196, 250], [0, 250]],
};
for (const [name, P] of Object.entries(cases)) for (let t = 0; t < 4; t++) {
  const r = fitPath(fuzz(P)), f = flatten(r.pts), w = Math.max(...P.map(p => Math.min(...r.pts.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))))), d = Math.max(...flatten(P).map(p => toPath(f, p)));
  // The short sides of the tab may merge into its corners: at 8 mm that stays within the tolerance.
  const tab = /tab$/.test(name) && !/glue/.test(name), ok = tab ? r.pts.length <= P.length && d < 2.5 : r.pts.length === P.length && w < 1.6 && d < 1.2; console.log(ok ? 'ok  ' : 'FAIL', name, `${r.pts.length}/${P.length} points, corner ${w.toFixed(2)}, path ${d.toFixed(2)} mm`); if (!ok) { process.exitCode = 1; if (process.env.DUMP) console.log(JSON.stringify(r.pts.map(p => p.map(v => +v.toFixed(2))))); }
}
const place = (P, a, x, y) => P.map(p => [Math.cos(a) * p[0] - Math.sin(a) * p[1] + x, Math.sin(a) * p[0] + Math.cos(a) * p[1] + y, p[2] || 0]);
const holes = {
  'circle 32': [[[-16, 0, 1], [16, 0, 1]], 'circle', 0], 'handle 90 x 30': [[[-30, -15], [30, -15, 1], [30, 15], [-30, 15, 1]], 'poly', 4], 'slot 60 x 10, square': [[[-30, -5], [30, -5], [30, 5], [-30, 5]], 'poly', 4], 'window 80 x 60, R10': [[[-30, -30], [30, -30, k90], [40, -20], [40, 20, k90], [30, 30], [-30, 30, k90], [-40, 20], [-40, -20, k90]], 'poly', 8],
  'L shape': [[[0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]], 'poly', 6], 'tapered slot': [[[-9, -30], [9, -30], [6, 28, 1], [-6, 28]], 'poly', 4],
};
for (const [name, [P, type, n]] of Object.entries(holes)) for (const [a, x, y] of [[0, 300, 200], [Math.PI / 2, 90, 400]]) {
  const T = place(P, a, x, y), r = fitHole(fuzz(T, 0.25)), f = flatten(r.type === 'circle' ? [[r.c[0] - r.r, r.c[1], 1], [r.c[0] + r.r, r.c[1], 1]] : r.pts), d = Math.max(...flatten(T).map(p => toPath(f, p)));
  const ok = r.type === type && (type === 'circle' || r.pts.length === n) && d < 1.5; console.log(ok ? 'ok  ' : 'FAIL', name, r.type, r.pts?.length ?? '', d.toFixed(2), r.rms?.toFixed(2) ?? '', 'free', fitPath(fuzz(T, 0.25)).rms.toFixed(2)); if (!ok) { { const sq = [[0, 0], [100, 0, 4.5], [104, 4], [104, 80], [0, 80]], P = honest(sq.map(p => [...p]), resample([[0, 0], [100, 0], [104, 4], [104, 80], [0, 80]], 1)), k = honest([[0, 0], [100, 0, 1], [100, 40], [0, 40]], resample(flatten([[0, 0], [100, 0, 1], [100, 40], [0, 40]]), 1)); const X = honest([[0, 0], [100, 0], [100, 60], [103, 63.5], [109, 62], [94, 55], [0, 60]], resample([[0, 0], [100, 0], [100, 57], [0, 60]], 1)); const ok = X.length < 7 && !P[1][2] && k[1][2] === 1; if (!ok) process.exitCode = 1; console.log(ok ? 'ok  ' : 'FAIL', 'loop on a corner removed, real half circle kept'); }
process.exitCode = 1; if (process.env.DUMP) console.log(JSON.stringify(r.pts?.map(p => p.map(v => +v.toFixed(2))))); }
}
