import { T } from './i18n.js';
import { CARD, FRAME, PRINTED, cardPath, gaugePath, cardSTL, card3MF, cardPDF } from './card.js';
import { toDXF, toSVG, extent } from './dxf.js';
import { focal35 } from './exif.js';
import { arcOf } from './shape.js';
import { STRUCTURES } from './structures.js';
import { match } from './match.js';
import { requiredEct } from './ect.js';
import { price, perLayer } from './price.js';

const $ = id => document.getElementById(id), app = $('app'), cv = $('cv'), cx = cv.getContext('2d'), loupe = $('loupe');
const KEY = 'sco-medidor', DEF = { theme: '', size: null, flute: '', thickness: 1, units: 'mm', round: '1', sym: 'auto', trace: 'outline', dims: false, photo: true, square: true, name: '' };
const COST = { weight: '', unit: 'lb', high: '', safety: '', flute: 'C', color: 'kraft', truck: '', pallets: '26', margin: '25', mode: 'margin', sell: '', cheap: false, height: '95', target: '' }; let handPick = null, handGrade = null; // structure and ECT chosen by hand; null follows the photo and the load
let set = { ...DEF }; try { const old = JSON.parse(localStorage.getItem(KEY)); set = { ...DEF, ...old }; if (old && !old.v && old.round === '0.5') set.round = '1'; } catch { /* storage unavailable */ }
if (set.sizes?.[0]) set.size = set.sizes[0]; delete set.sizes; delete set.id; delete set.lang; set.v = 2; // from the version with cards A to D
const cost = set.cost = { ...COST, ...set.cost };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* storage unavailable */ } };
const t = k => T.es[k] ?? k;

/* ---------- Engine ---------- */
let worker = null, local = null, waiting = null;
const onMsg = m => { if (m.type === 'progress') busy('p.' + m.step, m.of > 1 && m.photo ? t('p.of')(m.photo, m.of) : ''); else if (m.type === 'error') failed(m); else if (m.type === 'nopick') { $('busy').hidden = true; message('pick.' + m.code); refresh(); } else if (m.type === 'result') (m.moved ? picked : show)(m); };
async function send(msg, transfer = []) {
  if (!worker && !local) await (waiting ||= new Promise(done => {
    const fallback = async () => { worker = null; local = (await import('./engine.js')).handle; done(); };
    try { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onerror = e => { e.preventDefault(); if (!local) fallback(); }; worker.onmessage = e => e.data.type === 'ready' ? done() : onMsg(e.data); } catch { fallback(); }
  }));
  if (worker) worker.postMessage(msg, transfer);
  else setTimeout(() => { try { local(msg, onMsg); } catch (x) { failed({ code: 'crash', detail: String(x) }); } }, 30);
}
let sample = false; // the example was drawn with an exact card
const frame = () => set.size || (sample || !set.thickness ? null : PRINTED);
const opts = () => ({ frame: frame(), measured: !!set.size, thickness: set.thickness, square: set.square, sym: set.sym, tolerance: tolerance });

/* ---------- State ---------- */
let count = 0, adding = false, photo = null, bg = null, bounds = null, res = null, tolerance = null, tool = 'move';
let D = { shapes: [], sx: 1, sy: 1, cal: {}, trace: set.trace, hidden: [] }, hist = [], sel = null, draft = null, corners = [], view = { k: 1, x: 0, y: 0 };
/** Steps: 1 photos, 2 outline, 3 download, 4 cost. */
const go = n => { if (n === +app.dataset.step) return; $('opts').open = false; app.dataset.step = n; if (n > 2) { tool = 'move'; draft = null; sel = null; } tip(null); refresh(); resize(); fit(); scrollTo(0, 0); };
const stage = s => { app.dataset.stage = s; app.dataset.step = s === 'start' ? 1 : 2; }, copy = o => JSON.parse(JSON.stringify(o));
const push = () => { hist.push({ D: copy(D), V: { res, bounds, bg } }); if (hist.length > 100) hist.shift(); while (new Set(hist.map(h => h.V.bg)).size > 8) hist.shift(); }; // each click keeps its own flattened photo
const pop = () => { const h = hist.pop(); D = h.D; ({ res, bounds, bg } = h.V); };
function busy(k, pre = '') { if (app.dataset.stage === 'start') stage('busy'); else if (app.dataset.step === '1') go(2); $('busy').hidden = false; $('busyT').textContent = pre + t(k); }
function message(k) { $('msg').hidden = !k; $('msg').textContent = k ? t(k) : ''; $('msg').dataset.k = k || ''; }

const MAX = 8; // photos of one box: more add little and phones run out of memory
/** One photo or several of the same box. add: they join the ones already open, and undo brings the earlier drawing back. */
async function open(files, add = false, demo = false) {
  files = [...files].slice(0, add ? MAX - count : MAX); if (!files.length) return message(add ? 'e.max' : ''); message(''); busy('p.load'); saved(''); const list = [], total = files.length + (add ? count : 0);
  for (const f of files) { try { list.push(await load(f, total > 2 ? 3200 : 4096)); } catch { /* not a picture */ } }
  if (!list.length) { $('busy').hidden = true; if (!photo) stage('start'); else if (app.dataset.stage === 'busy') stage('done'); return message('e.decode'); }
  adding = add && !!res; if (adding) count += list.length;
  else { sample = demo; frameView(); count = list.length; flute(''); handPick = handGrade = null; photo = list[0].canvas; bg = null; res = null; tolerance = null; D = { shapes: [], sx: 1, sy: 1, cal: {}, trace: set.trace, hidden: [] }; hist = []; sel = null; corners = []; stage('busy'); resize(); }
  const photos = list.map(({ canvas, ...p }) => p); send({ type: 'photo', add: adding, photos, opts: opts() }, photos.map(p => p.data));
}
async function load(file, max) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), f35 = focal35(await file.slice(0, 262144).arrayBuffer());
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return { data: g.getImageData(0, 0, c.width, c.height).data.buffer, width: c.width, height: c.height, f35, canvas: c };
}
function failed(m) {
  if (m.detail) console.error(m.detail);
  $('busy').hidden = true; message('e.' + m.code);
  if (m.code === 'nocard' || m.code === 'badcorners') { corners = []; stage('corners'); setTool('corners'); resize(); fit(); } else if (!res) { photo = null; stage('start'); }
}
const lines = creases => creases.map(pts => ({ type: 'line', layer: 'CREASE', pts: pts.map(p => p.slice(0, 2)), auto: true })), cutouts = holes => holes.map(h => ({ ...(h.c ? { type: 'circle', c: h.c, r: h.r } : { type: 'poly', pts: h.pts }), layer: 'CUT', hole: true, auto: true }));
const shown = (o, v) => o.layer === 'CREASE' ? v !== 'outline' : o.hole ? v === 'all' : true, isOutline = o => o.type === 'poly' && !o.hole;
/** Outline only, plus creases, or everything with the cutouts. What is not shown is set aside rather than deleted, edits included; undo covers the switch. */
function trace(v) {
  if (v !== set.trace) { set.trace = v; save(); }
  if (app.dataset.stage === 'done' && D.trace !== v) {
    push(); D.trace = v; sel = null; if (tool === 'crease' && v === 'outline') tool = 'move';
    const all = [...D.shapes, ...D.hidden]; D.shapes = all.filter(o => shown(o, v)); D.hidden = all.filter(o => !shown(o, v));
  }
  refresh();
}
function picture(m) {
  $('busy').hidden = true; message(''); res = m; bounds = m.bounds;
  bg = document.createElement('canvas'); bg.width = m.flat.width; bg.height = m.flat.height; bg.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.flat.data), m.flat.width, m.flat.height), 0, 0); m.flat = null;
}
/** Include or exclude: the colour under the cursor, and the parts like it, join or leave the sheet. Whatever was added by hand stays. */
const byHand = o => !isOutline(o) && !o.auto, unscale = p => [p[0] / D.sx, p[1] / D.sy];
function pick(p, keep) { message(''); busy('p.outline'); const own = [...D.shapes, ...D.hidden].filter(byHand); send({ type: 'measure', opts: copy(res.opts), pick: { view: res.view, at: unscale(p), keep, points: [unscale(p), ...own.flatMap(o => (o.pts || [o.c]).map(unscale))] } }); }
/** Which halves must match. The photos are not read again, and what was added by hand stays. */
function symmetry(v) {
  if (v !== set.sym) { set.sym = v; save(); } if (app.dataset.stage !== 'done' || !res?.poly) return refresh();
  message(''); busy('p.shape'); const own = [...D.shapes, ...D.hidden].filter(byHand), p = [0, 0]; act0 = p; send({ type: 'symmetry', opts: { ...copy(res.opts), sym: v }, keep: { view: res.view, points: [p, ...own.flatMap(o => (o.pts || [o.c]).map(unscale))] } });
}
function picked(m) {
  push(); const pts = m.moved.map(p => [p[0] * D.sx, p[1] * D.sy]), at = pts.shift(), was = act0; let auto = [...lines(m.creases), ...cutouts(m.holes)]; picture(m);
  const move = o => { if (!byHand(o)) return null; const n = { ...o }; if (n.c) n.c = pts.shift(); else n.pts = n.pts.map(p => [...pts.shift(), ...p.slice(2)]); return n; };
  const shapes = D.shapes.map(move).filter(Boolean), hidden = D.hidden.map(move).filter(Boolean); for (const o of auto) grow(o, D.sx, D.sy);
  const mid = o => { const b = extent([o]); return [b.x0 + b.w / 2, b.y0 + b.h / 2]; }, mine = [...shapes, ...hidden].filter(o => o.hole || o.type === 'circle').map(mid); auto = auto.filter(o => !o.hole || !mine.some(q => dist(q, mid(o)) < 6)); // a cutout edited by hand stays as it was left
  D.shapes = [grow({ type: 'poly', layer: 'CUT', pts: m.poly }, D.sx, D.sy), ...auto.filter(o => shown(o, D.trace)), ...shapes]; D.hidden = [...auto.filter(o => !shown(o, D.trace)), ...hidden]; sel = null; if (m.pick === 'hole' && D.trace !== 'all') message('pick.hole');
  view.x += (was[0] - at[0]) * view.k; view.y += (was[1] - at[1]) * view.k; refresh(); // the clicked spot stays under the cursor
}
let act0 = [0, 0];
function show(m) {
  if (adding) push(); picture(m); $('check').open = false; $('tapeMsg').textContent = ''; corners = [];
  const all = m.poly ? [{ type: 'poly', layer: 'CUT', pts: m.poly }, ...lines(m.creases), ...cutouts(m.holes)] : [], v = set.trace;
  D = { shapes: all.filter(o => shown(o, v)), sx: 1, sy: 1, cal: {}, trace: v, hidden: all.filter(o => !shown(o, v)) }; if (!adding) hist = []; adding = false; sel = null;
  $('tol').value = m.tolerance || 20; stage('done'); setTool(m.poly ? 'move' : 'outline'); resize(); fit(); refresh();
}

