import {
  forwardStyleModel,
  type StyleNeuralWeights,
} from './neural-handwriting-model';

/** A single continuous pen/pencil stroke: array of [x, y, pressure?] points in [0..1] glyph box (baseline ≈ 0.72). */
export type StrokePoint = [number, number, number?];
export type StrokePolyline = StrokePoint[];

export interface GlyphDefinition {
  /** Advance width relative to glyph em-height (1.0) */
  width: number;
  strokes: StrokePolyline[];
  /** True if glyph curves/loops heavily (fed to neural style model) */
  isLoop?: boolean;
  /** True if glyph descends below baseline */
  isDescender?: boolean;
}

/** Smooth polyline through control points using Catmull-Rom interpolation. */
export function catmullRomSmooth(points: StrokePolyline, stepsPerSeg = 4): StrokePolyline {
  if (points.length <= 2) return points;
  const out: StrokePolyline = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const pr1 = p1[2] ?? 0.85;
    const pr2 = p2[2] ?? 0.85;
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y, pr1 + (pr2 - pr1) * t]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Mohammad's authentic handwritten Latin, Greek, Symbol & Persian Digit glyph library.
 * Coordinates: x in [0..width], y=0.0 cap top, y=0.34 x-height top, y=0.72 baseline, y=1.0 descender.
 */
