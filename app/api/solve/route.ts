import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, SOLVER_MODEL } from '@/lib/gemini';
import { extractJsonFromText, getTodayPersianDate, parseDataUrl } from '@/lib/persian-utils';
import {
  computeAutoLinedBoxes,
  getSampleBubbleCoordinates,
  resolveNonOverlappingBoxes,
  sanitizeBox,
} from '@/lib/sheet-layout';
import type {
  ComplexityLevel,
  ExamMode,
  SheetPage,
  SolvedExamResult,
  SolvedQuestion,
} from '@/lib/types';

export const maxDuration = 60;

interface UploadedPayload {
  name: string;
  mimeType: string;
  dataUrl: string;
}

interface SolveRequestBody {
  questionText?: string;
  questionFiles?: UploadedPayload[];
  sheetFile?: UploadedPayload | null;
  sheetPages?: Array<{ pageIndex: number; imageUrl: string; aspectRatio: number }>;
  sheetTemplate?: 'lined' | 'bubble' | 'none';
  sheetAspectRatio?: number;
  mode?: ExamMode;
  complexity?: ComplexityLevel;
  studentName?: string;
  subjectTitle?: string;
  solverModel?: { endpoint?: string; model?: string; apiKey?: string };
}

async function requestOwnModel(
  endpoint: string,
  model: string,
  apiKey: string,
  systemInstruction: string,
  inputParts: Array<{ type: 'text'; text: string } | { type: 'image' | 'document'; mime_type: string; data: string }>,
  requestSignal?: AbortSignal
): Promise<unknown> {
  const baseUrl = new URL(endpoint);
  if (baseUrl.protocol !== 'https:' && baseUrl.hostname !== 'localhost' && baseUrl.hostname !== '127.0.0.1') {
    throw new Error('آدرس مدل باید HTTPS یا localhost باشد.');
  }
  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw new Error('نام کاربری، کلید و پارامترها را در فیلدهای جداگانه وارد کنید؛ URL باید آدرس پایه API باشد.');
  }
  const existingPath = baseUrl.pathname.replace(/\/$/, '');
  if (!existingPath.endsWith('/chat/completions')) {
    baseUrl.pathname = `${existingPath}/chat/completions`.replace(/\/{2,}/g, '/');
  }
  const url = baseUrl;
  const content: Array<Record<string, unknown>> = [];
  for (const part of inputParts) {
    if (part.type === 'text') {
      content.push({ type: 'text', text: part.text });
      continue;
    }
    if (part.type === 'document') {
      throw new Error('مدل اختصاصی OpenAI-compatible این پیاده‌سازی تصویر را پشتیبانی می‌کند، اما PDF را نه. فایل PDF را به تصویر تبدیل کنید یا از مدل پیش‌فرض استفاده کنید.');
    }
    content.push({ type: 'image_url', image_url: { url: `data:${part.mime_type};base64,${part.data}` } });
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      temperature: 1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${systemInstruction}\n\nخروجی را فقط به‌صورت یک شیء JSON معتبر و مطابق ساختار خواسته‌شده برگردان. هیچ متن یا قالب‌بندی‌ای بیرون از JSON ننویس.`,
        },
        { role: 'user', content },
      ],
    }),
    signal: requestSignal ?? AbortSignal.timeout(55_000),
  });
  if (!response.ok) {
    const providerMessage = (await response.text()).slice(0, 500);
    const details = providerMessage || response.statusText;
    if (response.status === 404 && /no active credentials|provider.*credential|model_not_found/i.test(details)) {
      throw new Error(`ارائه‌دهندهٔ انتخاب‌شده برای این مدل اعتبار فعال ندارد: ${details}`);
    }
    throw new Error(`مدل اختصاصی خطای ${response.status} داد: ${details}`);
  }
  const data = await response.json();
  const messageContent = data?.choices?.[0]?.message?.content;
  if (typeof messageContent !== 'string' && !Array.isArray(messageContent)) {
    throw new Error('خروجی مدل اختصاصی قابل خواندن نیست.');
  }
  return messageContent;
}

function extractOwnModelText(output: unknown): string {
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) {
    return output
      .filter((part): part is { type: string; text: string } => typeof part === 'object' && part !== null && 'type' in part && 'text' in part && typeof part.text === 'string')
      .filter((part) => part.type === 'text')
      .map((part) => part.text)
      .join('\n');
  }
  return '';
}

interface RawAiQuestion {
  number?: string;
  pageNumber?: number; // 1-based page number matching uploaded answer sheet pages
  subject?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  promptSummary?: string;
  fullExplanation?: string;
  handwrittenAnswer?: string;
  finalResult?: string;
  selectedOption?: number | null;
  box?: { yMin?: number; xMin?: number; yMax?: number; xMax?: number };
  bubble?: { x?: number; y?: number; rx?: number; ry?: number; optionIndex?: number };
}

interface RawAiResponse {
  title?: string;
  detectedMode?: ExamMode;
  subjectSummary?: string;
  headerBox?: { yMin?: number; xMin?: number; yMax?: number; xMax?: number };
  questions?: RawAiQuestion[];
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short Persian exam title' },
    detectedMode: {
      type: 'string',
      enum: ['descriptive', 'mcq', 'mixed'],
    },
    subjectSummary: { type: 'string' },
    headerBox: {
      type: 'object',
      properties: {
        yMin: { type: 'number' },
        xMin: { type: 'number' },
        yMax: { type: 'number' },
        xMax: { type: 'number' },
      },
      required: ['yMin', 'xMin', 'yMax', 'xMax'],
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'string' },
          pageNumber: {
            type: 'integer',
            description: '1-based page index in the uploaded answer sheet where THIS question box lives',
          },
          subject: { type: 'string' },
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          promptSummary: { type: 'string' },
          fullExplanation: { type: 'string' },
          handwrittenAnswer: {
            type: 'string',
            description:
              'Concise natural student notebook solution formatted with line breaks, \\frac{a}{b} for fractions, \\sqrt{x} for roots, \\box{answer} around the final answer, and => for implications.',
          },
          finalResult: { type: 'string' },
          selectedOption: { type: 'integer' },
          box: {
            type: 'object',
            properties: {
              yMin: { type: 'number' },
              xMin: { type: 'number' },
              yMax: { type: 'number' },
              xMax: { type: 'number' },
            },
            required: ['yMin', 'xMin', 'yMax', 'xMax'],
          },
          bubble: {
            type: 'object',
            properties: {
              optionIndex: { type: 'integer' },
              x: { type: 'number' },
              y: { type: 'number' },
              rx: { type: 'number' },
              ry: { type: 'number' },
            },
          },
        },
        required: [
          'number',
          'pageNumber',
          'promptSummary',
          'fullExplanation',
          'handwrittenAnswer',
          'finalResult',
          'box',
        ],
      },
    },
  },
  required: ['title', 'detectedMode', 'subjectSummary', 'questions'],
};

const SYSTEM_INSTRUCTION = `شما «کشنده» هستید؛ یک استاد و حل‌کننده فوق‌العاده دقیق آزمون‌ها و امتحانات ایرانی (ریاضی، فیزیک، شیمی، هندسه و دروس عمومی).

قوانین بسیار مهم برای جای‌گذاری دقیق در پاسخ‌برگ (مطلقاً هیچ تداخل و هم‌پوشانی نباید وجود داشته باشد!):
1. اگر چندین صفحه پاسخ‌برگ ارسال شده است (مثلاً صفحه ۱ دارای کادر سوال‌های ۱ و ۲، صفحه ۲ دارای کادر ۳ و ۴ و...):
   - برای هر سوال مقدار \`pageNumber\` (شروع از ۱) را دقیقاً برابر شماره صفحه‌ای بگذار که کادر چاپی همان سوال در آن قرار دارد!
   - مختصات \`box\` (yMin, xMin, yMax, xMax در مقیاس ۰ تا ۱۰۰۰) باید دقیقاً **داخل کادر سفید/خط‌دار همان سوال** باشد و روی ستون «شماره»، «نمره»، «کد QR»، «نام و نام خانوادگی» یا خطوط حاشیه نیفتد.
   - برای مثال در پاسخ‌برگ‌های دوکادره استاندارد، کادر سوال بالا حدود y: 242..545 و کادر پایین حدود y: 560..882 و x: 128..870 است. اگر دو سوال در یک صفحه هستند، هرگز مختصات یکسان یا هم‌پوشان ندهید!
2. اگر کاربر پاسخ‌برگ تستی (حبابی) ارسال کرده، مختصات مرکز حباب صحیح (x, y) و شعاع آن (rx, ry) را دقیقاً مشخص کنید.

قوانین بسیار مهم برای نگارش دست‌خط طبیعی دانش‌آموز (شبیه دفتر ریاضی و فیزیک واقعی):
3. در \`handwrittenAnswer\` فقط راه‌حل خلاصه، مرتب و خط‌به‌خط بنویسید (۳ تا ۷ خط کوتاه، هر معادله یا جمله کوتاه در یک خط مجزا):
   - برای کسرها حتماً از \\frac{صورت}{مخرج} استفاده کنید (مثلاً \\frac{1}{R} = \\frac{1}{6} + \\frac{1}{12} یا \\frac{\\Delta}{4}).
   - برای رادیکال حتماً از \\sqrt{عبارت} استفاده کنید (مثلاً \\sqrt{25} = 5 یا 4\\sqrt{10}).
   - دور جواب نهایی حتماً از \\box{جواب نهایی} استفاده کنید (مثلاً \\box{F = 88 N} یا \\box{x = 3}).
   - برای نتیجه‌گیری بین مراحل از => استفاده کنید.
   - برای توان و اندیس از x^2، v_1، h_2، \\rho، \\Delta، \\alpha، \\beta، \\theta، \\pi، \\times استفاده کنید.
   - **مطلقاً** مارک‌داون (** یا # یا \`\`\`) یا ایموجی ننویسید و توضیح‌های طولانی کتابی را فقط داخل \`fullExplanation\` بگذارید، نه در \`handwrittenAnswer\`.
4. تمام محاسبات علمی، تبدیل واحدها (cm به m، لیتر به m³ و...) و علامت‌ها را قبل از پاسخ نهایی با دقت دوباره بررسی کنید.`;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SolveRequestBody;
    const questionFiles = Array.isArray(body.questionFiles) ? body.questionFiles : [];
    const questionText = (body.questionText ?? '').trim();

    if (!questionText && questionFiles.length === 0) {
      return NextResponse.json(
        { error: 'لطفاً حداقل یک تصویر یا متن از سوالات آزمون وارد کنید.' },
        { status: 400 }
      );
    }

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    // 1. Attach question files
    for (let i = 0; i < questionFiles.length; i++) {
      const file = questionFiles[i];
      const parsed = parseDataUrl(file.dataUrl);
      if (!parsed) continue;
      inputParts.push({
        type: 'text',
        text: `فایل سوالات شماره ${i + 1} (${file.name}):`,
      });
      if (parsed.mimeType === 'application/pdf') {
        inputParts.push({ type: 'document', mime_type: parsed.mimeType, data: parsed.base64 });
      } else {
        inputParts.push({ type: 'image', mime_type: parsed.mimeType, data: parsed.base64 });
      }
    }

    if (questionText) {
      inputParts.push({
        type: 'text',
        text: `متن سوالات آزمون:\n${questionText}`,
      });
    }

    // 2. Attach ALL rendered pages of the user's blank answer sheet (پاسخبرگ)
    const incomingPages = Array.isArray(body.sheetPages) ? body.sheetPages : [];
    let hasCustomSheet = false;
    const resolvedPages: SheetPage[] = [];

    if (incomingPages.length > 0) {
      hasCustomSheet = true;
      for (let i = 0; i < incomingPages.length; i++) {
        const p = incomingPages[i];
        resolvedPages.push({
          pageIndex: i,
          imageUrl: p.imageUrl,
          aspectRatio: p.aspectRatio || 0.707,
        });
        const parsedImg = parseDataUrl(p.imageUrl);
        if (parsedImg) {
          inputParts.push({
            type: 'text',
            text: `پاسخ‌برگ — صفحه ${i + 1} از ${incomingPages.length} (pageNumber = ${i + 1}):`,
          });
          inputParts.push({
            type: 'image',
            mime_type: parsedImg.mimeType,
            data: parsedImg.base64,
          });
        }
      }
    } else if (body.sheetFile?.dataUrl) {
      const parsedSheet = parseDataUrl(body.sheetFile.dataUrl);
      if (parsedSheet) {
        hasCustomSheet = true;
        resolvedPages.push({
          pageIndex: 0,
          imageUrl: body.sheetFile.dataUrl,
          aspectRatio: body.sheetAspectRatio || 0.707,
        });
        inputParts.push({
          type: 'text',
          text: `پاسخ‌برگ اختصاصی کاربر (${body.sheetFile.name}, pageNumber = 1):`,
        });
        if (parsedSheet.mimeType === 'application/pdf') {
          inputParts.push({
            type: 'document',
            mime_type: parsedSheet.mimeType,
            data: parsedSheet.base64,
          });
        } else {
          inputParts.push({
            type: 'image',
            mime_type: parsedSheet.mimeType,
            data: parsedSheet.base64,
          });
        }
      }
    }

    const template = body.sheetTemplate ?? 'lined';
    const modeHint =
      body.mode === 'mcq'
        ? 'تستی (چهارگزینه‌ای)'
        : body.mode === 'descriptive'
          ? 'تشریحی (نوشتاری)'
          : 'تشخیص خودکار از روی برگه';

    inputParts.push({
      type: 'text',
      text: [
        `نوع آزمون: ${modeHint}.`,
        hasCustomSheet
          ? `تعداد صفحات پاسخ‌برگ آپلود‌شده: ${resolvedPages.length} صفحه. دقیقاً مشخص کن هر سوال در کدام pageNumber (بین 1 تا ${resolvedPages.length}) قرار می‌گیرد و مختصات دقیق box آن را داخل کادر همان سوال در همان صفحه برگردان.`
          : template === 'bubble'
            ? 'پاسخ‌برگ پیش‌فرض تستی ۲ ستونه (هر ستون ۱۲ سوال) روی صفحه ۱ استفاده می‌شود.'
            : 'پاسخ‌برگ پیش‌فرض خط‌دار تشریحی A4 روی صفحه ۱ استفاده می‌شود (محدوده خطوط: y بین 215 تا 905، x بین 72 تا 838).',
        'همه سوالات را دقیق، کامل و مرحله‌به‌مرحله حل کن و در handwrittenAnswer از فرمت تمیز \\frac{a}{b} و \\sqrt{x} و \\box{ans} و => استفاده کن.',
      ].join('\n'),
    });

    const thinkingLevel = body.complexity === 'complex' ? 'high' : 'medium';

    let rawOutput: unknown;
    if (body.solverModel?.model?.trim()) {
      if (!body.solverModel.endpoint?.trim()) {
        return NextResponse.json({ error: 'برای مدل اختصاصی، آدرس پایه API را وارد کنید.' }, { status: 400 });
      }
      if ((body.solverModel.apiKey?.length ?? 0) > 4096 || body.solverModel.model.length > 200) {
        return NextResponse.json({ error: 'شناسه مدل یا کلید API بیش از حد طولانی است.' }, { status: 400 });
      }
      rawOutput = await requestOwnModel(
        body.solverModel.endpoint.trim(),
        body.solverModel.model.trim(),
        body.solverModel.apiKey ?? '',
        SYSTEM_INSTRUCTION,
        inputParts,
        req.signal
      );
    } else {
      const interaction = await getGeminiClient().interactions.create({
        model: SOLVER_MODEL,
        system_instruction: SYSTEM_INSTRUCTION,
        input: inputParts,
        generation_config: { thinking_level: thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        store: false,
      });
      rawOutput = interaction.output_text ?? '';
    }
    const parsed = extractJsonFromText<RawAiResponse>(extractOwnModelText(rawOutput));

    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return NextResponse.json(
        {
          error:
            'پاسخ مدل قابل پردازش نبود. لطفاً تصویر واضح‌تری آپلود کنید یا متن سوالات را بررسی نمایید.',
        },
        { status: 502 }
      );
    }

    const detectedMode: ExamMode =
      parsed.detectedMode === 'mcq' || parsed.detectedMode === 'mixed'
        ? parsed.detectedMode
        : 'descriptive';

    const useBubbleTemplate = !hasCustomSheet && (template === 'bubble' || detectedMode === 'mcq');

    const finalPages: SheetPage[] = hasCustomSheet
      ? resolvedPages
      : useBubbleTemplate
        ? [
            {
              pageIndex: 0,
              imageUrl: '/images/sample_bubble_sheet.jpg',
              aspectRatio: 0.76,
              crop: { left: 0.062, top: 0.062, right: 0.952, bottom: 0.946 },
            },
          ]
        : [
            {
              pageIndex: 0,
              imageUrl: '/images/sample_lined_sheet.jpg',
              aspectRatio: 0.74,
              crop: { left: 0.083, top: 0.056, right: 0.919, bottom: 0.948 },
            },
          ];

    const autoBoxes = computeAutoLinedBoxes(parsed.questions.length);

    let questions: SolvedQuestion[] = parsed.questions.map((q, idx) => {
      const numStr = String(q.number ?? idx + 1).trim();
      const numericIndex = Number.parseInt(numStr.replace(/[^\d]/g, ''), 10) || idx + 1;
      const opt =
        typeof q.selectedOption === 'number' && q.selectedOption >= 1 && q.selectedOption <= 4
          ? Math.round(q.selectedOption)
          : null;

      // Determine exact 0-based pageIndex (clamped strictly to valid uploaded pages)
      let pageIndex = 0;
      if (hasCustomSheet && finalPages.length > 1) {
        if (typeof q.pageNumber === 'number' && Number.isFinite(q.pageNumber)) {
          pageIndex = Math.max(0, Math.min(finalPages.length - 1, Math.round(q.pageNumber) - 1));
        } else {
          // Safe fallback: 2 descriptive questions per page
          pageIndex = Math.max(0, Math.min(finalPages.length - 1, Math.floor(idx / 2)));
        }
      }

      let bubble: SolvedQuestion['bubble'] | undefined;
      if (opt && (detectedMode === 'mcq' || q.bubble)) {
        if (hasCustomSheet && q.bubble?.x && q.bubble?.y) {
          bubble = {
            optionIndex: opt,
            x: q.bubble.x,
            y: q.bubble.y,
            rx: q.bubble.rx && q.bubble.rx > 4 ? q.bubble.rx : 20,
            ry: q.bubble.ry && q.bubble.ry > 4 ? q.bubble.ry : 13,
          };
        } else if (useBubbleTemplate) {
          bubble = getSampleBubbleCoordinates(numericIndex, opt, true);
        }
      }

      const fallbackBox = bubble
        ? {
            yMin: bubble.y - bubble.ry - 6,
            xMin: bubble.x - bubble.rx - 6,
            yMax: bubble.y + bubble.ry + 6,
            xMax: bubble.x + bubble.rx + 6,
          }
        : hasCustomSheet
          ? {
              yMin: idx % 2 === 0 ? 245 : 565,
              xMin: 128,
              yMax: idx % 2 === 0 ? 540 : 880,
              xMax: 868,
            }
          : autoBoxes[idx];

      const resolvedBox = hasCustomSheet
        ? sanitizeBox(q.box, fallbackBox)
        : useBubbleTemplate && bubble
          ? fallbackBox
          : autoBoxes[idx];

      return {
        id: `solved-${Date.now()}-${idx}`,
        number: numStr,
        pageIndex,
        subject: q.subject || 'عمومی',
        difficulty: q.difficulty || 'medium',
        promptSummary: q.promptSummary || `سوال ${numStr}`,
        fullExplanation: q.fullExplanation || q.handwrittenAnswer || '',
        handwrittenAnswer: (q.handwrittenAnswer || q.finalResult || '').trim(),
        finalResult: (q.finalResult || '').trim(),
        selectedOption: opt,
        box: resolvedBox,
        bubble,
        // Don't double-stamp question numbers on custom formatted sheets that already have printed numbers!
        showNumber: !hasCustomSheet,
        underlineFinal: false,
        boxFinal: detectedMode !== 'mcq',
      };
    });

    // Guarantee mathematically that NO two descriptive questions overlap on the same page
    if (detectedMode !== 'mcq') {
      questions = resolveNonOverlappingBoxes(questions);
    }

    const headerFallback = hasCustomSheet
      ? { yMin: 40, xMin: 120, yMax: 120, xMax: 880 }
      : { yMin: 58, xMin: 82, yMax: 158, xMax: 912 };

    const result: SolvedExamResult = {
      id: `exam-${Date.now()}`,
      title: parsed.title || 'آزمون حل‌شده',
      mode: detectedMode,
      subjectSummary: parsed.subjectSummary || 'آزمون',
      createdAt: getTodayPersianDate(),
      sheetImageUrl: finalPages[0].imageUrl,
      sheetAspectRatio: finalPages[0].aspectRatio,
      sheetCrop: finalPages[0].crop,
      sheetPages: finalPages,
      isCustomSheet: hasCustomSheet,
      modelNote:
        body.complexity === 'complex'
          ? 'حل‌شده با تحلیل عمیق برای سوالات پیچیده'
          : 'حل‌شده با پردازش سریع و استاندارد',
      header: {
        studentName: body.studentName?.trim() || '',
        subjectTitle: body.subjectTitle?.trim() || parsed.title || '',
        examDate: getTodayPersianDate(),
        classOrCode: '',
        // Never overwrite pre-printed headers on user's custom blank PDF/photo!
        showHeader: !hasCustomSheet && Boolean(body.studentName?.trim() || (!useBubbleTemplate && parsed.title)),
        box: sanitizeBox(parsed.headerBox, headerFallback),
      },
      questions,
    };

    return NextResponse.json({ result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'خطای نامشخص در ارتباط با سرور حل سوالات';
    console.error('Keshande /api/solve error:', message);

    if (err instanceof Error && err.name === 'TimeoutError') {
      return NextResponse.json(
        { error: 'مدل انتخابی در زمان مجاز پاسخ نداد. درخواست را کوتاه‌تر کنید یا از مدل سریع‌تری استفاده کنید.' },
        { status: 504 }
      );
    }

    if (message.includes('API_KEY') || message.includes('403') || message.includes('PERMISSION_DENIED')) {
      return NextResponse.json(
        {
          error:
            'کلید دسترسی سرویس حل سوالات معتبر نیست یا تنظیم نشده است. لطفاً تنظیمات کلید را در بخش Secrets بررسی کنید.',
        },
        { status: 403 }
      );
    }

    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      return NextResponse.json(
        { error: 'سهمیه درخواست فعلی موقتاً پر شده است. لطفاً چند لحظه بعد دوباره تلاش کنید.' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: `در حل سوالات مشکلی پیش آمد: ${message}` },
      { status: 500 }
    );
  }
}