/* ---------- Geometry helpers ---------- */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), scr = p => [p[0] * view.k + view.x, p[1] * view.k + view.y], world = p => [(p[0] - view.x) / view.k, (p[1] - view.y) / view.k];
const bend = (s, a) => s.type === 'poly' ? s.pts[a][2] || 0 : 0; // arc that starts at point a
function grow(o, x, y) { if (o.c) { o.c = [o.c[0] * x, o.c[1] * y]; o.r *= Math.sqrt(x * y); } else o.pts = o.pts.map(p => [p[0] * x, p[1] * y, ...p.slice(2)]); return o; }
/** Nearest point of a piece, and how far along it lies (0 to 1). */
function closest(p, s, a, b) {
  const k = bend(s, a), A = s.pts[a], B = s.pts[b]; if (!k) { const q = foot(p, A, B); return [q, dist(A, q) / (dist(A, B) || 1)]; }
  const { c, r, a0, s: w } = arcOf(A, B, k), g = Math.atan2(p[1] - c[1], p[0] - c[0]); let u = (w > 0 ? g - a0 : a0 - g) % (2 * Math.PI); if (u < 0) u += 2 * Math.PI; const W = Math.abs(w); if (u > W) u = u - W < 2 * Math.PI - u ? W : 0;
  const e = a0 + Math.sign(w) * u; return [[c[0] + r * Math.cos(e), c[1] + r * Math.sin(e)], u / W];
}
const segs = s => s.type === 'circle' ? [] : s.type === 'line' ? [[0, 1]] : s.pts.map((_, i) => [i, (i + 1) % s.pts.length]);
function foot(p, a, b) { const L = dist(a, b) ** 2 || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L)); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
function hitVertex(p, r) { let best = null, m = r / view.k; D.shapes.forEach((s, i) => (s.type === 'circle' ? [s.c] : s.pts).forEach((q, j) => { const d = dist(p, q); if (d < m) { m = d; best = { s: i, v: j }; } })); return best; }
function hitEdge(p, r, only) { let best = null, m = r / view.k; D.shapes.forEach((s, i) => { if (only && s.type !== only) return; if (s.type === 'circle') { const d = Math.abs(dist(p, s.c) - s.r); if (d < m) { m = d; best = { s: i }; } } segs(s).forEach(([a, b], e) => { const d = dist(p, closest(p, s, a, b)[0]); if (d < m) { m = d; best = { s: i, e }; } }); }); return best; }
/** Snap to a vertex, then to an edge, then to the axes of the reference points. */
function snap(p, refs, skip, edges = true) {
  const near = 11 / view.k; let best = null, m = near;
  D.shapes.forEach((s, i) => (s.pts || []).forEach((q, j) => { if (skip && skip.s === i && skip.v === j) return; const d = dist(p, q); if (d < m) { m = d; best = q; } })); if (best) return best.slice(0, 2);
  const o = [...p]; for (const r of refs) for (const a of [0, 1]) if (Math.abs(p[a] - r[a]) < 7 / view.k) o[a] = r[a];
  if (edges) { m = near; let f = null; D.shapes.forEach((s, i) => { if (skip && skip.s === i) return; segs(s).forEach(([a, b]) => { const q = closest(o, s, a, b)[0], d = dist(o, q); if (d < m) { m = d; f = q; } }); }); if (f) return f; }
  return o;
}
const rnd = v => { const r = +set.round; return r ? Math.round(v / r) * r : v; };
/** Rounded copy of the drawing. The far half is rounded from the far edge, so that a symmetric box stays symmetric. */
function outShapes() {
  const o = D.shapes.find(isOutline), b = o && extent([o]), at = (v, k) => { if (!b || !+set.round) return rnd(v); const L = k ? b.h : b.w, u = v - (k ? b.y0 : b.x0), a = rnd(k ? b.y0 : b.x0), W = rnd(L); return a + (Math.abs(u - L / 2) < 0.02 ? W / 2 : u < L / 2 ? rnd(u) : W - rnd(L - u)); };
  return D.shapes.map(s => s.type === 'circle' ? { ...s, c: s.c.map(at), r: rnd(s.r * 2) / 2 || s.r } : { ...s, pts: s.pts.map(p => [at(p[0], 0), at(p[1], 1), ...p.slice(2)]) });
}
const nf = (v, d) => v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
const len = v => set.units === 'in' ? nf(v / 25.4, 3) : nf(v, set.round === '1' && Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1), num = v => set.units === 'in' ? v * 25.4 : v;
function errors() {
  if (!D.shapes.length || !res) return null; const b = extent(outShapes()), u = res.unc || [b.w * 0.005 + 1, b.h * 0.005 + 1];
  return [[b.w, D.cal.x || D.cal.y, u[0]], [b.h, D.cal.y || D.cal.x, u[1]]].map(([L, c, e]) => c ? Math.hypot(L / c, 0.6) : e);
}

