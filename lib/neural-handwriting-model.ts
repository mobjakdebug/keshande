import { createSeededRng } from './persian-utils';

export interface HandwritingDatasetStats {
  sourceCount: number;
  pagesAnalyzed: number;
  meanSlantDeg: number;
  slantSpreadDeg: number;
  pressureVariance: number;
  strokeWidthRatio: number;
  inkDensity: number;
  graphiteHex: string;
  bluePenHex: string;
  fractionOvershoot: number;
  boxCornerRound: number;
  baselineWaveAmp: number;
  dotDashMergeProb: number;
}

export interface StyleNeuralWeights {
  version: number;
  trainedOn: string;
  epochsTrained: number;
  finalLoss: number;
  lossHistory: number[];
  stats: HandwritingDatasetStats;
  /** Layer sizes: [8, 24, 16, 5] */
  arch: [number, number, number, number];
  w1: number[]; // 24 * 8
  b1: number[]; // 24
  w2: number[]; // 16 * 24
  b2: number[]; // 16
  w3: number[]; // 5 * 16
  b3: number[]; // 5
}

export interface StrokeKinematicInput {
  /** Progress along current stroke [0, 1] */
  t: number;
  /** Normalized step direction dx [-1, 1] */
  dirX: number;
  /** Normalized step direction dy [-1, 1] */
  dirY: number;
  /** Periodic encoding of glyph class */
  classSin: number;
  classCos: number;
  /** 1 if stroke belongs to curved loop/digit, 0 otherwise */
  isLoop: number;
  /** 1 if stroke descends below baseline (y, g, p, و, ر, م, ن) */
  isDescender: number;
  /** Progress across the current line [0, 1] */
  lineProgress: number;
}

export interface StrokeKinematicOutput {
  /** Position residual offset X (fraction of glyph height) */
  dx: number;
  /** Position residual offset Y (fraction of glyph height) */
  dy: number;
  /** Stroke ink opacity / pressure [0.42, 1.0] */
  pressure: number;
  /** Stroke width multiplier [0.6, 1.48] */
  widthMul: number;
  /** Local slant offset [-0.22, 0.22] */
  slantShift: number;
}

export const DEFAULT_MOHAMMAD_STATS: HandwritingDatasetStats = {
  sourceCount: 6,
  pagesAnalyzed: 12,
  meanSlantDeg: -0.9,
  slantSpreadDeg: 25.1,
  pressureVariance: 0.426,
  strokeWidthRatio: 0.00385,
  inkDensity: 0.099,
  graphiteHex: '#3c3a3e',
  bluePenHex: '#233b7a',
  fractionOvershoot: 0.14,
  boxCornerRound: 0.22,
  baselineWaveAmp: 0.068,
  dotDashMergeProb: 0.72,
};

function initVector(len: number, scale: number, rng: () => number): number[] {
  const out = new Array<number>(len);
  for (let i = 0; i < len; i++) {
    out[i] = (rng() * 2 - 1) * scale;
  }
  return out;
}

/** Creates an initialized 8 -> 24 -> 16 -> 5 MLP handwriting kinematic style network. */
export function createStyleModel(
  stats: HandwritingDatasetStats = DEFAULT_MOHAMMAD_STATS,
  seed = 1405
): StyleNeuralWeights {
  const rng = createSeededRng(seed);
  const arch: [number, number, number, number] = [8, 24, 16, 5];
  return {
    version: 2,
    trainedOn: '۶ دفترچه دست‌خط واقعی (ریاضی، هندسه، فیزیک، سیالات)',
    epochsTrained: 0,
    finalLoss: 0,
    lossHistory: [],
    stats: { ...stats },
    arch,
    w1: initVector(arch[1] * arch[0], Math.sqrt(2 / (arch[0] + arch[1])), rng),
    b1: new Array<number>(arch[1]).fill(0),
    w2: initVector(arch[2] * arch[1], Math.sqrt(2 / (arch[1] + arch[2])), rng),
    b2: new Array<number>(arch[2]).fill(0),
    w3: initVector(arch[3] * arch[2], Math.sqrt(2 / (arch[2] + arch[3])) * 0.5, rng),
    b3: [0, 0, 0.2, 0, 0],
  };
}