export const LATIN_AND_DIGIT_STROKES: Record<string, GlyphDefinition> = {
  // === PERSIAN DIGITS (modeled directly after Mohammad's 6 real notebooks!) ===
  '۰': {
    width: 0.36,
    isLoop: true,
    strokes: [
      [[0.17, 0.44, 0.72], [0.25, 0.51, 0.95], [0.24, 0.64, 0.88], [0.15, 0.68, 0.82], [0.09, 0.57, 0.85], [0.13, 0.46, 0.72], [0.17, 0.44, 0.68]],
    ],
  },
  '۱': {
    width: 0.28,
    strokes: [
      [[0.11, 0.2, 0.72], [0.15, 0.45, 0.95], [0.19, 0.72, 0.72]],
    ],
  },
  '۲': {
    width: 0.44,
    isLoop: true,
    strokes: [
      [[0.36, 0.24, 0.7], [0.26, 0.31, 0.92], [0.14, 0.24, 0.95], [0.16, 0.46, 0.96], [0.19, 0.73, 0.7]],
    ],
  },
  '۳': {
    width: 0.5,
    isLoop: true,
    strokes: [
      [[0.42, 0.2, 0.68], [0.35, 0.31, 0.9], [0.28, 0.22, 0.88], [0.21, 0.32, 0.92], [0.13, 0.21, 0.95], [0.15, 0.48, 0.96], [0.18, 0.73, 0.7]],
    ],
  },
  '۴': {
    width: 0.48,
    strokes: [
      [[0.34, 0.16, 0.7], [0.16, 0.26, 0.92], [0.32, 0.38, 0.9], [0.15, 0.47, 0.96], [0.21, 0.73, 0.7]],
    ],
  },
  '۵': {
    width: 0.44,
    isLoop: true,
    strokes: [
      // Mohammad's signature pointed teardrop inverted-heart ५/۵!
      [[0.23, 0.22, 0.72], [0.36, 0.46, 0.9], [0.35, 0.68, 0.95], [0.22, 0.73, 0.92], [0.09, 0.65, 0.94], [0.12, 0.44, 0.9], [0.23, 0.23, 0.65]],
    ],
  },
  '۶': {
    width: 0.44,
    isLoop: true,
    strokes: [
      [[0.36, 0.19, 0.7], [0.21, 0.3, 0.92], [0.16, 0.44, 0.96], [0.29, 0.42, 0.85], [0.18, 0.56, 0.94], [0.24, 0.73, 0.68]],
    ],
  },
  '۷': {
    width: 0.44,
    strokes: [
      [[0.08, 0.19, 0.72], [0.19, 0.52, 0.96], [0.22, 0.72, 0.95], [0.36, 0.22, 0.7]],
    ],
  },
  '۸': {
    width: 0.44,
    strokes: [
      [[0.08, 0.71, 0.72], [0.19, 0.35, 0.94], [0.23, 0.19, 0.96], [0.36, 0.71, 0.7]],
    ],
  },
  '۹': {
    width: 0.44,
    isLoop: true,
    strokes: [
      [[0.27, 0.36, 0.75], [0.16, 0.39, 0.9], [0.12, 0.24, 0.92], [0.26, 0.18, 0.95], [0.31, 0.36, 0.94], [0.3, 0.73, 0.68]],
    ],
  },

  // === ASCII DIGITS mapped to the same fast student strokes ===
  '0': { width: 0.44, isLoop: true, strokes: [[[0.24, 0.22], [0.1, 0.34], [0.09, 0.6], [0.22, 0.73], [0.36, 0.59], [0.37, 0.32], [0.24, 0.22]]] },
  '1': { width: 0.3, strokes: [[[0.08, 0.32], [0.18, 0.18], [0.17, 0.72]]] },
  '2': { width: 0.46, isLoop: true, strokes: [[[0.09, 0.3], [0.24, 0.18], [0.37, 0.28], [0.26, 0.5], [0.08, 0.71], [0.4, 0.7]]] },
  '3': { width: 0.46, isLoop: true, strokes: [[[0.1, 0.24], [0.31, 0.19], [0.35, 0.36], [0.2, 0.44], [0.37, 0.53], [0.31, 0.72], [0.09, 0.68]]] },
  '4': { width: 0.48, strokes: [[[0.33, 0.19], [0.08, 0.53], [0.42, 0.52]], [[0.32, 0.2], [0.31, 0.73]]] },
  '5': { width: 0.46, isLoop: true, strokes: [[[0.37, 0.2], [0.13, 0.21], [0.11, 0.44], [0.29, 0.42], [0.38, 0.58], [0.23, 0.73], [0.08, 0.67]]] },
  '6': { width: 0.46, isLoop: true, strokes: [[[0.35, 0.2], [0.15, 0.33], [0.09, 0.59], [0.23, 0.73], [0.37, 0.6], [0.3, 0.45], [0.11, 0.5]]] },
  '7': { width: 0.45, strokes: [[[0.08, 0.2], [0.39, 0.19], [0.21, 0.72]]] },
  '8': { width: 0.46, isLoop: true, strokes: [[[0.23, 0.45], [0.11, 0.32], [0.23, 0.18], [0.35, 0.31], [0.22, 0.45], [0.09, 0.6], [0.23, 0.73], [0.37, 0.59], [0.23, 0.45]]] },
  '9': { width: 0.46, isLoop: true, strokes: [[[0.34, 0.36], [0.2, 0.44], [0.1, 0.31], [0.22, 0.18], [0.36, 0.3], [0.32, 0.62], [0.17, 0.73]]] },

  // === LOWERCASE LATIN MATH LETTERS (Mohammad's real cursive shapes!) ===
  a: { width: 0.46, isLoop: true, strokes: [[[0.34, 0.42], [0.2, 0.35], [0.09, 0.5], [0.12, 0.71], [0.26, 0.72], [0.35, 0.46]], [[0.35, 0.38], [0.34, 0.71], [0.41, 0.73]]] },
  b: { width: 0.46, isLoop: true, strokes: [[[0.11, 0.14], [0.11, 0.72]], [[0.12, 0.5], [0.27, 0.36], [0.38, 0.5], [0.28, 0.72], [0.12, 0.7]]] },
  c: { width: 0.4, isLoop: true, strokes: [[[0.34, 0.42], [0.21, 0.36], [0.09, 0.51], [0.15, 0.71], [0.34, 0.69]]] },
  d: { width: 0.46, isLoop: true, strokes: [[[0.34, 0.45], [0.18, 0.36], [0.08, 0.53], [0.18, 0.72], [0.34, 0.64]], [[0.35, 0.12], [0.34, 0.72]]] },
  e: { width: 0.42, isLoop: true, strokes: [[[0.1, 0.56], [0.35, 0.5], [0.31, 0.37], [0.15, 0.38], [0.08, 0.56], [0.19, 0.72], [0.36, 0.67]]] },
  f: { width: 0.36, isDescender: true, strokes: [[[0.32, 0.18], [0.2, 0.14], [0.16, 0.42], [0.14, 0.86]], [[0.06, 0.42], [0.3, 0.4]]] },
  g: { width: 0.46, isLoop: true, isDescender: true, strokes: [[[0.35, 0.42], [0.2, 0.36], [0.09, 0.51], [0.18, 0.7], [0.35, 0.58]], [[0.36, 0.39], [0.33, 0.89], [0.19, 0.99], [0.08, 0.9]]] },
  h: { width: 0.46, strokes: [[[0.11, 0.13], [0.1, 0.72]], [[0.11, 0.52], [0.26, 0.38], [0.36, 0.49], [0.36, 0.72]]] },
  i: { width: 0.24, strokes: [[[0.12, 0.39], [0.13, 0.72]], [[0.12, 0.21], [0.15, 0.23]]] },
  j: { width: 0.28, isDescender: true, strokes: [[[0.19, 0.39], [0.18, 0.88], [0.08, 0.98]], [[0.19, 0.21], [0.22, 0.22]]] },
  k: { width: 0.44, strokes: [[[0.11, 0.14], [0.1, 0.73]], [[0.36, 0.37], [0.13, 0.54], [0.38, 0.73]]] },
  l: { width: 0.24, strokes: [[[0.14, 0.14], [0.13, 0.71], [0.2, 0.73]]] },
  m: { width: 0.64, strokes: [[[0.08, 0.4], [0.08, 0.72]], [[0.09, 0.49], [0.21, 0.37], [0.31, 0.48], [0.31, 0.72]], [[0.32, 0.49], [0.45, 0.37], [0.56, 0.49], [0.56, 0.73]]] },
  n: { width: 0.46, strokes: [[[0.09, 0.4], [0.09, 0.72]], [[0.1, 0.49], [0.26, 0.37], [0.37, 0.5], [0.38, 0.73]]] },
  o: { width: 0.44, isLoop: true, strokes: [[[0.23, 0.36], [0.09, 0.49], [0.11, 0.69], [0.25, 0.73], [0.37, 0.58], [0.35, 0.4], [0.23, 0.36]]] },
  p: { width: 0.46, isLoop: true, isDescender: true, strokes: [[[0.12, 0.38], [0.1, 0.98]], [[0.12, 0.47], [0.28, 0.36], [0.38, 0.52], [0.27, 0.71], [0.11, 0.68]]] },
  q: { width: 0.46, isLoop: true, isDescender: true, strokes: [[[0.34, 0.43], [0.18, 0.37], [0.09, 0.54], [0.19, 0.71], [0.34, 0.6]], [[0.35, 0.39], [0.34, 0.98]]] },
  r: { width: 0.34, strokes: [[[0.1, 0.41], [0.11, 0.72]], [[0.11, 0.51], [0.22, 0.39], [0.31, 0.41]]] },
  s: { width: 0.4, isLoop: true, strokes: [[[0.34, 0.42], [0.18, 0.36], [0.1, 0.46], [0.28, 0.56], [0.33, 0.68], [0.18, 0.73], [0.08, 0.67]]] },
  t: { width: 0.34, strokes: [[[0.17, 0.16], [0.16, 0.68], [0.26, 0.73]], [[0.06, 0.39], [0.31, 0.37]]] },
  u: { width: 0.46, strokes: [[[0.09, 0.39], [0.1, 0.66], [0.23, 0.73], [0.35, 0.59]], [[0.36, 0.39], [0.36, 0.73]]] },
  v: { width: 0.42, strokes: [[[0.07, 0.39], [0.21, 0.72], [0.36, 0.37]]] },
  w: { width: 0.58, strokes: [[[0.06, 0.39], [0.16, 0.72], [0.29, 0.47], [0.42, 0.72], [0.53, 0.38]]] },
  x: {
    // Mohammad's signature fast rounded math `x` (narrow curved arch + diagonal cross!)
    width: 0.44,
    isLoop: true,
    strokes: [
      [[0.08, 0.42, 0.72], [0.18, 0.38, 0.92], [0.25, 0.54, 0.95], [0.22, 0.72, 0.72]],
      [[0.36, 0.37, 0.72], [0.24, 0.54, 0.95], [0.11, 0.72, 0.72]],
    ],
  },
  y: {
    width: 0.44,
    isLoop: true,
    isDescender: true,
    strokes: [
      [[0.09, 0.39, 0.74], [0.14, 0.63, 0.92], [0.28, 0.65, 0.94], [0.37, 0.39, 0.9]],
      [[0.36, 0.41, 0.92], [0.32, 0.88, 0.9], [0.18, 0.99, 0.72], [0.09, 0.9, 0.62]],
    ],
  },
  z: { width: 0.42, strokes: [[[0.08, 0.4], [0.35, 0.39], [0.09, 0.72], [0.37, 0.7]]] },

  // === UPPERCASE LATIN MATH & PHYSICS VARIABLES ===
  A: { width: 0.54, strokes: [[[0.07, 0.73], [0.27, 0.16], [0.46, 0.73]], [[0.14, 0.5], [0.4, 0.48]]] },
  B: { width: 0.5, isLoop: true, strokes: [[[0.11, 0.17], [0.1, 0.73]], [[0.11, 0.19], [0.35, 0.21], [0.38, 0.36], [0.13, 0.44], [0.41, 0.53], [0.36, 0.71], [0.11, 0.72]]] },
  C: { width: 0.48, isLoop: true, strokes: [[[0.41, 0.25], [0.25, 0.17], [0.1, 0.35], [0.1, 0.62], [0.27, 0.73], [0.42, 0.64]]] },
  D: { width: 0.52, isLoop: true, strokes: [[[0.11, 0.17], [0.1, 0.73]], [[0.11, 0.19], [0.36, 0.24], [0.43, 0.48], [0.31, 0.71], [0.11, 0.72]]] },
  E: { width: 0.46, strokes: [[[0.11, 0.17], [0.11, 0.73]], [[0.11, 0.19], [0.39, 0.18]], [[0.12, 0.45], [0.34, 0.44]], [[0.11, 0.72], [0.4, 0.7]]] },
  F: { width: 0.44, strokes: [[[0.12, 0.17], [0.11, 0.73]], [[0.12, 0.19], [0.4, 0.18]], [[0.12, 0.45], [0.34, 0.44]]] },
  G: { width: 0.52, isLoop: true, strokes: [[[0.41, 0.25], [0.24, 0.17], [0.09, 0.38], [0.13, 0.68], [0.34, 0.73], [0.43, 0.54], [0.28, 0.52]]] },
  H: { width: 0.52, strokes: [[[0.11, 0.16], [0.11, 0.73]], [[0.42, 0.16], [0.41, 0.73]], [[0.11, 0.45], [0.42, 0.44]]] },
  I: { width: 0.26, strokes: [[[0.14, 0.17], [0.13, 0.73]]] },
  J: { width: 0.4, strokes: [[[0.33, 0.17], [0.31, 0.66], [0.18, 0.74], [0.07, 0.63]]] },
  K: { width: 0.5, strokes: [[[0.11, 0.16], [0.11, 0.73]], [[0.43, 0.18], [0.14, 0.47], [0.45, 0.73]]] },
  L: { width: 0.44, strokes: [[[0.11, 0.17], [0.11, 0.72], [0.4, 0.71]]] },
  M: { width: 0.64, strokes: [[[0.08, 0.73], [0.11, 0.17], [0.32, 0.52], [0.53, 0.17], [0.56, 0.73]]] },
  N: { width: 0.54, strokes: [[[0.1, 0.73], [0.11, 0.17], [0.43, 0.72], [0.45, 0.16]]] },
  O: { width: 0.52, isLoop: true, strokes: [[[0.26, 0.17], [0.1, 0.34], [0.1, 0.62], [0.27, 0.73], [0.43, 0.57], [0.43, 0.3], [0.26, 0.17]]] },
  P: { width: 0.48, isLoop: true, strokes: [[[0.11, 0.17], [0.1, 0.73]], [[0.11, 0.19], [0.36, 0.2], [0.41, 0.35], [0.3, 0.47], [0.12, 0.47]]] },
  Q: { width: 0.54, isLoop: true, strokes: [[[0.26, 0.17], [0.1, 0.35], [0.1, 0.62], [0.28, 0.73], [0.43, 0.55], [0.42, 0.3], [0.26, 0.17]], [[0.3, 0.57], [0.46, 0.75]]] },
  R: { width: 0.5, isLoop: true, strokes: [[[0.11, 0.17], [0.11, 0.73]], [[0.11, 0.19], [0.36, 0.21], [0.4, 0.35], [0.13, 0.47], [0.43, 0.73]]] },
  S: { width: 0.46, isLoop: true, strokes: [[[0.4, 0.24], [0.24, 0.17], [0.1, 0.28], [0.19, 0.43], [0.39, 0.55], [0.34, 0.71], [0.12, 0.71], [0.08, 0.63]]] },
  T: { width: 0.48, strokes: [[[0.06, 0.19], [0.44, 0.17]], [[0.25, 0.19], [0.24, 0.73]]] },
  U: { width: 0.52, strokes: [[[0.1, 0.17], [0.11, 0.59], [0.26, 0.73], [0.41, 0.58], [0.42, 0.17]]] },
  V: { width: 0.5, strokes: [[[0.08, 0.18], [0.25, 0.72], [0.44, 0.17]]] },
  W: { width: 0.68, strokes: [[[0.07, 0.18], [0.2, 0.72], [0.34, 0.36], [0.48, 0.72], [0.62, 0.17]]] },
  X: { width: 0.5, strokes: [[[0.08, 0.18], [0.42, 0.72]], [[0.42, 0.18], [0.08, 0.72]]] },
  Y: { width: 0.48, strokes: [[[0.08, 0.18], [0.24, 0.47], [0.41, 0.17]], [[0.24, 0.47], [0.23, 0.73]]] },
  Z: { width: 0.46, strokes: [[[0.08, 0.19], [0.4, 0.18], [0.09, 0.72], [0.41, 0.7]]] },

  // === GREEK SYMBOLS ===
  ρ: { width: 0.44, isLoop: true, isDescender: true, strokes: [[[0.12, 0.96], [0.14, 0.52], [0.27, 0.37], [0.38, 0.48], [0.3, 0.71], [0.14, 0.67]]] },
  Δ: { width: 0.56, strokes: [[[0.28, 0.16], [0.08, 0.72], [0.49, 0.71], [0.28, 0.16]]] },
  π: { width: 0.5, strokes: [[[0.06, 0.4], [0.46, 0.37]], [[0.18, 0.4], [0.16, 0.72]], [[0.36, 0.39], [0.38, 0.71], [0.45, 0.68]]] },
  α: { width: 0.48, isLoop: true, strokes: [[[0.42, 0.39], [0.25, 0.67], [0.12, 0.7], [0.09, 0.51], [0.2, 0.38], [0.36, 0.62], [0.44, 0.72]]] },
  β: { width: 0.46, isLoop: true, isDescender: true, strokes: [[[0.11, 0.96], [0.14, 0.2], [0.31, 0.18], [0.35, 0.34], [0.22, 0.45], [0.39, 0.57], [0.29, 0.72], [0.15, 0.67]]] },
  θ: { width: 0.44, isLoop: true, strokes: [[[0.24, 0.16], [0.1, 0.34], [0.1, 0.62], [0.23, 0.73], [0.36, 0.54], [0.35, 0.28], [0.24, 0.16]], [[0.09, 0.45], [0.36, 0.44]]] },
  Ω: { width: 0.56, isLoop: true, strokes: [[[0.07, 0.71], [0.2, 0.71], [0.13, 0.44], [0.28, 0.2], [0.43, 0.44], [0.36, 0.71], [0.5, 0.7]]] },
  λ: { width: 0.46, strokes: [[[0.12, 0.18], [0.26, 0.46], [0.39, 0.72]], [[0.25, 0.47], [0.09, 0.73]]] },

  // === OPERATORS & PUNCTUATION ===
  '+': { width: 0.44, strokes: [[[0.07, 0.48], [0.37, 0.47]], [[0.22, 0.31], [0.22, 0.65]]] },
  '-': { width: 0.38, strokes: [[[0.06, 0.49], [0.33, 0.48]]] },
  '−': { width: 0.38, strokes: [[[0.06, 0.49], [0.33, 0.48]]] },
  '×': { width: 0.38, strokes: [[[0.08, 0.36], [0.32, 0.62]], [[0.32, 0.36], [0.08, 0.62]]] },
  '·': { width: 0.22, strokes: [[[0.09, 0.49], [0.12, 0.5]]] },
  '÷': { width: 0.42, strokes: [[[0.07, 0.48], [0.35, 0.47]], [[0.2, 0.33], [0.22, 0.35]], [[0.2, 0.62], [0.22, 0.64]]] },
  '=': { width: 0.44, strokes: [[[0.06, 0.42], [0.37, 0.41]], [[0.06, 0.56], [0.37, 0.55]]] },
  '≠': { width: 0.46, strokes: [[[0.06, 0.42], [0.38, 0.41]], [[0.06, 0.56], [0.38, 0.55]], [[0.32, 0.28], [0.13, 0.69]]] },
  '<': { width: 0.42, strokes: [[[0.35, 0.29], [0.09, 0.48], [0.36, 0.66]]] },
  '>': { width: 0.42, strokes: [[[0.08, 0.29], [0.35, 0.48], [0.09, 0.66]]] },
  '≤': { width: 0.44, strokes: [[[0.35, 0.24], [0.1, 0.42], [0.36, 0.58]], [[0.1, 0.68], [0.37, 0.67]]] },
  '≥': { width: 0.44, strokes: [[[0.09, 0.24], [0.35, 0.42], [0.1, 0.58]], [[0.1, 0.68], [0.37, 0.67]]] },
  '±': { width: 0.44, strokes: [[[0.08, 0.42], [0.36, 0.41]], [[0.22, 0.27], [0.22, 0.56]], [[0.08, 0.66], [0.36, 0.65]]] },
  '⇒': { width: 0.66, strokes: [[[0.04, 0.42], [0.49, 0.41]], [[0.04, 0.55], [0.49, 0.54]], [[0.42, 0.3], [0.61, 0.48], [0.41, 0.66]]] },
  '⇐': { width: 0.66, strokes: [[[0.62, 0.42], [0.17, 0.41]], [[0.62, 0.55], [0.17, 0.54]], [[0.24, 0.3], [0.05, 0.48], [0.25, 0.66]]] },
  '→': { width: 0.6, strokes: [[[0.04, 0.49], [0.54, 0.48]], [[0.4, 0.34], [0.56, 0.48], [0.39, 0.63]]] },
  '←': { width: 0.6, strokes: [[[0.56, 0.49], [0.06, 0.48]], [[0.2, 0.34], [0.04, 0.48], [0.21, 0.63]]] },
  '(': { width: 0.26, strokes: [[[0.21, 0.14], [0.09, 0.46], [0.2, 0.79]]] },
  ')': { width: 0.26, strokes: [[[0.07, 0.14], [0.19, 0.46], [0.08, 0.79]]] },
  '[': { width: 0.28, strokes: [[[0.22, 0.14], [0.09, 0.15], [0.09, 0.79], [0.22, 0.78]]] },
  ']': { width: 0.28, strokes: [[[0.06, 0.14], [0.19, 0.15], [0.19, 0.79], [0.06, 0.78]]] },
  '{': { width: 0.3, strokes: [[[0.23, 0.13], [0.13, 0.22], [0.14, 0.4], [0.06, 0.48], [0.14, 0.56], [0.13, 0.72], [0.23, 0.81]]] },
  '}': { width: 0.3, strokes: [[[0.07, 0.13], [0.17, 0.22], [0.16, 0.4], [0.24, 0.48], [0.16, 0.56], [0.17, 0.72], [0.07, 0.81]]] },
  ',': { width: 0.2, strokes: [[[0.11, 0.67], [0.06, 0.82]]] },
  '،': { width: 0.22, strokes: [[[0.12, 0.56], [0.08, 0.7], [0.16, 0.74]]] },
  '.': { width: 0.18, strokes: [[[0.08, 0.69], [0.11, 0.72]]] },
  '٫': { width: 0.18, strokes: [[[0.11, 0.6], [0.07, 0.76]]] },
  ':': { width: 0.2, strokes: [[[0.09, 0.38], [0.12, 0.41]], [[0.09, 0.65], [0.12, 0.68]]] },
  ';': { width: 0.22, strokes: [[[0.1, 0.38], [0.12, 0.41]], [[0.11, 0.66], [0.06, 0.81]]] },
  '/': { width: 0.32, strokes: [[[0.26, 0.14], [0.06, 0.78]]] },
  '|': { width: 0.2, strokes: [[[0.1, 0.12], [0.1, 0.82]]] },
  '°': { width: 0.24, isLoop: true, strokes: [[[0.12, 0.2], [0.06, 0.27], [0.12, 0.34], [0.18, 0.27], [0.12, 0.2]]] },
  '%': { width: 0.56, isLoop: true, strokes: [[[0.14, 0.22], [0.07, 0.3], [0.14, 0.38], [0.21, 0.3], [0.14, 0.22]], [[0.46, 0.19], [0.1, 0.73]], [[0.42, 0.56], [0.35, 0.64], [0.42, 0.72], [0.49, 0.64], [0.42, 0.56]]] },
  '√': { width: 0.46, strokes: [[[0.04, 0.52], [0.18, 0.76], [0.39, 0.14]]] },
  '²': { width: 0.26, isLoop: true, strokes: [[[0.06, 0.24], [0.14, 0.16], [0.21, 0.24], [0.06, 0.4], [0.22, 0.39]]] },
  '³': { width: 0.26, isLoop: true, strokes: [[[0.06, 0.2], [0.19, 0.17], [0.18, 0.28], [0.21, 0.37], [0.06, 0.39]]] },
  '⁴': { width: 0.28, strokes: [[[0.19, 0.16], [0.06, 0.32], [0.23, 0.31]], [[0.18, 0.16], [0.18, 0.4]]] },
  '₀': { width: 0.24, strokes: [[[0.12, 0.64], [0.07, 0.74], [0.12, 0.84], [0.18, 0.74], [0.12, 0.64]]] },
  '₁': { width: 0.2, strokes: [[[0.1, 0.62], [0.1, 0.86]]] },
  '₂': { width: 0.24, strokes: [[[0.06, 0.66], [0.14, 0.61], [0.2, 0.69], [0.06, 0.85], [0.21, 0.84]]] },
  '₃': { width: 0.24, strokes: [[[0.06, 0.64], [0.19, 0.62], [0.18, 0.73], [0.21, 0.82], [0.06, 0.84]]] },
  ' ': { width: 0.3, strokes: [] },
};

