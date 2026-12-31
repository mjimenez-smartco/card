// From sheet size to price per box, plant P1. The rates (USD per m2 by flute, colour and grade) live in tarifas.js,
// a private file made by tools/tarifas.mjs. Paper prices and combinations never reach the page.
const IN = 25.4, TRIM = 1, ROLL = 96, SHEET = [66, 80], MAX_OUTS = 6, MAX_UPS = 2, SOFT_OUTS = 2, WORTH = 0.02; // inches
/** Board used per box in m2, trim included: the roll and arrangement that waste least. Flutes run along the long side. Null if it does not fit. */
export function grossArea(longMm, shortMm) {
  const best = lim => { let b = null; for (let o = 1; o <= lim; o++) for (let u = 1; u <= MAX_UPS; u++) {
    const f = longMm * o / IN + TRIM, p = shortMm * u / IN + TRIM; if (Math.min(f, p) > SHEET[0] + 1e-9 || Math.max(f, p) > SHEET[1] + 1e-9) continue;
    for (let r = 1; r <= MAX_OUTS; r++) { const roll = Math.ceil(f * r + TRIM - 1e-9); if (roll > ROLL) break; const a = roll * p * IN * IN / 1e6 / (o * u * r); if (!b || a < b - 1e-12) b = a; }
  } return b; };
  const few = best(SOFT_OUTS), any = best(MAX_OUTS); return few && any > few * (1 - WORTH) ? few : any;
}
const PALLET = [48, 40], OVERHANG = 1; // inches; the overhang is the total per direction, and also covers the error of the photo
/** Boxes per layer on a 48 x 40 in pallet, all facing the same way, as trays are stacked. */
export function perLayer(lengthMm, widthMm) {
  const [X, Y] = PALLET.map(v => (v + OVERHANG) * IN), n = (l, w) => Math.floor(X / l) * Math.floor(Y / w);
  return Math.max(n(lengthMm, widthMm), n(widthMm, lengthMm));
}
/** Margin is on the price: 25% margin means the cost is 75% of it. With a selling price, the margin it leaves instead. */
export function price({ longMm, shortMm, flute, color, grade, extras, margin, sell }, rates) {
  const area = grossArea(longMm, shortMm), rate = rates?.[color]?.[flute]?.[grade];
  if (!area) return { error: 'size' }; if (!rate) return { error: rates ? 'paper' : 'rates' };
  const cost = area * rate + extras; return { cost, price: sell ?? cost / (1 - margin), margin: sell ? 1 - cost / sell : margin, minBoxes: Math.ceil(3000 / area) };
}