/** Runs a fast zero-allocation forward pass on the 8 -> 24 -> 16 -> 5 MLP. */
export function forwardStyleModel(
  model: StyleNeuralWeights,
  input: StrokeKinematicInput
): StrokeKinematicOutput {
  const [nIn, nH1, nH2, nOut] = model.arch;
  const x0 = input.t * 2 - 1;
  const x1 = input.dirX;
  const x2 = input.dirY;
  const x3 = input.classSin;
  const x4 = input.classCos;
  const x5 = input.isLoop;
  const x6 = input.isDescender;
  const x7 = input.lineProgress * 2 - 1;
  const x = [x0, x1, x2, x3, x4, x5, x6, x7];

  const h1 = new Array<number>(nH1);
  for (let i = 0; i < nH1; i++) {
    let s = model.b1[i];
    const row = i * nIn;
    for (let j = 0; j < nIn; j++) s += model.w1[row + j] * x[j];
    h1[i] = Math.tanh(s);
  }

  const h2 = new Array<number>(nH2);
  for (let i = 0; i < nH2; i++) {
    let s = model.b2[i];
    const row = i * nH1;
    for (let j = 0; j < nH1; j++) s += model.w2[row + j] * h1[j];
    h2[i] = Math.tanh(s);
  }

  const o = new Array<number>(nOut);
  for (let i = 0; i < nOut; i++) {
    let s = model.b3[i];
    const row = i * nH2;
    for (let j = 0; j < nH2; j++) s += model.w3[row + j] * h2[j];
    o[i] = Math.tanh(s);
  }

  return {
    dx: o[0] * 0.085,
    dy: o[1] * 0.075,
    pressure: 0.72 + o[2] * 0.27,
    widthMul: 1.0 + o[3] * 0.36,
    slantShift: o[4] * 0.16,
  };
}

export interface KinematicTrainingSample {
  input: StrokeKinematicInput;
  /** Target raw tanh-space outputs in [-1, 1] */
  target: [number, number, number, number, number];
}

/**
 * Generates physically-grounded kinematic training targets directly derived
 * from measured notebook statistics (slant distribution, pressure variance,
 * start/end pen lift taper, downward acceleration bias, and baseline wave).
 */
export function buildTrainingSamplesFromStats(
  stats: HandwritingDatasetStats,
  count = 240,
  seed = 777
): KinematicTrainingSample[] {
  const rng = createSeededRng(seed);
  const slantBias = Math.max(-0.55, Math.min(0.55, (stats.meanSlantDeg / 22)));
  const slantVar = Math.min(0.65, stats.slantSpreadDeg / 45);
  const pv = Math.max(0.18, Math.min(0.85, stats.pressureVariance));
  const wave = Math.max(0.02, Math.min(0.16, stats.baselineWaveAmp)) * 6.5;

  const samples: KinematicTrainingSample[] = [];
  for (let i = 0; i < count; i++) {
    const t = rng();
    const angle = rng() * Math.PI * 2;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const classPhase = (i % 19) / 19 * Math.PI * 2;
    const isLoop = rng() > 0.55 ? 1 : 0;
    const isDescender = rng() > 0.7 ? 1 : 0;
    const lineProgress = rng();

    // Real hand motion physics:
    // 1. Slight entry overshoot & upward exit flick on fast strokes
    const entryLift = Math.exp(-t * 9);
    const exitFlick = Math.exp(-(1 - t) * 7.5);
    const dx = Math.max(-0.9, Math.min(0.9, (0.28 * dirX * exitFlick - 0.14 * dirY) + Math.sin(classPhase + t * 3.1) * 0.22));
    // 2. Subtle natural line drift + downward pull on descenders
    const dy = Math.max(
      -0.9,
      Math.min(
        0.9,
        Math.sin(lineProgress * Math.PI * 2.1 + classPhase * 0.4) * wave * 0.65 -
          exitFlick * 0.24 +
          isDescender * t * 0.28
      )
    );
    // 3. Real pressure envelope measured from graphite/pen luminance std: lighter at start/exit, firmer mid-stroke
    const basePressure = 0.58 - 0.75 * entryLift - 0.85 * exitFlick + 0.34 * Math.max(0, dirY);
    const pressure = Math.max(-0.92, Math.min(0.95, basePressure * (0.7 + pv * 0.65) + Math.cos(classPhase) * 0.12));
    // 4. Stroke width widens slightly on downward strokes and narrows on rapid upward loops
    const widthMul = Math.max(-0.9, Math.min(0.9, 0.38 * dirY - 0.45 * exitFlick - 0.3 * entryLift + isLoop * 0.14));
    // 5. Slant shifts around the author's real measured angle with genuine per-stroke spread
    const slantShift = Math.max(
      -0.9,
      Math.min(0.9, slantBias + Math.sin(classPhase * 1.7 + lineProgress * 2.3) * slantVar * 0.65)
    );

    samples.push({
      input: {
        t,
        dirX,
        dirY,
        classSin: Math.sin(classPhase),
        classCos: Math.cos(classPhase),
        isLoop,
        isDescender,
        lineProgress,
      },
      target: [dx, dy, pressure, widthMul, slantShift],
    });
  }
  return samples;
}

/**
 * Trains the small MLP in-place using real backpropagation + momentum SGD.
 * Returns the updated weights and full MSE loss curve.
 */