// === PERSIAN CONNECTED CURSIVE STROKE ENGINE ===
const NON_CONNECTING_LEFT = new Set(['ا', 'آ', 'أ', 'إ', 'د', 'ذ', 'ر', 'ز', 'ژ', 'و', 'ؤ', 'ة']);
const PERSIAN_CHARS = new Set([
  'ا', 'آ', 'أ', 'إ', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ',
  'د', 'ذ', 'ر', 'ز', 'ژ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ',
  'ع', 'غ', 'ف', 'ق', 'ک', 'ك', 'گ', 'ل', 'م', 'ن', 'و', 'ؤ', 'ه', 'ة', 'ی', 'ي', 'ئ', 'ء',
]);

export function isPersianChar(ch: string): boolean {
  return PERSIAN_CHARS.has(ch);
}

type PersianForm = 'isolated' | 'initial' | 'medial' | 'final';

/** Helper for quick dot / merged double-dot dash / triple-dot chevron strokes like real Iranian handwriting. */
function makeDots(cx: number, cy: number, count: 1 | 2 | 3, mergeDouble = true): StrokePolyline[] {
  if (count === 1) {
    return [[[cx - 0.025, cy, 0.9], [cx + 0.025, cy - 0.015, 0.95]]];
  }
  if (count === 2) {
    if (mergeDouble) {
      // Fast real student merged dash instead of 2 separate dots
      return [[[cx - 0.075, cy + 0.01, 0.85], [cx + 0.075, cy - 0.02, 0.92]]];
    }
    return [
      [[cx - 0.06, cy], [cx - 0.03, cy - 0.01]],
      [[cx + 0.03, cy], [cx + 0.06, cy - 0.01]],
    ];
  }
  // Crisp quick inverted-V caret for 3 dots (پ ت ث چ ش ژ)
  return [[[cx - 0.08, cy + 0.035, 0.82], [cx, cy - 0.045, 0.96], [cx + 0.08, cy + 0.035, 0.82]]];
}

