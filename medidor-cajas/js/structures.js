// Box structures the app knows. To add one: its flat outlines (mm, any size, they are compared by shape), how the
// folded base follows from the sheet, and its strength constants.

/** Full outline from the quarter at x >= 0, y >= 0 (centre at 0,0), listed from the top centre to the right centre. */
const mirror4 = q => { const r = q.map(([x, y]) => [x, -y]).reverse(), h = [...q, ...r]; return [...h, ...h.map(([x, y]) => [-x, y]).reverse()].filter((p, i, a) => { const o = a[(i + a.length - 1) % a.length]; return p[0] !== o[0] || p[1] !== o[1]; }); };

export const STRUCTURES = [{
  id: '12-6-foldover-ends', name: '12-6',
  // Every known cut of this structure. Slits have no width and are left out.
  outlines: [
    // Notched sides, drawing 793 x 432.
    mirror4([[0, 375.5], [28.5, 375.5], [31.5, 390.5], [49, 390.5], [50.5, 396.5], [76, 396.5], [77.5, 390.5], [119.5, 390.5], [119.5, 299], [126, 289.5], [126, 282.5], [139.5, 282.5], [139.5, 314], [193.5, 314], [193.5, 269], [216, 269], [216, 147], [199, 147], [199, 97], [216, 97], [216, 25], [199, 25], [199, 0]]),
    // Straight sides with a wide recess and round hand holes, about 813 x 452.
    mirror4([[0, 387], [25, 387], [31, 400], [65, 404], [120, 399], [121, 302], [126, 288], [141, 291], [144, 315], [221, 315], [225, 144], [223, 137], [210, 128], [210, 0]]),
  ],
  // The long side of the sheet holds the length plus four heights (end walls folded over); the short side, the width plus two.
  // Offsets checked on two drawings: sheet 820 x 443, inside height 93 -> outside base 404 x 254; sheet 793 x 432, height 90 -> 389 x 249.
  height: { inside: 95, range: 10 },
  base: (long, short, h) => ({ lengthMm: long - 416 - 4 * (h - 93), widthMm: short - 189 - 2 * (h - 93) }),
  /* BCT = K * ECT * sqrt(outside perimeter, in). K comes from ONE lab test: 5 boxes, average 1,230 lbf
     (1,104 to 1,380), nominal 44 ECT C flute, about 404 x 254 mm outside base. K already holds caliper
     (McKee), the double end walls and the horizontal flutes of the side walls: do not add factors for them.
     - B and E: K scaled by the square root of caliper, not tested. BC: capped at the C value on purpose, short walls crush.
     - K predicts the AVERAGE box. The weakest one was 10% lower, so the safety factor must cover that as well as
       humidity, stacking time and the pallet.
     - The 15% size limit is engineering judgment. */
  k: { C: 3.884, B: 3.477, E: 2.458, BC: 3.884 },
  grades: { C: [32, 40, 44, 55], B: [26, 32, 44, 55], E: [26], BC: [44, 61, 71] },
  tested: { flute: 'C', ect: 44 },
  reference: { lengthMm: 404, widthMm: 254, tolerance: 0.15 },
}];