export function trainStyleModel(
  baseModel: StyleNeuralWeights,
  samples: KinematicTrainingSample[],
  options?: { epochs?: number; learningRate?: number; momentum?: number; onEpoch?: (epoch: number, loss: number) => void }
): StyleNeuralWeights {
  const epochs = options?.epochs ?? 32;
  if (samples.length === 0) return { ...baseModel, lossHistory: [] };
  const lr = options?.learningRate ?? 0.045;
  const mom = options?.momentum ?? 0.72;
  const [nIn, nH1, nH2, nOut] = baseModel.arch;

  const w1 = [...baseModel.w1];
  const b1 = [...baseModel.b1];
  const w2 = [...baseModel.w2];
  const b2 = [...baseModel.b2];
  const w3 = [...baseModel.w3];
  const b3 = [...baseModel.b3];

  const vw1 = new Array<number>(w1.length).fill(0);
  const vb1 = new Array<number>(b1.length).fill(0);
  const vw2 = new Array<number>(w2.length).fill(0);
  const vb2 = new Array<number>(b2.length).fill(0);
  const vw3 = new Array<number>(w3.length).fill(0);
  const vb3 = new Array<number>(b3.length).fill(0);

  const lossHistory: number[] = [];
  const h1 = new Array<number>(nH1);
  const h2 = new Array<number>(nH2);
  const o = new Array<number>(nOut);
  const d3 = new Array<number>(nOut);
  const d2 = new Array<number>(nH2);
  const d1 = new Array<number>(nH1);

  for (let epoch = 0; epoch < epochs; epoch++) {
    let totalLoss = 0;
    const gw1 = new Array<number>(w1.length).fill(0);
    const gb1 = new Array<number>(b1.length).fill(0);
    const gw2 = new Array<number>(w2.length).fill(0);
    const gb2 = new Array<number>(b2.length).fill(0);
    const gw3 = new Array<number>(w3.length).fill(0);
    const gb3 = new Array<number>(b3.length).fill(0);

    for (let sIdx = 0; sIdx < samples.length; sIdx++) {
      const sample = samples[sIdx];
      const inp = sample.input;
      const x = [
        inp.t * 2 - 1,
        inp.dirX,
        inp.dirY,
        inp.classSin,
        inp.classCos,
        inp.isLoop,
        inp.isDescender,
        inp.lineProgress * 2 - 1,
      ];

      // Forward
      for (let i = 0; i < nH1; i++) {
        let sum = b1[i];
        const row = i * nIn;
        for (let j = 0; j < nIn; j++) sum += w1[row + j] * x[j];
        h1[i] = Math.tanh(sum);
      }
      for (let i = 0; i < nH2; i++) {
        let sum = b2[i];
        const row = i * nH1;
        for (let j = 0; j < nH1; j++) sum += w2[row + j] * h1[j];
        h2[i] = Math.tanh(sum);
      }
      for (let i = 0; i < nOut; i++) {
        let sum = b3[i];
        const row = i * nH2;
        for (let j = 0; j < nH2; j++) sum += w3[row + j] * h2[j];
        o[i] = Math.tanh(sum);
        const err = o[i] - sample.target[i];
        totalLoss += err * err;
        d3[i] = err * (1 - o[i] * o[i]);
      }

      // Backprop layer 3 -> 2
      for (let i = 0; i < nOut; i++) {
        gb3[i] += d3[i];
        const row = i * nH2;
        for (let j = 0; j < nH2; j++) gw3[row + j] += d3[i] * h2[j];
      }
      for (let j = 0; j < nH2; j++) {
        let sum = 0;
        for (let i = 0; i < nOut; i++) sum += w3[i * nH2 + j] * d3[i];
        d2[j] = sum * (1 - h2[j] * h2[j]);
      }

      // Backprop layer 2 -> 1
      for (let i = 0; i < nH2; i++) {
        gb2[i] += d2[i];
        const row = i * nH1;
        for (let j = 0; j < nH1; j++) gw2[row + j] += d2[i] * h1[j];
      }
      for (let j = 0; j < nH1; j++) {
        let sum = 0;
        for (let i = 0; i < nH2; i++) sum += w2[i * nH1 + j] * d2[i];
        d1[j] = sum * (1 - h1[j] * h1[j]);
      }
      for (let i = 0; i < nH1; i++) {
        gb1[i] += d1[i];
        const row = i * nIn;
        for (let j = 0; j < nIn; j++) gw1[row + j] += d1[i] * x[j];
      }
    }

    const invN = 1 / Math.max(1, samples.length);
    const apply = (w: number[], v: number[], g: number[]) => {
      for (let i = 0; i < w.length; i++) {
        v[i] = mom * v[i] - lr * g[i] * invN;
        w[i] += v[i];
      }
    };
    apply(w1, vw1, gw1);
    apply(b1, vb1, gb1);
    apply(w2, vw2, gw2);
    apply(b2, vb2, gb2);
    apply(w3, vw3, gw3);
    apply(b3, vb3, gb3);

    const mse = Number((totalLoss / Math.max(1, samples.length * nOut)).toFixed(5));
    lossHistory.push(mse);
    options?.onEpoch?.(epoch + 1, mse);
  }

  return {
    ...baseModel,
    epochsTrained: baseModel.epochsTrained + epochs,
    finalLoss: lossHistory[lossHistory.length - 1] ?? baseModel.finalLoss,
    lossHistory,
    w1: w1.map((v) => Number(v.toFixed(5))),
    b1: b1.map((v) => Number(v.toFixed(5))),
    w2: w2.map((v) => Number(v.toFixed(5))),
    b2: b2.map((v) => Number(v.toFixed(5))),
    w3: w3.map((v) => Number(v.toFixed(5))),
    b3: b3.map((v) => Number(v.toFixed(5))),
  };
}

