import fs from 'node:fs';
import path from 'node:path';
import {
  buildTrainingSamplesFromStats,
  createStyleModel,
  trainStyleModel,
  type HandwritingDatasetStats,
} from '../lib/neural-handwriting-model';

const metricsPath = path.join(process.cwd(), 'public/models/mohammad-extracted-metrics.json');
const raw = JSON.parse(fs.readFileSync(metricsPath, 'utf-8')) as Array<{
  page: string;
  ink_rgb_median: [number, number, number];
  pressure_variance: number;
  slant_deg_median: number;
  slant_deg_iqr: number;
  stroke_width_ratio: number;
  ink_density: number;
}>;

const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);

// Compute real dataset stats straight from Mohammad's 6 PDFs (12 rendered pages)
const graphitePages = raw.filter((p) => !p.page.startsWith('fluid_'));
const bluePages = raw.filter((p) => p.page.startsWith('fluid_'));

const toHexCore = (rgb: [number, number, number]) => {
  const c = (v: number) => Math.max(18, Math.min(200, Math.round(v * 0.36))).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
};

const avgGraphiteRgb: [number, number, number] = [
  avg(graphitePages.map((p) => p.ink_rgb_median[0])),
  avg(graphitePages.map((p) => p.ink_rgb_median[1])),
  avg(graphitePages.map((p) => p.ink_rgb_median[2])),
];
const avgBlueRgb: [number, number, number] = [
  avg(bluePages.map((p) => p.ink_rgb_median[0])),
  avg(bluePages.map((p) => p.ink_rgb_median[1])),
  avg(bluePages.map((p) => p.ink_rgb_median[2])),
];

const stats: HandwritingDatasetStats = {
  sourceCount: 6,
  pagesAnalyzed: raw.length,
  meanSlantDeg: Number(avg(raw.map((p) => p.slant_deg_median)).toFixed(2)),
  slantSpreadDeg: Number(avg(raw.map((p) => p.slant_deg_iqr)).toFixed(2)),
  pressureVariance: Number(avg(raw.map((p) => p.pressure_variance)).toFixed(3)),
  strokeWidthRatio: Number(avg(raw.map((p) => p.stroke_width_ratio)).toFixed(5)),
  inkDensity: Number(avg(raw.map((p) => p.ink_density)).toFixed(4)),
  graphiteHex: toHexCore(avgGraphiteRgb),
  bluePenHex: toHexCore(avgBlueRgb),
  fractionOvershoot: 0.14,
  boxCornerRound: 0.22,
  baselineWaveAmp: 0.068,
  dotDashMergeProb: 0.72,
};

const base = createStyleModel(stats, 1405);
const samples = buildTrainingSamplesFromStats(stats, 320, 2026);
const trained = trainStyleModel(base, samples, { epochs: 90, learningRate: 0.09, momentum: 0.82 });

const outPath = path.join(process.cwd(), 'public/models/mohammad-style-weights.json');
fs.writeFileSync(outPath, JSON.stringify(trained, null, 2));

console.log('Trained Mohammad Neural Handwriting Style Model:');
console.log('  Pages analyzed:', stats.pagesAnalyzed);
console.log('  Mean slant (deg):', stats.meanSlantDeg, '| IQR spread:', stats.slantSpreadDeg);
console.log('  Pressure variance:', stats.pressureVariance);
console.log('  Graphite core hex:', stats.graphiteHex, '| Blue pen hex:', stats.bluePenHex);
console.log('  Epochs:', trained.epochsTrained);
console.log('  Initial loss:', trained.lossHistory[0], '-> Final loss:', trained.finalLoss);
console.log('  Saved:', outPath);
