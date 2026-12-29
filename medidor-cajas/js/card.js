// Reference card: geometry shared by the detector, the STL and the printable PDF.
// Units: mm, whole numbers only so a printed card is easy to check: black frame 80 x 50, 5 wide; squares 10 x 10.
// Origin at the top-left corner of the card, x right, y down.
export const CARD = { w: 84, h: 54, r: 3, margin: 2, band: 5, quiet: 5, cols: 6, rows: 3, base: 0.6, ink: 0.4 };
// The 2026-12 redesign (84 x 54 card, 80 x 50 frame) uses new codes so that older 85.6 mm prints are not read at the wrong scale.
export const CODES = ['011101111001000011', '000110000000101111', '110111011101001101', '000001010011111010'];
// Only CODES[0] is printed now: every card is identical, and several can share a photo. The rest stay readable for cards already printed.

/** Typical flute pitch, mm (47, 39 and 90 flutes per foot). Mills vary by a few percent. */
export const FLUTES = { B: 304.8 / 47, C: 304.8 / 39, E: 304.8 / 90 };
/** Flute from the number of flutes counted along the 80 mm frame, or null when it is not clear-cut. */
export function fluteFromCount(n) {
  const [k, e] = Object.entries(FLUTES).map(([k, p]) => [k, Math.abs(n * p / (CARD.w - 2 * CARD.margin) - 1)]).sort((a, b) => a[1] - b[1])[0];
  return e < 0.07 ? k : null;
}

/** Nominal outer size of the black frame: the part that sets the scale, and what the user measures. */
export const FRAME = { w: CARD.w - 2 * CARD.margin, h: CARD.h - 2 * CARD.margin };

const { w, h, margin: m, band: b, quiet: q, cols, rows } = CARD;
export const OUTER = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]];
export const INNER = [[m + b, m + b], [w - m - b, m + b], [w - m - b, h - m - b], [m + b, h - m - b]];
const gx = m + b + q, gy = m + b + q, cw = (w - 2 * gx) / cols, ch = (h - 2 * gy) / rows;
export const cellRect = i => [gx + (i % cols) * cw, gy + Math.floor(i / cols) * ch, cw, ch];

const inkRects = () => {
  const r = [[m, m, w - 2 * m, b], [m, h - m - b, w - 2 * m, b], [m, m + b, b, h - 2 * m - 2 * b], [w - m - b, m + b, b, h - 2 * m - 2 * b]];
  [...CODES[0]].forEach((c, i) => c === '1' && r.push(cellRect(i)));
  return r;
};

/** Back of the card, as seen from the back: one comb per flute, 1 mm marks at the flute pitch, starting at the card's edge. */
function gaugeRects() {
  const out = [], T = 6, comb = (len, p, put) => { const n = Math.floor((len - 12) / p), o = (len - n * p) / 2; for (let i = 0; i <= n; i++) put(o + i * p - 0.5); };
  comb(w, FLUTES.C, x => out.push([x, 0, 1, T])); comb(w, FLUTES.B, x => out.push([x, h - T, 1, T])); comb(h, FLUTES.E, y => out.push([0, y, T, 1]));
  // Letters 5 x 8 mm out of bars that never touch by a corner alone, which would break the mesh.
  const bars = { C: [[0, 0, 5, 1.4], [0, 1.4, 1.4, 5.2], [0, 6.6, 5, 1.4]], E: [[0, 0, 5, 1.4], [0, 1.4, 1.4, 5.2], [1.4, 3.3, 3, 1.4], [0, 6.6, 5, 1.4]], B: [[0, 0, 4.4, 1.4], [0, 1.4, 1.4, 5.2], [1.4, 3.3, 3, 1.4], [0, 6.6, 4.4, 1.4], [3.6, 0.7, 1.4, 3], [3.6, 4.3, 1.4, 3]] };
  for (const [k, x, y] of [['C', w / 2 - 2.5, 10], ['B', w / 2 - 2.5, h - 18], ['E', 10, h / 2 - 4]]) for (const [a, c, d, e] of bars[k]) out.push([x + a, y + c, d, e]);
  return out;
}
export const gaugePath = () => gaugeRects().map(([x, y, a, c]) => `M${x} ${y}h${a}v${c}h${-a}z`).join('');

/** SVG path data of the black areas, for on-screen previews. */
export const cardPath = () => inkRects().map(([x, y, a, c]) => `M${x} ${y}h${a}v${c}h${-a}z`).join('');

/** Watertight mesh of rects minus holes between z0 and z1 (y flipped so the top view is not mirrored). */
function boxMesh(rects, z0, z1, holes = []) {
  const all = [...rects, ...holes], has = (R, x, y) => R.some(r => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]), uniq = a => [...new Set(a.map(v => +v.toFixed(4)))].sort((p, r) => p - r);
  const xs = uniq(all.flatMap(r => [r[0], r[0] + r[2]])), ys = uniq(all.flatMap(r => [h - r[1], h - r[1] - r[3]]));
  const on = (i, j) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const x = (xs[i] + xs[i + 1]) / 2, y = h - (ys[j] + ys[j + 1]) / 2;
    return has(rects, x, y) && !has(holes, x, y);
  };
  const t = [], quad = (p, r, s, u) => t.push([p, r, s], [p, s, u]);
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (!on(i, j)) continue;
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
    if (!on(i, j - 1)) quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!on(i, j + 1)) quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
    if (!on(i - 1, j)) quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
    if (!on(i + 1, j)) quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  }
  return t;
}

