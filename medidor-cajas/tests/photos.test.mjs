// node tests/photos.test.mjs  A die-cut tray with curves, angles and cutouts, from one photo and from several (needs python3 with numpy + opencv-python-headless)
import { execFile } from 'node:child_process'; import { mkdtempSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { promisify } from 'node:util';
import { measure, size, uncertainty } from '../js/pipeline.js'; import { flatten, toPath } from '../js/shape.js';
const run = promisify(execFile), here = fileURLToPath(new URL('.', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'tray-')); let bad = 0;
const VIEWS = ['6,3,3,0,0,900', '-9,6,-8,20,-10,950', '12,-10,5,-30,20,980', '3,-13,172,15,10,920']; // the last one from the other side of the box
const shots = []; const jobs = [...VIEWS.map((v, i) => [i, { VIEW: v, TRAY: '1' }]), [4, { VIEW: '5,5,0,0,0,1050' }]];
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const [i, env] = jobs.shift(), f = join(dir, `${i}.jpg`), { stdout } = await run('python3', [join(here, 'render.py'), f, String(i + 1), '1'], { env: { ...process.env, ...env } }); const o = await run('python3', ['-c', 'import cv2,sys;i=cv2.cvtColor(cv2.resize(cv2.imread(sys.argv[1]),None,fx=.744,fy=.744,interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGBA);i.tofile(sys.argv[2]);print(i.shape[1],i.shape[0])', f, f + '.raw']), [width, height] = o.stdout.split(' ').map(Number); shots[i] = { truth: JSON.parse(stdout), data: new Uint8ClampedArray(readFileSync(f + '.raw')), width, height }; } }));
const T = shots[0].truth, ring = h => h.c ? flatten([[h.c[0] - h.r, h.c[1], 1], [h.c[0] + h.r, h.c[1], 1]]) : flatten(h.pts);
function check(name, ids, limit) {
  const t0 = Date.now(), m = measure(ids.map(i => shots[i]), { thickness: 1 }); if (!m.poly) { console.log('FAIL', name, m.error); bad++; return; } const s = size(m.poly), u = uncertainty(m, s.w, s.h);
  // Which way up the drawing comes out depends on the photo shown: compare both.
  const turn = P => P.map(p => [T.w - p[0], T.h - p[1]]), miss = (P, Q) => Math.max(...P.map(p => toPath(Q, p))), flat = flatten(m.poly), way = miss(T.poly, flat) <= miss(turn(T.poly), flat) ? P => P : turn;
  const out = Math.max(miss(way(T.poly), flat), miss(flat, way(T.poly))), found = T.holes.map(h => Math.min(99, ...m.holes.map(q => Math.max(miss(way(h), ring(q)), miss(ring(q), way(h)))))), used = ids.filter(i => i < 4).length;
  const ok = out < limit && Math.max(...found) < limit && m.holes.length === T.holes.length && m.poly.length <= T.corners + 1 && m.used.length === used && (used === ids.length || m.skipped[0].why === 'other'); if (!ok) bad++;
  const gap = Math.min(...[m.poly, ...m.holes.filter(h => h.pts).map(h => h.pts)].flatMap(P => P.map((p, i) => Math.hypot(p[0] - P[(i + 1) % P.length][0], p[1] - P[(i + 1) % P.length][1])))); if (gap < 2.9) { bad++; console.log('FAIL points closer than 3 mm', gap); }
  console.log(ok ? 'ok  ' : 'FAIL', name, `${s.w.toFixed(2)} x ${s.h.toFixed(2)} (${T.w} x ${T.h}) est ${u.map(v => v.toFixed(2))} | points ${m.poly.length}/${T.corners}, arcs ${m.poly.filter(p => p[2]).length} | outline off by ${out.toFixed(2)} | cutouts ${found.map(v => v.toFixed(1)).join(' ')} (${m.holes.length}: ${m.holes.map(h => h.type[0] + (h.pts?.length || '')).join(' ')}) | used ${m.used} shown ${m.shown} | ${Date.now() - t0} ms`);
}
for (const i of [0, 1, 2, 3]) check(`photo ${i + 1} alone`, [i], 2); check('photos 1 to 4', [0, 1, 2, 3], 1.5); check('photos 3, 4 and another box', [2, 3, 4], 1.8);
process.exit(bad ? 1 : 0);
