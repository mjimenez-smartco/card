// Runs the measurement off the main thread. Talks in plain, cloneable data.
import { measure, checkPhoto, rectify, uncertainty, autoCreases, size } from './pipeline.js';
import { toGray, cardFromCorners } from './vision.js';

let img = null, manual = null;
export function handle(msg, post) {
  if (msg.type === 'photo') { img = { data: new Uint8ClampedArray(msg.data), width: msg.width, height: msg.height }; manual = null; }
  if (msg.corners) { const c = cardFromCorners(toGray(img), msg.corners); if (!c) return post({ type: 'error', code: 'badcorners' }); manual = [c.id < 0 ? { ...c, id: msg.opts.cardId } : c]; }
  post({ type: 'progress', step: 'card' });
  const m = measure(img, { ...msg.opts, cards: manual }, step => post({ type: 'progress', step }));
  if (m.error) return post({ type: 'error', code: m.error });
  let b;
  if (m.poly) { const s = size(m.poly), g = Math.max(s.w, s.h) * 0.04 + 10; b = [-g, -g, s.w + g, s.h + g]; }
  else {
    const c = m.toMM(...m.cards[0].img[0]), W = img.width, H = img.height, P = [[0, 0], [W, 0], [W, H], [0, H]].map(p => m.toMM(...p));
    const lim = (v, o) => Math.min(o + 1800, Math.max(o - 1800, v)); b = [lim(Math.min(...P.map(p => p[0])), c[0]), lim(Math.min(...P.map(p => p[1])), c[1]), lim(Math.max(...P.map(p => p[0])), c[0]), lim(Math.max(...P.map(p => p[1])), c[1])];
  }
  const res = Math.min(1.2 / m.solve.cam.mmPerPx(...m.cards[0].img[0]), 3000 / Math.max(b[2] - b[0], b[3] - b[1])), flat = rectify(img, m, b, res), s = m.poly && size(m.poly);
  post({
    type: 'result', check: checkPhoto(img, m), height: m.solve.height, poly: m.poly, creases: m.poly ? autoCreases(m.poly) : [], unc: s && uncertainty(m, s.w, s.h), bounds: b,
    flat: { data: flat.data.buffer, width: flat.width, height: flat.height }, tolerance: m.seg?.tolerance || null, contrast: m.seg?.contrast || 0,
    cards: m.cards.map(c => ({ id: c.id, px: Math.hypot(c.img[1][0] - c.img[0][0], c.img[1][1] - c.img[0][1]), outline: c.img.slice(0, 4).map(p => m.toMM(...p)) })),
  }, [flat.data.buffer]);
}