/* ---------- Drawing ---------- */
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function resize() { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; if (!r.width) return; cv.width = r.width * d; cv.height = r.height * d; draw(); }
const ROOM = 46; // px around the drawing for the overall dimensions
function fit() {
  const r = cv.getBoundingClientRect(); if (!r.width) return; const done = app.dataset.stage === 'done', o = done && D.shapes.some(isOutline) && extent(D.shapes); let b, pad = 0; if (o) { b = [o.x0, o.y0, o.x0 + o.w, o.y0 + o.h]; pad = ROOM; } else if (done && bounds) b = [bounds[0] * D.sx, bounds[1] * D.sy, bounds[2] * D.sx, bounds[3] * D.sy]; else if (photo) b = [0, 0, photo.width, photo.height]; else return;
  const k = pad ? Math.min((r.width - 2 * pad) / (b[2] - b[0]), (r.height - 2 * pad) / (b[3] - b[1])) : Math.min(r.width / (b[2] - b[0]), r.height / (b[3] - b[1])) * 0.97; view = { k, x: r.width / 2 - k * (b[0] + b[2]) / 2, y: r.height / 2 - k * (b[1] + b[3]) / 2 }; draw();
}
function paint(c, v, big = 1) {
  const P = p => [p[0] * v.k + v.x, p[1] * v.k + v.y], raw = app.dataset.stage !== 'done';
  if (raw) { if (photo) c.drawImage(photo, v.x, v.y, photo.width * v.k, photo.height * v.k); }
  else if (bg && set.photo) { const A = res.area, a = P([A[0] * D.sx, A[1] * D.sy]), b = P([A[2] * D.sx, A[3] * D.sy]); c.drawImage(bg, a[0], a[1], b[0] - a[0], b[1] - a[1]); }
  const piece = (s, a, b) => { const k = bend(s, a); if (!k) return c.lineTo(...P(s.pts[b])); const o = arcOf(s.pts[a], s.pts[b], k); c.arc(...P(o.c), o.r * v.k, o.a0, o.a0 + o.s, o.s < 0); };
  const path = s => { c.beginPath(); if (s.type === 'circle') { const q = P(s.c); c.arc(q[0], q[1], s.r * v.k, 0, 7); } else { c.moveTo(...P(s.pts[0])); (s.open ? s.pts.slice(1).map((_, i) => [i, i + 1]) : segs(s)).forEach(([a, b]) => piece(s, a, b)); if (s.type === 'poly' && !s.open) c.closePath(); } };
  const stroke = s => { path(s); c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 4.5; c.stroke(); path(s); c.setLineDash(s.layer === 'CREASE' ? [8, 5] : []); c.strokeStyle = css(s.layer === 'CREASE' ? '--crease' : '--cut'); c.lineWidth = 2; c.stroke(); c.setLineDash([]); };
  if (!raw) { [...D.shapes, ...(draft ? [draft] : [])].forEach(stroke); if (sel?.e !== undefined && D.shapes[sel.s]) { const s = D.shapes[sel.s], [a, b] = segs(s)[sel.e]; c.beginPath(); c.moveTo(...P(s.pts[a])); piece(s, a, b); c.strokeStyle = css('--or'); c.lineWidth = 6; c.stroke(); } }
  const dot = (p, on, tight) => { const q = P(p); c.beginPath(); c.arc(q[0], q[1], on ? 7 : tight ? 2 : 4.5, 0, 7); c.fillStyle = on ? css('--or') : '#fff'; c.fill(); c.strokeStyle = '#1F2123'; c.lineWidth = tight && !on ? 1 : 1.5; c.stroke(); };
  if (raw) corners.forEach(p => dot(p, true));
  else { D.shapes.forEach((s, i) => (s.pts || [s.c]).forEach((p, j) => { const on = sel?.s === i && sel.v === j; if (on || big === 1) dot(p, on, s.c ? s.r * v.k < 14 : s.type === 'poly' && Math.min(dist(p, s.pts[(j + 1) % s.pts.length]), dist(p, s.pts.at(j - 1))) * v.k < 14); })); if (draft?.pts) draft.pts.forEach((p, i) => dot(p, i === 0)); }
}
/** Overall width under the drawing and overall height to its left, the same figures as the result. */
function overall() {
  if (!D.shapes.some(isOutline)) return; const b = extent(outShapes()), e = extent(D.shapes), [x0, y0] = scr([e.x0, e.y0]), [x1, y1] = scr([e.x0 + e.w, e.y0 + e.h]), off = 30;
  const bar = (A, B, u, text) => { // u: away from the drawing
    const L = dist(A, B), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], at = (p, along, out) => [p[0] + d[0] * along + u[0] * out, p[1] + d[1] * along + u[1] * out]; if (L < 24) return;
    const go = () => { cx.beginPath(); for (const [p, s] of [[A, 1], [B, -1]]) { cx.moveTo(...at(p, 0, 9)); cx.lineTo(...at(p, 0, off + 6)); cx.moveTo(...at(p, s * 8, off - 4)); cx.lineTo(...at(p, 0, off)); cx.lineTo(...at(p, s * 8, off + 4)); } cx.moveTo(...at(A, 0, off)); cx.lineTo(...at(B, 0, off)); cx.stroke(); };
    cx.setLineDash([]); cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = 4.5; go(); cx.strokeStyle = '#1F2123'; cx.lineWidth = 1.75; go();
    const m = at([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], 0, off), w = cx.measureText(text).width + 14; cx.save(); cx.translate(...m); if (u[0]) cx.rotate(-Math.PI / 2); cx.fillStyle = '#1F2123'; cx.beginPath(); cx.roundRect(-w / 2, -11, w, 22, 5); cx.fill(); cx.fillStyle = '#fff'; cx.fillText(text, 0, 1); cx.restore();
  };
  cx.font = '800 14px "Nunito Sans",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; bar([x0, y1], [x1, y1], [0, 1], `${len(b.w)} ${set.units}`); bar([x0, y0], [x0, y1], [-1, 0], `${len(b.h)} ${set.units}`);
}
function labels() {
  cx.font = '800 13px "Nunito Sans",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const used = [];
  const O = outShapes(); D.shapes.forEach((s, i) => segs(s).forEach(([a, b], e) => {
    const A = scr(s.pts[a]), B = scr(s.pts[b]), L = dist(A, B), on = sel?.s === i && sel.e === e, arc = bend(s, a) && arcOf(O[i].pts[a], O[i].pts[b], bend(s, a)), txt = arc ? 'R ' + len(arc.r) : len(dist(O[i].pts[a], O[i].pts[b])), w = cx.measureText(txt).width + 10; if (!on && (L < w + 16)) return;
    let g = Math.atan2(B[1] - A[1], B[0] - A[0]); if (g > Math.PI / 2 || g <= -Math.PI / 2 + 0.001) g += Math.PI; const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], off = s.type === 'poly' ? 0 : L * 0.18; if (arc) { const h = bend(s, a) / 2; m[0] += (B[1] - A[1]) * h; m[1] -= (B[0] - A[0]) * h; } m[0] += (B[0] - A[0]) / L * off; m[1] += (B[1] - A[1]) / L * off;
    if (!on && used.some(q => dist(q, m) < Math.max(w, 30))) return; used.push(m);
    cx.save(); cx.translate(...m); cx.rotate(g); cx.fillStyle = on ? '#FF6B00' : 'rgba(255,255,255,.92)'; cx.beginPath(); cx.roundRect(-w / 2, -9, w, 18, 4); cx.fill(); cx.fillStyle = '#1F2123'; cx.fillText(txt, 0, 1); cx.restore();
  }));
  if (draft && draft.type !== 'poly') { const v = draft.type === 'circle' ? '⌀ ' + len(draft.r * 2) : len(dist(...draft.pts)), q = scr(draft.type === 'circle' ? draft.c : draft.pts[1]), w = cx.measureText(v).width + 12; cx.fillStyle = '#FF6B00'; cx.beginPath(); cx.roundRect(q[0] - w / 2, q[1] - 34, w, 20, 4); cx.fill(); cx.fillStyle = '#1F2123'; cx.fillText(v, q[0], q[1] - 23); }
}
let raf = 0; const draw = () => { raf ||= requestAnimationFrame(() => { raf = 0; const d = devicePixelRatio || 1; cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); paint(cx, view); if (app.dataset.stage === 'done') { labels(); overall(); } }); };
function zoomGlass(p, at) {
  loupe.hidden = !p; if (!p) return; const c = loupe.getContext('2d'), k = view.k * 3; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = css('--bg'); c.fillRect(0, 0, 150, 150); paint(c, { k, x: 75 - p[0] * k, y: 75 - p[1] * k }, 3);
  c.strokeStyle = 'rgba(31,33,35,.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(75, 60); c.lineTo(75, 90); c.moveTo(60, 75); c.lineTo(90, 75); c.stroke(); const left = at[0] > 180 || at[1] > 180; loupe.style.left = left ? '10px' : 'auto'; loupe.style.right = left ? 'auto' : '10px';
}

