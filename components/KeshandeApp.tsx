'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { SlidersHorizontal, Upload } from 'lucide-react';
import TopBar from './TopBar';
import UploadDeck from './UploadDeck';
import StudioControls from './StudioControls';
import CameraStage from './CameraStage';
import SolutionsDrawer from './SolutionsDrawer';
import HistoryDrawer from './HistoryDrawer';
import { extractDominantInkColor } from '@/lib/handwriting-renderer';
import {
  buildTrainingSamplesFromStats,
  createStyleModel,
  DEFAULT_MOHAMMAD_STATS,
  extractHandwritingFeaturesFromImage,
  trainStyleModel,
  type StyleNeuralWeights,
} from '@/lib/neural-handwriting-model';
import { renderPdfToSheetPages } from '@/lib/pdf-client';
import {
  SAMPLE_ALLAMEH_PHYSICS_BLUEPRINT,
  SAMPLE_DESCRIPTIVE_EXAM,
  SAMPLE_MCQ_EXAM,
} from '@/lib/samples';
import { toPersianDigits } from '@/lib/persian-utils';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_HANDWRITING_SETTINGS,
  type CameraSettings,
  type ComplexityLevel,
  type ExamMode,
  type HandwritingSettings,
  type NormalizedBox,
  type SavedSession,
  type SheetPage,
  type SolvedExamResult,
  type SolvedQuestion,
  type UploadedFileItem,
} from '@/lib/types';

const STORAGE_KEY = 'keshande_saved_sessions_v2';
const MODEL_STORAGE_KEY = 'keshande_neural_model_v1';

const CLEAN_SCAN_CAMERA: CameraSettings = {
  backdrop: 'sheet-only',
  lighting: 8,
  shadowStrength: 6,
  grain: 6,
  tilt: 0,
  warmth: 0,
  vignette: 6,
  softness: 4,
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'));
    reader.readAsDataURL(file);
  });
}

