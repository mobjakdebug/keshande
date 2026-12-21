export type MathNode =
  | { type: 'text'; value: string }
  | { type: 'frac'; num: string; den: string }
  | { type: 'sqrt'; value: string }
  | { type: 'box'; value: string };

/** Reads a balanced `{...}` group starting at index `start` (which must point to `{`). */
function readBracedGroup(input: string, start: number): { content: string; endIndex: number } | null {
  if (input[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < input.length; i++) {
    if (input[i] === '{') depth++;
    else if (input[i] === '}') {
      depth--;
      if (depth === 0) {
        return {
          content: input.slice(start + 1, i),
          endIndex: i + 1,
        };
      }
    }
  }
  return null;
}

/**
 * Parses lightweight handwritten math markup:
 * - `\frac{num}{den}` → stacked fraction
 * - `\sqrt{expr}` → square root radical with overbar
 * - `\box{expr}` → hand-drawn rectangular answer box
 */
export function parseMathLine(input: string): MathNode[] {
  const nodes: MathNode[] = [];
  let i = 0;
  let buffer = '';

  const flushText = () => {
    if (buffer) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (i < input.length) {
    if (input.startsWith('\\frac{', i)) {
      const numGroup = readBracedGroup(input, i + 5);
      if (numGroup && input[numGroup.endIndex] === '{') {
        const denGroup = readBracedGroup(input, numGroup.endIndex);
        if (denGroup) {
          flushText();
          nodes.push({ type: 'frac', num: numGroup.content.trim(), den: denGroup.content.trim() });
          i = denGroup.endIndex;
          continue;
        }
      }
    }

    if (input.startsWith('\\sqrt{', i)) {
      const body = readBracedGroup(input, i + 5);
      if (body) {
        flushText();
        nodes.push({ type: 'sqrt', value: body.content.trim() });
        i = body.endIndex;
        continue;
      }
    }

    if (input.startsWith('\\box{', i) || input.startsWith('\\boxed{', i)) {
      const cmdLen = input.startsWith('\\boxed{', i) ? 6 : 4;
      const body = readBracedGroup(input, i + cmdLen);
      if (body) {
        flushText();
        nodes.push({ type: 'box', value: body.content.trim() });
        i = body.endIndex;
        continue;
      }
    }

    buffer += input[i];
    i++;
  }

  flushText();
  return nodes;
}

/** Detects whether a text line contains mostly Persian prose or math formula tokens. */
export function isMathDominantLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/\\frac|\\sqrt/.test(trimmed)) return true;

  const stripped = trimmed.replace(/\\box(?:ed)?\{([^}]*)\}/g, '$1');
  const persianChars = (stripped.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const mathChars = (stripped.match(/[A-Za-z0-9ΔΩαβθρπλ±×÷=²³¹₀₁₂₃₄₅₆₇₈₉½¼¾⇒→/()+*^-]/g) || []).length;
  if (persianChars >= 6 && mathChars < persianChars * 1.35) return false;
  return mathChars >= persianChars * 1.15;
}

/** Converts common ASCII superscripts/subscripts like `^2` or `_1` to neat Unicode equivalents for flat fallback. */
export function normalizeSimpleMathSymbols(text: string): string {
  return text
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/\^4\b/g, '⁴')
    .replace(/\^\{-4\}/g, '⁻⁴')
    .replace(/\^\{-3\}/g, '⁻³')
    .replace(/\^\{-2\}/g, '⁻²')
    .replace(/\^\{-1\}/g, '⁻¹')
    .replace(/_1\b/g, '₁')
    .replace(/_2\b/g, '₂')
    .replace(/_3\b/g, '₃')
    .replace(/_0\b/g, '₀')
    .replace(/<=/g, '≤')
    .replace(/>=/g, '≥')
    .replace(/=>/g, '⇒')
    .replace(/->/g, '→')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\theta/g, 'θ')
    .replace(/\\pi/g, 'π')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\lambda/g, 'λ');
}
