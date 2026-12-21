import {
  getPersianStrokeGlyph,
  LATIN_AND_DIGIT_STROKES,
  measureStrokeText,
  paintNeuralGlyphStrokes,
  resolvePersianForms,
} from './handwriting-strokes';
import { isMathDominantLine, normalizeSimpleMathSymbols, parseMathLine, type MathNode } from './math-markup';
import {
  createStyleModel,
  DEFAULT_MOHAMMAD_STATS,
  type StyleNeuralWeights,
} from './neural-handwriting-model';
import { createSeededRng, hashString, localizePersianDigits, toPersianDigits } from './persian-utils';
import { denormalizeBox, fitSheetRect, type PixelBox } from './sheet-layout';
import type {
  CameraSettings,
  HandwritingFontId,
  HandwritingSettings,
  InkColorId,
  SheetCrop,
  SolvedExamResult,
  SolvedQuestion,
} from './types';

const FALLBACK_STYLE_MODEL: StyleNeuralWeights = createStyleModel(DEFAULT_MOHAMMAD_STATS, 1405);

/** Mirrored delimiters so RTL Persian `(الف)` renders natural opening/closing brackets. */
function mirrorRtlDelimiter(ch: string): string {
  switch (ch) {
    case '(':
      return ')';
    case ')':
      return '(';
    case '[':
      return ']';
    case ']':
      return '[';
    case '{':
      return '}';
    case '}':
      return '{';
    default:
      return ch;
  }
}

interface NeuralRenderCtx {
  model: StyleNeuralWeights;
  /** Optional progressive reveal slice [0..1] for the active line/element */
  revealRatio: number;
  /** Horizontal line progress [0..1] fed to neural kinematic model */
  lineProgress: number;
}

export interface InkProfile {
  label: string;
  primary: string;
  highlight: string;
  bleed: string;
  baseAlpha: number;
  swatch: string;
  isPencil?: boolean;
}

export const INK_PROFILES: Record<Exclude<InkColorId, 'custom'>, InkProfile> = {
  pencil: {
    label: 'مداد HB (دفتر ریاضی)',
    primary: '#292b30',
    highlight: '#555860',
    bleed: 'rgba(41, 43, 48, 0.16)',
    baseAlpha: 0.9,
    swatch: '#36383e',
    isPencil: true,
  },
  'bic-blue': {
    label: 'خودکار آبی بیک',
    primary: '#163c9e',
    highlight: '#2753c4',
    bleed: 'rgba(22, 60, 158, 0.2)',
    baseAlpha: 0.91,
    swatch: '#1d4ed8',
  },
  navy: {
    label: 'روان‌نویس سرمه‌ای',
    primary: '#13244a',
    highlight: '#1e366e',
    bleed: 'rgba(19, 36, 74, 0.18)',
    baseAlpha: 0.93,
    swatch: '#172554',
  },
  black: {
    label: 'خودکار مشکی',
    primary: '#191b20',
    highlight: '#343942',
    bleed: 'rgba(25, 27, 32, 0.16)',
    baseAlpha: 0.9,
    swatch: '#1f2937',
  },
};

export function resolveInkProfile(settings: HandwritingSettings): InkProfile {
  if (settings.inkColor === 'custom' && settings.customInkHex) {
    const hex = settings.customInkHex;
    return {
      label: 'رنگ جوهر نمونه شما',
      primary: hex,
      highlight: hex,
      bleed: 'rgba(30, 35, 45, 0.16)',
      baseAlpha: 0.88,
      swatch: hex,
    };
  }
  return INK_PROFILES[settings.inkColor === 'custom' ? 'pencil' : settings.inkColor];
}

export const FONT_PROFILES: Record<
  HandwritingFontId,
  { label: string; family: string; mathFamily: string; scaleBoost: number; desc: string; defaultSlant: number }
> = {
  mohammad: {
    label: 'دست‌خط ریاضی‌نویس (تند و طبیعی)',
    family: '"Lateef", "Harmattan", "Vazirmatn", serif',
    mathFamily: '"Harmattan", "Lateef", "Vazirmatn", sans-serif',
    scaleBoost: 1.08,
    desc: 'شبیه دفتر ریاضی و فیزیک واقعی با کسر و کادر دست‌کشیده',
    defaultSlant: -0.09,
  },
  student: {
    label: 'دانشجویی معمولی',
    family: '"Harmattan", "Lateef", "Vazirmatn", sans-serif',
    mathFamily: '"Harmattan", "Lateef", "Vazirmatn", sans-serif',
    scaleBoost: 1.06,
    desc: 'خوش‌خوان و شبیه دست‌خط روزمره',
    defaultSlant: -0.04,
  },
  cursive: {
    label: 'تحریری و پیوسته',
    family: '"Lateef", "Harmattan", "Vazirmatn", sans-serif',
    mathFamily: '"Harmattan", "Lateef", serif',
    scaleBoost: 1.15,
    desc: 'نرم، کشیده و با انحنای طبیعی قلم',
    defaultSlant: -0.06,
  },
  fast: {
    label: 'تندنویسی امتحانی',
    family: '"Harmattan", "Mirza", "Vazirmatn", sans-serif',
    mathFamily: '"Harmattan", "Lateef", sans-serif',
    scaleBoost: 1.04,
    desc: 'سریع و کمی بی‌نظم مثل سر جلسه',
    defaultSlant: -0.12,
  },
  classic: {
    label: 'خوش‌خط سنتی',
    family: '"Gulzar", "Markazi Text", "Vazirmatn", serif',
    mathFamily: '"Lateef", "Markazi Text", serif',
    scaleBoost: 0.9,
    desc: 'الهام‌گرفته از نستعلیق تحریری',
    defaultSlant: -0.03,
  },
  neat: {
    label: 'مرتب و دقیق',
    family: '"Markazi Text", "Vazirmatn", serif',
    mathFamily: '"Markazi Text", "Lateef", serif',
    scaleBoost: 1.02,
    desc: 'بسیار خوانا و منظم روی خط',
    defaultSlant: 0,
  },
};

export interface RenderOptions {
  canvas: HTMLCanvasElement;
  exam: SolvedExamResult;
  pageIndex: number;
  sheetImage: HTMLImageElement | null;
  deskImage: HTMLImageElement | null;
  handwriting: HandwritingSettings;
  camera: CameraSettings;
  styleModel?: StyleNeuralWeights;
  /** Progressive stroke-by-stroke animation limit in [0..1] */
  revealProgress?: number;
  blankOnly?: boolean;
  showBoxes?: boolean;
  selectedQuestionId?: string | null;
  width: number;
  height: number;
  forExport?: boolean;
}

export interface RenderResult {
  sheetRect: PixelBox;
  rotationRad: number;
}

/** Draws a slightly bowed, natural hand-drawn stroke line. */
function drawOrganicLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  wobble: number
) {
  const mx = (x1 + x2) / 2 + (rng() - 0.5) * wobble * 1.4;
  const my = (y1 + y2) / 2 + (rng() - 0.5) * wobble * 1.8;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + (rng() - 0.5) * wobble * 0.7);
  ctx.quadraticCurveTo(mx, my, x2, y2 + (rng() - 0.5) * wobble * 0.7);
  ctx.stroke();
}

