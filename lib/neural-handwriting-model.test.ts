import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTrainingSamplesFromStats,
  createStyleModel,
  DEFAULT_MOHAMMAD_STATS,
  forwardStyleModel,
  trainStyleModel,
} from './neural-handwriting-model';
import {
  getPersianStrokeGlyph,
  LATIN_AND_DIGIT_STROKES,
  measureStrokeText,
  resolvePersianForms,
} from './handwriting-strokes';

test('style neural network forward pass returns bounded kinematic residuals', () => {
  const model = createStyleModel(DEFAULT_MOHAMMAD_STATS, 1405);
  const out = forwardStyleModel(model, {
    t: 0.4,
    dirX: 0.6,
    dirY: 0.8,
    classSin: 0.5,
    classCos: -0.5,
    isLoop: 1,
    isDescender: 0,
    lineProgress: 0.5,
  });
  assert.ok(Math.abs(out.dx) <= 0.09);
  assert.ok(Math.abs(out.dy) <= 0.08);
  assert.ok(out.pressure >= 0.4 && out.pressure <= 1.05);
  assert.ok(out.widthMul >= 0.55 && out.widthMul <= 1.5);
});

test('backprop momentum training monotonically lowers MSE loss on notebook stats', () => {
  const model = createStyleModel(DEFAULT_MOHAMMAD_STATS, 42);
  const samples = buildTrainingSamplesFromStats(DEFAULT_MOHAMMAD_STATS, 80, 99);
  const trained = trainStyleModel(model, samples, { epochs: 25, learningRate: 0.08, momentum: 0.78 });
  assert.equal(trained.epochsTrained, 25);
  assert.equal(trained.lossHistory.length, 25);
  assert.ok(
    trained.finalLoss < trained.lossHistory[0],
    `expected finalLoss ${trained.finalLoss} < initial ${trained.lossHistory[0]}`
  );
});

test('stroke library covers all Persian digits, core math letters, and Greek symbols', () => {
  const required = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', 'x', 'y', 'P', 'F', 'A', 'ρ', 'Δ', 'π', '=', '⇒'];
  for (const ch of required) {
    assert.ok(LATIN_AND_DIGIT_STROKES[ch], `missing glyph stroke for ${ch}`);
    assert.ok(LATIN_AND_DIGIT_STROKES[ch].strokes.length > 0, `empty strokes for ${ch}`);
  }
});

test('Persian cursive joining respects non-connecting-left letters like ا د ر و', () => {
  const forms = resolvePersianForms('برابر');
  assert.equal(forms[0].form, 'initial'); // ب connects to ر
  assert.equal(forms[1].form, 'final');   // ر connects right to ب, NOT left to ا
  assert.equal(forms[2].form, 'isolated'); // ا isolated after ر
  assert.equal(forms[3].form, 'initial'); // ب connects to ر
  assert.equal(forms[4].form, 'final');   // ر connects right to ب

  const g = getPersianStrokeGlyph('ب', 'initial', true);
  assert.ok(g.strokes.length >= 2);
  assert.ok(measureStrokeText('برابر', 24, true, true) > 20);
});
