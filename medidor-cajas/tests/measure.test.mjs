// node tests/measure.test.mjs  (needs python3 with numpy + opencv-python-headless)
import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { measure, checkPhoto, size, uncertainty, autoCreases } from '../js/pipeline.js';
const here = dirname(fileURLToPath(import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'box-')); let bad = 0;
const CASES = [[1, 1, 14], [2, 1, 5], [3, 1, 24], [4, 4, 14], [5, 2, 18], [1, 1, 14, 0.744], [6, 1, 12, 0.5], [7, 1, 14, 1, 'wood'], /* a plank joint may nick the outline: only sizes are checked */ [8, 1, 10, 0.744, 'light'],
  // card printed 0.6 % small with 0.12 mm of ink spread (measured by the user), and a paper card
  [1, 1, 14, 1, '', [0.994, 0.12, 1]], [4, 4, 14, 1, '', [0.994, 0.12, 1]], [2, 1, 5, 1, '', [1, 0, 0]], [1, 1, 14, 1, '', [1, 0, 1], 4], [1, 1, 14, 1, '', [1, 0, 1], 2.5]], only = process.argv[2];
if (!only) { // run every case in its own process, at the same time
  const { spawn } = await import('node:child_process');
  const codes = [], next = CASES.map((_, i) => i); // three at a time: each one needs over 1 GB to render
  await Promise.all([0, 1, 2].map(async () => { while (next.length) { const i = next.shift(); codes.push(await new Promise(r => spawn(process.execPath, [fileURLToPath(import.meta.url), String(i)], { stdio: 'inherit' }).on('exit', r))); } }));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
for (const [seed, n, tilt, scale = 1, floor = '', print = [1, 0, 1], blur = 0] of [CASES[only]]) {
  const f = join(dir, `${seed}.jpg`), truth = JSON.parse(execFileSync('python3', [join(here, 'render.py'), f, seed, n, tilt, floor, print.join()]));
  const [w, h] = execFileSync('python3', ['-c', 'import cv2,sys;i=cv2.cvtColor(cv2.resize(cv2.imread(sys.argv[1]),None,fx=float(sys.argv[3]),fy=float(sys.argv[3]),interpolation=cv2.INTER_AREA) if not float(sys.argv[4]) else cv2.GaussianBlur(cv2.imread(sys.argv[1]),(0,0),float(sys.argv[4])),cv2.COLOR_BGR2RGBA);i.tofile(sys.argv[2]);print(i.shape[1],i.shape[0])', f, f + '.raw', scale, blur]).toString().split(' ').map(Number);
  const t0 = Date.now(), im = { data: new Uint8ClampedArray(readFileSync(f + '.raw')), width: w, height: h }, m = measure(im, { frames: Object.fromEntries([0, 1, 2, 3].map(i => [i, [(80 + 2 * print[1]) * print[0], (50 + 2 * print[1]) * print[0]]])), thickness: print[2] });
  if (!m.poly) { console.log('FAIL', seed, m.error, m.seg?.tolerance); bad++; continue; }
  const s = size(m.poly), u = uncertainty(m, s.w, s.h), P = m.poly;
  const worst = Math.max(...truth.poly.map(p => Math.min(...P.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
  const C = checkPhoto(im, m), chk = Math.abs(C[0].value - truth.tilt) < 1.5 && C.at(-1).level === (blur > 3 ? 2 : blur ? 1 : 0);
  const ok = chk && Math.abs(s.w - truth.w) < (blur ? u[0] : 2.5) && Math.abs(s.h - truth.h) < (blur ? u[1] : 2.5) && (floor === 'wood' || P.length === truth.poly.length) && worst < (blur ? 8 : 3) && m.cards.length === n; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify({ cards: m.cards.length, tilt, scale, floor, print, check: C.map(c => `${c.id}${c.dir ? ' ' + c.dir : ''} ${c.value.toFixed(1)} L${c.level}`).join(', '), realTilt: truth.tilt.toFixed(1), height: Math.round(m.solve.height), w: s.w.toFixed(2), h: s.h.toFixed(2), truth: [truth.w, truth.h], est: u.map(v => v.toFixed(2)), verts: `${P.length}/${truth.poly.length}`, worstVertex: worst.toFixed(2), creases: autoCreases(P).length, tol: m.seg.tolerance, k1: m.solve.cam.k1.toFixed(4), ms: Date.now() - t0 }));
  if (process.env.DUMP) console.log(JSON.stringify(autoCreases(P).map(l => l.flat().map(Math.round))));
  if (process.env.DUMP) console.log(P.map(p => p.map(v => v.toFixed(1)).join(',')).join('  '));
}
process.exit(bad ? 1 : 0);