/** Draws a natural hand-sketched rounded answer box matching real student math/physics notebooks. */
function drawHandBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: InkProfile,
  rng: () => number,
  nat: number,
  strokeW: number,
  cornerRound = 0.22
) {
  ctx.save();
  ctx.strokeStyle = ink.primary;
  ctx.lineWidth = Math.max(1.05, strokeW);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const wob = 1.6 * nat + 0.5;
  const pad = Math.max(3, strokeW * 2);
  const bx = x - pad;
  const by = y - pad;
  const bw = w + pad * 2;
  const bh = h + pad * 2;
  const r = Math.min(bw, bh) * Math.max(0.08, Math.min(0.28, cornerRound));

  const traceSketchRect = (ox: number, oy: number, jScale: number) => {
    const j = () => (rng() - 0.5) * wob * jScale;
    ctx.beginPath();
    ctx.moveTo(bx + r + ox, by + oy + j());
    ctx.quadraticCurveTo(bx + bw / 2 + ox, by + oy + j() * 1.1, bx + bw - r + ox, by + oy + j());
    ctx.quadraticCurveTo(bx + bw + ox + j() * 0.5, by + oy + j() * 0.5, bx + bw + ox + j(), by + r + oy);
    ctx.quadraticCurveTo(bx + bw + ox + j() * 1.1, by + bh / 2 + oy, bx + bw + ox + j(), by + bh - r + oy);
    ctx.quadraticCurveTo(bx + bw + ox + j() * 0.5, by + bh + oy + j() * 0.5, bx + bw - r + ox, by + bh + oy + j());
    ctx.quadraticCurveTo(bx + bw / 2 + ox, by + bh + oy + j() * 1.1, bx + r + ox, by + bh + oy + j());
    ctx.quadraticCurveTo(bx + ox + j() * 0.5, by + bh + oy + j() * 0.5, bx + ox + j(), by + bh - r + oy);
    ctx.quadraticCurveTo(bx + ox + j() * 1.1, by + bh / 2 + oy, bx + ox + j(), by + r + oy);
    ctx.quadraticCurveTo(bx + ox + j() * 0.5, by + oy + j() * 0.5, bx + r + ox, by + oy + j());
    ctx.stroke();
  };

  ctx.globalAlpha = ink.baseAlpha * 0.88;
  traceSketchRect(0, 0, 1);

  // Subtle second fast pencil/pen pass like hand-drawn notebook boxes
  if (nat > 0.25) {
    ctx.globalAlpha = ink.baseAlpha * 0.28;
    ctx.lineWidth = Math.max(0.85, strokeW * 0.72);
    traceSketchRect((rng() - 0.5) * 1.3 * nat, (rng() - 0.5) * 1.1 * nat, 1.35);
  }
  ctx.restore();
}

/** Renders a realistic hand-filled MCQ bubble using layered angled pen/pencil strokes. */
function drawHandFilledBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ink: InkProfile,
  rng: () => number,
  naturalness: number
) {
  const jitter = naturalness / 100;
  ctx.save();
  ctx.translate(cx + (rng() - 0.5) * rx * 0.14 * jitter, cy + (rng() - 0.5) * ry * 0.16 * jitter);
  ctx.rotate((rng() - 0.5) * 0.12 * jitter);

  ctx.fillStyle = ink.primary;
  ctx.globalAlpha = ink.isPencil ? 0.44 : 0.64;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.94, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  const strokeCount = ink.isPencil ? 11 : 9;
  ctx.strokeStyle = ink.primary;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < strokeCount; i++) {
    const t = -0.82 + (i / (strokeCount - 1)) * 1.64;
    const xOff = t * rx * 0.86;
    const halfH = Math.sqrt(Math.max(0.05, 1 - t * t * 0.92)) * ry * 0.92;
    ctx.globalAlpha = (ink.isPencil ? 0.46 : 0.72) + rng() * 0.22;
    ctx.lineWidth = Math.max(1.2, rx * 0.19 * (0.8 + rng() * 0.45));
    drawOrganicLine(
      ctx,
      xOff - ry * 0.28 + (rng() - 0.5) * 2.1 * jitter,
      -halfH + (rng() - 0.5) * 1.5 * jitter,
      xOff + ry * 0.28 + (rng() - 0.5) * 2.1 * jitter,
      halfH + (rng() - 0.5) * 1.5 * jitter,
      rng,
      1.5 * jitter
    );
  }

  ctx.globalAlpha = ink.isPencil ? 0.55 : 0.78;
  ctx.lineWidth = Math.max(1.1, rx * 0.08);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.96, ry * 0.9, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

type ScriptKind = 'normal' | 'sub' | 'sup';
interface ScriptSegment {
  kind: ScriptKind;
  text: string;
}

/** Splits math tokens like `ρ_{Hg}`, `P_M`, `F_کف`, `10^{-4}`, `v^2` into renderable script runs. */
function splitScriptSegments(raw: string): ScriptSegment[] {
  const segs: ScriptSegment[] = [];
  const re = /_\{([^}]+)\}|\^\{([^}]+)\}|_([A-Za-z0-9\u0600-\u06FF۰-۹]+)|\^([+-]?[0-9A-Za-z۰-۹]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) {
      segs.push({ kind: 'normal', text: raw.slice(last, m.index) });
    }
    if (m[1] !== undefined) segs.push({ kind: 'sub', text: m[1] });
    else if (m[2] !== undefined) segs.push({ kind: 'sup', text: m[2] });
    else if (m[3] !== undefined) segs.push({ kind: 'sub', text: m[3] });
    else if (m[4] !== undefined) segs.push({ kind: 'sup', text: m[4] });
    last = m.index + m[0].length;
  }
  if (last < raw.length) {
    segs.push({ kind: 'normal', text: raw.slice(last) });
  }
  return segs.length > 0 ? segs : [{ kind: 'normal', text: raw }];
}

function measureTextUnified(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSizePx: number,
  fontFamily: string,
  settings: HandwritingSettings,
  isRtl: boolean
): number {
  if (settings.renderEngine === 'neural') {
    return measureStrokeText(text, fontSizePx, isRtl, settings.mergeDoubleDots);
  }
  ctx.font = `400 ${fontSizePx.toFixed(1)}px ${fontFamily}`;
  return ctx.measureText(text).width;
}

function hasPersianLetters(text: string): boolean {
  return /[\u0621-\u065F\u0670-\u06D3]/.test(text);
}

function measureScriptText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  fontSizePx: number,
  fontFamily: string,
  settings: HandwritingSettings
): number {
  const normalized = normalizeSimpleMathSymbols(settings.usePersianDigits ? localizePersianDigits(rawText) : rawText);
  if (!/[_^]/.test(normalized)) {
    const t = settings.usePersianDigits ? toPersianDigits(normalized) : normalized;
    const isRtl = hasPersianLetters(t);
    return measureTextUnified(ctx, t, fontSizePx, fontFamily, settings, isRtl);
  }
  let total = 0;
  for (const seg of splitScriptSegments(normalized)) {
    const s = seg.kind === 'normal' ? fontSizePx : fontSizePx * 0.68;
    const t = settings.usePersianDigits ? toPersianDigits(seg.text) : seg.text;
    const isRtl = hasPersianLetters(t);
    total += measureTextUnified(ctx, t, s, fontFamily, settings, isRtl);
  }
  return total;
}

