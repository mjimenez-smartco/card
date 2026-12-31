// Edge crush test a box needs, from its base and its load. Constants and their origin: structures.js.
/** Base in mm, outside; weight in lb, gross. Give either weight, boxes high and safety factor, or a target BCT. */
export function requiredEct({ outsideLengthMm, outsideWidthMm, safetyFactor, flute = 'C', grossWeightLb, boxesHigh, targetBctLbf }, s) {
  const pos = (v, n) => { if (!Number.isFinite(v) || v <= 0) throw new RangeError(`${n} must be > 0`); };
  pos(outsideLengthMm, 'outsideLengthMm'); pos(outsideWidthMm, 'outsideWidthMm');
  if (!s.k[flute]) throw new RangeError(`Unsupported flute: ${flute}`);
  const L = Math.max(outsideLengthMm, outsideWidthMm), W = Math.min(outsideLengthMm, outsideWidthMm);
  const perimeterIn = (2 * (L + W)) / 25.4;
  let loadLbf = null, requiredBctLbf;
  if (targetBctLbf != null) { pos(targetBctLbf, 'targetBctLbf'); requiredBctLbf = targetBctLbf; }
  else {
    pos(grossWeightLb, 'grossWeightLb'); pos(safetyFactor, 'safetyFactor');
    if (!Number.isInteger(boxesHigh) || boxesHigh < 2) throw new RangeError('boxesHigh must be an integer >= 2');
    loadLbf = grossWeightLb * (boxesHigh - 1); requiredBctLbf = loadLbf * safetyFactor;
  }
  const lbfPerEct = s.k[flute] * Math.sqrt(perimeterIn), ect = requiredBctLbf / lbfPerEct;
  const grade = s.grades[flute].find(g => g >= ect - 1e-9) ?? null;
  const predictedBctLbf = grade === null ? null : grade * lbfPerEct;
  const warnings = [], { lengthMm, widthMm, tolerance } = s.reference;
  if (Math.abs(L / lengthMm - 1) > tolerance || Math.abs(W / widthMm - 1) > tolerance) warnings.push('SIZE_OUT_OF_RANGE');
  if (grade === null) warnings.push('NO_STANDARD_GRADE');
  if (flute !== s.tested.flute || (grade !== null && grade !== s.tested.ect)) warnings.push('EXTRAPOLATED');
  return { perimeterIn, loadLbf, requiredBctLbf, requiredEct: ect, recommendedGrade: grade, predictedBctLbf, achievedSafetyFactor: loadLbf && predictedBctLbf ? predictedBctLbf / loadLbf : null, warnings };
}
