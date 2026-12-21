export type ExamMode = 'descriptive' | 'mcq' | 'mixed';

export type ComplexityLevel = 'standard' | 'complex';

export type InkColorId = 'bic-blue' | 'navy' | 'black' | 'pencil' | 'custom';

export type HandwritingFontId = 'mohammad' | 'student' | 'cursive' | 'neat' | 'fast' | 'classic';

export type BackdropId = 'desk' | 'sheet-only' | 'dark-slate' | 'warm-paper';

export interface SheetCrop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface SheetPage {
  pageIndex: number; // 0-based
  imageUrl: string;
  aspectRatio: number;
  crop?: SheetCrop;
}

export interface NormalizedBox {
  /** Top edge in [0, 1000] */
  yMin: number;
  /** Left edge in [0, 1000] */
  xMin: number;
  /** Bottom edge in [0, 1000] */
  yMax: number;
  /** Right edge in [0, 1000] */
  xMax: number;
}

export interface BubbleTarget {
  /** 1-based option number chosen (1..4) */
  optionIndex: number;
  /** Center X in [0, 1000] */
  x: number;
  /** Center Y in [0, 1000] */
  y: number;
  /** Horizontal radius in [0, 1000] */
  rx: number;
  /** Vertical radius in [0, 1000] */
  ry: number;
}

export interface SolvedQuestion {
  id: string;
  number: string;
  /** 0-based page index inside exam.sheetPages */
  pageIndex: number;
  /** Short question summary in Persian */
  promptSummary: string;
  /** Complete step-by-step explanation for reading inside the solutions drawer */
  fullExplanation: string;
  /** Concise natural handwritten text (may include \frac{a}{b}, \sqrt{x}, \box{ans}, x^2, v_1) */
  handwrittenAnswer: string;
  /** Final highlighted answer (e.g. "x = ۳" or "گزینه ۲") */
  finalResult: string;
  /** For MCQ questions: 1..4 */
  selectedOption?: number | null;
  /** Subject category (e.g., ریاضی، فیزیک، زیست، ادبیات) */
  subject?: string;
  /** Difficulty detected by the solver */
  difficulty?: 'easy' | 'medium' | 'hard';
  /** Normalized position box on the target page (0..1000) */
  box: NormalizedBox;
  /** Optional exact bubble center when filling an optical MCQ sheet */
  bubble?: BubbleTarget;
  /** Optional font size multiplier (0.7..1.4) */
  fontScale?: number;
  /** Optional flag to show question number next to the handwritten block */
  showNumber?: boolean;
  /** Whether to draw a subtle natural student underline/box on final answer */
  underlineFinal?: boolean;
  /** Whether to box the final answer in a hand-drawn rectangle like student notebooks */
  boxFinal?: boolean;
}

export interface SheetHeaderInfo {
  studentName: string;
  subjectTitle: string;
  examDate: string;
  classOrCode: string;
  showHeader: boolean;
  box: NormalizedBox;
}

export interface HandwritingSettings {
  renderEngine: 'neural' | 'font';
  fontId: HandwritingFontId;
  inkColor: InkColorId;
  customInkHex: string;
  fontSize: number; // 0.7 to 1.35
  strokeThickness: number; // 0.7 to 1.45
  lineSpacing: number; // 0.9 to 1.65
  naturalness: number; // 0 to 100 (baseline drift, wobble, pressure variation)
  inkBleed: number; // 0 to 100
  slant: number; // -0.22 to 0.15 shear factor matching real pen tilt
  usePersianDigits: boolean;
  useStackedFractions: boolean;
  boxFinalAnswers: boolean;
  mergeDoubleDots: boolean;
  addMinorCorrection: boolean; // Occasional authentic crossed-out slip
  rtlBubbles: boolean; // Iranian optical sheets order options 1..4 from right to left
}

export interface CameraSettings {
  backdrop: BackdropId;
  lighting: number; // 0 to 100 directional window daylight contrast
  shadowStrength: number; // 0 to 100 soft phone/hand corner shadow
  grain: number; // 0 to 100 realistic ISO sensor grain
  tilt: number; // -5 to 5 degrees planar rotation/perspective
  warmth: number; // -50 (cool fluorescent) to +50 (warm incandescent/daylight)
  vignette: number; // 0 to 100 lens vignette
  softness: number; // 0 to 100 micro optical focus softness
}

export interface UploadedFileItem {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  kind: 'question' | 'sheet';
  /** Rendered page images when file is a PDF (or single image) */
  pages?: SheetPage[];
}

export interface SolvedExamResult {
  id: string;
  title: string;
  mode: ExamMode;
  subjectSummary: string;
  createdAt: string;
  /** Primary page URL (mirrors sheetPages[0].imageUrl) */
  sheetImageUrl: string;
  sheetAspectRatio: number; // width / height
  /** Optional normalized crop [0..1] to trim built-in border around sample paper photos */
  sheetCrop?: SheetCrop;
  /** All answer sheet pages for multi-page PDF exams */
  sheetPages: SheetPage[];
  /** True when user uploaded a pre-formatted blank sheet (so we preserve its printed header & numbers) */
  isCustomSheet?: boolean;
  header: SheetHeaderInfo;
  questions: SolvedQuestion[];
  isSample?: boolean;
  modelNote?: string;
}

export interface SavedSession {
  result: SolvedExamResult;
  handwriting: HandwritingSettings;
  camera: CameraSettings;
}

export const DEFAULT_HANDWRITING_SETTINGS: HandwritingSettings = {
  renderEngine: 'neural',
  fontId: 'mohammad',
  inkColor: 'pencil',
  customInkHex: '#353333',
  fontSize: 0.96,
  strokeThickness: 1.0,
  lineSpacing: 1.32,
  naturalness: 76,
  inkBleed: 20,
  slant: -0.05,
  usePersianDigits: true,
  useStackedFractions: true,
  boxFinalAnswers: true,
  mergeDoubleDots: true,
  addMinorCorrection: false,
  rtlBubbles: true,
};

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  backdrop: 'desk',
  lighting: 26,
  shadowStrength: 20,
  grain: 14,
  tilt: -0.6,
  warmth: 6,
  vignette: 14,
  softness: 8,
};