/** Paints a plain text run strictly via the neural stroke synthesizer (ZERO fillText). */
function paintNeuralTextRun(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  emPx: number,
  ink: InkProfile,
  settings: HandwritingSettings,
  rng: () => number,
  align: 'left' | 'right' | 'center',
  neural: NeuralRenderCtx
): number {
  if (!text) return 0;
  text = settings.usePersianDigits ? localizePersianDigits(text) : text;
  // IMPORTANT: Check Persian LETTERS only — never Persian digits ۰-۹ — so numeric fractions & `۱)` stay LTR!
  const isRtl = align === 'right' || (align === 'center' && hasPersianLetters(text));
  const totalW = measureStrokeText(text, emPx, isRtl, settings.mergeDoubleDots);
  if (neural.revealRatio <= 0) return totalW;

  const baseWidthPx = Math.max(1.15, emPx * 0.078 * settings.strokeThickness);
  const nat = settings.naturalness / 100;
  const chars = Array.from(settings.usePersianDigits ? localizePersianDigits(text) : text);

  if (isRtl) {
    const startRight = align === 'center' ? x + totalW / 2 : x;
    let cursorRight = startRight;
    // Split into contiguous Persian runs vs punctuation/digits so joining respects word boundaries
    const parts = text.split(/(\s+)/);
    const totalChars = Math.max(1, chars.length);
    let emitted = 0;

    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        cursorRight -= emPx * 0.28;
        emitted += part.length;
        continue;
      }
      const isPurePersian = /^[\u0600-\u06FF]+$/.test(part);
      if (isPurePersian) {
        const forms = resolvePersianForms(part);
        for (const item of forms) {
          const charReveal =
            neural.revealRatio >= 1
              ? 1
              : Math.max(0, Math.min(1, neural.revealRatio * totalChars - emitted));
          const glyph = getPersianStrokeGlyph(item.ch, item.form, settings.mergeDoubleDots);
          const gw = glyph.width * emPx;
          cursorRight -= gw;
          if (charReveal > 0) {
            paintNeuralGlyphStrokes({
              ctx,
              glyph,
              x: cursorRight,
              y,
              emPx,
              inkHex: ink.primary,
              highlightHex: ink.highlight,
              isPencil: Boolean(ink.isPencil),
              baseAlpha: ink.baseAlpha,
              baseWidthPx,
              slant: settings.slant,
              naturalness: nat,
              lineProgress: Math.min(1, Math.max(0, neural.lineProgress + (emitted / totalChars) * 0.15)),
              charSeed: hashString(`${item.ch}-${item.form}-${emitted}`),
              model: neural.model,
              rng,
              revealRatio: charReveal,
              isConnected: item.form !== 'isolated',
            });
          }
          emitted += 1;
        }
      } else {
        // Mixed token (e.g., `نام:`, `(الف)`, `۱۴۰۵/۰۹/۳۰`, `۴)`): resolve forms across full token
        const forms = resolvePersianForms(part);
        const isNumericSlash = /^[0-9۰-۹/.\-٫,:]+$/.test(part);
        if (isNumericSlash) {
          // Dates & numbers read LTR inside RTL text
          const partW = measureStrokeText(part, emPx, false, settings.mergeDoubleDots);
          let lx = cursorRight - partW;
          for (const ch of Array.from(part)) {
            const charReveal =
              neural.revealRatio >= 1
                ? 1
                : Math.max(0, Math.min(1, neural.revealRatio * totalChars - emitted));
            const glyphChar = settings.usePersianDigits ? localizePersianDigits(ch) : ch;
            const glyph = LATIN_AND_DIGIT_STROKES[glyphChar] ?? getPersianStrokeGlyph(glyphChar, 'isolated', settings.mergeDoubleDots);
            const gw = glyph.width * emPx;
            if (charReveal > 0) {
              paintNeuralGlyphStrokes({
                ctx,
                glyph,
                x: lx,
                y,
                emPx,
                inkHex: ink.primary,
                highlightHex: ink.highlight,
                isPencil: Boolean(ink.isPencil),
                baseAlpha: ink.baseAlpha,
                baseWidthPx,
                slant: settings.slant,
                naturalness: nat,
                lineProgress: Math.min(1, Math.max(0, neural.lineProgress + (emitted / totalChars) * 0.15)),
                charSeed: hashString(`${ch}-${emitted}`),
                model: neural.model,
                rng,
                revealRatio: charReveal,
              });
            }
            lx += gw;
            emitted += 1;
          }
          cursorRight -= partW;
        } else {
          for (const item of forms) {
            const charReveal =
              neural.revealRatio >= 1
                ? 1
                : Math.max(0, Math.min(1, neural.revealRatio * totalChars - emitted));
            const mirrored = mirrorRtlDelimiter(item.ch);
            const isP = item.form !== 'isolated' || /[\u0621-\u06CC]/.test(item.ch);
            const glyph = isP
              ? getPersianStrokeGlyph(item.ch, item.form, settings.mergeDoubleDots)
              : (LATIN_AND_DIGIT_STROKES[mirrored] ?? getPersianStrokeGlyph(mirrored, 'isolated', settings.mergeDoubleDots));
            const gw = glyph.width * emPx;
            cursorRight -= gw;
            if (charReveal > 0) {
              paintNeuralGlyphStrokes({
                ctx,
                glyph,
                x: cursorRight,
                y,
                emPx,
                inkHex: ink.primary,
                highlightHex: ink.highlight,
                isPencil: Boolean(ink.isPencil),
                baseAlpha: ink.baseAlpha,
                baseWidthPx,
                slant: settings.slant,
                naturalness: nat,
                lineProgress: Math.min(1, Math.max(0, neural.lineProgress + (emitted / totalChars) * 0.15)),
                charSeed: hashString(`${item.ch}-${item.form}-${emitted}`),
                model: neural.model,
                rng,
                revealRatio: charReveal,
                isConnected: item.form !== 'isolated',
              });
            }
            emitted += 1;
          }
        }
      }
    }
    return totalW;
  }

  // LTR run (math equations, Latin variables, digits, operators)
  const totalChars = Math.max(1, chars.length);
  let cursorLeft = align === 'center' ? x - totalW / 2 : x;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const charReveal =
      neural.revealRatio >= 1
        ? 1
        : Math.max(0, Math.min(1, neural.revealRatio * totalChars - i));
    const glyphChar = settings.usePersianDigits ? localizePersianDigits(ch) : ch;
    const glyph =
      LATIN_AND_DIGIT_STROKES[glyphChar] ?? getPersianStrokeGlyph(glyphChar, 'isolated', settings.mergeDoubleDots);
    const gw = glyph.width * emPx;
    if (charReveal > 0 && glyph.strokes.length > 0) {
      paintNeuralGlyphStrokes({
        ctx,
        glyph,
        x: cursorLeft,
        y,
        emPx,
        inkHex: ink.primary,
        highlightHex: ink.highlight,
        isPencil: Boolean(ink.isPencil),
        baseAlpha: ink.baseAlpha,
        baseWidthPx,
        slant: settings.slant,
        naturalness: nat,
        lineProgress: Math.min(1, Math.max(0, neural.lineProgress + (i / totalChars) * 0.18)),
        charSeed: hashString(`${ch}-${i}`),
        model: neural.model,
        rng,
        revealRatio: charReveal,
      });
    }
    cursorLeft += gw;
  }
  return totalW;
}

