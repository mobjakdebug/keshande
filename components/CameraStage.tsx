'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Move,
  Columns2,
  Camera,
  Loader2,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  FileDown,
  Play,
  Square,
} from 'lucide-react';
import { exportCameraJpeg, renderCameraExamSheet } from '@/lib/handwriting-renderer';
import type { StyleNeuralWeights } from '@/lib/neural-handwriting-model';
import { exportPagesAsPdf } from '@/lib/pdf-client';
import { buildExportFilename, toPersianDigits } from '@/lib/persian-utils';
import { hitTestBox, translateBoxByPixels, type PixelBox } from '@/lib/sheet-layout';
import type {
  CameraSettings,
  HandwritingSettings,
  NormalizedBox,
  SheetPage,
  SolvedExamResult,
} from '@/lib/types';

export type StageViewMode = 'camera' | 'compare' | 'position';

interface CameraStageProps {
  exam: SolvedExamResult;
  activePageIndex: number;
  onPageChange: (pageIndex: number) => void;
  handwriting: HandwritingSettings;
  camera: CameraSettings;
  styleModel: StyleNeuralWeights;
  isSolving: boolean;
  solvingStage: string;
  selectedQuestionId: string | null;
  onSelectQuestion: (id: string | null) => void;
  onMoveQuestionBox: (questionId: string, nextBox: NormalizedBox) => void;
  onOpenSolutions: () => void;
  onSwitchSample: (id: 'descriptive' | 'mcq' | 'allameh') => void;
}

