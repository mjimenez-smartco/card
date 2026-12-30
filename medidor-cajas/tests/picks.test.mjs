// node tests/picks.test.mjs [case]  Floor check and include/exclude picks (needs python3 with numpy + opencv-python-headless)
import { execFileSync, spawn } from 'node:child_process'; import { mkdtempSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { measure, size } from '../js/pipeline.js';
const here = fileURLToPath(new URL('.', import.meta.url)), purple = '150,60,110';
// [name, render env, floor, first run's options, picks [X, Y mm, keep], expected width x height after the first run (null = not checked) and after the picks]
const CASES = [
  ['purple panel, automatic', { PANEL: purple }, '', {}, [], [1032, 384]],
  ['purple panel, wood floor', { PANEL: purple }, 'wood', {}, [], [1032, 384]],
  ['purple panel, include', { PANEL: purple }, '', { auto: false }, [[930, 190, true]], null, [1032, 384]],
  // So close to the floor's gray that the panel and each of its flaps need their own click, and the outline is rougher: check the flaps' outer corners.
  ['gray panel close to the floor, include', { PANEL: '150,150,150' }, '', { auto: false }, [[930, 190, true], [930, 50, true], [930, 335, true]], null, [1032, 384]],
  ['white panel, automatic', { PANEL: '235,238,238' }, '', {}, [], [1032, 384]],
  ['purple thing against the box, exclude', { OBJECT: purple }, '', {}, [[470, 420, false]], null, [1032, 384]],
  ['clicks on the floor and on the card’s board change nothing', {}, '', {}, [[300, 405, true], [300, 190, false]], [1032, 384], [1032, 384]],
];
if (!process.argv[2]) {
  const next = CASES.map((_, i) => i), codes = [];
  await Promise.all([0, 1, 2].map(async () => { while (next.length) { const i = next.shift(); codes.push(await new Promise(r => spawn(process.execPath, [fileURLToPath(import.meta.url), String(i)], { stdio: 'inherit' }).on('exit', r))); } }));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const [name, env, floor, first, clicks, a, b] = CASES[process.argv[2]], f = join(mkdtempSync(join(tmpdir(), 'pick-')), 'p.jpg');
const truth = JSON.parse(execFileSync('python3', [join(here, 'render.py'), f, 1, 1, 10, floor], { env: { ...process.env, ...env } }));
const [w, h] = execFileSync('python3', ['-c', 'import cv2,sys;i=cv2.cvtColor(cv2.imread(sys.argv[1]),cv2.COLOR_BGR2RGBA);i.tofile(sys.argv[2]);print(i.shape[1],i.shape[0])', f, f + '.raw']).toString().split(' ').map(Number);
const im = { data: new Uint8ClampedArray(readFileSync(f + '.raw')), width: w, height: h }, t0 = Date.now(), near = (m, e) => { const s = size(m.poly); return Math.abs(s.w - e[0]) < 2.5 && Math.abs(s.h - e[1]) < 2.5; }, say = m => { const s = m.poly && size(m.poly); return s ? `${s.w.toFixed(1)} x ${s.h.toFixed(1)} (${m.poly.length}/${truth.poly.length} pts) pick:${m.seg.pick}` : 'no outline'; };
let m = measure(im, { thickness: 1, ...first }), ok = !a || near(m, a), log = [say(m) + ` ${Date.now() - t0} ms`]; const picks = [];
for (const [X, Y, keep] of clicks) { const [x, y] = m.toPx(X, Y); picks.push({ x, y, keep }); m = measure(im, { thickness: 1, ...first, picks }); log.push(say(m)); }
if (b) ok &&= near(m, b); if (/panel.*include/.test(name)) ok &&= [[1032, 0], [1032, 384], [839, 0], [839, 384]].every(c => m.poly.some(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < 3)); else if (!floor) ok &&= m.poly.length === truth.poly.length; console.log(ok ? 'ok  ' : 'FAIL', name, '|', log.join(' -> ')); process.exit(ok ? 0 : 1);