/**
 * Generates an authentic connected Persian letter glyph flowing RIGHT-TO-LEFT.
 * In glyph-local coords: x=width is the RIGHT entry edge (previous letter), x=0 is the LEFT exit edge (next letter).
 * Baseline sits at y=0.72 so connected letters join seamlessly into continuous cursive words!
 */
export function getPersianStrokeGlyph(
  rawChar: string,
  form: PersianForm,
  mergeDoubleDots = true
): GlyphDefinition {
  const ch = rawChar === 'ك' ? 'ک' : rawChar === 'ي' ? 'ی' : rawChar;
  const connR = form === 'medial' || form === 'final';
  const connL = form === 'initial' || form === 'medial';
  const B = 0.72; // shared baseline

  switch (ch) {
    case 'ا':
    case 'أ':
    case 'إ': {
      const w = connR ? 0.28 : 0.22;
      const strokes: StrokePolyline[] = connR
        ? [[[w, B, 0.88], [0.16, B, 0.95], [0.12, 0.14, 0.76]]]
        : [[[0.11, 0.12, 0.76], [0.13, 0.45, 0.94], [0.16, B, 0.74]]];
      return { width: w, strokes };
    }
    case 'آ': {
      const w = 0.34;
      return {
        width: w,
        strokes: [
          [[0.16, 0.21, 0.76], [0.18, B, 0.85]],
          [[0.05, 0.14, 0.78], [0.15, 0.07, 0.95], [0.27, 0.13, 0.88], [0.33, 0.07, 0.72]],
        ],
      };
    }
    case 'ب':
    case 'پ':
    case 'ت':
    case 'ث': {
      const dotCount: 1 | 2 | 3 = ch === 'ب' ? 1 : ch === 'ت' ? 2 : 3;
      const below = ch === 'ب' || ch === 'پ';
      if (connL) {
        const w = 0.3;
        const strokes: StrokePolyline[] = connR
          ? [[[w, B], [0.17, B], [0.15, 0.56], [0.13, B], [0, B]]]
          : [[[w, 0.52], [0.23, B], [0, B]]];
        strokes.push(...makeDots(0.15, below ? 0.88 : 0.36, dotCount, mergeDoubleDots));
        return { width: w, strokes };
      }
      const w = 0.6;
      const strokes: StrokePolyline[] = connR
        ? [[[w, B], [0.52, B], [0.46, 0.56], [0.36, B + 0.02], [0.12, B + 0.01], [0.06, 0.56]]]
        : [[[0.55, 0.53], [0.49, B], [0.12, B + 0.02], [0.06, 0.55]]];
      strokes.push(...makeDots(0.3, below ? 0.89 : 0.38, dotCount, mergeDoubleDots));
      return { width: w, strokes };
    }
    case 'ج':
    case 'چ':
    case 'ح':
    case 'خ': {
      const hasDot = ch !== 'ح';
      const dotCount: 1 | 3 = ch === 'چ' ? 3 : 1;
      const above = ch === 'خ';
      if (connL) {
        const w = 0.44;
        const strokes: StrokePolyline[] = connR
          ? [[[w, B], [0.34, 0.66], [0.14, 0.48], [0.35, 0.5], [0.16, B], [0, B]]]
          : [[[0.08, 0.51], [0.27, 0.44], [0.41, 0.56], [0.16, B], [0, B]]];
        if (hasDot) strokes.push(...makeDots(0.24, above ? 0.3 : 0.88, dotCount, mergeDoubleDots));
        return { width: w, isLoop: true, strokes };
      }
      const w = 0.52;
      const strokes: StrokePolyline[] = [
        [[0.13, 0.49], [0.33, 0.45], [0.45, 0.54], [0.2, 0.69], [0.11, 0.89], [0.28, 1.01], [0.48, 0.94]],
      ];
      if (connR) strokes.push([[w, B], [0.36, 0.62]]);
      if (hasDot) strokes.push(...makeDots(above ? 0.28 : 0.28, above ? 0.29 : 0.84, dotCount, mergeDoubleDots));
      return { width: w, isLoop: true, isDescender: true, strokes };
    }
    case 'د':
    case 'ذ': {
      const w = connR ? 0.38 : 0.34;
      const strokes: StrokePolyline[] = connR
        ? [[[w, B], [0.26, B], [0.22, 0.5], [0.28, 0.68], [0.06, B + 0.02]]]
        : [[[0.18, 0.44], [0.31, 0.61], [0.24, B + 0.01], [0.06, B + 0.01]]];
      if (ch === 'ذ') strokes.push(...makeDots(0.2, 0.31, 1, mergeDoubleDots));
      return { width: w, strokes };
    }
    case 'ر':
    case 'ز':
    case 'ژ': {
      const w = connR ? 0.34 : 0.3;
      const strokes: StrokePolyline[] = connR
        ? [[[w, B], [0.22, B], [0.19, 0.58], [0.14, 0.84], [0.03, 0.95]]]
        : [[[0.26, 0.56], [0.21, 0.78], [0.05, 0.95]]];
      if (ch === 'ز') strokes.push(...makeDots(0.18, 0.39, 1, mergeDoubleDots));
      if (ch === 'ژ') strokes.push(...makeDots(0.18, 0.38, 3, mergeDoubleDots));
      return { width: w, isDescender: true, strokes };
    }
    case 'س':
    case 'ش': {
      const w = connL ? 0.58 : 0.72;
      const strokes: StrokePolyline[] = [];
      if (connL) {
        strokes.push([
          [w, B], [0.5, 0.58], [0.43, B], [0.34, 0.58], [0.26, B], [0.17, 0.58], [0.1, B], [0, B],
        ]);
      } else {
        strokes.push([
          [w, connR ? B : 0.58], [0.64, 0.57], [0.56, B], [0.47, 0.57], [0.39, B], [0.33, 0.58],
          [0.31, 0.84], [0.15, 0.92], [0.05, 0.76], [0.09, 0.62],
        ]);
      }
      if (ch === 'ش') strokes.push(...makeDots(w * 0.58, 0.38, 3, mergeDoubleDots));
      return { width: w, isDescender: !connL, strokes };
    }
    case 'ص':
    case 'ض': {
      const w = connL ? 0.56 : 0.72;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.42, B], [0.44, 0.5], [0.26, 0.49], [0.18, B], [0.12, 0.58], [0.07, B], [0, B]]]
        : [[[w, B], [0.58, B], [0.58, 0.5], [0.39, 0.5], [0.33, B], [0.29, 0.87], [0.14, 0.93], [0.05, 0.73], [0.08, 0.6]]];
      if (ch === 'ض') strokes.push(...makeDots(w * 0.62, 0.33, 1, mergeDoubleDots));
      return { width: w, isLoop: true, isDescender: !connL, strokes };
    }
    case 'ط':
    case 'ظ': {
      const w = 0.48;
      const strokes: StrokePolyline[] = [
        [[w, B], [0.34, B], [0.35, 0.5], [0.16, 0.49], [0.12, B], [connL ? 0 : 0.05, B]],
        [[0.23, 0.16], [0.22, 0.62]],
      ];
      if (ch === 'ظ') strokes.push(...makeDots(0.36, 0.31, 1, mergeDoubleDots));
      return { width: w, isLoop: true, strokes };
    }
    case 'ع':
    case 'غ': {
      const w = connL ? 0.4 : 0.48;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.27, B], [0.18, 0.47], [0.33, 0.43], [0.15, B], [0, B]]]
        : [[[w, connR ? B : 0.48], [0.24, 0.43], [0.19, 0.57], [0.34, 0.62], [0.13, 0.78], [0.12, 0.95], [0.35, 0.99], [0.46, 0.91]]];
      if (ch === 'غ') strokes.push(...makeDots(0.24, 0.28, 1, mergeDoubleDots));
      return { width: w, isLoop: true, isDescender: !connL, strokes };
    }
    case 'ف': {
      const w = connL ? 0.38 : 0.6;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.26, B], [0.28, 0.46], [0.14, 0.45], [0.13, B], [0, B]], ...makeDots(0.21, 0.29, 1, mergeDoubleDots)]
        : [[[w, B], [0.48, B], [0.48, 0.47], [0.34, 0.46], [0.32, B], [0.11, B + 0.02], [0.06, 0.58]], ...makeDots(0.41, 0.29, 1, mergeDoubleDots)];
      return { width: w, isLoop: true, strokes };
    }
    case 'ق': {
      const w = connL ? 0.38 : 0.52;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.26, B], [0.28, 0.46], [0.14, 0.45], [0.13, B], [0, B]], ...makeDots(0.21, 0.28, 2, mergeDoubleDots)]
        : [[[w, B], [0.38, B], [0.4, 0.45], [0.26, 0.45], [0.27, 0.8], [0.15, 0.91], [0.06, 0.76], [0.09, 0.6]], ...makeDots(0.32, 0.27, 2, mergeDoubleDots)];
      return { width: w, isLoop: true, isDescender: !connL, strokes };
    }
    case 'ک':
    case 'گ': {
      const w = connL ? 0.4 : 0.58;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.2, B], [0.19, 0.42], [0.17, B], [0, B]], [[0.35, 0.14], [0.16, 0.38]]]
        : [[[w, B], [0.46, B], [0.44, 0.22], [0.45, B], [0.12, B + 0.02], [0.06, 0.58]], [[0.49, 0.12], [0.24, 0.35]]];
      if (ch === 'گ') {
        strokes.push([[0.38, 0.05], [0.17, 0.26]]);
      }
      return { width: w, strokes };
    }
    case 'ل': {
      const w = connL ? 0.28 : 0.4;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.17, B], [0.19, 0.14], [0.16, B], [0, B]]]
        : [[[w, B], [0.31, B], [0.3, 0.14], [0.28, 0.82], [0.15, 0.91], [0.06, 0.77], [0.08, 0.63]]];
      return { width: w, isDescender: !connL, strokes };
    }
    case 'م': {
      const w = connL ? 0.34 : 0.38;
      const strokes: StrokePolyline[] = connL
        ? [[[w, B], [0.24, B], [0.18, 0.54], [0.09, 0.64], [0.19, B], [0, B]]]
        : [[[w, B], [0.26, B], [0.22, 0.54], [0.11, 0.66], [0.12, 0.96]]];
      return { width: w, isLoop: true, isDescender: !connL, strokes };
    }
    case 'ن': {
      if (connL) {
        const w = 0.28;
        return {
          width: w,
          strokes: [
            [[w, B], [0.16, B], [0.15, 0.56], [0.13, B], [0, B]],
            ...makeDots(0.15, 0.37, 1, mergeDoubleDots),
          ],
        };
      }
      const w = 0.42;
      return {
        width: w,
        isDescender: true,
        strokes: [
          [[w, connR ? B : 0.57], [0.34, 0.56], [0.31, 0.82], [0.17, 0.91], [0.06, 0.76], [0.09, 0.58]],
          ...makeDots(0.21, 0.48, 1, mergeDoubleDots),
        ],
      };
    }
    case 'و':
    case 'ؤ': {
      const w = connR ? 0.36 : 0.32;
      const strokes: StrokePolyline[] = [
        [[w, B], [0.25, B], [0.27, 0.49], [0.15, 0.49], [0.14, 0.67], [0.25, 0.69], [0.2, 0.87], [0.05, 0.96]],
      ];
      if (!connR) strokes[0] = strokes[0].slice(2);
      if (ch === 'ؤ') strokes.push(...makeDots(0.2, 0.32, 1, mergeDoubleDots));
      return { width: w, isLoop: true, isDescender: true, strokes };
    }
    case 'ه':
    case 'ة': {
      const w = connL ? 0.36 : 0.34;
      let strokes: StrokePolyline[];
      if (form === 'initial') {
        strokes = [[[0.26, 0.44], [0.32, 0.62], [0.18, B], [0.22, 0.53], [0.09, B], [0, B]]];
      } else if (form === 'medial') {
        strokes = [[[w, B], [0.25, B], [0.2, 0.48], [0.11, 0.68], [0.21, 0.84], [0.28, 0.69], [0.12, B], [0, B]]];
      } else if (form === 'final') {
        strokes = [[[w, B], [0.23, B], [0.21, 0.48], [0.09, 0.55], [0.15, B], [0.23, 0.63]]];
      } else {
        strokes = [[[0.18, 0.48], [0.28, 0.61], [0.19, B + 0.02], [0.08, 0.61], [0.18, 0.48]]];
      }
      if (ch === 'ة') strokes.push(...makeDots(0.18, 0.33, 2, mergeDoubleDots));
      return { width: w, isLoop: true, strokes };
    }
    case 'ی':
    case 'ئ': {
      if (connL) {
        const w = 0.28;
        return {
          width: w,
          strokes: [
            [[w, B], [0.16, B], [0.15, 0.56], [0.13, B], [0, B]],
            ...makeDots(0.15, 0.87, 2, mergeDoubleDots),
          ],
        };
      }
      const w = 0.46;
      return {
        width: w,
        isLoop: true,
        isDescender: true,
        strokes: [
          [[w, connR ? B : 0.54], [0.34, 0.55], [0.21, 0.63], [0.34, 0.72], [0.28, 0.89], [0.12, 0.94], [0.05, 0.78], [0.1, 0.63]],
        ],
      };
    }
    case 'ء': {
      return { width: 0.26, strokes: [[[0.2, 0.48], [0.09, 0.5], [0.11, 0.62], [0.22, 0.62], [0.06, 0.73]]] };
    }
    default:
      return LATIN_AND_DIGIT_STROKES[ch] ?? { width: 0.3, strokes: [] };
  }
}