const CANVAS_W = 1320;
const CANVAS_H = 1060;

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function CameraStage({
  exam,
  activePageIndex,
  onPageChange,
  handwriting,
  camera,
  styleModel,
  isSolving,
  solvingStage,
  selectedQuestionId,
  onSelectQuestion,
  onMoveQuestionBox,
  onOpenSolutions,
  onSwitchSample,
}: CameraStageProps) {
  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const blankCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const sheetRectRef = useRef<PixelBox>({ x: 0, y: 0, width: CANVAS_W, height: CANVAS_H });
  const dragStateRef = useRef<{
    questionId: string;
    startX: number;
    startY: number;
    initialBox: NormalizedBox;
  } | null>(null);

  const [viewMode, setViewMode] = useState<StageViewMode>('camera');
  const [comparePercent, setComparePercent] = useState(52);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);
  const [sheetImg, setSheetImg] = useState<HTMLImageElement | null>(null);
  const [deskImg, setDeskImg] = useState<HTMLImageElement | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isPlayingWrite, setIsPlayingWrite] = useState(false);
  const [revealProgress, setRevealProgress] = useState(1);
  const rafRef = useRef<number | null>(null);

  const pages: SheetPage[] = useMemo(() => {
    if (exam.sheetPages && exam.sheetPages.length > 0) return exam.sheetPages;
    return [
      {
        pageIndex: 0,
        imageUrl: exam.sheetImageUrl,
        aspectRatio: exam.sheetAspectRatio || 0.74,
        crop: exam.sheetCrop,
      },
    ];
  }, [exam.sheetPages, exam.sheetImageUrl, exam.sheetAspectRatio, exam.sheetCrop]);

  const safePageIndex = Math.max(0, Math.min(activePageIndex, pages.length - 1));
  const activePage = pages[safePageIndex] ?? pages[0];

  const isSheetOnly = camera.backdrop === 'sheet-only';
  const canvasDims = useMemo(() => {
    if (isSheetOnly) {
      const ratio = activePage?.aspectRatio || exam.sheetAspectRatio || 0.707;
      const w = 1120;
      const h = Math.round(Math.max(760, Math.min(1680, w / Math.max(0.45, Math.min(1.6, ratio)))));
      return { width: w, height: h };
    }
    return { width: CANVAS_W, height: CANVAS_H };
  }, [isSheetOnly, activePage?.aspectRatio, exam.sheetAspectRatio]);

  // Ensure web fonts finish loading so handwriting renders in the selected Persian font
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => {
        if (active) setFontsLoadedTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, [handwriting.fontId]);

  // Load desk background image once
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setDeskImg(img);
    img.src = '/images/study_desk_surface.jpg';
  }, []);

  // Load current page blank answer sheet image
  useEffect(() => {
    let cancelled = false;
    const url = activePage?.imageUrl;
    if (!url || url.startsWith('data:application/pdf')) {
      queueMicrotask(() => {
        if (!cancelled) setSheetImg(null);
      });
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setSheetImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setSheetImg(null);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [activePage?.imageUrl]);

  // Cancel writing playback whenever exam or active page changes
  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    queueMicrotask(() => {
      setIsPlayingWrite(false);
      setRevealProgress(1);
    });
  }, [exam.id, activePageIndex]);

  // Animate stroke-by-stroke handwriting reveal smoothly without starving the main thread
  useEffect(() => {
    if (!isPlayingWrite) return;
    const durationMs = 3600;
    const startTime = performance.now();
    let lastEmit = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / durationMs);
      if (now - lastEmit >= 85 || p >= 1) {
        lastEmit = now;
        setRevealProgress(p);
      }
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setIsPlayingWrite(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlayingWrite]);

  // Render live photorealistic camera canvas whenever settings, page, model, or reveal updates
  useEffect(() => {
    const mainCanvas = mainCanvasRef.current;
    if (!mainCanvas) return;

    const rendered = renderCameraExamSheet({
      canvas: mainCanvas,
      exam,
      pageIndex: safePageIndex,
      sheetImage: sheetImg,
      deskImage: deskImg,
      handwriting,
      camera,
      styleModel,
      revealProgress,
      blankOnly: false,
      showBoxes: viewMode === 'position',
      selectedQuestionId,
      width: canvasDims.width,
      height: canvasDims.height,
    });
    sheetRectRef.current = rendered.sheetRect;

    if (viewMode === 'compare' && blankCanvasRef.current) {
      renderCameraExamSheet({
        canvas: blankCanvasRef.current,
        exam,
        pageIndex: safePageIndex,
        sheetImage: sheetImg,
        deskImage: deskImg,
        handwriting,
        camera,
        styleModel,
        blankOnly: true,
        width: canvasDims.width,
        height: canvasDims.height,
      });
    }
  }, [
    exam,
    safePageIndex,
    sheetImg,
    deskImg,
    handwriting,
    camera,
    styleModel,
    revealProgress,
    viewMode,
    selectedQuestionId,
    fontsLoadedTick,
    canvasDims.width,
    canvasDims.height,
  ]);

  const clientToCanvas = (clientX: number, clientY: number) => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvasDims.width,
      y: ((clientY - rect.top) / rect.height) * canvasDims.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'position') return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    const pageQuestions = exam.questions.filter((q) => (q.pageIndex ?? 0) === safePageIndex);
    for (let i = pageQuestions.length - 1; i >= 0; i--) {
      const q = pageQuestions[i];
      if (hitTestBox(pt.x, pt.y, q.box, sheetRectRef.current, 14)) {
        onSelectQuestion(q.id);
        dragStateRef.current = {
          questionId: q.id,
          startX: pt.x,
          startY: pt.y,
          initialBox: { ...q.box },
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    onSelectQuestion(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || viewMode !== 'position') return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    const nextBox = translateBoxByPixels(
      drag.initialBox,
      pt.x - drag.startX,
      pt.y - drag.startY,
      sheetRectRef.current
    );
    onMoveQuestionBox(drag.questionId, nextBox);
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleDownloadJpg = () => {
    const exportCanvas = document.createElement('canvas');
    renderCameraExamSheet({
      canvas: exportCanvas,
      exam,
      pageIndex: safePageIndex,
      sheetImage: sheetImg,
      deskImage: deskImg,
      handwriting,
      camera,
      styleModel,
      revealProgress: 1,
      blankOnly: false,
      showBoxes: false,
      width: canvasDims.width,
      height: canvasDims.height,
      forExport: true,
    });
    const jpgUrl = exportCameraJpeg(exportCanvas, camera.softness, 0.9);
    const suffix = pages.length > 1 ? `-p${safePageIndex + 1}` : '';
    const link = document.createElement('a');
    link.href = jpgUrl;
    link.download = buildExportFilename(`${exam.title}${suffix}`);
    document.body.appendChild(link);
    link.click();
    link.remove();

    setExportStatus('ذخیره شد');
    window.setTimeout(() => setExportStatus(null), 2200);
  };

  const handleDownloadFullPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const renderedUrls: string[] = [];
      const ratios: number[] = [];

      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const img = await loadImageElement(p.imageUrl);
        const ratio = p.aspectRatio || exam.sheetAspectRatio || 0.707;
        const w = isSheetOnly ? 1240 : CANVAS_W;
        const h = isSheetOnly
          ? Math.round(Math.max(820, Math.min(1820, w / Math.max(0.45, Math.min(1.6, ratio)))))
          : CANVAS_H;

        const off = document.createElement('canvas');
        renderCameraExamSheet({
          canvas: off,
          exam,
          pageIndex: i,
          sheetImage: img,
          deskImage: deskImg,
          handwriting,
          camera,
          styleModel,
          revealProgress: 1,
          blankOnly: false,
          showBoxes: false,
          width: w,
          height: h,
          forExport: true,
        });
        renderedUrls.push(exportCameraJpeg(off, camera.softness, 0.9));
        ratios.push(w / h);
      }

      const safeName = buildExportFilename(exam.title).replace(/\.jpg$/i, '.pdf');
      await exportPagesAsPdf(renderedUrls, ratios, safeName);
      setExportStatus('PDF ذخیره شد');
      window.setTimeout(() => setExportStatus(null), 2400);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const pageQuestionCounts = useMemo(() => {
    return pages.map((_, idx) => exam.questions.filter((q) => (q.pageIndex ?? 0) === idx).length);
  }, [pages, exam.questions]);

  return (
    <div className="flex flex-col gap-3">
      {/* Stage metadata header & toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold text-[#16202e] sm:text-xl">{exam.title}</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748b] tabular-nums">
            <span>{exam.subjectSummary}</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(exam.questions.length)} سوال حل‌شده</span>
            {pages.length > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{toPersianDigits(pages.length)} صفحه</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{exam.mode === 'mcq' ? 'پاسخ‌برگ تستی' : 'پاسخ‌برگ تشریحی'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {exam.mode !== 'mcq' && exam.questions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (isPlayingWrite) {
                  setIsPlayingWrite(false);
                  setRevealProgress(1);
                } else {
                  setViewMode('camera');
                  setRevealProgress(0);
                  setIsPlayingWrite(true);
                }
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isPlayingWrite
                  ? 'border-[#1d4ed8] bg-[#eff4ff] text-[#1d4ed8]'
                  : 'border-[#ddd9ce] bg-white text-[#16202e] hover:border-[#1d4ed8] hover:text-[#1d4ed8]'
              }`}
            >
              {isPlayingWrite ? (
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isPlayingWrite ? 'توقف پخش' : 'پخش نوشتن زنده'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSolutions}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ddd9ce] bg-white px-3 py-2 text-xs font-medium text-[#16202e] transition-colors hover:border-[#1d4ed8] hover:text-[#1d4ed8] whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ویرایش پاسخ‌ها</span>
          </button>

          {pages.length > 1 && (
            <button
              type="button"
              onClick={handleDownloadFullPdf}
              disabled={isExportingPdf}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1e3a8a] disabled:opacity-65 whitespace-nowrap shrink-0"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isExportingPdf ? 'در حال ساخت PDF...' : 'دانلود PDF کامل'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadJpg}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#16202e] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{exportStatus ?? (pages.length > 1 ? 'دانلود همین صفحه' : 'دانلود عکس JPG')}</span>
          </button>
        </div>
      </div>

      {/* Mode segmented switcher + sample toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="حالت نمایش پاسخ‌برگ"
          className="inline-flex items-center gap-1 rounded-lg bg-[#eae7de] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'camera'}
            onClick={() => setViewMode('camera')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'camera'
                ? 'bg-white text-[#16202e] shadow-xs'
                : 'text-[#516072] hover:text-[#16202e]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>خروجی دوربین</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'compare'}
            onClick={() => setViewMode('compare')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'compare'
                ? 'bg-white text-[#16202e] shadow-xs'
                : 'text-[#516072] hover:text-[#16202e]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>قبل و بعد</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'position'}
            onClick={() => setViewMode('position')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'position'
                ? 'bg-white text-[#16202e] shadow-xs'
                : 'text-[#516072] hover:text-[#16202e]'
            }`}
          >
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            <span>جابه‌جایی کادرها</span>
          </button>
        </div>

        {exam.isSample && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#eae7de] p-1 text-xs">
            <button
              type="button"
              onClick={() => onSwitchSample('descriptive')}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                exam.id === 'sample-descriptive-math-physics'
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              نمونه تشریحی
            </button>
            <button
              type="button"
              onClick={() => onSwitchSample('allameh')}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                exam.id === 'sample-allameh-physics-4p'
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              فیزیک ۴ صفحه‌ای
            </button>
            <button
              type="button"
              onClick={() => onSwitchSample('mcq')}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                exam.mode === 'mcq'
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              نمونه تستی
            </button>
          </div>
        )}
      </div>

      {/* Multi-page navigation bar */}
      {pages.length > 1 && (
        <div
          aria-label="جابه‌جایی بین صفحات پاسخ‌برگ"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e0d5] bg-white px-3 py-2"
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(0, safePageIndex - 1))}
              disabled={safePageIndex === 0}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#ddd9ce] bg-[#faf9f6] px-2.5 py-1 text-xs font-medium text-[#16202e] transition-colors hover:border-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>صفحه قبل</span>
            </button>
            <span className="px-2 text-xs font-medium text-[#516072] tabular-nums">
              صفحه {toPersianDigits(safePageIndex + 1)} از {toPersianDigits(pages.length)}
            </span>
            <button
              type="button"
              onClick={() => onPageChange(Math.min(pages.length - 1, safePageIndex + 1))}
              disabled={safePageIndex >= pages.length - 1}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#ddd9ce] bg-[#faf9f6] px-2.5 py-1 text-xs font-medium text-[#16202e] transition-colors hover:border-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>صفحه بعد</span>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {pages.map((p, idx) => {
              const active = idx === safePageIndex;
              const count = pageQuestionCounts[idx] ?? 0;
              return (
                <button
                  key={p.pageIndex}
                  type="button"
                  onClick={() => onPageChange(idx)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                    active
                      ? 'bg-[#16202e] text-white'
                      : 'bg-[#efede7] text-[#334155] hover:bg-[#e5e0d5]'
                  }`}
                >
                  {toPersianDigits(idx + 1)}
                  {count > 0 && (
                    <span className={active ? 'text-white/75' : 'text-[#64748b]'}>
                      {' '}
                      ({toPersianDigits(count)})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Photorealistic Camera Stage */}
      <div
        ref={stageContainerRef}
        className={`relative mx-auto w-full overflow-hidden rounded-2xl border border-[#ddd9ce] shadow-sm ${
          isSheetOnly ? 'bg-[#ebe9e3] p-3 sm:p-4' : 'bg-[#d6c9b4]'
        }`}
      >
        <div
          className={`relative mx-auto flex items-center justify-center ${
            isSheetOnly ? 'h-[76vh] max-h-[820px] w-auto max-w-full' : 'aspect-[1320/1060] w-full max-h-[76vh]'
          }`}
          style={
            isSheetOnly
              ? { aspectRatio: `${canvasDims.width} / ${canvasDims.height}` }
              : undefined
          }
        >
          <canvas
            ref={mainCanvasRef}
            width={canvasDims.width}
            height={canvasDims.height}
            data-testid="keshande-output-canvas"
            aria-label={`پاسخ‌برگ دست‌نویس ${exam.title} صفحه ${safePageIndex + 1}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`h-full w-full touch-none ${
              isSheetOnly ? 'rounded-md object-contain shadow-md' : 'object-cover'
            } ${viewMode === 'position' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
          />

          {/* Blank sheet layer clipped for Before/After comparison */}
          {viewMode === 'compare' && (
            <>
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
              >
                <canvas
                  ref={blankCanvasRef}
                  width={canvasDims.width}
                  height={canvasDims.height}
                  className={`h-full w-full ${isSheetOnly ? 'object-contain' : 'object-cover'}`}
                />
              </div>

              {/* Divider hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.45)]"
                style={{ left: `${comparePercent}%` }}
              />

              <span className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                پاسخ‌برگ خام
              </span>
              <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                دست‌نویس کشنده
              </span>

              <label htmlFor="compare-range" className="sr-only">
                مقایسه قبل و بعد پاسخ‌برگ
              </label>
              <input
                id="compare-range"
                type="range"
                min={5}
                max={95}
                value={comparePercent}
                onChange={(e) => setComparePercent(Number(e.target.value))}
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </>
          )}

          {/* Solving progress overlay */}
          {isSolving && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#16202e]/62 px-6 text-center backdrop-blur-[2px]">
              <Loader2 className="h-8 w-8 animate-spin text-white" aria-hidden="true" />
              <p className="text-base font-semibold text-white">{solvingStage}</p>
              <p className="max-w-sm text-xs text-white/80 leading-relaxed">
                سوالات روی تمام صفحات پاسخ‌برگ به‌صورت جداگانه و بدون تداخل جای‌گذاری می‌شوند.
              </p>
            </div>
          )}
        </div>
      </div>

      {viewMode === 'position' && (
        <p className="text-center text-xs text-[#516072]">
          هر کادر صفحه {toPersianDigits(safePageIndex + 1)} را بگیرید و بکشید تا جایگاه دست‌خط دقیقاً روی کادر دلخواه قرار بگیرد.
        </p>
      )}
    </div>
  );
}
