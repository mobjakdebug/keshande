const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/** Converts Western ASCII digits (0-9) and Arabic-Indic digits to standard Persian digits (۰-۹). */
export function toPersianDigits(input: string | number): string {
  const str = String(input);
  return str.replace(/[0-9٠-٩]/g, (ch) => {
    const normalized = ARABIC_INDIC_MAP[ch] ?? ch;
    const code = normalized.charCodeAt(0) - 48;
    return code >= 0 && code <= 9 ? PERSIAN_DIGITS[code] : ch;
  });
}

/** Localizes all digit glyphs in user-facing numeric text, including superscripts and subscripts. */
export function localizePersianDigits(input: string): string {
  return input.replace(/[0-9٠-٩]/g, (digit) => toPersianDigits(digit));
}

/** Converts Persian and Arabic-Indic digits back to ASCII 0-9. */
export function toEnglishDigits(input: string | number): string {
  const str = String(input);
  return str.replace(/[۰-۹٠-٩]/g, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
}

/** Deterministic PRNG (Mulberry32) so handwriting jitter stays consistent across redraws. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Computes a stable numeric hash from any string. */
export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Safely extracts a JSON object or array from model output that may include markdown fences. */
export function extractJsonFromText<T>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  // Direct parse first
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Try fenced block
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim()) as T;
    } catch {
      // Fall through to bracket extraction
    }
  }

  const startObj = trimmed.indexOf('{');
  const endObj = trimmed.lastIndexOf('}');
  if (startObj !== -1 && endObj > startObj) {
    try {
      return JSON.parse(trimmed.slice(startObj, endObj + 1)) as T;
    } catch {
      // Continue
    }
  }

  return null;
}

/** Parses a data URL into MIME type and raw base64 payload. */
export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return { mimeType: match[1].trim(), base64: match[2].trim() };
}

/** Formats current date in Persian solar/jalali calendar when available. */
export function getTodayPersianDate(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return toPersianDigits('1405/09/30');
  }
}

/** Generates a safe filename for downloading the camera-photographed sheet. */
export function buildExportFilename(title: string): string {
  const clean = (title || 'keshande-sheet')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `keshande-${clean || 'exam'}.jpg`;
}
