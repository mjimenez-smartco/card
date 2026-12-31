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
/** Margin is on the price: 25% margin means the cost is 75% of it. */
export function price({ longMm, shortMm, flute, color, grade, extras, margin }, rates) {
  const area = grossArea(longMm, shortMm), rate = rates?.[color]?.[flute]?.[grade];
  if (!area) return { error: 'size' }; if (!rate) return { error: rates ? 'paper' : 'rates' };
  return { price: (area * rate + extras) / (1 - margin), minBoxes: Math.ceil(3000 / area) };
}
