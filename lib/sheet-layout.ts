import type { BubbleTarget, NormalizedBox, SolvedQuestion } from './types';

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Clamps a normalized coordinate to [0, 1000]. */
export function clampCoord(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1000, value));
}

/** Validates and normalizes a bounding box so edges are ordered and have positive area. */
export function sanitizeBox(
  box: Partial<NormalizedBox> | undefined,
  fallback: NormalizedBox
): NormalizedBox {
  if (!box) return { ...fallback };
  const yMin = clampCoord(Number(box.yMin ?? fallback.yMin));
  const xMin = clampCoord(Number(box.xMin ?? fallback.xMin));
  const yMax = clampCoord(Number(box.yMax ?? fallback.yMax));
  const xMax = clampCoord(Number(box.xMax ?? fallback.xMax));

  const top = Math.min(yMin, yMax);
  const bottom = Math.max(yMin, yMax);
  const left = Math.min(xMin, xMax);
  const right = Math.max(xMin, xMax);

  if (bottom - top < 18 || right - left < 30) {
    return { ...fallback };
  }

  return { yMin: top, xMin: left, yMax: bottom, xMax: right };
}

/** Maps a normalized [0, 1000] box into canvas pixel coordinates inside the target sheet rect. */
export function denormalizeBox(box: NormalizedBox, sheetRect: PixelBox): PixelBox {
  const x = sheetRect.x + (box.xMin / 1000) * sheetRect.width;
  const y = sheetRect.y + (box.yMin / 1000) * sheetRect.height;
  const width = ((box.xMax - box.xMin) / 1000) * sheetRect.width;
  const height = ((box.yMax - box.yMin) / 1000) * sheetRect.height;
  return { x, y, width, height };
}

/** Converts a pixel delta drag into a clamped normalized box shift. */
export function translateBoxByPixels(
  box: NormalizedBox,
  dxPx: number,
  dyPx: number,
  sheetRect: PixelBox
): NormalizedBox {
  if (sheetRect.width <= 0 || sheetRect.height <= 0) return box;
  const dx = (dxPx / sheetRect.width) * 1000;
  const dy = (dyPx / sheetRect.height) * 1000;
  const boxW = box.xMax - box.xMin;
  const boxH = box.yMax - box.yMin;

  const newXMin = Math.max(0, Math.min(1000 - boxW, box.xMin + dx));
  const newYMin = Math.max(0, Math.min(1000 - boxH, box.yMin + dy));

  return {
    xMin: newXMin,
    yMin: newYMin,
    xMax: newXMin + boxW,
    yMax: newYMin + boxH,
  };
}

/** Checks whether a canvas point hits a normalized box. */
export function hitTestBox(
  px: number,
  py: number,
  box: NormalizedBox,
  sheetRect: PixelBox,
  paddingPx = 4
): boolean {
  const rect = denormalizeBox(box, sheetRect);
  return (
    px >= rect.x - paddingPx &&
    px <= rect.x + rect.width + paddingPx &&
    py >= rect.y - paddingPx &&
    py <= rect.y + rect.height + paddingPx
  );
}

/**
 * Checks whether two normalized boxes overlap significantly (more than 25% of the shorter height).
 */
export function boxesOverlapVertically(a: NormalizedBox, b: NormalizedBox): boolean {
  const xOverlap = Math.min(a.xMax, b.xMax) - Math.max(a.xMin, b.xMin);
  if (xOverlap <= 40) return false;
  const yOverlap = Math.min(a.yMax, b.yMax) - Math.max(a.yMin, b.yMin);
  const minH = Math.min(a.yMax - a.yMin, b.yMax - b.yMin);
  return yOverlap > Math.max(12, minH * 0.25);
}

/**
 * Guarantees zero overlapping descriptive answer boxes on any page.
 * If questions collide on the same pageIndex, they are cleanly stacked within the
 * safe printable region of that page without piling on top of each other.
 */