/** Paints a single text token with organic slant, pressure variance, subscripts/superscripts, and neural strokes or fallback font. */
function drawInkText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  fontSizePx: number,
  fontFamily: string,
  ink: InkProfile,
  settings: HandwritingSettings,
  rng: () => number,
  align: 'left' | 'right' | 'center',
  neural: NeuralRenderCtx
): number {
  const nat = settings.naturalness / 100;
  const bleed = settings.inkBleed / 100;
  const normalized = normalizeSimpleMathSymbols(rawText);

  if (settings.renderEngine === 'neural') {
    const scaleJitter = 1 + (rng() - 0.5) * 0.03 * nat;
    const effSize = fontSizePx * scaleJitter;

    if (/[_^]/.test(normalized) && align === 'left') {
      const segs = splitScriptSegments(normalized);
      let cursor = x;
      const totalChars = Math.max(1, segs.reduce((a, s) => a + s.text.length, 0));
      let consumed = 0;
      for (const seg of segs) {
        const segSize = seg.kind === 'normal' ? effSize : effSize * 0.68;
        const segY =
          seg.kind === 'sub'
            ? y + effSize * 0.22
            : seg.kind === 'sup'
              ? y - effSize * 0.34
              : y;
        const segText = settings.usePersianDigits ? toPersianDigits(seg.text) : seg.text;
        const isPersianSeg = /[\u0600-\u06FF]/.test(segText);
        const segW = measureStrokeText(segText, segSize, isPersianSeg, settings.mergeDoubleDots);
        const segReveal =
          neural.revealRatio >= 1
            ? 1
            : Math.max(
                0,
                Math.min(1, (neural.revealRatio * totalChars - consumed) / Math.max(1, seg.text.length))
              );
        paintNeuralTextRun(
          ctx,
          segText,
          isPersianSeg ? cursor + segW : cursor,
          segY,
          segSize,
          ink,
          settings,
          rng,
          isPersianSeg ? 'right' : 'left',
          {
            ...neural,
            revealRatio: segReveal,
          }
        );
        cursor += segW;
        consumed += seg.text.length;
      }
      return cursor - x;
    }

    const text = settings.usePersianDigits ? toPersianDigits(normalized) : normalized;
    return paintNeuralTextRun(ctx, text, x, y, effSize, ink, settings, rng, align, neural);
  }

  const scaleJitter = 1 + (rng() - 0.5) * 0.045 * nat;
  const effSize = fontSizePx * scaleJitter;

  // Render subscript/superscript sequences left-to-right seamlessly (font mode)
  if (/[_^]/.test(normalized) && align === 'left') {
    const segs = splitScriptSegments(normalized);
    let cursor = x;
    for (const seg of segs) {
      const segSize = seg.kind === 'normal' ? effSize : effSize * 0.68;
      const segY =
        seg.kind === 'sub'
          ? y + effSize * 0.22
          : seg.kind === 'sup'
            ? y - effSize * 0.34
            : y;
      const segText = settings.usePersianDigits ? toPersianDigits(seg.text) : seg.text;
      const isPersianSeg = /[\u0600-\u06FF]/.test(segText);
      ctx.save();
      ctx.font = `400 ${segSize.toFixed(1)}px ${fontFamily}`;
      ctx.textAlign = isPersianSeg ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.direction = isPersianSeg ? 'rtl' : 'ltr';
      const segW = ctx.measureText(segText).width;
      const slant = settings.slant + (rng() - 0.5) * 0.025 * nat;
      const pressureAlpha = ink.baseAlpha * (0.87 + rng() * 0.14 - (ink.isPencil ? 0.07 * rng() : 0));
      ctx.translate(isPersianSeg ? cursor + segW : cursor, segY);
      ctx.transform(1, 0, slant, 1, 0, 0);
      if (bleed > 0.08) {
        ctx.shadowColor = ink.bleed;
        ctx.shadowBlur = 0.4 + bleed * 1.2;
      }
      ctx.fillStyle = ink.primary;
      ctx.globalAlpha = Math.max(0.56, Math.min(0.98, pressureAlpha));
      ctx.fillText(segText, 0, 0);
      ctx.restore();
      cursor += segW;
    }
    return cursor - x;
  }

  const text = settings.usePersianDigits ? toPersianDigits(normalized) : normalized;

  ctx.save();
  ctx.font = `400 ${effSize.toFixed(1)}px ${fontFamily}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.direction = align === 'right' ? 'rtl' : 'ltr';
  const width = ctx.measureText(text).width;

  const angleJitter = (rng() - 0.5) * 0.02 * nat;
  const slant = settings.slant + (rng() - 0.5) * 0.025 * nat;
  const pressureAlpha = ink.baseAlpha * (0.86 + rng() * 0.16 - (ink.isPencil ? 0.08 * rng() : 0));

  ctx.translate(x, y + (rng() - 0.5) * fontSizePx * 0.055 * nat);
  ctx.transform(1, Math.tan(angleJitter), slant, 1, 0, 0);

  if (bleed > 0.08) {
    ctx.shadowColor = ink.bleed;
    ctx.shadowBlur = 0.4 + bleed * 1.3;
  }

  ctx.fillStyle = ink.primary;
  ctx.globalAlpha = Math.max(0.55, Math.min(0.98, pressureAlpha));
  ctx.fillText(text, 0, 0);

  // Subtle double-pass graphite/ballpoint texture stroke
  if (nat > 0.15) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = ink.highlight;
    ctx.globalAlpha = ink.isPencil ? 0.24 : 0.14;
    ctx.fillText(text, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.4);
  }

  ctx.restore();
  return width;
}

/** Measures the pixel width & vertical extent of parsed MathNode[] for exact layout and auto-fit. */
function measureMathNodes(
  ctx: CanvasRenderingContext2D,
  nodes: MathNode[],
  fontSizePx: number,
  fontFamily: string,
  settings: HandwritingSettings
): { width: number; hasFrac: boolean; hasBox: boolean } {
  let width = 0;
  let hasFrac = false;
  let hasBox = false;

  for (const node of nodes) {
    if (node.type === 'text') {
      width += measureScriptText(ctx, node.value, fontSizePx, fontFamily, settings);
    } else if (node.type === 'frac') {
      if (settings.useStackedFractions) {
        hasFrac = true;
        const small = fontSizePx * 0.78;
        const cleanNum = node.num.replace(/\\sqrt\{([^}]+)\}/g, '√$1');
        const cleanDen = node.den.replace(/\\sqrt\{([^}]+)\}/g, '√$1');
        const nw = measureScriptText(ctx, cleanNum, small, fontFamily, settings);
        const dw = measureScriptText(ctx, cleanDen, small, fontFamily, settings);
        width += Math.max(nw, dw) + fontSizePx * 0.56;
      } else {
        width += measureScriptText(ctx, `${node.num}/${node.den}`, fontSizePx, fontFamily, settings);
      }
    } else if (node.type === 'sqrt') {
      const bodyNodes = parseMathLine(node.value);
      const bodyM = measureMathNodes(ctx, bodyNodes, fontSizePx * 0.92, fontFamily, settings);
      width += bodyM.width + fontSizePx * 0.65;
    } else if (node.type === 'box') {
      hasBox = true;
      const inner = parseMathLine(node.value);
      const innerM = measureMathNodes(ctx, inner, fontSizePx, fontFamily, settings);
      width += innerM.width + fontSizePx * 0.72;
      if (innerM.hasFrac) hasFrac = true;
    }
  }

  return { width, hasFrac, hasBox };
}

/**
 * Draws a rich math equation line left-to-right with authentic stacked fractions,
 * hand-drawn square roots, and rounded rectangular answer boxes.
 */
function drawMathNodesLTR(
  ctx: CanvasRenderingContext2D,
  nodes: MathNode[],
  startX: number,
  baselineY: number,
  fontSizePx: number,
  fontFamily: string,
  ink: InkProfile,
  settings: HandwritingSettings,
  rng: () => number,
  neural: NeuralRenderCtx
): number {
  const nat = settings.naturalness / 100;
  let cursorX = startX;
  const strokeW = Math.max(1.0, fontSizePx * 0.056 * (settings.renderEngine === 'neural' ? settings.strokeThickness : 1));
  const nodeCount = Math.max(1, nodes.length);

  for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
    const node = nodes[nIdx];
    const nodeReveal =
      neural.revealRatio >= 1
        ? 1
        : Math.max(0, Math.min(1, neural.revealRatio * nodeCount - nIdx));
    if (nodeReveal <= 0) break;
    const nodeNeural: NeuralRenderCtx = {
      ...neural,
      revealRatio: nodeReveal,
      lineProgress: Math.min(1, nIdx / nodeCount),
    };

    if (node.type === 'text') {
      const trimmed = node.value;
      if (!trimmed) continue;
      const parts = trimmed.split(/(\s+)/).filter(Boolean);
      const pCount = Math.max(1, parts.length);
      for (let pIdx = 0; pIdx < parts.length; pIdx++) {
        const p = parts[pIdx];
        if (/^\s+$/.test(p)) {
          cursorX += fontSizePx * 0.25;
        } else {
          const pReveal =
            nodeReveal >= 1 ? 1 : Math.max(0, Math.min(1, nodeReveal * pCount - pIdx));
          const w = drawInkText(ctx, p, cursorX, baselineY, fontSizePx, fontFamily, ink, settings, rng, 'left', {
            ...nodeNeural,
            revealRatio: pReveal,
          });
          cursorX += w + fontSizePx * 0.04;
        }
      }
    } else if (node.type === 'frac') {
      if (settings.useStackedFractions) {
        const small = fontSizePx * 0.78;
        const cleanNum = node.num.replace(/\\sqrt\{([^}]+)\}/g, '√$1');
        const cleanDen = node.den.replace(/\\sqrt\{([^}]+)\}/g, '√$1');
        const nw = measureScriptText(ctx, cleanNum, small, fontFamily, settings);
        const dw = measureScriptText(ctx, cleanDen, small, fontFamily, settings);
        const fracW = Math.max(nw, dw) + fontSizePx * 0.34;
        const midX = cursorX + fontSizePx * 0.1 + fracW / 2;
        const barY = baselineY - fontSizePx * 0.28;

        // Numerator above fraction bar
        drawInkText(ctx, cleanNum, midX, barY - fontSizePx * 0.16, small, fontFamily, ink, settings, rng, 'center', {
          ...nodeNeural,
          revealRatio: Math.min(1, nodeReveal * 2.2),
        });

        // Hand-drawn horizontal fraction bar (with subtle overshoot like real notebooks)
        if (nodeReveal > 0.35) {
          ctx.save();
          ctx.strokeStyle = ink.primary;
          ctx.lineWidth = strokeW;
          ctx.lineCap = 'round';
          ctx.globalAlpha = ink.baseAlpha * 0.88;
          const over = fontSizePx * 0.06 * nat;
          const barProg = nodeReveal >= 1 ? 1 : Math.min(1, (nodeReveal - 0.35) / 0.25);
          drawOrganicLine(
            ctx,
            cursorX + fontSizePx * 0.08 - over,
            barY,
            cursorX + fontSizePx * 0.08 - over + (fracW + over * 2) * barProg,
            barY + (rng() - 0.5) * 1.1 * nat,
            rng,
            1.1 * nat
          );
          ctx.restore();
        }

        // Denominator below fraction bar
        if (nodeReveal > 0.55) {
          drawInkText(ctx, cleanDen, midX, barY + small * 0.94, small, fontFamily, ink, settings, rng, 'center', {
            ...nodeNeural,
            revealRatio: nodeReveal >= 1 ? 1 : Math.min(1, (nodeReveal - 0.55) / 0.45),
          });
        }

        cursorX += fracW + fontSizePx * 0.28;
      } else {
        const flat = `${node.num}/${node.den}`;
        const w = drawInkText(ctx, flat, cursorX, baselineY, fontSizePx, fontFamily, ink, settings, rng, 'left', nodeNeural);
        cursorX += w + fontSizePx * 0.08;
      }
    } else if (node.type === 'sqrt') {
      const bodyNodes = parseMathLine(node.value);
      const bodyM = measureMathNodes(ctx, bodyNodes, fontSizePx * 0.92, fontFamily, settings);
      const hookW = fontSizePx * 0.42;
      const topY = baselineY - fontSizePx * 0.82;

      // Hand-drawn deep-V radical + extended overbar
      ctx.save();
      ctx.strokeStyle = ink.primary;
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = ink.baseAlpha * 0.9;
      ctx.beginPath();
      ctx.moveTo(cursorX + hookW * 0.04, baselineY - fontSizePx * 0.36);
      ctx.lineTo(cursorX + hookW * 0.36, baselineY + fontSizePx * 0.12);
      ctx.lineTo(cursorX + hookW * 0.86, topY + (rng() - 0.5) * 1.0 * nat);
      ctx.lineTo(cursorX + hookW + bodyM.width + fontSizePx * 0.16, topY + (rng() - 0.5) * 1.3 * nat);
      ctx.stroke();
      ctx.restore();

      const drawn = drawMathNodesLTR(
        ctx,
        bodyNodes,
        cursorX + hookW + fontSizePx * 0.04,
        baselineY,
        fontSizePx * 0.92,
        fontFamily,
        ink,
        settings,
        rng,
        nodeNeural
      );
      cursorX += hookW + drawn + fontSizePx * 0.24;
    } else if (node.type === 'box') {
      const innerNodes = parseMathLine(node.value);
      const innerM = measureMathNodes(ctx, innerNodes, fontSizePx, fontFamily, settings);
      const padX = fontSizePx * 0.28;
      const boxTop = innerM.hasFrac ? baselineY - fontSizePx * 1.12 : baselineY - fontSizePx * 0.86;
      const boxH = innerM.hasFrac ? fontSizePx * 1.88 : fontSizePx * 1.2;

      const drawnW = drawMathNodesLTR(
        ctx,
        innerNodes,
        cursorX + padX,
        baselineY,
        fontSizePx,
        fontFamily,
        ink,
        settings,
        rng,
        nodeNeural
      );
      if (settings.boxFinalAnswers && nodeReveal > 0.72) {
        drawHandBox(
          ctx,
          cursorX + padX * 0.4,
          boxTop,
          drawnW + padX * 1.1,
          boxH,
          ink,
          rng,
          nat,
          strokeW * 1.05,
          neural.model.stats.boxCornerRound
        );
      }
      cursorX += drawnW + padX * 2.2;
    }
  }

  return cursorX - startX;
}

/** Draws Persian prose lines right-to-left with true inline `\box{...}` and inline math subscripts (e.g. `F_R = F_L`). */
function drawPersianLineRTL(
  ctx: CanvasRenderingContext2D,
  line: string,
  rightX: number,
  baselineY: number,
  fontSizePx: number,
  fontFamily: string,
  mathFamily: string,
  ink: InkProfile,
  settings: HandwritingSettings,
  rng: () => number,
  neural: NeuralRenderCtx
): number {
  const nat = settings.naturalness / 100;
  const strokeW = Math.max(1.0, fontSizePx * 0.056 * (settings.renderEngine === 'neural' ? settings.strokeThickness : 1));
  const nodes = parseMathLine(line);
  let cursorX = rightX;
  const lineSlope = (rng() - 0.48) * 0.005 * nat;
  const nodeCount = Math.max(1, nodes.length);

  const drawTextRunRTL = (text: string, runReveal: number) => {
    const normalized = normalizeSimpleMathSymbols(text);
    const tokenRe = /=>|⇒|->|→|[A-Za-z0-9ρΔαβθπλΩ_^{}=<>≤≥×÷±+\-·./]+|\S+/g;
    const rawTokens = normalized.match(tokenRe) ?? [];

    const chunks: Array<{ isMath: boolean; text: string }> = [];
    const isMathTok = (tok: string) =>
      !/^(=>|⇒|->|→)$/.test(tok) &&
      /^[A-Za-z0-9ρΔαβθπλΩ_^{}=<>≤≥×÷±+\-·./\s]+$/.test(tok) &&
      !/^[()«»،؛:!؟.\-]+$/.test(tok);

    for (const tok of rawTokens) {
      const m = isMathTok(tok);
      const prev = chunks[chunks.length - 1];
      if (m && prev?.isMath) {
        prev.text += ` ${tok}`;
      } else {
        chunks.push({ isMath: m, text: tok });
      }
    }

    const totalLen = Math.max(1, chunks.reduce((s, c) => s + c.text.length, 0));
    let emitted = 0;

    for (const chunk of chunks) {
      const chunkReveal =
        runReveal >= 1
          ? 1
          : Math.max(0, Math.min(1, (runReveal * totalLen - emitted) / Math.max(1, chunk.text.length)));
      if (chunkReveal <= 0) break;

      const dx = rightX - cursorX;
      const yDrift = dx * lineSlope + (rng() - 0.5) * fontSizePx * 0.05 * nat;
      const cNeural: NeuralRenderCtx = {
        ...neural,
        revealRatio: chunkReveal,
        lineProgress: Math.min(1, emitted / totalLen),
      };

      if (chunk.isMath) {
        const cleanChunk = chunk.text.replace(/=>/g, '⇒');
        const chunkW = measureScriptText(ctx, cleanChunk, fontSizePx * 0.9, mathFamily, settings);
        drawInkText(
          ctx,
          cleanChunk,
          cursorX - chunkW,
          baselineY + yDrift,
          fontSizePx * 0.9,
          mathFamily,
          ink,
          settings,
          rng,
          'left',
          cNeural
        );
        cursorX -= chunkW + fontSizePx * 0.3;
      } else {
        const displayWord = chunk.text === '⇒' || chunk.text === '=>' ? '⇐' : chunk.text;
        const w = drawInkText(
          ctx,
          displayWord,
          cursorX,
          baselineY + yDrift,
          fontSizePx,
          fontFamily,
          ink,
          settings,
          rng,
          'right',
          cNeural
        );
        cursorX -= w + fontSizePx * (0.28 + rng() * 0.05 * nat);
      }
      emitted += chunk.text.length;
    }
  };

  for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
    const node = nodes[nIdx];
    const nodeReveal =
      neural.revealRatio >= 1
        ? 1
        : Math.max(0, Math.min(1, neural.revealRatio * nodeCount - nIdx));
    if (nodeReveal <= 0) break;
    const nodeNeural: NeuralRenderCtx = {
      ...neural,
      revealRatio: nodeReveal,
      lineProgress: Math.min(1, nIdx / nodeCount),
    };

    if (node.type === 'text') {
      if (node.value.trim()) drawTextRunRTL(node.value, nodeReveal);
    } else if (node.type === 'box') {
      const innerStr = settings.usePersianDigits
        ? toPersianDigits(normalizeSimpleMathSymbols(node.value))
        : normalizeSimpleMathSymbols(node.value);
      const isInnerPersian = /[\u0600-\u06FF]/.test(innerStr);
      const padX = fontSizePx * 0.28;
      const textW = isInnerPersian
        ? measureTextUnified(ctx, innerStr, fontSizePx, fontFamily, settings, true)
        : measureScriptText(ctx, node.value, fontSizePx * 0.94, mathFamily, settings);
      const boxW = textW + padX * 2;
      const boxLeft = cursorX - boxW;
      const boxTop = baselineY - fontSizePx * 0.84;
      const boxH = fontSizePx * 1.2;

      if (isInnerPersian) {
        drawInkText(ctx, node.value, cursorX - padX, baselineY, fontSizePx, fontFamily, ink, settings, rng, 'right', nodeNeural);
      } else {
        drawInkText(ctx, node.value, boxLeft + padX, baselineY, fontSizePx * 0.94, mathFamily, ink, settings, rng, 'left', nodeNeural);
      }
      if (settings.boxFinalAnswers && nodeReveal > 0.72) {
        drawHandBox(
          ctx,
          boxLeft,
          boxTop,
          boxW,
          boxH,
          ink,
          rng,
          nat,
          strokeW * 1.05,
          neural.model.stats.boxCornerRound
        );
      }
      cursorX -= boxW + fontSizePx * 0.34;
    } else if (node.type === 'frac' || node.type === 'sqrt') {
      const m = measureMathNodes(ctx, [node], fontSizePx * 0.92, mathFamily, settings);
      drawMathNodesLTR(ctx, [node], cursorX - m.width, baselineY, fontSizePx * 0.92, mathFamily, ink, settings, rng, nodeNeural);
      cursorX -= m.width + fontSizePx * 0.3;
    }
  }

  return Math.max(0, rightX - cursorX);
}

/** Word-wraps a Persian prose paragraph so no line overflows the answer box width. */
function wrapPlainLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  maxWidth: number,
  fontSizePx: number,
  fontFamily: string,
  settings: HandwritingSettings
): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [''];
  if (isMathDominantLine(trimmed) || /\\frac|\\sqrt|\\box/.test(trimmed)) return [trimmed];

  if (measureTextUnified(ctx, trimmed, fontSizePx, fontFamily, settings, true) <= maxWidth) {
    return [trimmed];
  }

  const words = trimmed.split(/\s+/);
  const out: string[] = [];
  let cur = words[0] ?? '';

  for (let i = 1; i < words.length; i++) {
    const next = `${cur} ${words[i]}`;
    if (measureTextUnified(ctx, next, fontSizePx, fontFamily, settings, true) <= maxWidth) {
      cur = next;
    } else {
      out.push(cur);
      cur = words[i];
    }
  }
  if (cur) out.push(cur);
  return out;
}

let cachedBackdropCanvas: HTMLCanvasElement | null = null;
let cachedBackdropKey = '';

let cachedNoiseCanvas: HTMLCanvasElement | null = null;
let cachedNoiseStrength = -1;

/** Renders subtle camera ISO sensor noise grain across the final photo (cached for fast redraws). */
function applyCameraNoise(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  grainAmount: number
) {
  if (grainAmount <= 2) return;
  const strength = Math.round((grainAmount / 100) * 14);
  if (!cachedNoiseCanvas || cachedNoiseStrength !== strength) {
    const tileSize = 180;
    const tile = document.createElement('canvas');
    tile.width = tileSize;
    tile.height = tileSize;
    const tctx = tile.getContext('2d');
    if (!tctx) return;

    const imgData = tctx.createImageData(tileSize, tileSize);
    const data = imgData.data;
    const rng = createSeededRng(4242);

    for (let i = 0; i < data.length; i += 4) {
      const n = (rng() - 0.5) * 2 * strength;
      const v = 128 + n;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 22;
    }
    tctx.putImageData(imgData, 0, 0);
    cachedNoiseCanvas = tile;
    cachedNoiseStrength = strength;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const pattern = ctx.createPattern(cachedNoiseCanvas, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/** Renders a single question inside its exact normalized box with strict auto-fit & zero overflow. */
function renderQuestionOnSheet(
  ctx: CanvasRenderingContext2D,
  q: SolvedQuestion,
  sheetRect: PixelBox,
  ink: InkProfile,
  settings: HandwritingSettings,
  isMcqMode: boolean,
  qIndex: number,
  styleModel: StyleNeuralWeights,
  revealRatio: number,
  sheetCrop?: SheetCrop
) {
  const rng = createSeededRng(hashString(`${q.id}-${q.number}-${settings.fontId}`));
  const fontProfile = FONT_PROFILES[settings.fontId];
  const nat = settings.naturalness / 100;
  const fullNeural: NeuralRenderCtx = { model: styleModel, revealRatio: 1, lineProgress: 0 };

  // Handle MCQ optical bubble filling
  if (q.bubble && q.selectedOption) {
    const opt = q.selectedOption;
    let targetX = q.bubble.x;
    if (isMcqMode && q.id.startsWith('mcq-')) {
      const num = parseInt(q.number, 10) || qIndex + 1;
      const col = num <= 12 ? 0 : 1;
      const colXs = col === 0 ? [221, 286, 350, 414] : [600, 665, 730, 794];
      const slot = settings.rtlBubbles ? 4 - opt : opt - 1;
      const rawX = colXs[Math.max(0, Math.min(3, slot))];
      targetX = sheetCrop
        ? ((rawX / 1000 - sheetCrop.left) / (sheetCrop.right - sheetCrop.left)) * 1000
        : rawX;
    }

    const cx = sheetRect.x + (targetX / 1000) * sheetRect.width;
    const cy = sheetRect.y + (q.bubble.y / 1000) * sheetRect.height;
    const rx = (q.bubble.rx / 1000) * sheetRect.width;
    const ry = (q.bubble.ry / 1000) * sheetRect.height;

    if (revealRatio > 0) {
      drawHandFilledBubble(ctx, cx, cy, rx, ry, ink, rng, settings.naturalness);
    }

    if (q.showNumber) {
      const num = parseInt(q.number, 10) || qIndex + 1;
      const rawEdge = num <= 12 ? 497 : 870;
      const colRightEdge = sheetCrop
        ? ((rawEdge / 1000 - sheetCrop.left) / (sheetCrop.right - sheetCrop.left)) * 1000
        : rawEdge;
      const numX = sheetRect.x + (colRightEdge / 1000) * sheetRect.width;
      const numText = settings.usePersianDigits ? toPersianDigits(num) : String(num);
      const labelSize = Math.max(10, sheetRect.width * 0.024);
      if (settings.renderEngine === 'neural') {
        drawInkText(ctx, numText, numX, cy + labelSize * 0.25, labelSize, fontProfile.family, ink, settings, rng, 'center', fullNeural);
      } else {
        ctx.save();
        ctx.font = `500 ${labelSize.toFixed(1)}px ${fontProfile.family}`;
        ctx.fillStyle = ink.primary;
        ctx.globalAlpha = 0.72;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.translate(numX, cy + (rng() - 0.5) * 1.3 * nat);
        ctx.rotate((rng() - 0.5) * 0.05 * nat);
        ctx.fillText(numText, 0, 0);
        ctx.restore();
      }
    }
    return;
  }

  // Handle descriptive / notebook handwritten solution
  const rect = denormalizeBox(q.box, sheetRect);
  const rawText = (q.handwrittenAnswer || q.finalResult || '').trim();
  if (!rawText || revealRatio <= 0) return;

  const padX = Math.max(10, rect.width * 0.025);
  const padTop = Math.max(6, rect.height * 0.045);
  const usableW = Math.max(80, rect.width - padX * 2);
  const usableH = Math.max(40, rect.height - padTop * 1.8);

  // Start at a realistic student notebook size, then auto-fit downward if height or width overflows
  const engineScale = settings.renderEngine === 'neural' ? 1.14 : fontProfile.scaleBoost;
  let effFontPx = sheetRect.width * 0.03 * settings.fontSize * (q.fontScale ?? 1) * engineScale;

  const rawLines = rawText.split('\n');
  let wrappedLines: Array<{ text: string; isMath: boolean; nodes: MathNode[]; hasFrac: boolean; width: number }> = [];
  let totalHeight = 0;

  for (let attempt = 0; attempt < 8; attempt++) {
    wrappedLines = [];
    for (const rl of rawLines) {
      const subLines = wrapPlainLine(ctx, rl, usableW, effFontPx, fontProfile.family, settings);
      for (const sl of subLines) {
        const isMath = isMathDominantLine(sl);
        const nodes = parseMathLine(sl);
        const m = measureMathNodes(
          ctx,
          nodes,
          effFontPx * (isMath ? 0.96 : 1),
          isMath ? fontProfile.mathFamily : fontProfile.family,
          settings
        );
        wrappedLines.push({ text: sl, isMath, nodes, hasFrac: m.hasFrac, width: m.width });
      }
    }

    totalHeight = wrappedLines.reduce((acc, l) => {
      if (!l.text.trim()) return acc + effFontPx * 0.55;
      const mult = l.hasFrac ? settings.lineSpacing * 1.62 : settings.lineSpacing * 1.15;
      return acc + effFontPx * mult;
    }, 0);

    const widestLine = Math.max(0, ...wrappedLines.map((l) => l.width));
    const heightOverflow = totalHeight > usableH;
    const widthOverflow = widestLine > usableW * 1.02;

    if (!heightOverflow && !widthOverflow) break;

    const scaleH = heightOverflow ? usableH / totalHeight : 1;
    const scaleW = widthOverflow ? (usableW * 0.98) / widestLine : 1;
    effFontPx = Math.max(10.5, effFontPx * Math.min(scaleH, scaleW) * 0.96);
  }

  // Optional margin question number ONLY for plain blank sheets (never double-stamp custom PDFs!)
  if (q.showNumber) {
    const numStr = settings.usePersianDigits ? toPersianDigits(q.number) : q.number;
    const marginX = rect.x + rect.width + Math.max(14, sheetRect.width * 0.044);
    const numY = rect.y + padTop + effFontPx * 0.95;
    drawInkText(ctx, `${numStr})`, marginX, numY, effFontPx * 1.04, fontProfile.family, ink, settings, rng, 'center', {
      model: styleModel,
      revealRatio: Math.min(1, revealRatio * 4),
      lineProgress: 0,
    });
  }

  // Clip strictly inside the question's box so ink can NEVER bleed over another question!
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8);
  ctx.clip();

  let curY = rect.y + padTop;
  const rightEdge = rect.x + rect.width - padX;
  const leftEdge = rect.x + padX;
  const nonEmptyCount = Math.max(1, wrappedLines.filter((l) => l.text.trim()).length);
  let lineOrder = 0;

  wrappedLines.forEach((lineObj) => {
    if (!lineObj.text.trim()) {
      curY += effFontPx * 0.55;
      return;
    }

    const lineReveal =
      revealRatio >= 1
        ? 1
        : Math.max(0, Math.min(1, revealRatio * nonEmptyCount - lineOrder));
    lineOrder += 1;
    if (lineReveal <= 0) {
      curY += effFontPx * (lineObj.hasFrac ? settings.lineSpacing * 1.62 : settings.lineSpacing * 1.15);
      return;
    }

    const lineNeural: NeuralRenderCtx = {
      model: styleModel,
      revealRatio: lineReveal,
      lineProgress: lineOrder / nonEmptyCount,
    };

    const lineH = effFontPx * (lineObj.hasFrac ? settings.lineSpacing * 1.62 : settings.lineSpacing * 1.15);
    const baselineY = curY + (lineObj.hasFrac ? effFontPx * 1.02 : effFontPx * 0.85);

    if (lineObj.isMath) {
      const indent = (rng() - 0.3) * 8 * nat;
      drawMathNodesLTR(
        ctx,
        lineObj.nodes,
        leftEdge + Math.max(0, indent),
        baselineY,
        effFontPx * 0.96,
        fontProfile.mathFamily,
        ink,
        settings,
        rng,
        lineNeural
      );
    } else {
      drawPersianLineRTL(
        ctx,
        lineObj.text,
        rightEdge - (rng() - 0.45) * 4 * nat,
        baselineY,
        effFontPx,
        fontProfile.family,
        fontProfile.mathFamily,
        ink,
        settings,
        rng,
        lineNeural
      );
    }

    curY += lineH;
  });

  ctx.restore();
}

/** Main entry point: renders one specific page (`pageIndex`) of the exam onto the canvas. */
export function renderCameraExamSheet(opts: RenderOptions): RenderResult {
  const {
    canvas,
    exam,
    pageIndex,
    sheetImage,
    deskImage,
    handwriting,
    camera,
    styleModel = FALLBACK_STYLE_MODEL,
    revealProgress = 1,
    blankOnly = false,
    showBoxes = false,
    selectedQuestionId = null,
    width,
    height,
  } = opts;

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  const activePage = exam.sheetPages?.[pageIndex] ?? {
    pageIndex: 0,
    imageUrl: exam.sheetImageUrl,
    aspectRatio: exam.sheetAspectRatio,
    crop: exam.sheetCrop,
  };

  if (!ctx) {
    return {
      sheetRect: fitSheetRect(width, height, activePage.aspectRatio),
      rotationRad: 0,
    };
  }

  ctx.clearRect(0, 0, width, height);

  const paddingFraction = camera.backdrop === 'sheet-only' ? 0.02 : 0.048;
  const sheetRect = fitSheetRect(width, height, activePage.aspectRatio, paddingFraction);
  const rotationRad = camera.backdrop === 'sheet-only' ? 0 : (camera.tilt * Math.PI) / 180;
  const cx = sheetRect.x + sheetRect.width / 2;
  const cy = sheetRect.y + sheetRect.height / 2;

  const crop = activePage.crop ?? (pageIndex === 0 ? exam.sheetCrop : undefined);
  const backdropKey = [
    exam.id,
    pageIndex,
    width,
    height,
    camera.backdrop,
    camera.tilt,
    camera.shadowStrength,
    activePage.aspectRatio.toFixed(4),
    sheetImage?.complete && sheetImage.naturalWidth > 0
      ? `${sheetImage.src.length}:${sheetImage.src.slice(-48)}`
      : 'nosheet',
    deskImage?.complete && deskImage.naturalWidth > 0
      ? `${deskImage.src.length}:${deskImage.src.slice(-40)}`
      : 'nodesk',
    crop ? `${crop.left.toFixed(3)},${crop.top.toFixed(3)},${crop.right.toFixed(3)},${crop.bottom.toFixed(3)}` : 'nocrop',
  ].join('|');

  if (typeof document !== 'undefined') {
    if (!cachedBackdropCanvas || cachedBackdropKey !== backdropKey) {
      const bCanvas = document.createElement('canvas');
      bCanvas.width = width;
      bCanvas.height = height;
      const bctx = bCanvas.getContext('2d');
      if (bctx) {
        // 1. Backdrop surface
        if (camera.backdrop === 'desk' && deskImage && deskImage.complete && deskImage.naturalWidth > 0) {
          const imgRatio = deskImage.naturalWidth / deskImage.naturalHeight;
          const canvasRatio = width / height;
          let dw = width;
          let dh = height;
          let dx = 0;
          let dy = 0;
          if (imgRatio > canvasRatio) {
            dw = height * imgRatio;
            dx = (width - dw) / 2;
          } else {
            dh = width / imgRatio;
            dy = (height - dh) / 2;
          }
          bctx.drawImage(deskImage, dx, dy, dw, dh);
          bctx.fillStyle = 'rgba(28, 22, 16, 0.08)';
          bctx.fillRect(0, 0, width, height);
        } else if (camera.backdrop === 'dark-slate') {
          const grad = bctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, '#222831');
          grad.addColorStop(1, '#12161c');
          bctx.fillStyle = grad;
          bctx.fillRect(0, 0, width, height);
        } else if (camera.backdrop === 'warm-paper') {
          const grad = bctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, '#ebe5d9');
          grad.addColorStop(1, '#ddd4c2');
          bctx.fillStyle = grad;
          bctx.fillRect(0, 0, width, height);
        } else {
          bctx.fillStyle = '#f2f1ed';
          bctx.fillRect(0, 0, width, height);
        }

        bctx.save();
        bctx.translate(cx, cy);
        bctx.rotate(rotationRad);
        bctx.translate(-cx, -cy);

        // Soft realistic drop shadow beneath the paper (cached once so playback never re-blurs)
        if (camera.backdrop !== 'sheet-only') {
          bctx.save();
          bctx.shadowColor = `rgba(18, 15, 12, ${0.22 + (camera.shadowStrength / 100) * 0.2})`;
          bctx.shadowBlur = Math.max(16, width * 0.03);
          bctx.shadowOffsetX = Math.max(5, width * 0.008);
          bctx.shadowOffsetY = Math.max(8, height * 0.014);
          bctx.fillStyle = '#ffffff';
          bctx.fillRect(sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height);
          bctx.restore();
        }

        // 2. Crisp base answer sheet page image
        if (sheetImage && sheetImage.complete && sheetImage.naturalWidth > 0) {
          if (crop) {
            const sx = crop.left * sheetImage.naturalWidth;
            const sy = crop.top * sheetImage.naturalHeight;
            const sw = (crop.right - crop.left) * sheetImage.naturalWidth;
            const sh = (crop.bottom - crop.top) * sheetImage.naturalHeight;
            bctx.drawImage(sheetImage, sx, sy, sw, sh, sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height);
          } else {
            bctx.drawImage(sheetImage, sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height);
          }
        } else {
          bctx.fillStyle = '#fbfaf6';
          bctx.fillRect(sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height);
        }
        bctx.restore();
      }
      cachedBackdropCanvas = bCanvas;
      cachedBackdropKey = backdropKey;
    }
    ctx.drawImage(cachedBackdropCanvas, 0, 0);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.translate(-cx, -cy);

  // 3. Questions belonging strictly to THIS page (`pageIndex`)
  const pageQuestions = exam.questions.filter((q) => (q.pageIndex ?? 0) === pageIndex);

  if (!blankOnly) {
    const ink = resolveInkProfile(handwriting);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';

    // Header only on page 0 and never over user-uploaded pre-formatted sheets!
    if (
      pageIndex === 0 &&
      !exam.isCustomSheet &&
      exam.header.showHeader &&
      (exam.header.studentName || exam.header.subjectTitle)
    ) {
      const hRect = denormalizeBox(exam.header.box, sheetRect);
      const fontProfile = FONT_PROFILES[handwriting.fontId];
      const hFontSize = Math.max(
        11,
        sheetRect.width * 0.028 * (handwriting.renderEngine === 'neural' ? 1.14 : fontProfile.scaleBoost)
      );
      const hRng = createSeededRng(hashString(`header-${exam.id}-${exam.header.studentName}`));
      const hNeural: NeuralRenderCtx = {
        model: styleModel,
        revealRatio: revealProgress >= 0.999 ? 1 : Math.min(1, revealProgress * 4.5),
        lineProgress: 0,
      };

      if (exam.header.studentName) {
        drawPersianLineRTL(
          ctx,
          `نام: ${exam.header.studentName}`,
          hRect.x + hRect.width - 14,
          hRect.y + hRect.height * 0.44,
          hFontSize,
          fontProfile.family,
          fontProfile.mathFamily,
          ink,
          handwriting,
          hRng,
          hNeural
        );
      }

      if (exam.header.examDate) {
        drawPersianLineRTL(
          ctx,
          `تاریخ: ${exam.header.examDate}`,
          hRect.x + hRect.width * 0.34,
          hRect.y + hRect.height * 0.44,
          hFontSize * 0.88,
          fontProfile.family,
          fontProfile.mathFamily,
          ink,
          handwriting,
          hRng,
          hNeural
        );
      }

      if (exam.header.subjectTitle) {
        drawPersianLineRTL(
          ctx,
          `درس: ${exam.header.subjectTitle}${exam.header.classOrCode ? ` - ${exam.header.classOrCode}` : ''}`,
          hRect.x + hRect.width - 14,
          hRect.y + hRect.height * 0.84,
          hFontSize * 0.9,
          fontProfile.family,
          fontProfile.mathFamily,
          ink,
          handwriting,
          hRng,
          hNeural
        );
      }
    }

    const qCount = Math.max(1, pageQuestions.length);
    pageQuestions.forEach((q, idx) => {
      const qReveal =
        revealProgress >= 0.999
          ? 1
          : Math.max(0, Math.min(1, revealProgress * qCount - idx));
      renderQuestionOnSheet(
        ctx,
        q,
        sheetRect,
        ink,
        handwriting,
        exam.mode === 'mcq',
        idx,
        styleModel,
        qReveal,
        activePage.crop
      );
    });

    ctx.restore();
  }

  // 4. Optional editing overlay boxes (strictly for current page)
  if (showBoxes && !blankOnly) {
    pageQuestions.forEach((q) => {
      const rect = denormalizeBox(q.box, sheetRect);
      const isSelected = q.id === selectedQuestionId;
      ctx.save();
      ctx.strokeStyle = isSelected ? '#1d4ed8' : 'rgba(29, 78, 216, 0.48)';
      ctx.fillStyle = isSelected ? 'rgba(29, 78, 216, 0.08)' : 'rgba(29, 78, 216, 0.03)';
      ctx.lineWidth = isSelected ? 2.2 : 1.3;
      ctx.setLineDash(isSelected ? [] : [5, 4]);
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
      ctx.setLineDash([]);

      const tagSize = 20;
      ctx.fillStyle = isSelected ? '#1d4ed8' : '#334155';
      ctx.fillRect(rect.x + rect.width - tagSize, rect.y - tagSize, tagSize, tagSize);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px "Vazirmatn", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(toPersianDigits(q.number), rect.x + rect.width - tagSize / 2, rect.y - tagSize / 2 + 0.5);
      ctx.restore();
    });
  }

  // 5. Crisp directional window light gradient (kept light & clean so printed forms stay sharp)
  if (camera.lighting > 0) {
    const l = camera.lighting / 100;
    const lightGrad = ctx.createLinearGradient(
      sheetRect.x,
      sheetRect.y,
      sheetRect.x + sheetRect.width,
      sheetRect.y + sheetRect.height
    );
    lightGrad.addColorStop(0, `rgba(255, 250, 236, ${0.1 * l})`);
    lightGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    lightGrad.addColorStop(1, `rgba(24, 28, 36, ${0.12 * l})`);
    ctx.fillStyle = lightGrad;
    ctx.fillRect(sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height);
  }

  ctx.restore();

  // 6. Subtle corner shadow
  if (camera.shadowStrength > 0) {
    const s = camera.shadowStrength / 100;
    const shadowGrad = ctx.createRadialGradient(
      width * 0.92,
      height * 0.95,
      width * 0.08,
      width * 0.78,
      height * 0.85,
      width * 0.72
    );
    shadowGrad.addColorStop(0, `rgba(18, 22, 30, ${0.22 * s})`);
    shadowGrad.addColorStop(0.55, `rgba(18, 22, 30, ${0.06 * s})`);
    shadowGrad.addColorStop(1, 'rgba(18, 22, 30, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(0, 0, width, height);
  }

  const isAnimatingReveal = revealProgress < 0.999;

  // 7. Color warmth (applied on resting/exported frames for smooth playback)
  if (!isAnimatingReveal && camera.warmth !== 0) {
    const w = Math.abs(camera.warmth) / 50;
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle =
      camera.warmth > 0
        ? `rgba(255, 210, 145, ${0.16 * w})`
        : `rgba(175, 210, 255, ${0.16 * w})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 8. Vignette
  if (camera.vignette > 0) {
    const v = camera.vignette / 100;
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.38,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(14, 15, 18, ${0.26 * v})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // 9. Sensor grain (applied on resting/exported frames for smooth playback)
  if (!isAnimatingReveal && camera.grain > 0 && !showBoxes) {
    applyCameraNoise(ctx, width, height, camera.grain);
  }

  return { sheetRect, rotationRad };
}

/** Exports the canvas with optional micro camera softness as a high-res JPEG data URL. */
export function exportCameraJpeg(
  sourceCanvas: HTMLCanvasElement,
  softness: number,
  quality = 0.9
): string {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/jpeg', quality);

  if (softness > 10) {
    ctx.filter = `blur(${((softness - 10) / 100) * 0.7}px)`;
  }
  ctx.drawImage(sourceCanvas, 0, 0);
  ctx.filter = 'none';
  return out.toDataURL('image/jpeg', quality);
}

/** Samples dominant dark ink color (RGB hex) from an uploaded handwriting photo. */
export function extractDominantInkColor(img: HTMLImageElement): string {
  const c = document.createElement('canvas');
  const size = 96;
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '#2c2e33';

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  // Average the darker 25% of pixels representing ink/pencil strokes on white paper
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 125 && lum > 15) {
      rSum += r;
      gSum += g;
      bSum += b;
      count++;
    }
  }

  if (count < 20) return '#2c2e33';
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v / count))).toString(16).padStart(2, '0');
  return `#${toHex(rSum)}${toHex(gSum)}${toHex(bSum)}`;
}
