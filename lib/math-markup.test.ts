import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMathLine, isMathDominantLine, normalizeSimpleMathSymbols } from './math-markup';

test('parseMathLine extracts stacked fractions, roots, and boxed answers', () => {
  const nodes = parseMathLine('x = \\frac{7 \\pm \\sqrt{25}}{4} \\Rightarrow \\box{x = 3}');
  assert.equal(nodes[0].type, 'text');
  assert.equal(nodes[1].type, 'frac');
  if (nodes[1].type === 'frac') {
    assert.equal(nodes[1].num, '7 \\pm \\sqrt{25}');
    assert.equal(nodes[1].den, '4');
  }
  assert.equal(nodes[3].type, 'box');
  if (nodes[3].type === 'box') {
    assert.equal(nodes[3].value, 'x = 3');
  }
});

test('parseMathLine handles \\sqrt and \\boxed gracefully', () => {
  const nodes = parseMathLine('BD = 4\\sqrt{10} \\boxed{4\\sqrt{10}}');
  assert.equal(nodes.some((n) => n.type === 'sqrt'), true);
  assert.equal(nodes.some((n) => n.type === 'box'), true);
});

test('isMathDominantLine separates math lines from Persian prose', () => {
  assert.equal(isMathDominantLine('F = P A = 5000 \\times 0.02'), true);
  assert.equal(isMathDominantLine('\\frac{1}{R} = \\frac{1}{6} + \\frac{1}{12}'), true);
  assert.equal(isMathDominantLine('قبل از شکستن پنجره فشارهای دو طرف برابرند'), false);
});

test('normalizeSimpleMathSymbols converts latex/ascii symbols cleanly', () => {
  assert.equal(normalizeSimpleMathSymbols('x^2 => \\Delta >= 0'), 'x² ⇒ Δ ≥ 0');
  assert.equal(normalizeSimpleMathSymbols('\\rho g h_1'), 'ρ g h₁');
});
