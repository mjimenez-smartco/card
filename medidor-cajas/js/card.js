// Reference card: geometry shared by the detector, the STL and the printable PDF.
// Units: mm, whole numbers only so a printed card is easy to check: black frame 80 x 50, 5 wide; squares 10 x 10.
// Origin at the top-left corner of the card, x right, y down.
export const CARD = { w: 84, h: 54, r: 3, margin: 2, band: 5, quiet: 5, cols: 6, rows: 3, base: 0.6, ink: 0.4 };
// The 2026-12 redesign (84 x 54 card, 80 x 50 frame) uses new codes so that older 85.6 mm prints are not read at the wrong scale.
export const CODES = ['011101111001000011', '000110000000101111', '110111011101001101', '000001010011111010'];
export const NAMES = ['A', 'B', 'C', 'D'];

/** Nominal outer size of the black frame: the part that sets the scale, and what the user measures. */
export const FRAME = { w: CARD.w - 2 * CARD.margin, h: CARD.h - 2 * CARD.margin };

const { w, h, margin: m, band: b, quiet: q, cols, rows } = CARD;
export const OUTER = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]];
export const INNER = [[m + b, m + b], [w - m - b, m + b], [w - m - b, h - m - b], [m + b, h - m - b]];
const gx = m + b + q, gy = m + b + q, cw = (w - 2 * gx) / cols, ch = (h - 2 * gy) / rows;
export const cellRect = i => [gx + (i % cols) * cw, gy + Math.floor(i / cols) * ch, cw, ch];

const inkRects = id => {
  const r = [[m, m, w - 2 * m, b], [m, h - m - b, w - 2 * m, b], [m, m + b, b, h - 2 * m - 2 * b], [w - m - b, m + b, b, h - 2 * m - 2 * b]];
  [...CODES[id]].forEach((c, i) => c === '1' && r.push(cellRect(i)));
  return r;
};

/** SVG path data of the black areas, for on-screen previews. */
export const cardPath = id => inkRects(id).map(([x, y, a, c]) => `M${x} ${y}h${a}v${c}h${-a}z`).join('');

/** Watertight mesh of the black areas between z0 and z1 (y flipped so the top view is not mirrored). */
function inkMesh(id, z0, z1) {
  const rects = inkRects(id), uniq = a => [...new Set(a.map(v => +v.toFixed(4)))].sort((p, r) => p - r);
  const xs = uniq(rects.flatMap(r => [r[0], r[0] + r[2]])), ys = uniq(rects.flatMap(r => [h - r[1], h - r[1] - r[3]]));
  const on = (i, j) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const x = (xs[i] + xs[i + 1]) / 2, y = h - (ys[j] + ys[j + 1]) / 2;
    return rects.some(r => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]);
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

function baseMesh(z1) {
  const pts = [], r = CARD.r, N = 12;
  [[w - r, h - r, 0], [r, h - r, 1], [r, r, 2], [w - r, r, 3]].forEach(([cx, cy, k]) => {
    for (let i = 0; i <= N; i++) { const a = (k + i / N) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  });
  const t = [], c = [w / 2, h / 2];
  pts.forEach((p, i) => {
    const n = pts[(i + 1) % pts.length];
    t.push([[...c, z1], [...p, z1], [...n, z1]], [[...c, 0], [...n, 0], [...p, 0]], [[...p, 0], [...n, 0], [...n, z1]], [[...p, 0], [...n, z1], [...p, z1]]);
  });
  return t;
}

/** Binary STL. part: 'full' (one piece, filament swap), 'base' or 'ink' (two-colour printers). */
export function cardSTL(id, part = 'full') {
  const { base, ink } = CARD;
  const tris = part === 'base' ? baseMesh(base) : part === 'ink' ? inkMesh(id, base, base + ink)
    : [...baseMesh(base), ...inkMesh(id, base - 0.2, base + ink)];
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

/** Letter-size PDF with the four cards at 1:1, to try the app before 3D printing. */
export function cardPDF() {
  const k = 72 / 25.4, H = 279.4, f = n => (n * k).toFixed(3), out = [];
  for (let id = 0; id < 4; id++) {
    const ox = 18 + (id % 2) * 95, oy = 25 + Math.floor(id / 2) * 65;
    out.push('0.7 G 0.3 w', `${f(ox)} ${f(H - oy - h)} ${f(w)} ${f(h)} re S`, '0 g');
    for (const [x, y, a, c] of inkRects(id)) out.push(`${f(ox + x)} ${f(H - oy - y - c)} ${f(a)} ${f(c)} re f`);
    out.push(`BT /F 8 Tf ${f(ox)} ${f(H - oy + 1.5)} Td (${NAMES[id]}) Tj ET`);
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