/** Computes contextual Persian positional form for every character in a word. */
export function resolvePersianForms(word: string): Array<{ ch: string; form: PersianForm }> {
  const chars = Array.from(word);
  return chars.map((ch, idx) => {
    if (!isPersianChar(ch)) return { ch, form: 'isolated' as const };
    const prev = idx > 0 ? chars[idx - 1] : '';
    const next = idx < chars.length - 1 ? chars[idx + 1] : '';
    const joinsPrev = Boolean(prev) && isPersianChar(prev) && !NON_CONNECTING_LEFT.has(prev);
    const joinsNext = Boolean(next) && isPersianChar(next) && !NON_CONNECTING_LEFT.has(ch);

    let form: PersianForm = 'isolated';
    if (joinsPrev && joinsNext) form = 'medial';
    else if (joinsPrev && !joinsNext) form = 'final';
    else if (!joinsPrev && joinsNext) form = 'initial';
    return { ch, form };
  });
}

/** Measures stroke-based width of a string (LTR math or RTL Persian word). */
export function measureStrokeText(
  text: string,
  emPx: number,
  isRtl: boolean,
  mergeDoubleDots = true
): number {
  if (!text) return 0;
  let total = 0;
  if (isRtl) {
    const words = text.split(/(\s+)/);
    for (const w of words) {
      if (/^\s+$/.test(w)) {
        total += emPx * 0.28;
      } else if (/^[\u0600-\u06FF]+$/.test(w)) {
        for (const item of resolvePersianForms(w)) {
          total += getPersianStrokeGlyph(item.ch, item.form, mergeDoubleDots).width * emPx;
        }
      } else {
        for (const ch of Array.from(w)) {
          const g = LATIN_AND_DIGIT_STROKES[ch] ?? getPersianStrokeGlyph(ch, 'isolated', mergeDoubleDots);
          total += g.width * emPx * 0.94;
        }
      }
    }
    return total;
  }

  for (const ch of Array.from(text)) {
    const g = LATIN_AND_DIGIT_STROKES[ch] ?? getPersianStrokeGlyph(ch, 'isolated', mergeDoubleDots);
    total += g.width * emPx;
  }
  return total;
}