/* ---------- Pointer and keyboard ---------- */
const ptr = new Map(); let act = null, pinch = null;
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const zoomAt = (p, f) => { const w = world(p); view.k = Math.min(200, Math.max(0.01, view.k * f)); view.x = p[0] - w[0] * view.k; view.y = p[1] - w[1] * view.k; draw(); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(pos(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });
const cancel = () => { if (act?.kind === 'vertex' && act.moved) pop(); act = null; if (draft?.type !== 'poly') draft = null; zoomGlass(null); };
cv.addEventListener('pointerdown', e => {
  if (!$('busy').hidden) return; cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } const s = pos(e), p = world(s), r = e.pointerType === 'mouse' ? 10 : 24; ptr.set(e.pointerId, s);
  if (ptr.size === 2) { cancel(); const [a, b] = [...ptr.values()]; pinch = { d: dist(a, b), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; draw(); return; } if (ptr.size > 1) return;
  act = { kind: 'pan', s, v: { ...view }, tap: true }; if (e.button === 1) return;
  if (app.dataset.stage === 'corners') { const i = corners.findIndex(q => dist(q, p) < r / view.k); if (i >= 0) act = { kind: 'corner', i, s }; return; }
  if (tool === 'move') { const h = hitVertex(p, r); if (h) { sel = h; const o = D.shapes[h.s]; act = { kind: 'vertex', h, s, from: [...(o.c || o.pts[h.v])], grab: p }; } }
  if (tool === 'point') { const h = hitEdge(p, r, 'poly'); if (h) { push(); const o = D.shapes[h.s], [a, b] = segs(o)[h.e], k = bend(o, a), [q, u] = closest(p, o, a, b), w = 4 * Math.atan(k); if (k) { o.pts[a][2] = Math.tan(w * u / 4); q.push(Math.tan(w * (1 - u) / 4)); } delete o.auto; o.pts.splice(a + 1, 0, q); sel = { s: h.s, v: a + 1 }; act = { kind: 'vertex', h: sel, s, from: [...q], grab: p, moved: true, kept: true }; } }
  if (tool === 'crease' || tool === 'cut') { const a = snap(p, []); draft = { type: 'line', layer: tool === 'cut' ? 'CUT' : 'CREASE', pts: [a, [...a]] }; act = { kind: 'line', s }; }
  if (tool === 'hole') { draft = { type: 'circle', layer: 'CUT', c: p, r: 0 }; act = { kind: 'circle', s }; }
  refresh();
});
cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) return; const s = pos(e), p = world(s); ptr.set(e.pointerId, s);
  if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = dist(a, b), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; view.x += m[0] - pinch.m[0]; view.y += m[1] - pinch.m[1]; zoomAt(m, d / pinch.d); pinch = { d, m }; return; }
  if (!act) return; if (dist(s, act.s) > 5) act.tap = false; else if (act.kind !== 'vertex' || !act.moved) return;
  if (act.kind === 'pan') { view.x = act.v.x + s[0] - act.s[0]; view.y = act.v.y + s[1] - act.s[1]; }
  if (act.kind === 'corner') { corners[act.i] = p; zoomGlass(p, s); }
  if (act.kind === 'vertex') {
    if (!act.moved) { push(); act.moved = true; } const o = D.shapes[act.h.s]; delete o.auto; const q = [act.from[0] + p[0] - act.grab[0], act.from[1] + p[1] - act.grab[1]];
    if (o.c) o.c = q; else { const n = o.pts.length, refs = o.type === 'line' ? [o.pts[1 - act.h.v]] : [o.pts[(act.h.v + n - 1) % n], o.pts[(act.h.v + 1) % n]]; const to = snap(q, refs, act.h, o.type === 'line'); o.pts[act.h.v][0] = to[0]; o.pts[act.h.v][1] = to[1]; } zoomGlass(o.c || o.pts[act.h.v], s);
  }
  if (act.kind === 'line') { draft.pts[1] = snap(p, [draft.pts[0]]); zoomGlass(draft.pts[1], s); }
  if (act.kind === 'circle') draft.r = dist(draft.c, p);
  draw();
});
const up = e => {
  if (!ptr.delete(e.pointerId)) return; if (pinch) { if (ptr.size < 2) { pinch = null; act = null; } return; } if (!act) return; const a = act, s = pos(e), p = world(s), r = e.pointerType === 'mouse' ? 10 : 22; act = null; zoomGlass(null);
  if (e.type === 'pointercancel') { draft = draft?.type === 'poly' ? draft : null; return refresh(); }
  if (a.kind === 'line') { if (dist(...draft.pts) * view.k > 8) { push(); D.shapes.push(draft); sel = { s: D.shapes.length - 1, e: 0 }; } draft = null; }
  if (a.kind === 'circle') { if (draft.r * view.k > 4) { push(); D.shapes.push(draft); } draft = null; }
  if (a.kind === 'pan' && a.tap) {
    if (app.dataset.stage === 'corners') { if (corners.length < 4 && p[0] >= 0 && p[1] >= 0 && p[0] <= photo.width && p[1] <= photo.height) corners.push(p); }
    else if (tool === 'include' || tool === 'exclude') { act0 = p; return pick(p, tool === 'include'); }
    else if (tool === 'move') { const h = hitEdge(p, r); sel = h; }
    else if (tool === 'delete') { const v = hitVertex(p, r), h = hitEdge(p, r); if (v && isOutline(D.shapes[v.s]) && D.shapes[v.s].pts.length > 3) { push(); D.shapes[v.s].pts.splice(v.v, 1); } else if (h || v) { const i = (h || v).s; if (!isOutline(D.shapes[i])) { push(); D.shapes.splice(i, 1); } } sel = null; }
    else if (tool === 'outline') { if (draft?.pts.length > 2 && dist(scr(draft.pts[0]), s) < r * 1.3) { push(); D.shapes = [{ type: 'poly', layer: 'CUT', pts: draft.pts }, ...D.shapes.filter(o => !isOutline(o))]; draft = null; setTool('move'); } else { draft ||= { type: 'poly', open: true, layer: 'CUT', pts: [] }; draft.pts.push(draft.pts.length ? snap(p, [draft.pts.at(-1), draft.pts[0]], null, false) : p); } }
  }
  refresh();
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('keydown', e => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (m && sel?.v !== undefined) { e.preventDefault(); push(); const o = D.shapes[sel.s]; delete o.auto; const q = o.c || o.pts[sel.v], k = e.shiftKey ? 5 : +set.round || 0.5; q[0] += m[0] * k; q[1] += m[1] * k; refresh(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { const o = D.shapes[sel.s]; if (!isOutline(o)) { push(); D.shapes.splice(sel.s, 1); sel = null; } else if (sel.v !== undefined && o.pts.length > 3) { push(); o.pts.splice(sel.v, 1); sel = null; } refresh(); }
  if (e.key === '+' || e.key === '-') { const r = cv.getBoundingClientRect(); zoomAt([r.width / 2, r.height / 2], e.key === '+' ? 1.25 : 0.8); }
});
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); undo(); } if (e.key === 'Escape') { tip(null); draft = null; sel = null; refresh(); } });
function undo() { if (app.dataset.stage === 'corners') corners.pop(); else if (draft?.type === 'poly') { draft.pts.pop(); if (!draft.pts.length) draft = null; } else if (hist.length) { const v = res; pop(); sel = null; message(''); if (v !== res) { fit(); if (res?.sym && res.sym.ask !== set.sym) { set.sym = res.sym.ask; save(); } } if (D.trace !== set.trace) { set.trace = D.trace; save(); if (tool === 'crease' && D.trace === 'outline') tool = 'move'; } } refresh(); }

