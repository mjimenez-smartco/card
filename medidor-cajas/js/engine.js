// Runs the measurement off the main thread. Talks in plain, cloneable data.
import { measure, checkPhoto, rectify, uncertainty, autoCreases, size } from './pipeline.js';
import { toGray, cardFromCorners } from './vision.js';

let imgs = [], f35 = [], manual = null, frames = [], last = null; // frames: photo <-> mm of each result, so a click on an older one still lands
export function handle(msg, post) {
  if (msg.type === 'photo') { const N = msg.photos.map(p => ({ data: new Uint8ClampedArray(p.data), width: p.width, height: p.height })), F = msg.photos.map(p => p.f35); if (msg.add) { imgs.push(...N); f35.push(...F); } else { imgs = N; f35 = F; manual = null; frames = []; } }
  if (msg.corners) { const c = cardFromCorners(toGray(imgs[0]), msg.corners); if (!c) return post({ type: 'error', code: 'badcorners' }); manual = [c]; }
  const say = (step, i) => post({ type: 'progress', step, photo: (i ?? -1) + 1, of: imgs.length }); say('card');
  // A click on the drawing: its colour is added to the sheet or taken off, on top of the earlier clicks.
  const from = msg.pick || msg.keep, old = from && frames[from.view], opts = msg.opts;
  if (old) opts.shown = old.shown; if (msg.pick && old) { opts.picks = [...(opts.picks || []), { pts: old.toPxAll(...msg.pick.at), keep: msg.pick.keep }]; }
  // Another symmetry for the same photos only redraws the outline.
  const m = msg.type === 'symmetry' && last ? last.redraw(opts.sym) : measure(imgs, { ...opts, f35, cards: manual }, say), img = m.img;
  if (m.error) return post({ type: 'error', code: m.error });
  if (msg.pick && old && !(m.poly && ['ok', 'hole'].includes(m.seg.pick))) return post({ type: 'nopick', code: m.seg?.pick || 'same' });
  last = m; let b;
  if (m.poly) { const s = size(m.poly), g = Math.max(s.w, s.h) * 0.04 + 10; b = [-g, -g, s.w + g, s.h + g]; }
  else {
    const c = m.toMM(...m.cards[0].img[0]), W = img.width, H = img.height, P = [[0, 0], [W, 0], [W, H], [0, H]].map(p => m.toMM(...p));
    const lim = (v, o) => Math.min(o + 1800, Math.max(o - 1800, v)); b = [lim(Math.min(...P.map(p => p[0])), c[0]), lim(Math.min(...P.map(p => p[1])), c[1]), lim(Math.max(...P.map(p => p[0])), c[0]), lim(Math.max(...P.map(p => p[1])), c[1])];
  }
  // The picture reaches further than the drawing, so that a part left out can be seen and clicked.
  const far = Math.max(b[2] - b[0], b[3] - b[1]) * 0.6, C = [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]].map(p => m.toMM(...p)), X = C.map(p => p[0]), Y = C.map(p => p[1]);
  const area = m.poly ? [Math.min(b[0], Math.max(b[0] - far, Math.min(...X))), Math.min(b[1], Math.max(b[1] - far, Math.min(...Y))), Math.max(b[2], Math.min(b[2] + far, Math.max(...X))), Math.max(b[3], Math.min(b[3] + far, Math.max(...Y)))] : b;
  const res = Math.min(1.2 / m.solve.cam.mmPerPx(...m.cards[0].img[0]), 3600 / Math.max(area[2] - area[0], area[3] - area[1])), flat = rectify(img, m, area, res), s = m.poly && size(m.poly);
  frames.push({ toPx: m.toPx, toPxAll: m.toPxAll, shown: m.shown });
  post({
    type: 'result', view: frames.length - 1, opts, area, moved: old && from.points.map(p => m.toMM(...old.toPx(...p))), check: checkPhoto(img, m), height: m.solve.height, poly: m.poly, holes: m.holes, pick: msg.pick && old && m.seg.pick, sym: m.sym, photos: { used: m.used.length, of: imgs.length, shown: m.shown, other: m.skipped.filter(s => s.why === 'other').length, nocard: m.skipped.filter(s => s.why === 'nocard').length }, creases: m.poly ? autoCreases(m.poly) : [], unc: s && uncertainty(m, s.w, s.h), bounds: b,
    flat: { data: flat.data.buffer, width: flat.width, height: flat.height }, tolerance: m.seg?.tolerance || null, contrast: m.seg?.contrast || 0,
    cards: m.cards.map(c => ({ px: Math.hypot(c.img[1][0] - c.img[0][0], c.img[1][1] - c.img[0][1]), outline: c.img.slice(0, 4).map(p => m.toMM(...p)) })),
  }, [flat.data.buffer]);
}