function getImageAspectRatio(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img.naturalWidth / img.naturalHeight);
      } else {
        resolve(0.74);
      }
    };
    img.onerror = () => resolve(0.74);
    img.src = dataUrl;
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function KeshandeApp() {
  const [deckTab, setDeckTab] = useState<'input' | 'style'>('input');
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [activeExam, setActiveExam] = useState<SolvedExamResult>(SAMPLE_DESCRIPTIVE_EXAM);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [handwriting, setHandwriting] = useState<HandwritingSettings>(DEFAULT_HANDWRITING_SETTINGS);
  const [camera, setCamera] = useState<CameraSettings>(DEFAULT_CAMERA_SETTINGS);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  // Upload & solving form state
  const [questionText, setQuestionText] = useState('');
  const [questionFiles, setQuestionFiles] = useState<UploadedFileItem[]>([]);
  const [sheetFile, setSheetFile] = useState<UploadedFileItem | null>(null);
  const [isRasterizingSheet, setIsRasterizingSheet] = useState(false);
  const [sheetAspectRatio, setSheetAspectRatio] = useState<number>(0.74);
  const [sheetTemplate, setSheetTemplate] = useState<'lined' | 'bubble'>('lined');
  const [examMode, setExamMode] = useState<ExamMode>('mixed');
  const [complexity, setComplexity] = useState<ComplexityLevel>('standard');
  const [studentName, setStudentName] = useState('');
  const [subjectTitle, setSubjectTitle] = useState('');
  const [solverModel, setSolverModel] = useState({ endpoint: '', model: '', apiKey: '' });

  const [isSolving, setIsSolving] = useState(false);
  const [solvingStage, setSolvingStage] = useState('در حال خواندن سوالات و پاسخ‌برگ...');
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [styleModel, setStyleModel] = useState<StyleNeuralWeights>(() =>
    createStyleModel(DEFAULT_MOHAMMAD_STATS, 1405)
  );
  const [isRetraining, setIsRetraining] = useState(false);

  // Hydrate saved sessions & trained neural handwriting weights
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SavedSession[];
          if (Array.isArray(parsed)) setSessions(parsed);
        }
      } catch {
        // Ignore storage errors
      }

      try {
        const savedModel = window.localStorage.getItem(MODEL_STORAGE_KEY);
        if (savedModel) {
          const parsed = JSON.parse(savedModel) as StyleNeuralWeights;
          if (Array.isArray(parsed?.w1) && Array.isArray(parsed?.arch)) {
            setStyleModel(parsed);
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }

      fetch('/models/mohammad-style-weights.json')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: StyleNeuralWeights | null) => {
          if (active && data && Array.isArray(data.w1) && Array.isArray(data.arch)) {
            setStyleModel(data);
          }
        })
        .catch(() => {
          // Fallback to initialized model already in state
        });
    });
    return () => {
      active = false;
    };
  }, []);

  const persistSession = (
    result: SolvedExamResult,
    hw: HandwritingSettings,
    cam: CameraSettings
  ) => {
    if (result.isSample) return;
    setSessions((prev) => {
      const filtered = prev.filter((s) => s.result.id !== result.id);
      const next = [{ result, handwriting: hw, camera: cam }, ...filtered].slice(0, 8);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors (multi-page PDFs can exceed localStorage quota)
      }
      return next;
    });
  };

  const handleAddFiles = async (fileList: FileList | null, kind: 'question' | 'sheet') => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const files = Array.from(fileList);

    try {
      if (kind === 'sheet') {
        const file = files[0];
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

        if (isPdf) {
          setIsRasterizingSheet(true);
          try {
            const pages: SheetPage[] = await renderPdfToSheetPages(file, {
              scale: 1.7,
              maxPages: 8,
              quality: 0.88,
            });
            if (pages.length === 0) {
              throw new Error('هیچ صفحه‌ای در فایل PDF پیدا نشد.');
            }
            const dataUrl = await readFileAsDataUrl(file);
            const first = pages[0];
            const item: UploadedFileItem = {
              id: `sheet-${Date.now()}`,
              name: file.name,
              mimeType: 'application/pdf',
              dataUrl,
              kind: 'sheet',
              pages,
            };
            setSheetFile(item);
            setSheetAspectRatio(first.aspectRatio);
            setActivePageIndex(0);
            setCamera(CLEAN_SCAN_CAMERA);
            // Preview the exact uploaded multi-page PDF blank sheet immediately
            setActiveExam({
              id: `preview-sheet-${Date.now()}`,
              title: file.name.replace(/\.pdf$/i, ''),
              mode: 'descriptive',
              subjectSummary: `${toPersianDigits(pages.length)} صفحه آماده حل`,
              createdAt: new Date().toLocaleDateString('fa-IR'),
              sheetImageUrl: first.imageUrl,
              sheetAspectRatio: first.aspectRatio,
              sheetPages: pages,
              isCustomSheet: true,
              isSample: false,
              header: {
                studentName,
                subjectTitle,
                examDate: '',
                classOrCode: '',
                showHeader: false,
                box: { yMin: 50, xMin: 120, yMax: 150, xMax: 880 },
              },
              questions: [],
            });
          } finally {
            setIsRasterizingSheet(false);
          }
        } else {
          const dataUrl = await readFileAsDataUrl(file);
          const ratio = await getImageAspectRatio(dataUrl);
          const page: SheetPage = {
            pageIndex: 0,
            imageUrl: dataUrl,
            aspectRatio: ratio,
          };
          const item: UploadedFileItem = {
            id: `sheet-${Date.now()}`,
            name: file.name,
            mimeType: file.type || 'image/jpeg',
            dataUrl,
            kind: 'sheet',
            pages: [page],
          };
          setSheetFile(item);
          setSheetAspectRatio(ratio);
          setActivePageIndex(0);
          setCamera(CLEAN_SCAN_CAMERA);
          setActiveExam({
            id: `preview-sheet-${Date.now()}`,
            title: file.name.replace(/\.[^.]+$/, ''),
            mode: 'descriptive',
            subjectSummary: 'پاسخ‌برگ آپلود‌شده شما',
            createdAt: new Date().toLocaleDateString('fa-IR'),
            sheetImageUrl: dataUrl,
            sheetAspectRatio: ratio,
            sheetPages: [page],
            isCustomSheet: true,
            isSample: false,
            header: {
              studentName,
              subjectTitle,
              examDate: '',
              classOrCode: '',
              showHeader: false,
              box: { yMin: 50, xMin: 120, yMax: 150, xMax: 880 },
            },
            questions: [],
          });
        }
      } else {
        const loaded: UploadedFileItem[] = [];
        for (const f of files) {
          const dataUrl = await readFileAsDataUrl(f);
          loaded.push({
            id: `qf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: f.name,
            mimeType: f.type || 'image/jpeg',
            dataUrl,
            kind: 'question',
          });
        }
        setQuestionFiles((prev) => [...prev, ...loaded]);
      }
    } catch {
      setError('خواندن فایل انتخاب‌شده انجام نشد. لطفاً فرمت تصویر یا PDF را بررسی کنید.');
    }
  };

  const handleRetrainModel = async (files: File[]) => {
    setError(null);
    setIsRetraining(true);
    try {
      const prevStats = styleModel.stats;
      let nextStats = { ...prevStats };
      let dominantHex = prevStats.graphiteHex;
      let addedPages = 0;
      for (const file of files) {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const sampleUrls = isPdf
          ? (await renderPdfToSheetPages(file, { scale: 1, maxPages: Number.MAX_SAFE_INTEGER, quality: 0.85 })).map((page) => page.imageUrl)
          : [await readFileAsDataUrl(file)];
        for (const sampleUrl of sampleUrls) {
          if (!sampleUrl) continue;
          const img = await loadImage(sampleUrl);
          if (!img) continue;
          const features = extractHandwritingFeaturesFromImage(img);
          dominantHex = features.dominantHex || extractDominantInkColor(img);
          const weight = 1 / (prevStats.pagesAnalyzed + addedPages + 1);
          const blend = (a: number, b: number | undefined) =>
            typeof b === 'number' && Number.isFinite(b) ? a * (1 - weight) + b * weight : a;
          nextStats = {
            ...nextStats,
            meanSlantDeg: blend(nextStats.meanSlantDeg, features.meanSlantDeg),
            slantSpreadDeg: blend(nextStats.slantSpreadDeg, features.slantSpreadDeg),
            pressureVariance: blend(nextStats.pressureVariance, features.pressureVariance),
            strokeWidthRatio: blend(nextStats.strokeWidthRatio, features.strokeWidthRatio),
            inkDensity: blend(nextStats.inkDensity, features.inkDensity),
          };
          addedPages++;
        }
      }
      if (!addedPages) throw new Error('No readable handwriting pages');
      nextStats = {
        ...nextStats,
        sourceCount: prevStats.sourceCount + files.length,
        pagesAnalyzed: prevStats.pagesAnalyzed + addedPages,
        graphiteHex: dominantHex,
      };

      const samples = buildTrainingSamplesFromStats(nextStats, Math.max(180, addedPages * 60), Date.now() % 100000);
      const retrained = trainStyleModel(
        { ...styleModel, stats: nextStats },
        samples,
        { epochs: 40, learningRate: 0.055, momentum: 0.75 }
      );
      setStyleModel(retrained);
      try {
        window.localStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify(retrained));
      } catch {
        // Ignore storage quota issues
      }

      setHandwriting((prev) => ({
        ...prev,
        renderEngine: 'neural',
        inkColor: 'custom',
        customInkHex: dominantHex,
        slant: Math.max(-0.18, Math.min(0.12, -(nextStats.meanSlantDeg / 90) - 0.04)),
        useStackedFractions: true,
        boxFinalAnswers: true,
      }));
    } catch {
      setError('خواندن و بازآموزی روی نمونه دست‌خط انجام نشد.');
    } finally {
      setIsRetraining(false);
    }
  };

  const handleUploadHandwritingSample = async (file: File) => {
    await handleRetrainModel([file]);
  };

  const handleExportModel = () => {
    const blob = new Blob([JSON.stringify(styleModel, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'keshande-handwriting-model.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImportModel = async (file: File) => {
    try {
      const imported = JSON.parse(await file.text()) as StyleNeuralWeights;
      const [nIn, nH1, nH2, nOut] = imported.arch;
      if (
        imported.version !== 2 ||
        ![imported.w1?.length === nIn * nH1, imported.b1?.length === nH1,
          imported.w2?.length === nH1 * nH2, imported.b2?.length === nH2,
          imported.w3?.length === nH2 * nOut, imported.b3?.length === nOut].every(Boolean) ||
        ![...imported.w1, ...imported.b1, ...imported.w2, ...imported.b2, ...imported.w3, ...imported.b3].every(Number.isFinite)
      ) throw new Error('Invalid model');
      setStyleModel(imported);
      window.localStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify(imported));
    } catch {
      setError('فایل مدل معتبر نیست یا با این نسخه سازگار نیست.');
    }
  };

  const handleLoadSample = async (which: 'descriptive' | 'mcq' | 'allameh') => {
    setError(null);
    setSelectedQuestionId(null);
    setActivePageIndex(0);

    if (which === 'allameh') {
      setIsRasterizingSheet(true);
      try {
        const pages = await renderPdfToSheetPages('/assets/aistudio/blank_e109828c.pdf', {
          scale: 1.65,
          maxPages: 4,
          quality: 0.9,
        });
        const first = pages[0];
        setActiveExam({
          ...SAMPLE_ALLAMEH_PHYSICS_BLUEPRINT,
          sheetImageUrl: first.imageUrl,
          sheetAspectRatio: first.aspectRatio,
          sheetPages: pages,
        });
        setCamera(CLEAN_SCAN_CAMERA);
        setHandwriting((prev) => ({
          ...prev,
          fontId: 'mohammad',
          inkColor: 'pencil',
          slant: -0.09,
          useStackedFractions: true,
          boxFinalAnswers: true,
          naturalness: 74,
        }));
      } catch {
        setError('بارگذاری فایل PDF نمونه ۴ صفحه‌ای انجام نشد.');
      } finally {
        setIsRasterizingSheet(false);
      }
      return;
    }

    if (which === 'mcq') {
      setActiveExam(SAMPLE_MCQ_EXAM);
      setCamera(DEFAULT_CAMERA_SETTINGS);
      setHandwriting((prev) => ({
        ...prev,
        inkColor: 'pencil',
        naturalness: 64,
      }));
    } else {
      setActiveExam(SAMPLE_DESCRIPTIVE_EXAM);
      setCamera(DEFAULT_CAMERA_SETTINGS);
      setHandwriting((prev) => ({
        ...prev,
        inkColor: 'pencil',
        fontId: 'mohammad',
        slant: -0.09,
        useStackedFractions: true,
        boxFinalAnswers: true,
        naturalness: 74,
      }));
    }
  };

  const handleNewExam = () => {
    setQuestionText('');
    setQuestionFiles([]);
    setSheetFile(null);
    setError(null);
    setDeckTab('input');
    setSolutionsOpen(false);
    setHistoryOpen(false);
    setActivePageIndex(0);
  };

  const handleSolve = async () => {
    setError(null);
    if (!questionText.trim() && questionFiles.length === 0) {
      setError('لطفاً ابتدا تصویر، فایل PDF یا متن سوالات آزمون را وارد کنید.');
      return;
    }

    setIsSolving(true);
    setSolvingStage('در حال خواندن سوالات و بررسی تمام صفحات پاسخ‌برگ...');
    const stageTimer1 = window.setTimeout(() => {
      setSolvingStage(
        complexity === 'complex'
          ? 'در حال حل تحلیلی و عمیق سوالات پیچیده...'
          : 'در حال حل دقیق سوالات آزمون...'
      );
    }, 1900);
    const stageTimer2 = window.setTimeout(() => {
      setSolvingStage('در حال جای‌گذاری کسرها، رادیکال‌ها و دست‌خط روی صفحات پاسخ‌برگ...');
    }, 4500);

    try {
      const response = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText,
          questionFiles: questionFiles.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            dataUrl: f.dataUrl,
          })),
          sheetFile: sheetFile
            ? {
                name: sheetFile.name,
                mimeType: sheetFile.mimeType,
                dataUrl: sheetFile.dataUrl,
              }
            : null,
          sheetPages: sheetFile?.pages ?? null,
          sheetTemplate,
          sheetAspectRatio,
          mode: examMode,
          complexity,
          studentName,
          subjectTitle,
          solverModel: solverModel.model.trim() ? solverModel : undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data?.result) {
        setError(data?.error || 'در حل سوالات مشکلی پیش آمد. لطفاً دوباره تلاش کنید.');
        return;
      }

      const solved = data.result as SolvedExamResult;
      const nextCam = solved.isCustomSheet ? CLEAN_SCAN_CAMERA : DEFAULT_CAMERA_SETTINGS;
      const nextHw: HandwritingSettings =
        solved.mode === 'mcq' ? { ...handwriting, inkColor: 'pencil' } : handwriting;

      setActiveExam(solved);
      setActivePageIndex(0);
      setCamera(nextCam);
      setHandwriting(nextHw);
      setSelectedQuestionId(null);
      setDeckTab('style');
      persistSession(solved, nextHw, nextCam);
    } catch {
      setError('ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
    } finally {
      window.clearTimeout(stageTimer1);
      window.clearTimeout(stageTimer2);
      setIsSolving(false);
    }
  };

  const handleUpdateQuestion = (id: string, patch: Partial<SolvedQuestion>) => {
    setActiveExam((prev) => {
      const next: SolvedExamResult = {
        ...prev,
        questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
      };
      if (typeof patch.pageIndex === 'number') {
        setActivePageIndex(patch.pageIndex);
      }
      persistSession(next, handwriting, camera);
      return next;
    });
  };

  const handleMoveQuestionBox = (id: string, nextBox: NormalizedBox) => {
    setActiveExam((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? { ...q, box: nextBox } : q)),
    }));
  };

  const handleDeleteQuestion = (id: string) => {
    setActiveExam((prev) => {
      const next = {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
      };
      persistSession(next, handwriting, camera);
      return next;
    });
  };

  const handleAddQuestion = () => {
    const nextNum = String(activeExam.questions.length + 1);
    const newQ: SolvedQuestion = {
      id: `manual-${Date.now()}`,
      number: nextNum,
      pageIndex: activePageIndex,
      subject: 'دستی',
      promptSummary: `پاسخ دستی سوال ${toPersianDigits(nextNum)}`,
      fullExplanation: '',
      handwrittenAnswer: 'پاسخ را اینجا ویرایش کنید...',
      finalResult: '',
      box: {
        yMin: 560,
        xMin: 132,
        yMax: 740,
        xMax: 860,
      },
      showNumber: !activeExam.isCustomSheet,
      boxFinal: true,
    };
    setActiveExam((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
    setSelectedQuestionId(newQ.id);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.result.id !== id);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleSelectQuestionWithPageJump = (id: string | null) => {
    setSelectedQuestionId(id);
    if (!id) return;
    const found = activeExam.questions.find((q) => q.id === id);
    if (found && typeof found.pageIndex === 'number') {
      setActivePageIndex(found.pageIndex);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f4f0] text-[#16202e]">
      <TopBar
        activePanel={solutionsOpen ? 'solutions' : historyOpen ? 'history' : 'studio'}
        onOpenStudio={() => {
          setSolutionsOpen(false);
          setHistoryOpen(false);
        }}
        onOpenSolutions={() => {
          setHistoryOpen(false);
          setSolutionsOpen(true);
        }}
        onOpenHistory={() => {
          setSolutionsOpen(false);
          setHistoryOpen(true);
        }}
        onLoadSample={() =>
          handleLoadSample(
            activeExam.id === 'sample-descriptive-math-physics'
              ? 'allameh'
              : activeExam.id === 'sample-allameh-physics-4p'
                ? 'mcq'
                : 'descriptive'
          )
        }
        onNewExam={handleNewExam}
        historyCount={sessions.length}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-7 items-start">
          {/* Control & Upload Deck (Right side in RTL) */}
          <motion.aside
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="rounded-2xl border border-[#ddd9ce] bg-white p-4 lg:sticky lg:top-20"
          >
            {/* Deck Segmented Tabs */}
            <div
              role="tablist"
              aria-label="ابزارهای کشنده"
              className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#efede7] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={deckTab === 'input'}
                onClick={() => setDeckTab('input')}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  deckTab === 'input'
                    ? 'bg-white text-[#16202e] shadow-xs'
                    : 'text-[#516072] hover:text-[#16202e]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ورودی و حل</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={deckTab === 'style'}
                onClick={() => setDeckTab('style')}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  deckTab === 'style'
                    ? 'bg-white text-[#16202e] shadow-xs'
                    : 'text-[#516072] hover:text-[#16202e]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>دست‌خط و دوربین</span>
              </button>
            </div>

            {deckTab === 'input' ? (
              <UploadDeck
                questionText={questionText}
                onQuestionTextChange={setQuestionText}
                questionFiles={questionFiles}
                onAddFiles={handleAddFiles}
                onRemoveQuestionFile={(id) =>
                  setQuestionFiles((prev) => prev.filter((f) => f.id !== id))
                }
                sheetFile={sheetFile}
                isRasterizingSheet={isRasterizingSheet}
                onClearSheetFile={() => {
                  setSheetFile(null);
                  setActivePageIndex(0);
                  setCamera(DEFAULT_CAMERA_SETTINGS);
                  setActiveExam(
                    sheetTemplate === 'bubble' ? SAMPLE_MCQ_EXAM : SAMPLE_DESCRIPTIVE_EXAM
                  );
                }}
                sheetTemplate={sheetTemplate}
                onSheetTemplateChange={setSheetTemplate}
                examMode={examMode}
                onExamModeChange={setExamMode}
                complexity={complexity}
                onComplexityChange={setComplexity}
                studentName={studentName}
                onStudentNameChange={setStudentName}
                subjectTitle={subjectTitle}
                onSubjectTitleChange={setSubjectTitle}
                solverModel={solverModel}
                onSolverModelChange={setSolverModel}
                isSolving={isSolving}
                error={error}
                onSolve={handleSolve}
                onLoadSample={handleLoadSample}
              />
            ) : (
              <StudioControls
                handwriting={handwriting}
                onHandwritingChange={setHandwriting}
                camera={camera}
                onCameraChange={setCamera}
                header={activeExam.header}
                onHeaderChange={(nextHeader) =>
                  setActiveExam((prev) => ({ ...prev, header: nextHeader }))
                }
                isMcq={activeExam.mode === 'mcq'}
                styleModel={styleModel}
                isRetraining={isRetraining}
                onUploadHandwritingSample={handleUploadHandwritingSample}
                onRetrainModel={(files) => void handleRetrainModel(files)}
                onImportModel={(file) => void handleImportModel(file)}
                onExportModel={handleExportModel}
                onResetDefaults={() => {
                  setHandwriting(DEFAULT_HANDWRITING_SETTINGS);
                  setCamera(activeExam.isCustomSheet ? CLEAN_SCAN_CAMERA : DEFAULT_CAMERA_SETTINGS);
                }}
              />
            )}
          </motion.aside>

          {/* Focal Camera Output Stage (Left side in RTL) */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            aria-label="پیش‌نمایش عکس پاسخ‌برگ دست‌نویس"
            className="min-w-0"
          >
            <CameraStage
              exam={activeExam}
              activePageIndex={activePageIndex}
              onPageChange={setActivePageIndex}
              handwriting={handwriting}
              camera={camera}
              styleModel={styleModel}
              isSolving={isSolving}
              solvingStage={solvingStage}
              selectedQuestionId={selectedQuestionId}
              onSelectQuestion={handleSelectQuestionWithPageJump}
              onMoveQuestionBox={handleMoveQuestionBox}
              onOpenSolutions={() => setSolutionsOpen(true)}
              onSwitchSample={handleLoadSample}
            />
          </motion.section>
        </div>
      </main>

      <footer className="border-t border-[#e5e0d5] py-5 text-center text-xs text-[#64748b]">
        کشنده · حل آزمون‌های ساده و پیچیده با دست‌خط طبیعی فارسی روی پاسخ‌برگ اختصاصی شما
      </footer>

      <SolutionsDrawer
        open={solutionsOpen}
        onClose={() => setSolutionsOpen(false)}
        exam={activeExam}
        selectedQuestionId={selectedQuestionId}
        onSelectQuestion={handleSelectQuestionWithPageJump}
        onUpdateQuestion={handleUpdateQuestion}
        onDeleteQuestion={handleDeleteQuestion}
        onAddQuestion={handleAddQuestion}
      />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sessions={sessions}
        activeExamId={activeExam.id}
        onSelectSession={(s) => {
          setActiveExam(s.result);
          setActivePageIndex(0);
          setHandwriting(s.handwriting);
          setCamera(s.camera);
        }}
        onDeleteSession={handleDeleteSession}
      />
    </div>
  );
}