/* ---------- Panels ---------- */
const ICON = { move: 'M4 4l6 15 2.4-6.6L19 10z', include: 'M4 4h16v16H4zM12 8v8M8 12h8', exclude: 'M4 4h16v16H4zM8 12h8', point: 'M3 17L9 9M15 9l6 8M12 4v8M8 8h8', crease: 'M3 12h4M10 12h4M17 12h4', cut: 'M3 12h18', hole: 'M12 4a8 8 0 100 16 8 8 0 000-16', outline: 'M5 5h9v5h5v9H5z', delete: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' };
function buildTools() {
  $('tools').replaceChildren(...['move', 'include', 'exclude', 'point', 'crease', 'cut', 'hole', 'outline', 'delete', 'undo', 'fit', 'settings'].map(k => {
    const b = document.createElement('button'), T = ['undo', 'fit', 'settings'].includes(k); b.type = 'button'; b.dataset.tool = k; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`; b.append(t(T ? k : 'tool.' + k));
    b.onclick = () => { if (k === 'undo') undo(); else if (k === 'fit') fit(); else if (k === 'settings') $('setD').showModal(); else setTool(k); }; return b;
  }));
}
function setTool(k) { tool = k; draft = null; if (k !== 'move') sel = null; refresh(); }
function refresh() {
  const st = app.dataset.stage, done = st === 'done';
  for (const b of $('tools').children) { const k = b.dataset.tool; if (k === 'undo') b.disabled = !(hist.length || draft || corners.length); else if (k === 'fit') b.disabled = false; else if (k === 'settings') b.disabled = !done; else { b.disabled = !done || (k === 'crease' && set.trace === 'outline'); b.setAttribute('aria-pressed', k === tool); } }
  cv.style.cursor = done && (tool === 'include' || tool === 'exclude') ? 'crosshair' : ''; $('hint').hidden = st !== 'corners' && !(done && tool !== 'move'); $('hint').textContent = $('hint').hidden ? '' : t('h.' + (st === 'corners' ? 'corners' : tool)); $('useCorners').hidden = st !== 'corners' || corners.length < 4;
  $('views').hidden = !done; $('photoL').hidden = !done; $('sym').disabled = !res?.poly; $('sym').value = set.sym;
  $('sym').options[0].textContent = set.sym !== 'auto' || !res?.sym ? t('symAuto') + ' automática' : t('symAuto') + (res.sym.got === 'none' ? `: ${t('symNot')}` : ` ✓ ${t({ xy: 'symXY', x: 'symX', y: 'symY' }[res.sym.got])}`); document.querySelectorAll('[data-trace]').forEach(b => b.setAttribute('aria-pressed', b.dataset.trace === set.trace)); document.querySelectorAll('.u').forEach(e => { e.textContent = set.units; });
  const has = done && D.shapes.length > 0; $('next').hidden = !done; $('next').disabled = !has;
  for (const b of document.querySelectorAll('[data-go]')) { const n = +b.dataset.go; b.disabled = n === 2 ? st === 'start' : n > 2 && !has; b.toggleAttribute('data-done', n < +app.dataset.step); if (b.dataset.go === app.dataset.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); } ['dxf', 'svg', 'copy', 'toCost'].forEach(i => { $(i).disabled = !has; }); if (has && app.dataset.step === '4') quote();
  $('big').textContent = '—'; $('est').textContent = ''; if (has) { const b = extent(outShapes()), e = errors(); $('big').textContent = `${len(b.w)} × ${len(b.h)} ${set.units}`; $('est').textContent = `${t('est')(len(e[0]), len(e[1]), set.units)}. ${t('cards')(res.cards.length)}.${res.photos.of > 1 ? ' ' + t('used')(res.photos.used, res.photos.of) + '.' : ''}${D.cal.x || D.cal.y ? ' ' + t('ctrue') + '.' : ''}`; }
  options($('what')); $('real').disabled = $('apply').disabled = !has;
  $('tolV').textContent = tolerance ? tolerance : `${t('auto')} (${res?.tolerance || '–'})`;
  const C = done && res?.check || []; $('check').hidden = !C.length; if (C.length) {
    const worst = Math.max(...C.map(c => c.level)); $('check').dataset.level = worst; $('checkH').textContent = t('q.sum')[worst];
    $('checks').replaceChildren(...C.map(c => { const li = document.createElement('li'), b = document.createElement('b'), i = document.createElement('i'); li.dataset.level = c.level; i.setAttribute('aria-hidden', 'true'); i.textContent = c.level ? '!' : '✓'; b.textContent = t('q.name')[c.id]; li.append(i, b, document.createElement('span')); li.lastChild.textContent = t('q.' + c.id)(Math.round(c.value), c.level, t('q.dir')[c.dir]); return li; }));
  }
  const w = []; if (res && done) { if (!D.shapes.some(isOutline)) w.push(['w.nopoly', 1]); else { if (res.poly && res.contrast < 9) w.push(['w.contrast', 1]); } }
  if (res && done) { if (res.photos.other) w.push(['w.other', 1]); if (res.photos.nocard) w.push(['w.nocard', 1]); } if (res && done && res.poly && res.sym && !['auto', 'none'].includes(res.sym.ask) && res.sym.got === 'none') w.push(['w.sym', 1]); if (res && done && res.sym?.differs) w.push(['w.differs', 1]); $('shootMore').hidden = $('more').closest('label').hidden = !done || count >= MAX;
  $('warn').replaceChildren(...w.map(([k, bad]) => { const li = document.createElement('li'); li.textContent = t(k); if (bad) li.className = 'bad'; return li; })); draw();
}
const list = (id, a) => $(id).replaceChildren(...a.map(s => { const li = document.createElement('li'); li.textContent = s; return li; }));
function cardView() {
  const svg = (d, k, fill) => `<figure><svg viewBox="0 0 ${CARD.w} ${CARD.h}" role="img" aria-label="${t(k)}"><rect width="${CARD.w}" height="${CARD.h}" rx="${CARD.r}" fill="#fff"/><path d="${d}" fill="${fill}" shape-rendering="crispEdges"/></svg><figcaption>${t(k)}</figcaption></figure>`;
  $('cprev').innerHTML = svg(cardPath(), 'front', '#151515') + svg(gaugePath(), 'back', '#8b9094');
}
function language() {
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); }); document.querySelectorAll('.tip').forEach(b => { b.textContent = 'i'; }); list('print', t('print'));
  $('tips').replaceChildren(...t('tips').map(([a, more]) => { const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button'); s.textContent = a; b.type = 'button'; b.className = 'tip'; b.textContent = 'i'; b.dataset.text = more; b.setAttribute('aria-label', 'Ayuda: ' + a); li.append(s, b); return li; }));
  cv.setAttribute('aria-label', t('canvas')); $('name').placeholder = t('defName'); buildTools(); cardView(); frameView(); refresh();
}
const mq = matchMedia('(prefers-color-scheme: dark)');
function theme() { const host = document.documentElement.dataset.theme, m = set.theme || host || (mq.matches ? 'dark' : 'light'); document.documentElement.dataset.mode = m; document.querySelectorAll('[data-th]').forEach(b => b.setAttribute('aria-pressed', b.dataset.th === m)); draw(); }
mq.addEventListener('change', theme); new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] });

/* ---------- Files ---------- */
let savedT = 0; function saved(s) { $('saved').textContent = s; clearTimeout(savedT); if (s) savedT = setTimeout(() => { $('saved').textContent = ''; }, 6000); }
async function download(filename, data, type) {
  const blob = new Blob([data], { type });
  if (window.claude?.use) { const d = await window.claude.use('downloads'); if (!d) return message('e.download'); try { await d.save({ filename, data: blob }); } catch (e) { console.warn(e); if (!/declin|cancel|denied/i.test(`${e?.code} ${e?.message}`)) message('e.download'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const fname = () => (set.name || t('defName')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'box';

/* ---------- Wiring ---------- */
for (const i of ['file', 'more']) $(i).onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) open(f, i === 'more'); };
/* Several shots in a row. The page's own camera takes them without leaving it; where that is not allowed, the phone's camera adds them one by one. */
const shoot = { list: [], add: false, live: null, id: 0 };
const room = () => (shoot.add ? MAX - count : MAX) - shoot.list.length;
function tray() {
  const n = shoot.list.length, hints = t('camHints'); $('camHint').textContent = room() <= 0 ? t('e.max') : hints[Math.min(n + (shoot.add ? count : 0), hints.length - 1)];
  $('strip').replaceChildren(...shoot.list.map((s, i) => { const b = document.createElement('button'), im = document.createElement('img'), x = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-label', t('camDel')(i + 1)); im.src = s.url; im.alt = ''; x.textContent = '×'; b.append(im, x); b.onclick = () => { URL.revokeObjectURL(s.url); shoot.list.splice(i, 1); tray(); }; return b; }));
  $('camT').textContent = t(n ? 'camNext' : 'camOpen'); $('camL').hidden = !!shoot.live || room() <= 0; $('lib').closest('label').hidden = room() <= 0; $('live').hidden = !shoot.live; $('snap').disabled = room() <= 0; $('snap').setAttribute('aria-label', t('snap')); $('camOk').hidden = !n; $('camOk').textContent = t('camUse')(n); $('camOk').classList.toggle('p', n > 1 || !!shoot.live);
}
const keep = files => { for (const f of [...files].slice(0, Math.max(0, room()))) shoot.list.push({ file: f, url: URL.createObjectURL(f) }); tray(); };
async function camera(add) {
  shoot.list = []; shoot.add = add; shoot.live = null; const id = ++shoot.id; tray(); $('camera').showModal();
  // Inside Claude, allowing the camera reloads the page: do not ask while a drawing is open.
  if (!navigator.mediaDevices?.getUserMedia || (add && window.claude?.use && !set.camOk)) return;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } } }); if (id !== shoot.id || !$('camera').open) return s.getTracks().forEach(k => k.stop());
    const v = s.getVideoTracks()[0], { width: w = 0, height: h = 0 } = v.getSettings(); set.camOk = true; save(); if (Math.max(w, h) < 1900) return v.stop(); // too coarse to measure with: the phone's own camera is better
    shoot.live = s; $('video').srcObject = s; tray();
  } catch { /* not available or not allowed: the phone's camera stays */ }
}
const blobOf = c => new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95));
$('snap').onclick = async () => {
  const v = $('video'), k = shoot.live?.getVideoTracks()[0], id = shoot.id; if (!k || !v.videoWidth) return; $('snap').disabled = true; let b = null;
  if (window.ImageCapture) try { b = await Promise.race([new ImageCapture(k).takePhoto(), new Promise(ok => setTimeout(ok, 3000))]); } catch { /* use the video frame */ }
  if (!b) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); b = await blobOf(c); }
  if (b && id === shoot.id && $('camera').open) keep([b]); else tray();
};
$('camera').onclose = () => { shoot.id++; shoot.live?.getTracks().forEach(k => k.stop()); shoot.live = null; $('video').srcObject = null; shoot.list.forEach(s => URL.revokeObjectURL(s.url)); shoot.list = []; };
$('camNo').onclick = () => $('camera').close(); $('camOk').onclick = () => { const f = shoot.list.map(s => s.file), add = shoot.add; $('camera').close(); if (f.length) open(f, add); };
for (const i of ['cam', 'lib']) $(i).onchange = e => { const f = [...e.target.files]; e.target.value = ''; keep(f); };
$('shoot').onclick = () => camera(false); $('shootMore').onclick = () => camera(true); $('sym').onchange = e => symmetry(e.target.value);
$('demo').onclick = async () => { busy('p.load'); try { open([await (await fetch(new URL('../assets/demo.jpg', import.meta.url))).blob()], false, true); } catch { failed({ code: 'decode' }); } };
for (const el of [$('drop'), $('stage')]) { el.ondragover = e => { e.preventDefault(); el.classList.add('over'); }; el.ondragleave = () => el.classList.remove('over'); el.ondrop = e => { e.preventDefault(); el.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) open(f); }; }
document.querySelectorAll('[data-trace]').forEach(b => { b.onclick = () => trace(b.dataset.trace); });
$('useCorners').onclick = () => { busy('p.card'); send({ type: 'measure', corners, opts: opts() }); };
/** A new card size only changes the scale: keep the user's edits, unless a tape measurement already set the scale. */
function reframe(old, k = 1) {
  if (D.cal.x || D.cal.y) return; if (!hist.length) return again();
  const now = frame(), at = (f, i) => f ? f[i] : i ? FRAME.h : FRAME.w, w = at(now, 0) / at(old, 0) * k, h = at(now, 1) / at(old, 1) * k, [a, b] = res.cards[0].outline, c = ((b[0] - a[0]) / dist(a, b)) ** 2; // the card may lie at an angle on the sheet
  scaleBy(w * c + h * (1 - c), w * (1 - c) + h * c); refresh(); fit();
}
function scaleBy(fx, fy) { push(); D.sx *= fx; D.sy *= fy; for (const o of [...D.shapes, ...D.hidden]) grow(o, fx, fy); }
const again = () => { if (res) { $('setD').close(); busy('p.card'); send({ type: 'measure', opts: opts() }); } };
$('redo').onclick = again; $('tol').oninput = e => { tolerance = +e.target.value; $('tolV').textContent = tolerance; };
$('square').checked = set.square; $('square').onchange = e => { set.square = e.target.checked; save(); };
function frameView() { const f = set.size, d = frame() || [FRAME.w, FRAME.h]; $('fw').value = f ? f[0] : ''; $('fh').value = f ? f[1] : ''; if (!f) { $('fw').placeholder = d[0]; $('fh').placeholder = d[1]; } $('frameP').textContent = ''; }
$('fw').onchange = $('fh').onchange = () => {
  const old = frame(), val = i => $(i).value === '' ? null : +$(i).value, w = val('fw'), h = val('fh');
  if ((w !== null && Math.abs(w - FRAME.w) > 3) || (h !== null && Math.abs(h - FRAME.h) > 3)) { $('frameP').textContent = t('frameBad'); return; } // most likely the whole card was measured
  if (w !== null && h !== null) set.size = [w, h]; else if (w === null && h === null) set.size = null; else return;
  save(); frameView(); if (res) reframe(old);
};
$('thick').value = set.thickness; $('thick').onchange = e => { const d = +e.target.value - set.thickness, old = frame(); set.thickness = +e.target.value; save(); frameView(); if (res) reframe(old, 1 + d / res.height); };
/** Things a tape can measure: the overall size, or the selected line. */
function options(el) {
  const line = sel?.e !== undefined && D.shapes[sel.s]?.pts && !bend(D.shapes[sel.s], sel.e), prev = el.value, had = el.dataset.line === '1', O = line && outShapes()[sel.s].pts, b = D.shapes.length ? extent(outShapes()) : { w: 0, h: 0 }, L = O && segs(D.shapes[sel.s])[sel.e].map(i => O[i]);
  const list = [['w', 'allW', b.w], ['h', 'allH', b.h], ...(L ? [['line', 'selL', dist(...L)]] : [])]; el.replaceChildren(...list.map(([v, k, l]) => new Option(`${t(k)}: ${len(l)} ${set.units}`, v)));
  el.dataset.line = L ? '1' : ''; el.value = L && !had ? 'line' : list.some(l => l[0] === prev) ? prev : b.w >= b.h ? 'w' : 'h';
}
/** Rescales the drawing to a tape reading. Returns an error key, or null when done. */
function tape(what, input) {
  const v = num(+input); if (!(v > 0)) return 'e.tapeNone';
  let dx, dy; if (what === 'line') { const s = D.shapes[sel.s], [A, B] = segs(s)[sel.e].map(i => s.pts[i]); dx = Math.abs(A[0] - B[0]); dy = Math.abs(A[1] - B[1]); } else { const b = extent(D.shapes); [dx, dy] = what === 'w' ? [b.w, 0] : [0, b.h]; }
  const f = v / Math.hypot(dx, dy); if (f < 0.9 || f > 1.1) return 'e.tape';
  const c = copy(D.cal); let fx = f, fy = f; if (dx > 5 * dy) { if (c.y) fy = 1; c.x = v; } else if (dy > 5 * dx) { if (c.x) fx = 1; c.y = v; } else c.x = c.y = v;
  scaleBy(fx, fy); D.cal = c; refresh(); fit(); $('tapeMsg').className = 'note'; $('tapeMsg').textContent = t('scaled')((f > 1 ? '+' : '') + nf((f - 1) * 100, 2)); return null;
}
$('apply').onclick = () => { const e = tape($('what').value, $('real').value); if (e) { $('tapeMsg').className = 'note bad'; $('tapeMsg').textContent = t(e); } else $('real').value = ''; };
$('real').onkeydown = e => { if (e.key === 'Enter') $('apply').click(); };
$('name').value = set.name; $('name').oninput = e => { set.name = e.target.value; save(); };
$('units').value = set.units; $('units').onchange = e => { set.units = e.target.value; save(); refresh(); }; $('round').value = set.round; $('round').onchange = e => { set.round = e.target.value; save(); refresh(); };
const flute = v => { set.flute = v; $('flute').value = v; if (['B', 'C', 'E', 'BC'].includes(v)) $('cFlute').value = cost.flute = v; save(); };
$('flute').value = set.flute; $('flute').onchange = e => { flute(e.target.value); };
$('showPhoto').checked = set.photo; $('showPhoto').onchange = e => { set.photo = e.target.checked; save(); draw(); };
$('dims').checked = set.dims; $('dims').onchange = e => { set.dims = e.target.checked; save(); };
$('dxf').onclick = () => download(`${fname()}${set.flute && '-' + set.flute}.dxf`, toDXF(outShapes(), { inches: set.units === 'in', dims: set.dims, note: set.flute && `${t('flute')} ${set.flute}` }), 'application/dxf'); $('svg').onclick = () => download(`${fname()}.svg`, toSVG(outShapes()), 'image/svg+xml');
document.querySelectorAll('[data-stl]').forEach(b => { b.onclick = () => download(`tarjeta-${b.dataset.stl}.stl`, cardSTL(b.dataset.stl), 'model/stl'); }); $('mf').onclick = () => download('tarjeta-smartco.3mf', card3MF(), 'model/3mf'); $('pdf').onclick = () => download('tarjetas-papel.pdf', cardPDF(), 'application/pdf');
$('copy').onclick = async () => { const b = extent(outShapes()), e = errors(); try { await navigator.clipboard.writeText(t('summary')(set.name || t('defName'), len(b.w), len(b.h), set.units, len(e[0]), len(e[1])) + (set.flute && `\n${t('flute')}: ${set.flute}`)); saved(t('copied')); } catch { /* clipboard refused */ } };
$('clear').onclick = () => { photo = bg = res = tolerance = null; D = { shapes: [], sx: 1, sy: 1, cal: {}, trace: set.trace, hidden: [] }; hist = []; sel = draft = null; set.name = ''; $('name').value = ''; flute(''); handPick = handGrade = null; message(''); stage('start'); refresh(); scrollTo(0, 0); };
document.querySelectorAll('[data-th]').forEach(b => { b.onclick = () => { set.theme = b.dataset.th; save(); theme(); }; });
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(+b.dataset.go); }); $('next').onclick = () => go(3); $('toCost').onclick = () => go(4); $('cardB').onclick = () => $('cardD').showModal();
for (const d of document.querySelectorAll('dialog')) { d.addEventListener('close', () => tip(null)); d.querySelector('[data-close]')?.addEventListener('click', () => d.close()); if (d.id !== 'camera') d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
let openTip = null, tapped = null; // button whose help is open; button pressed while its help was open
function tip(b) { const p = $('pop'); openTip = b; p.hidden = !b; if (!b) return; (b.closest('dialog') || document.body).append(p); p.textContent = b.dataset.text || (b.dataset.from ? $(b.dataset.from).textContent : t(b.dataset.tip)); const r = b.getBoundingClientRect(), q = p.getBoundingClientRect(); p.style.left = Math.max(12, Math.min(innerWidth - q.width - 12, r.left - 20)) + 'px'; p.style.top = (r.top - q.height - 10 > 8 ? r.top - q.height - 10 : r.bottom + 10) + 'px'; }

/* ---------- Cost ---------- */
const FIELDS = { cWeight: 'weight', cUnit: 'unit', cHigh: 'high', cSafety: 'safety', cFlute: 'flute', cColor: 'color', cExtras: 'truck', cPallets: 'pallets', cMargin: 'margin', cSell: 'sell', cHeight: 'height', cTarget: 'target' };
let rates = null, cheapRates = null; import('./tarifas.js').then(m => { rates = m.RATES; cheapRates = m.CHEAP; }, () => { rates = null; }).then(() => { if (app.dataset.step === '4') quote(); });
$('cStruct').replaceChildren(...[['', t('cNone')], ...STRUCTURES.map(s => [s.id, `${s.name} SmartCo`])].map(([v, n]) => new Option(n, v))); $('cStruct').onchange = e => { handPick = e.target.value; quote(); };
$('cEct').onchange = e => { const v = +e.target.value || null; handGrade = e.target.selectedOptions[0].text === String(v) ? v : null; quote(); };
const showCost = () => { for (const id in FIELDS) $(id).value = cost[FIELDS[id]]; $('cCheap').checked = cost.cheap; }; showCost();
for (const id in FIELDS) $(id).oninput = e => { cost[FIELDS[id]] = e.target.value; save(); quote(); };
/** Numbers as typed; NaN when empty. */
const val = k => { const v = String(cost[k]).trim(); return v === '' ? NaN : +v; };
let told = null; // what "Copiar resumen" copies
function quote() {
  const o = D.shapes.find(isOutline), b = extent(outShapes()), long = Math.max(b.w, b.h), short = Math.min(b.w, b.h), hit = o && match(o.pts), id = handPick ?? hit?.structure.id ?? '', s = STRUCTURES.find(x => x.id === id), same = !!s && hit?.structure === s;
  $('cStruct').value = id; $('cMatch').textContent = same ? t('cAuto') : s ? t('cHand') : ''; $('cSaved').textContent = ''; told = null;
  if (s && !s.grades[cost.flute].includes(handGrade)) handGrade = null; const ask = [], need = [], warn = [], h = val('height'), base = s && h > 0 ? s.base(long, short, h) : null, target = val('target'), byTarget = target > 0, kg = cost.unit === 'kg' ? 2.2046226218 : 1, high = val('high'), truck = val('truck'), pallets = val('pallets'), margin = val('margin') / 100;
  if (!s) ask.push('struct'); if (!byTarget) { if (!(val('weight') > 0)) need.push('weight'); if (!(val('safety') > 0)) need.push('safety'); } const tall = Number.isInteger(high) && high >= 2; if (!tall && !byTarget) need.push('high');
  if (!(h > 0)) ask.push('height'); let r = null, p = null; const fits = base && base.lengthMm > 0 && base.widthMm > 0;
  if (s && !same) warn.push('NOMATCH'); if (base && !fits) warn.push('BASE'); if (s && h > 0 && Math.abs(h - s.height.inside) > s.height.range) warn.push('HEIGHT');
  if (s && !need.length && fits) { r = requiredEct({ outsideLengthMm: base.lengthMm, outsideWidthMm: base.widthMm, flute: cost.flute, targetBctLbf: byTarget ? target : null, grossWeightLb: val('weight') * kg, boxesHigh: high, safetyFactor: val('safety') }, s); warn.push(...r.warnings.filter(w => w !== 'EXTRAPOLATED')); }
  const best = r?.recommendedGrade ?? null, g = handGrade ?? best, tested = s && cost.flute === s.tested.flute && g === s.tested.ect; if (r && g && g < r.requiredEct - 1e-9) warn.push('LOW'); if (s && !tested && (g || (r && cost.flute !== s.tested.flute))) warn.push('EXTRAPOLATED');
  if (!handGrade) ask.push(...need); if (truck > 0 && !tall && !ask.includes('high')) ask.push('high');
  if (!(truck >= 0)) ask.push('extras'); if (truck > 0 && !(Number.isInteger(pallets) && pallets > 0)) ask.push('pallets');
  const layer = fits ? perLayer(base.lengthMm, base.widthMm) : 0, load = tall && pallets > 0 ? layer * high * pallets : 0, extras = truck > 0 ? truck / load : 0; if (fits && !layer && truck > 0) warn.push('pallet'); $('cTruck').textContent = load ? t('cTruck')(nf(load, 0), layer, high, pallets) : t('cTruck')(); const bySell = cost.mode === 'price', sell = val('sell'); $('cMarginF').hidden = bySell; $('cSellF').hidden = !bySell; $('cBigL').textContent = t(bySell ? 'cMargin' : 'cPrice'); document.querySelectorAll('[data-mode-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeC === cost.mode)); if (bySell ? !(sell > 0) : !(margin >= 0 && margin < 1)) ask.push(bySell ? 'sell' : 'margin');
  if (g && fits && !ask.length && Number.isFinite(extras)) { p = price({ longMm: long, shortMm: short, flute: cost.flute, color: cost.color, grade: g, extras, margin, sell: bySell ? sell : undefined }, cost.cheap ? cheapRates : rates); if (p.error) { warn.push(p.error); p = null; } else if (p.margin < 0) warn.push('LOSS'); }
  const money = v => v.toLocaleString('es-MX', { style: 'currency', currency: 'USD', currencyDisplay: 'code', minimumFractionDigits: 3 }).replace(/^USD\s*/, '$') + ' USD', usd = p && money(p.price), spent = p && money(p.cost);
  const pct = p && nf(p.margin * 100, 1) + ' %'; $('cBig').textContent = (bySell ? pct : usd) || '—'; $('cCost').textContent = spent || '—'; $('cPriceF').hidden = !bySell; $('cPrice2').textContent = usd || '—'; $('cBig').classList.toggle('bad', !!p && p.margin < 0); $('cPriceTip').hidden = !p; $('cPriceMore').textContent = p ? t('cPriceMore')(nf(p.minBoxes, 0), cost.cheap) : ''; $('cEct').disabled = !s; $('cEct').replaceChildren(...(g ? [] : [new Option('—', '')]), ...(s ? s.grades[cost.flute] : []).map(v => new Option(v === best ? t('cCalc')(v) : v, v))); $('cEct').value = g ?? '';
  const bct = r && g && g * r.requiredBctLbf / r.requiredEct; $('cEctMore').textContent = r ? t('cEctMore')(nf(r.requiredEct, 1), nf(r.requiredBctLbf, 0), bct && nf(bct, 0), bct && r.loadLbf && nf(bct / r.loadLbf, 1)) : t('cEctMore')(); $('cBase').textContent = fits ? t('cBase')(nf(base.lengthMm, 0), nf(base.widthMm, 0)) : t('cBase')();
  $('cAsk').textContent = ask.length ? t('cAsk')(ask.map(k => t('ask.' + k))) : ''; $('cWarn').replaceChildren(...warn.map(k => { const li = document.createElement('li'); li.textContent = t('cw.' + k); return li; }));
  if (p) { const line = (k, v) => `${t(k)}: ${v}`; told = t('cSummary')(set.name || t('defName'), nf(long, 0), nf(short, 0), $('cStruct').selectedOptions[0].text, [...(need.length ? [] : byTarget ? [line('cTarget', nf(target, 0) + ' lbf')] : [line('cWeight', `${cost.weight} ${cost.unit}`), line('cHigh', high), line('cSafety', cost.safety)]), line('cColor', $('cColor').selectedOptions[0].text), ...(cost.cheap ? [line('cPaper', t('cCheap').toLowerCase())] : [])].join('\n'), t('cEctOut')(g, cost.flute), spent, usd, pct) + (warn.length ? '\n' + warn.map(k => t('cw.' + k)).join('\n') : ''); }
  $('cCopy').disabled = !told;
}
document.querySelectorAll('[data-mode-c]').forEach(b => { b.onclick = () => { cost.mode = b.dataset.modeC; save(); quote(); }; });
$('cCheap').onchange = e => { cost.cheap = e.target.checked; save(); quote(); };
$('cCopy').onclick = async () => { try { await navigator.clipboard.writeText(told); $('cSaved').textContent = t('copied'); } catch { /* clipboard refused */ } };
$('cClear').onclick = () => { Object.assign(cost, COST); handPick = handGrade = null; showCost(); save(); quote(); $('cWeight').focus(); };
theme(); language();
document.querySelectorAll('.tip').forEach(b => { b.onpointerenter = e => { if (e.pointerType === 'mouse') tip(b); }; b.onfocus = () => tip(b); b.onpointerleave = e => { if (e.pointerType === 'mouse') tip(null); }; b.onblur = () => tip(null); b.onclick = e => { e.preventDefault(); tip(tapped === b ? null : b); }; });
// iPhones send neither blur nor mouseleave when tapping elsewhere: any press outside closes the help, and so does a second tap on its button.
addEventListener('pointerdown', e => { const b = e.target.closest?.('.tip'); tapped = b && e.pointerType === 'touch' && !$('pop').hidden && openTip === b ? b : null; if (!b) tip(null); }, true); addEventListener('blur', () => { tip(null); if (document.activeElement?.matches('.tip')) document.activeElement.blur(); }); // or it would open again on return
 addEventListener('scroll', () => tip(null), { passive: true });
new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (r.width && (Math.abs(cv.width - r.width * devicePixelRatio) > 1 || Math.abs(cv.height - r.height * devicePixelRatio) > 1)) { resize(); fit(); } }).observe(cv);