export interface NeuralStrokePaintOptions {
  ctx: CanvasRenderingContext2D;
  glyph: GlyphDefinition;
  x: number;
  y: number;
  emPx: number;
  inkHex: string;
  highlightHex: string;
  isPencil: boolean;
  baseAlpha: number;
  baseWidthPx: number;
  slant: number;
  naturalness: number; // 0..1
  lineProgress: number; // 0..1
  charSeed: number;
  model: StyleNeuralWeights;
  rng: () => number;
  /** Optional progressive reveal limit [0..1] for stroke-by-stroke writing animation */
  revealRatio?: number;
  /** True for connected Persian letters inside a word so the baseline flows unbroken */
  isConnected?: boolean;
}

/**
 * Renders a single character strictly as Catmull-Rom smoothed polylines deformed
 * point-by-point by the trained 8-24-16-5 neural handwriting kinematic model —
 * ZERO `ctx.fillText()` computer fonts!
 */
export function paintNeuralGlyphStrokes(opts: NeuralStrokePaintOptions): number {
  const {
    ctx,
    glyph,
    x,
    y,
    emPx,
    inkHex,
    highlightHex,
    isPencil,
    baseAlpha,
    baseWidthPx,
    slant,
    naturalness,
    lineProgress,
    charSeed,
    model,
    rng,
    revealRatio = 1,
    isConnected = false,
  } = opts;

  if (glyph.strokes.length === 0 || revealRatio <= 0) return glyph.width * emPx;

  const classSin = Math.sin(charSeed * 1.13);
  const classCos = Math.cos(charSeed * 0.91);
  const jitterMul = isConnected ? 0.25 : 1.0;
  const charJitterX = (rng() - 0.5) * emPx * 0.032 * naturalness * jitterMul;
  const charJitterY = (rng() - 0.5) * emPx * 0.044 * naturalness * jitterMul;
  const charScale = 1 + (rng() - 0.5) * (isConnected ? 0.025 : 0.09) * naturalness;
  const effEm = emPx * charScale;
  const maxStrokes = Math.ceil(glyph.strokes.length * Math.min(1, revealRatio));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let sIdx = 0; sIdx < maxStrokes; sIdx++) {
    const rawStroke = glyph.strokes[sIdx];
    const smooth = catmullRomSmooth(rawStroke, 3);
    if (smooth.length < 2) continue;

    // Last stroke partial reveal during live writing animation
    let limit = smooth.length;
    if (revealRatio < 1 && sIdx === maxStrokes - 1) {
      const frac = glyph.strokes.length * revealRatio - sIdx;
      limit = Math.max(2, Math.ceil(smooth.length * Math.max(0.05, frac)));
    }

    const mapped: Array<{ px: number; py: number; alpha: number; width: number }> = [];
    for (let i = 0; i < limit; i++) {
      const t = i / Math.max(1, smooth.length - 1);
      const curr = smooth[i];
      const prev = smooth[Math.max(0, i - 1)];
      const dirX = Math.max(-1, Math.min(1, (curr[0] - prev[0]) * 8));
      const dirY = Math.max(-1, Math.min(1, (curr[1] - prev[1]) * 8));

      // Live neural network forward pass produces authentic handwriting residuals
      const kin = forwardStyleModel(model, {
        t,
        dirX,
        dirY,
        classSin,
        classCos,
        isLoop: glyph.isLoop ? 1 : 0,
        isDescender: glyph.isDescender ? 1 : 0,
        lineProgress,
      });

      const dispScale = isConnected ? 0.34 : 0.72;
      const localSlant = slant + kin.slantShift * naturalness * (isConnected ? 0.36 : 0.55);
      const gx = curr[0] + kin.dx * naturalness * dispScale + (0.72 - curr[1]) * localSlant;
      const gy = curr[1] + kin.dy * naturalness * dispScale;
      const px = x + charJitterX + gx * effEm;
      const py = y - 0.72 * effEm + charJitterY + gy * effEm;

      const baseP = curr[2] ?? 0.88;
      const pressure = Math.max(0.42, Math.min(1.0, baseP * kin.pressure + (rng() - 0.5) * 0.1 * naturalness));
      const width = Math.max(0.75, baseWidthPx * kin.widthMul * (isPencil ? 0.92 + 0.16 * pressure : 0.96 + 0.1 * pressure));
      mapped.push({ px, py, alpha: baseAlpha * pressure, width });
    }

    // Variable-width tapered segment strokes (gives true ballpoint/HB pencil pressure feel!)
    for (let i = 0; i < mapped.length - 1; i++) {
      const a = mapped[i];
      const b = mapped[i + 1];
      ctx.strokeStyle = inkHex;
      ctx.globalAlpha = Math.max(0.32, Math.min(0.98, (a.alpha + b.alpha) * 0.5));
      ctx.lineWidth = (a.width + b.width) * 0.5;
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();

      // Secondary graphite paper-tooth edge pass on pencil mode
      if (isPencil && i % 2 === 0 && naturalness > 0.25) {
        ctx.strokeStyle = highlightHex;
        ctx.globalAlpha = 0.18 * (a.alpha / Math.max(0.4, baseAlpha));
        ctx.lineWidth = ctx.lineWidth * 0.65;
        ctx.beginPath();
        ctx.moveTo(a.px + (rng() - 0.5) * 0.85, a.py + (rng() - 0.5) * 0.85);
        ctx.lineTo(b.px + (rng() - 0.5) * 0.85, b.py + (rng() - 0.5) * 0.85);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
  return glyph.width * emPx;
}