/** Rounded rectangle (or disc, when it is 2r wide) from z0 to z1. */
function slab(x0, y0, x1, y1, z0, z1) {
  const pts = [], r = CARD.r, N = 12;
  [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2], [x1 - r, y0 + r, 3]].forEach(([cx, cy, k]) => {
    for (let i = 0; i <= N; i++) { const a = (k + i / N) * Math.PI / 2, p = [cx + r * Math.cos(a), cy + r * Math.sin(a)], q = pts.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) pts.push(p); }
  });
  if (Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1e-6) pts.pop();
  const t = [], c = [(x0 + x1) / 2, (y0 + y1) / 2];
  pts.forEach((p, i) => {
    const n = pts[(i + 1) % pts.length];
    t.push([[...c, z1], [...p, z1], [...n, z1]], [[...c, z0], [...n, z0], [...p, z0]], [[...p, z0], [...n, z0], [...n, z1]], [[...p, z0], [...n, z1], [...p, z1]]);
  });
  return t;
}
/** White body. The comb is left out of the first 0.2 mm layer; the pieces overlap and slicers join them. */
function baseMesh(z1) {
  const g = 0.2, d = 2 * CARD.r, k = CARD.r + 0.1, /* clear of the corner discs' own edges, so no edge is shared by two shells */ holes = gaugeRects().map(([x, y, a, c]) => [w - x - a, y, a, c]);
  return [...slab(0, 0, w, h, g, z1), ...boxMesh([[k, 0, w - 2 * k, h], [0, k, w, h - 2 * k]], 0, g + 0.1, holes), ...[0, w - d].flatMap(x => [0, h - d].flatMap(y => slab(x, y, x + d, y + d, 0, g + 0.1)))];
}

/** Binary STL. part: 'full' (one piece, filament swap), 'base' or 'ink' (two-colour printers). */
export function cardSTL(part = 'full') {
  const { base, ink } = CARD;
  const tris = part === 'base' ? baseMesh(base) : part === 'ink' ? boxMesh(inkRects(), base, base + ink)
    : [...baseMesh(base), ...boxMesh(inkRects(), base - 0.2, base + ink)];
  const buf = new ArrayBuffer(84 + tris.length * 50), v = new DataView(buf);
  v.setUint32(80, tris.length, true);
  let o = 84;
  for (const [p, r, s] of tris) {
    const u = r.map((c, i) => c - p[i]), k = s.map((c, i) => c - p[i]);
    const n = [u[1] * k[2] - u[2] * k[1], u[2] * k[0] - u[0] * k[2], u[0] * k[1] - u[1] * k[0]], L = Math.hypot(...n) || 1;
    for (const f of [...n.map(c => c / L), ...p, ...r, ...s]) { v.setFloat32(o, f, true); o += 4; }
    o += 2;
  }
  return buf;
}

/** Letter-size PDF at 1:1 with three identical cards and the flute gauge, to try the app before 3D printing. */
export function cardPDF() {
  const k = 72 / 25.4, H = 279.4, f = n => (n * k).toFixed(3), out = [];
  for (let id = 0; id < 4; id++) {
    const ox = 18 + (id % 2) * 95, oy = 25 + Math.floor(id / 2) * 65;
    out.push('0.7 G 0.3 w', `${f(ox)} ${f(H - oy - h)} ${f(w)} ${f(h)} re S`, '0 g');
    for (const [x, y, a, c] of id < 3 ? inkRects() : gaugeRects()) out.push(`${f(ox + x)} ${f(H - oy - y - c)} ${f(a)} ${f(c)} re f`);
    if (id === 3) out.push(`BT /F 8 Tf ${f(ox)} ${f(H - oy + 1.5)} Td (Flauta / flute) Tj ET`);
  }
  const y = H - 170;
  out.push('0 G 0.5 w', `${f(18)} ${f(y)} m ${f(118)} ${f(y)} l S`, `${f(18)} ${f(y - 3)} m ${f(18)} ${f(y + 3)} l S`, `${f(118)} ${f(y - 3)} m ${f(118)} ${f(y + 3)} l S`,
    `BT /F 10 Tf ${f(18)} ${f(y - 9)} Td (100 mm - print at 100% / imprimir al 100%) Tj ET`,
    `BT /F 10 Tf ${f(18)} ${f(y - 15)} Td (Black frame / marco negro: ${FRAME.w} x ${FRAME.h} mm) Tj ET`);
  const s = out.join('\n');
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>/ViewerPreferences<</PrintScaling/None>>>>',
    `<</Length ${s.length}>>\nstream\n${s}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  objs[0] = '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>';
  objs[2] = objs[2].replace('/ViewerPreferences<</PrintScaling/None>>', '');
  let pdf = '%PDF-1.4\n'; const at = [];
  objs.forEach((x, i) => { at.push(pdf.length); pdf += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const xr = pdf.length;
  return pdf + `xref\n0 6\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;
}