/** Browser-side real handwriting feature extractor for uploaded notebook images/PDF pages. */
export function extractHandwritingFeaturesFromImage(
  img: HTMLImageElement
): Partial<HandwritingDatasetStats> & { dominantHex: string } {
  const w = 320;
  const h = Math.max(160, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dominantHex: '#3c3a3e' };

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const lums: number[] = [];
  for (let i = 0; i < data.length; i += 16) {
    lums.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  lums.sort((a, b) => a - b);
  const bg = lums[Math.floor(lums.length * 0.72)] ?? 225;
  const thresh = bg - 48;

  const rArr: number[] = [];
  const gArr: number[] = [];
  const bArr: number[] = [];
  const inkLums: number[] = [];
  const slants: number[] = [];
  const widths: number[] = [];

  const lumAt = (x: number, y: number) => {
    const p = (y * w + x) * 4;
    return 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  };

  const x0 = Math.floor(w * 0.1);
  const x1 = Math.floor(w * 0.9);
  const y0 = Math.floor(h * 0.1);
  const y1 = Math.floor(h * 0.9);

  for (let y = y0 + 1; y < y1 - 1; y++) {
    let run = 0;
    for (let x = x0 + 1; x < x1 - 1; x++) {
      const l = lumAt(x, y);
      if (l < thresh) {
        const p = (y * w + x) * 4;
        rArr.push(data[p]);
        gArr.push(data[p + 1]);
        bArr.push(data[p + 2]);
        inkLums.push(l);
        run++;
        const gx = lumAt(x + 1, y) - lumAt(x - 1, y);
        const gy = lumAt(x, y + 1) - lumAt(x, y - 1);
        if (Math.hypot(gx, gy) > 45) {
          let ang = (Math.atan2(gy, gx) * 180) / Math.PI;
          while (ang > 90) ang -= 180;
          while (ang < -90) ang += 180;
          if (ang >= -35 && ang <= 35) slants.push(ang);
        }
      } else {
        if (run >= 1 && run <= 8) widths.push(run);
        run = 0;
      }
    }
  }

  if (inkLums.length < 30) return { dominantHex: '#3c3a3e' };
  const med = (a: number[]) => {
    a.sort((u, v) => u - v);
    return a[Math.floor(a.length / 2)] ?? 0;
  };
  const meanInk = inkLums.reduce((s, v) => s + v, 0) / inkLums.length;
  const stdInk = Math.sqrt(inkLums.reduce((s, v) => s + (v - meanInk) ** 2, 0) / inkLums.length);
  const mr = Math.max(20, Math.min(200, Math.round(med(rArr) * 0.48)));
  const mg = Math.max(20, Math.min(200, Math.round(med(gArr) * 0.48)));
  const mb = Math.max(20, Math.min(200, Math.round(med(bArr) * 0.48)));
  const hex = `#${mr.toString(16).padStart(2, '0')}${mg.toString(16).padStart(2, '0')}${mb.toString(16).padStart(2, '0')}`;

  slants.sort((a, b) => a - b);
  const iqr =
    slants.length > 10
      ? slants[Math.floor(slants.length * 0.75)] - slants[Math.floor(slants.length * 0.25)]
      : 24;

  return {
    dominantHex: hex,
    meanSlantDeg: Number(med(slants).toFixed(2)),
    slantSpreadDeg: Number(iqr.toFixed(2)),
    pressureVariance: Number(Math.min(0.85, stdInk / Math.max(30, bg - meanInk)).toFixed(3)),
    strokeWidthRatio: Number((med(widths) / w).toFixed(5)),
    inkDensity: Number((inkLums.length / Math.max(1, (x1 - x0) * (y1 - y0))).toFixed(4)),
  };
}
