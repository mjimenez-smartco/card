// node tests/export.test.mjs  (needs python3 with ezdxf + trimesh)
import { execFileSync } from 'node:child_process'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { toDXF, toSVG } from '../js/dxf.js'; import { cardSTL, card3MF, cardPDF, fluteFromCount } from '../js/card.js';
for (const [n, k] of [[10, 'C'], [12, 'B'], [13, 'B'], [11, null], [23, 'E'], [24, 'E'], [16, null]]) if (fluteFromCount(n) !== k) throw new Error(`count ${n}: ${fluteFromCount(n)}`);
const d = mkdtempSync(join(tmpdir(), 'exp-')), S = [{ type: 'poly', layer: 'CUT', pts: [[10, 5], [410, 5], [410, 205], [10, 205]] }, { type: 'line', layer: 'CREASE', pts: [[10, 55], [410, 55]] }, { type: 'circle', layer: 'CUT', c: [100, 100], r: 12.5 }];
// A 40 x 20 slot with round ends, both exits bulging outwards: 40 wide only if the arcs come out on the right side.
const R = [{ type: 'poly', layer: 'CUT', pts: [[10, 0], [30, 0, 1], [30, 20], [10, 20, 1]] }];
writeFileSync(join(d, 'mm.dxf'), toDXF(S, { dims: true, note: 'Flauta C' })); writeFileSync(join(d, 'arc.dxf'), toDXF(R)); writeFileSync(join(d, 'arc.svg'), toSVG(R)); writeFileSync(join(d, 'in.dxf'), toDXF(S, { inches: true })); writeFileSync(join(d, 'c.pdf'), cardPDF());
for (const p of ['full', 'base', 'ink']) writeFileSync(join(d, `${p}.stl`), Buffer.from(cardSTL(p)));
writeFileSync(join(d, 'card.3mf'), Buffer.from(card3MF()));
console.log(execFileSync('python3', ['-c', `
import ezdxf, trimesh, glob, sys, os
d = sys.argv[1]
for n, u, w in (('mm', 4, 400), ('in', 1, 400 / 25.4)):
    x = ezdxf.readfile(f'{d}/{n}.dxf'); a = x.audit(); assert not a.errors and not a.fixes, (a.errors, a.fixes); assert x.header['$INSUNITS'] == u
    m = x.modelspace(); p = m.query('LWPOLYLINE')[0]; xs = [q[0] for q in p.get_points()]; assert abs(max(xs) - min(xs) - w) < 1e-4 and p.closed
    y = m.query('LINE[layer=="CREASE"]')[0].dxf.start.y; assert abs(y - 150 * w / 400) < 1e-4, y
    print(n, [(e.dxftype(), e.dxf.layer) for e in m])
from ezdxf import path as zp, bbox
x = ezdxf.readfile(f'{d}/arc.dxf'); assert not x.audit().errors; p = zp.make_path(x.modelspace().query('LWPOLYLINE')[0]); v = list(p.flattening(0.01)); xs = [q.x for q in v]; ys = [q.y for q in v]; assert abs(max(xs) - 40) < .02 and abs(min(xs)) < .02 and abs(max(ys) - 20) < .02, (min(xs), max(xs), min(ys), max(ys)); assert open(f'{d}/arc.svg').read().count('A10.000') == 2
assert [e.dxf.text for e in ezdxf.readfile(f'{d}/mm.dxf').modelspace().query('TEXT')].count('Flauta C') == 1
for f in sorted(glob.glob(d + '/*.stl')):
    t = trimesh.load(f); assert t.is_watertight and t.volume > 0, f; print(os.path.basename(f), t.extents.round(2), 'watertight')
g = trimesh.load(d + '/card.3mf').geometry; assert set(g) == {'Blanco', 'Negro'} and all(t.is_watertight for t in g.values()), g
a = trimesh.load(d + '/base.stl'), trimesh.load(d + '/ink.stl'); assert abs(g['Blanco'].volume - a[0].volume) < .01 and abs(g['Negro'].volume - a[1].volume) < .01; assert g['Negro'].bounds[0][2] == 0 and g['Negro'].bounds[1][2] == 1
print('card.3mf two parts, watertight')
`, d]).toString(), d);