export function resolveNonOverlappingBoxes(
  questions: SolvedQuestion[],
  safeBounds: NormalizedBox = { yMin: 245, xMin: 120, yMax: 890, xMax: 872 }
): SolvedQuestion[] {
  const byPage = new Map<number, SolvedQuestion[]>();
  questions.forEach((q) => {
    const p = q.pageIndex ?? 0;
    const list = byPage.get(p) ?? [];
    list.push(q);
    byPage.set(p, list);
  });

  const updated = new Map<string, NormalizedBox>();

  for (const [, pageQs] of byPage.entries()) {
    const descriptive = pageQs.filter((q) => !q.bubble);
    if (descriptive.length <= 1) continue;

    // Sort by original top edge / question order
    const sorted = [...descriptive].sort((a, b) => a.box.yMin - b.box.yMin);
    let hasCollision = false;
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (boxesOverlapVertically(sorted[i].box, sorted[j].box)) {
          hasCollision = true;
          break;
        }
      }
      if (hasCollision) break;
    }

    if (!hasCollision) continue;

    const top = Math.min(safeBounds.yMin, ...sorted.map((q) => q.box.yMin));
    const bottom = Math.max(safeBounds.yMax, ...sorted.map((q) => q.box.yMax));
    const clampedTop = Math.max(190, top);
    const clampedBottom = Math.min(930, bottom);
    const gap = 18;
    const usableH = Math.max(180, clampedBottom - clampedTop - gap * (sorted.length - 1));
    const slotH = usableH / sorted.length;

    let cursorY = clampedTop;
    for (const q of sorted) {
      updated.set(q.id, {
        yMin: Math.round(cursorY),
        xMin: Math.max(85, Math.min(q.box.xMin, safeBounds.xMin)),
        yMax: Math.round(cursorY + slotH),
        xMax: Math.min(920, Math.max(q.box.xMax, safeBounds.xMax)),
      });
      cursorY += slotH + gap;
    }
  }

  return questions.map((q) => {
    const nextBox = updated.get(q.id);
    return nextBox ? { ...q, box: nextBox } : q;
  });
}

/**
 * Exact normalized bubble coordinates for the bundled 2-column × 12-row
 * optical multiple-choice sheet (`/images/sample_bubble_sheet.jpg`).
 */
export function getSampleBubbleCoordinates(
  questionNumber1Based: number,
  optionIndex1Based: number,
  rtlOrder = true
): BubbleTarget {
  const qIdx = Math.max(0, Math.min(23, Math.floor(questionNumber1Based) - 1));
  const optClamped = Math.max(1, Math.min(4, Math.floor(optionIndex1Based)));

  const col = qIdx < 12 ? 0 : 1;
  const row = qIdx % 12;

  const leftColXs = [221, 286, 350, 414];
  const rightColXs = [600, 665, 730, 794];
  const colXs = col === 0 ? leftColXs : rightColXs;

  const bubbleSlot = rtlOrder ? 4 - optClamped : optClamped - 1;
  const x = colXs[bubbleSlot];

  const rowTop = 145;
  const rowHeight = (883 - 145) / 12;
  const y = rowTop + (row + 0.5) * rowHeight;

  return {
    optionIndex: optClamped,
    x,
    y,
    rx: 22,
    ry: 14,
  };
}

/** Computes evenly stacked descriptive answer boxes on the bundled lined sheet. */
export function computeAutoLinedBoxes(count: number, weights?: number[]): NormalizedBox[] {
  const safeCount = Math.max(1, count);
  const startY = 248;
  const endY = 905;
  const usableHeight = endY - startY;
  const gap = safeCount > 6 ? 10 : 14;
  const totalGaps = gap * Math.max(0, safeCount - 1);
  const netHeight = Math.max(100, usableHeight - totalGaps);

  const normalizedWeights =
    weights && weights.length === safeCount
      ? weights.map((w) => Math.max(0.5, w))
      : Array(safeCount).fill(1);
  const weightSum = normalizedWeights.reduce((acc, w) => acc + w, 0);

  let cursorY = startY;
  return normalizedWeights.map((w) => {
    const h = (w / weightSum) * netHeight;
    const box: NormalizedBox = {
      yMin: Math.round(cursorY),
      xMin: 142,
      yMax: Math.round(cursorY + h),
      xMax: 786,
    };
    cursorY += h + gap;
    return box;
  });
}

/** Computes a contain-fit sheet rect inside a canvas viewport with generous desk padding. */
export function fitSheetRect(
  canvasWidth: number,
  canvasHeight: number,
  sheetAspectRatio: number,
  paddingFraction = 0.08
): PixelBox {
  const safeRatio = sheetAspectRatio > 0.2 && sheetAspectRatio < 4 ? sheetAspectRatio : 0.75;
  const availW = canvasWidth * (1 - paddingFraction * 2);
  const availH = canvasHeight * (1 - paddingFraction * 2);

  let width = availW;
  let height = width / safeRatio;

  if (height > availH) {
    height = availH;
    width = height * safeRatio;
  }

  return {
    x: (canvasWidth - width) / 2,
    y: (canvasHeight - height) / 2,
    width,
    height,
  };
}
