// Drawing -> DXF (AutoCAD R2000, real size, y up) and SVG.
import { HEAD, TAIL, OWNER } from './dxf-template.js';
import { size } from './pipeline.js';
import { arcOf, flatten } from './shape.js';

export const extent = shapes => size(shapes.flatMap(s => s.type === 'circle' ? [[s.c[0] - s.r, s.c[1] - s.r], [s.c[0] + s.r, s.c[1] + s.r]] : s.type === 'poly' ? flatten(s.pts) : s.pts));

/** shapes: { type: 'poly'|'line'|'circle', layer: 'CUT'|'CREASE', pts | c, r } in mm, y down. A poly point may carry a bulge, [x, y, b]: the piece that starts there is an arc. */
export function toDXF(shapes, { inches = false, dims = false, note = '' } = {}) {
  const b = extent(shapes), k = inches ? 1 / 25.4 : 1, f = v => (Math.round(v * k * 1e6) / 1e6).toFixed(6), X = x => f(x - b.x0), Y = y => f(b.y0 + b.h - y);
  let handle = 0x1000; const out = [], add = (type, layer, cls, ...g) => out.push(0, type, 5, (handle++).toString(16).toUpperCase(), 330, OWNER, 100, 'AcDbEntity', 8, layer, 100, cls, ...g);
  const line = (l, p, q) => add('LINE', l, 'AcDbLine', 10, X(p[0]), 20, Y(p[1]), 30, '0.0', 11, X(q[0]), 21, Y(q[1]), 31, '0.0');
  for (const s of shapes) {
    if (s.type === 'line') line(s.layer, ...s.pts);
    else if (s.type === 'circle') add('CIRCLE', s.layer, 'AcDbCircle', 10, X(s.c[0]), 20, Y(s.c[1]), 30, '0.0', 40, f(s.r));
    else add('LWPOLYLINE', s.layer, 'AcDbPolyline', 90, s.pts.length, 70, 1, ...s.pts.flatMap(p => [10, X(p[0]), 20, Y(p[1]), ...(p[2] ? [42, (-p[2]).toFixed(9)] : [])]));
  }
  if (dims) {
    const o = Math.max(b.w, b.h) * 0.04, t = o * 0.5, x1 = b.x0 + b.w, y1 = b.y0 + b.h, txt = v => (v * k).toFixed(inches ? 3 : 1), L = 'DIMENSIONS';
    const text = (x, y, a, v, raw) => { add('TEXT', L, 'AcDbText', 10, X(x), 20, Y(y), 30, '0.0', 40, f(t), 1, raw ? v : txt(v), 50, a, 72, 1, 11, X(x), 21, Y(y), 31, '0.0'); out.push(100, 'AcDbText'); };
    line(L, [b.x0, y1 + o], [x1, y1 + o]); line(L, [b.x0, y1 + o * .5], [b.x0, y1 + o * 1.3]); line(L, [x1, y1 + o * .5], [x1, y1 + o * 1.3]); text(b.x0 + b.w / 2, y1 + o * 1.8, 0, b.w);
    if (note) text(b.x0 + b.w / 2, y1 + o * 2.8, 0, note, true);
    line(L, [b.x0 - o, b.y0], [b.x0 - o, y1]); line(L, [b.x0 - o * .5, b.y0], [b.x0 - o * 1.3, b.y0]); line(L, [b.x0 - o * .5, y1], [b.x0 - o * 1.3, y1]); text(b.x0 - o * 1.3, b.y0 + b.h / 2, 90, b.h);
  }
  let body = ''; for (let i = 0; i < out.length; i += 2) body += `${String(out[i]).padStart(3)}\n${out[i + 1]}\n`;
  return HEAD.replace('@W@', f(b.w)).replace('@H@', f(b.h)).replace('@U@', inches ? 1 : 4).replace('@M@', inches ? 0 : 1) + body + TAIL;
}

export function toSVG(shapes) {
  const b = extent(shapes), f = v => v.toFixed(3), X = x => f(x - b.x0), Y = y => f(y - b.y0), c = { CUT: '#e00000', CREASE: '#0040ff' };
  const to = (p, q) => { if (!p[2]) return `L${X(q[0])} ${Y(q[1])}`; const a = arcOf(p, q, p[2]); return `A${f(a.r)} ${f(a.r)} 0 ${Math.abs(a.s) > Math.PI ? 1 : 0} ${a.s > 0 ? 1 : 0} ${X(q[0])} ${Y(q[1])}`; };
  const d = ({ pts, type }) => `M${X(pts[0][0])} ${Y(pts[0][1])}` + pts.slice(1).map((q, i) => to(pts[i], q)).join('') + (type === 'poly' ? (pts.at(-1)[2] ? to(pts.at(-1), pts[0]) : '') + 'Z' : '');
  const el = s => s.type === 'circle' ? `<circle cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${f(s.r)}" stroke="${c[s.layer]}"/>` : `<path d="${d(s)}" stroke="${c[s.layer]}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(b.w)}mm" height="${f(b.h)}mm" viewBox="0 0 ${f(b.w)} ${f(b.h)}" fill="none" stroke-width="0.35">\n${shapes.map(el).join('\n')}\n</svg>`;
}
