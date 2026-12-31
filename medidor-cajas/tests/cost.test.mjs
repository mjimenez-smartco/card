// node tests/cost.test.mjs
import assert from 'node:assert/strict'; import { requiredEct } from '../js/ect.js'; import { STRUCTURES } from '../js/structures.js'; import { match, compare } from '../js/match.js'; import { grossArea, price, perLayer } from '../js/price.js';
const S = STRUCTURES[0], q = (L, W, o) => requiredEct({ outsideLengthMm: L, outsideWidthMm: W, ...o }, S), load = { grossWeightLb: 6, boxesHigh: 20, safetyFactor: 10 };
for (const [L, W, o, ect, grade, bct, warn] of [
  [404, 254, { targetBctLbf: 1230 }, 44.00, 44, 1230, ''], [389, 249, { targetBctLbf: 1102 }, 40.03, 44, 1211, ''], [389, 249, load, 41.41, 44, 1211, ''], [249, 389, load, 41.41, 44, 1211, ''],
  [389, 249, { ...load, safetyFactor: 5 }, 20.71, 32, 881, 'EXTRAPOLATED'], [389, 249, { ...load, safetyFactor: 5, flute: 'B' }, 23.13, 26, 641, 'EXTRAPOLATED'], [389, 249, { ...load, safetyFactor: 14 }, 57.98, null, null, 'NO_STANDARD_GRADE'], [511, 374, { targetBctLbf: 1102 }, 33.99, 40, 1297, 'SIZE_OUT_OF_RANGE,EXTRAPOLATED'],
]) { const r = q(L, W, o); assert(Math.abs(r.requiredEct - ect) < 0.01, `${r.requiredEct} ${ect}`); assert.equal(r.recommendedGrade, grade); assert(bct === null ? r.predictedBctLbf === null : Math.abs(r.predictedBctLbf - bct) <= 1); assert.equal(r.warnings.join(), warn); }
for (const [L, W, o] of [[0, 249, load], [389, -1, load], [389, 249, { ...load, boxesHigh: 1 }], [389, 249, { ...load, boxesHigh: 2.5 }], [389, 249, { ...load, grossWeightLb: undefined }], [389, 249, { ...load, boxesHigh: undefined }], [389, 249, { ...load, safetyFactor: undefined }], [389, 249, { ...load, flute: 'A' }]]) assert.throws(() => q(L, W, o), RangeError);
// Base from the sheet, on two real drawings.
assert.deepEqual(S.base(820, 443, 93), { lengthMm: 404, widthMm: 254 }); assert.deepEqual(S.base(793, 432, 90), { lengthMm: 389, widthMm: 249 });
// Same shape in any size, proportion or turn; other shapes do not match.
const bent = (f) => S.outlines[0].map(f); for (const f of [p => p, ([x, y]) => [y * 1.4 + 9, x * 1.4], ([x, y]) => [x * 1.05, y * 0.97], ([x, y]) => [-x, y + 50]]) assert(match(bent(f)));
assert(match(S.outlines[1].map(([x, y]) => [y * 1.1 + 5, x * 1.1])), 'the cut with hand holes'); const wiggle = bent(([x, y], i) => [x + 2.5 * Math.sin(i * 7), y + 2.5 * Math.cos(i * 5)]); assert(match(wiggle), JSON.stringify(compare(wiggle, S)));
for (const P of [[[0, 0], [793, 0], [793, 432], [0, 432]], [[90, 0], [342, 0], [342, 90], [432, 90], [432, 700], [342, 700], [342, 793], [90, 793], [90, 700], [0, 700], [0, 90], [90, 90]], bent(([x, y]) => [x, y * 3])]) assert.equal(match(P), null);
// Layout (same areas as the box costing tool) and price.
for (const [l, w, a] of [[820, 443, 0.3878], [793, 432, 0.3671], [500, 300, 0.1628], [1000, 600, 0.6303], [1100, 520, 0.6089]]) assert(Math.abs(grossArea(l, w) - a) < 1e-4, `${l} ${grossArea(l, w)}`); assert.equal(grossArea(2500, 1800), null);
const p = price({ longMm: 820, shortMm: 443, flute: 'C', color: 'kraft', grade: 44, extras: 0.1, margin: 0.25 }, { kraft: { C: { 44: 1 } } }); assert(Math.abs(p.price - (0.38779 + 0.1) / 0.75) < 1e-4); assert.equal(price({ longMm: 820, shortMm: 443, flute: 'C', color: 'blanco', grade: 55, extras: 0, margin: 0 }, { kraft: {} }).error, 'paper');
{ const q = price({ longMm: 820, shortMm: 443, flute: 'C', color: 'kraft', grade: 44, extras: 0.1, sell: p.price }, { kraft: { C: { 44: 1 } } }); assert(Math.abs(q.margin - 0.25) < 1e-9); assert.equal(q.price, p.price); }
// 48 x 40 in pallet: 12 of the 12-6, 4 of 600 x 400, one that is too big.
for (const [l, w, n] of [[404, 254, 12], [389, 249, 12], [254, 404, 12], [600, 400, 4], [385, 243, 12], [409, 259, 12], [1300, 1300, 0]]) assert.equal(perLayer(l, w), n, `${l} x ${w}: ${perLayer(l, w)}`);
console.log('ok');
