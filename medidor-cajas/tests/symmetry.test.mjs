// node tests/symmetry.test.mjs  Symmetry of noisy, slightly distorted outlines
import { symmetric, symmetricHoles } from '../js/symmetry.js'; import { fitPath, flatten, resample, toPath } from '../js/shape.js'; let bad = 0, seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; }, miss = (P, Q) => Math.max(...P.map(p => toPath(Q, p)));
const half = [[110, 0], [330, 0, -1], [370, 0], [590, 0], [590, 80], [700, 80], [700, 320], [590, 320], [590, 400], [370, 400, -1], [330, 400], [110, 400], [110, 320], [0, 320], [0, 80], [110, 80]]; // half-round notches on the middle line
const cut = (P, i, ...q) => [...P.slice(0, i), ...q, ...P.slice(i + 1)];
const CASES = [['tray', half, 'auto', 'xy'], ['glue tab on one side', cut(half, 5, [700, 80], [730, 100], [730, 300]), 'auto', 'y'], ['one flap longer', cut(cut(half, 0, [110, -30]), 3, [590, -30]).flatMap(p => p[2] && p[1] === 0 ? [[330, -30, -1]] : p[0] === 370 && p[1] === 0 ? [[370, -30]] : [p]), 'auto', 'x'],
  ['a 30 degree cut on one corner', cut(cut(half, 6), 5, [640, 80], [700, 114.6]), 'auto', 'none'], ['no symmetry', [[0, 0], [400, 0], [400, 200], [250, 200], [250, 300], [0, 300]], 'auto', 'none'], ['tray, switched off', half, 'none', 'none'], ['tray, left and right only', half, 'x', 'x'], ['chosen against the photo', cut(half, 5, [700, 80], [712, 100], [712, 300]), 'xy', 'xy']];
for (const [name, P, mode, want] of CASES) {
  const D = resample(flatten(P), 1).map(([x, y]) => [x * 1.003 + (x > 500 ? 2 : 0) * (x - 500) / 200 + rnd() * 0.8, y + rnd() * 0.8]);
  const merge = (A, o) => A.map(p => { const v = [p, ...o.map(B => B.reduce((m, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < m[0] ? [d, q] : m; }, [5, p])[1])]; return [0, 1].map(k => v.reduce((s, q) => s + q[k], 0) / v.length); });
  const r = symmetric(D, mode, B => fitPath(B), merge), F = flatten(r.pts); let exact = 0; if (r.mode !== 'none') for (const k of [['x', 0], ['y', 1]]) if (r.mode.includes(k[0])) exact = Math.max(exact, miss(F.map(p => p.map((v, i) => i === k[1] ? 2 * r.axes[i] - v : v)), F));
  const off = Math.max(miss(flatten(P), F), miss(F, flatten(P))), ok = r.mode === want && exact < 1e-3 && off < (name.startsWith('chosen') ? 99 : 5) && r.pts.length <= P.length + 2; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, '->', r.mode, 'mirror error', exact.toExponential(1), 'off', off.toFixed(2), 'points', r.pts.length + '/' + P.length);
}
const C = (x, y, r) => ({ type: 'circle', c: [x, y], r }), near = (H, x, y) => H.some(h => Math.hypot(h.c[0] - x, h.c[1] - y) < 0.01), say = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
let H = symmetricHoles([C(51, 40, 10), C(149, 41, 12), C(50, 59, 11)], 'xy', [100, 50], false); say('cutout seen in 3 of 4 places is completed', H.length === 4 && H.every(h => Math.abs(h.r - 11) < 0.01) && near(H, 200 - H[0].c[0], H[0].c[1]));
say('cutout seen once stays alone', symmetricHoles([C(51, 40, 10)], 'xy', [100, 50], false).length === 1); say('unless the symmetry was chosen', symmetricHoles([C(51, 40, 10)], 'xy', [100, 50], true).length === 4); H = symmetricHoles([C(101, 51, 10)], 'xy', [100, 50], false); say('one in the middle is centred', H.length === 1 && near(H, 100, 50));
process.exit(bad ? 1 : 0);
