// node tools/tarifas.mjs [--ver]   precios.json (private) -> js/tarifas.js (private): USD per m2 of board by colour, flute and grade.
// For each grade, the cheapest American combination that reaches it. Both files stay out of git.
import fs from 'node:fs';
const at = f => new URL('../' + f, import.meta.url), P = JSON.parse(fs.readFileSync(at('precios.json'), 'utf8')), show = process.argv.includes('--ver');
const G = 4.88242764, RCT = { liner: 2, medium: 1.6 }, TAKE = { B: 1.32, C: 1.43, E: 1.26 };
const KRAFT = [26, 33, 35, 42, 52, 56, 62, 68, 69, 72], WHITE = [33, 36, 56, 68], MEDIUM = [26, 33, 36, 41, 45]; // lb per 1,000 ft2
/* Grades are nominal. The paper formula rates the board of the BCT test (precios.json, "pruebaBct") higher than the grade it is
   sold as, and K was worked out with the nominal grade. So the calculated ECT has to reach that same multiple of the grade, or
   the box would not hold the BCT that K predicts. */
const single = (a, m, b, f) => (RCT.liner * (a + b) + RCT.medium * TAKE[f] * m) / 6, SCALE = single(...P.pruebaBct.papeles, 'C') / P.pruebaBct.ect, SPREAD = 16; // liners alike, so the board does not warp
const grades = { C: [32, 40, 44, 55], B: [26, 32, 44, 55], E: [26], BC: [44, 61, 71] };
/** Cheapest combination per colour, flute and grade at the given paper prices. */
function table(P, title) {
const out = {}; if (show) console.log(title);
for (const [color, outer, usd] of [['kraft', KRAFT, P.kraft], ['blanco', WHITE, P.blanco]]) for (const f in grades) for (const g of grades[f]) {
  const need = g * SCALE - 1e-9; let best = null; const keep = (ect, cost, name) => { if (ect >= need && (!best || cost < best.cost)) best = { cost, name, ect }; };
  for (const a of outer) for (const b of KRAFT) {
    if (Math.abs(a - b) > SPREAD) continue; const top = Math.max(a, b);
    for (const m of MEDIUM) { if (m > top) continue;
      if (f !== 'BC') keep(single(a, m, b, f), a * usd + b * P.kraft + m * TAKE[f] * P.medium, `${a}/${m}/${b}`);
      else for (const c of KRAFT) for (const n of MEDIUM) if (n <= top) keep((RCT.liner * (a + b + c) + RCT.medium * (TAKE.C * m + TAKE.B * n)) / 6, a * usd + (b + c) * P.kraft + (m * TAKE.C + n * TAKE.B) * P.medium, `${a}/${m}/${c}/${n}/${b}`);
    }
  }
  if (show) console.log(color, f, g, best ? `${best.name} ${best.ect.toFixed(1)}` : 'sin papel'); if (best) ((out[color] ||= {})[f] ||= {})[g] = +(best.cost * G / 1e6 + P.procesoP1).toFixed(5);
}
return out;
}
const same = P.masBarato, cheap = { ...P, blanco: same, kraft: same, medium: same }; // "Más barato": every paper at one price
fs.writeFileSync(at('js/tarifas.js'), `export const RATES = ${JSON.stringify(table(P, 'normal'))};\nexport const CHEAP = ${JSON.stringify(table(cheap, 'más barato'))};\n`);
