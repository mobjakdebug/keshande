import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeBox,
  denormalizeBox,
  translateBoxByPixels,
  hitTestBox,
  getSampleBubbleCoordinates,
  computeAutoLinedBoxes,
  fitSheetRect,
  boxesOverlapVertically,
  resolveNonOverlappingBoxes,
} from './sheet-layout';
import type { SolvedQuestion } from './types';

test('resolveNonOverlappingBoxes separates colliding questions on the same page', () => {
  const base: Omit<SolvedQuestion, 'id' | 'number' | 'box' | 'pageIndex'> = {
    promptSummary: 'p',
    fullExplanation: 'e',
    handwrittenAnswer: 'a',
    finalResult: 'r',
  };
  const colliding: SolvedQuestion[] = [
    { ...base, id: 'q1', number: '1', pageIndex: 0, box: { yMin: 250, xMin: 120, yMax: 480, xMax: 860 } },
    { ...base, id: 'q2', number: '2', pageIndex: 0, box: { yMin: 260, xMin: 120, yMax: 490, xMax: 860 } },
    { ...base, id: 'q3', number: '3', pageIndex: 1, box: { yMin: 250, xMin: 120, yMax: 480, xMax: 860 } },
  ];
  const fixed = resolveNonOverlappingBoxes(colliding);
  assert.equal(boxesOverlapVertically(fixed[0].box, fixed[1].box), false);
  // Question on page 1 stays untouched
  assert.deepEqual(fixed[2].box, colliding[2].box);
});

test('sanitizeBox orders inverted coordinates and clamps bounds', () => {
  const fallback = { yMin: 100, xMin: 100, yMax: 200, xMax: 500 };
  const result = sanitizeBox({ yMin: 900, xMin: 800, yMax: 1200, xMax: 300 }, fallback);
  assert.deepEqual(result, { yMin: 900, xMin: 300, yMax: 1000, xMax: 800 });
});

test('sanitizeBox returns fallback when area is too small', () => {
  const fallback = { yMin: 100, xMin: 100, yMax: 250, xMax: 600 };
  const result = sanitizeBox({ yMin: 100, xMin: 100, yMax: 105, xMax: 110 }, fallback);
  assert.deepEqual(result, fallback);
});

test('denormalizeBox and hitTestBox agree on pixel geometry', () => {
  const sheetRect = { x: 100, y: 50, width: 600, height: 800 };
  const box = { yMin: 250, xMin: 200, yMax: 500, xMax: 800 };
  const px = denormalizeBox(box, sheetRect);
  assert.deepEqual(px, { x: 220, y: 250, width: 360, height: 200 });
  assert.equal(hitTestBox(300, 320, box, sheetRect), true);
  assert.equal(hitTestBox(120, 320, box, sheetRect), false);
});

test('translateBoxByPixels shifts box and clamps inside sheet', () => {
  const sheetRect = { x: 0, y: 0, width: 1000, height: 1000 };
  const box = { yMin: 100, xMin: 200, yMax: 200, xMax: 500 };
  assert.deepEqual(translateBoxByPixels(box, 100, -50, sheetRect), {
    yMin: 50,
    xMin: 300,
    yMax: 150,
    xMax: 600,
  });
  // Clamp beyond right/bottom edge
  assert.deepEqual(translateBoxByPixels(box, 900, 950, sheetRect), {
    yMin: 900,
    xMin: 700,
    yMax: 1000,
    xMax: 1000,
  });
});

test('getSampleBubbleCoordinates handles RTL vs LTR and both columns', () => {
  const q1Opt1Rtl = getSampleBubbleCoordinates(1, 1, true);
  const q1Opt4Rtl = getSampleBubbleCoordinates(1, 4, true);
  assert.ok(q1Opt1Rtl.x > q1Opt4Rtl.x, 'In RTL order option 1 should be right of option 4');

  const q1Opt1Ltr = getSampleBubbleCoordinates(1, 1, false);
  assert.ok(q1Opt1Ltr.x < q1Opt1Rtl.x, 'In LTR order option 1 should be on the left');

  const q13 = getSampleBubbleCoordinates(13, 1, true);
  assert.ok(q13.x > 500, 'Question 13 should be placed in the right column');
});

test('computeAutoLinedBoxes produces ordered non-overlapping boxes inside sheet lines', () => {
  const boxes = computeAutoLinedBoxes(4, [1, 2, 1, 1]);
  assert.equal(boxes.length, 4);
  for (let i = 0; i < boxes.length; i++) {
    assert.ok(boxes[i].yMax > boxes[i].yMin);
    if (i > 0) {
      assert.ok(boxes[i].yMin > boxes[i - 1].yMax);
    }
  }
  assert.ok(boxes[1].yMax - boxes[1].yMin > boxes[0].yMax - boxes[0].yMin);
});

test('fitSheetRect centers and preserves aspect ratio', () => {
  const rect = fitSheetRect(1000, 800, 0.75, 0.1);
  assert.ok(Math.abs(rect.width / rect.height - 0.75) < 0.001);
  assert.ok(Math.abs(rect.x + rect.width / 2 - 500) < 0.001);
  assert.ok(Math.abs(rect.y + rect.height / 2 - 400) < 0.001);
});
