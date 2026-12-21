'use client';

import { useRef } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  AlertCircle,
  Check,
  PenLine,
} from 'lucide-react';
import { toPersianDigits } from '@/lib/persian-utils';
import type { ComplexityLevel, ExamMode, UploadedFileItem } from '@/lib/types';

interface UploadDeckProps {
  questionText: string;
  onQuestionTextChange: (val: string) => void;
  questionFiles: UploadedFileItem[];
  onAddFiles: (files: FileList | null, kind: 'question' | 'sheet') => void;
  onRemoveQuestionFile: (id: string) => void;
  sheetFile: UploadedFileItem | null;
  isRasterizingSheet: boolean;
  onClearSheetFile: () => void;
  sheetTemplate: 'lined' | 'bubble';
  onSheetTemplateChange: (tpl: 'lined' | 'bubble') => void;
  examMode: ExamMode;
  onExamModeChange: (mode: ExamMode) => void;
  complexity: ComplexityLevel;
  onComplexityChange: (c: ComplexityLevel) => void;
  studentName: string;
  onStudentNameChange: (val: string) => void;
  subjectTitle: string;
  onSubjectTitleChange: (val: string) => void;
  solverModel: { endpoint: string; model: string; apiKey: string };
  onSolverModelChange: (value: { endpoint: string; model: string; apiKey: string }) => void;
  isSolving: boolean;
  error: string | null;
  onSolve: () => void;
  onLoadSample: (id: 'descriptive' | 'mcq' | 'allameh') => void;
}

export default function UploadDeck({
  questionText,
  onQuestionTextChange,
  questionFiles,
  onAddFiles,
  onRemoveQuestionFile,
  sheetFile,
  isRasterizingSheet,
  onClearSheetFile,
  sheetTemplate,
  onSheetTemplateChange,
  examMode,
  onExamModeChange,
  complexity,
  onComplexityChange,
  studentName,
  onStudentNameChange,
  subjectTitle,
  onSubjectTitleChange,
  solverModel,
  onSolverModelChange,
  isSolving,
  error,
  onSolve,
  onLoadSample,
}: UploadDeckProps) {
  const questionInputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);

  const sheetPreviewUrl =
    sheetFile?.pages && sheetFile.pages.length > 0
      ? sheetFile.pages[0].imageUrl
      : sheetFile?.mimeType.startsWith('image/')
        ? sheetFile.dataUrl
        : null;

  const sheetPageCount = sheetFile?.pages?.length ?? 1;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Step 1: Questions input */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[#16202e]">۱. برگه یا متن سوالات</h2>
          <span className="text-[11px] text-[#788697]">عکس، PDF یا تایپ</span>
        </div>

        <input
          ref={questionInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            onAddFiles(e.target.files, 'question');
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => questionInputRef.current?.click()}
          className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#c7c2b6] bg-[#faf9f6] px-4 py-3 text-sm font-medium text-[#374151] transition-colors hover:border-[#1d4ed8] hover:bg-[#eff4ff] hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>آپلود تصویر یا فایل سوالات</span>
        </button>

        {questionFiles.length > 0 && (
          <ul className="space-y-2" aria-label="فایل‌های سوال آپلود شده">
            {questionFiles.map((file) => (
              <li
                key={file.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-[#efede7] px-3 py-2 text-xs text-[#16202e]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {file.mimeType.startsWith('image/') ? (
                    <img
                      src={file.dataUrl}
                      alt={file.name}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded object-cover border border-[#ddd9ce]"
                    />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-[#516072]" aria-hidden="true" />
                  )}
                  <span className="truncate font-medium">{file.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveQuestionFile(file.id)}
                  aria-label={`حذف ${file.name}`}
                  className="cursor-pointer rounded p-1 text-[#788697] transition-colors hover:bg-white hover:text-[#b91c1c]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div>
          <label htmlFor="question-text-input" className="sr-only">
            متن سوالات آزمون
          </label>
          <textarea
            id="question-text-input"
            value={questionText}
            onChange={(e) => onQuestionTextChange(e.target.value)}
            rows={3}
            placeholder="یا متن سوالات را اینجا بنویسید یا بچسبانید (مثلاً: ۱. معادله x² - 5x + 6 = 0 را حل کنید...)"
            className="w-full resize-y rounded-xl border border-[#ddd9ce] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#16202e] placeholder:text-[#8c96a4] transition-colors focus:border-[#1d4ed8] focus:outline-none"
          />
        </div>
      </section>

      <hr className="border-[#e8e4da]" />

      {/* Step 2: Answer Sheet (پاسخبرگ) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[#16202e]">۲. پاسخ‌برگ شما</h2>
          <span className="text-xs text-[#788697]">عکس یا PDF چندصفحه‌ای</span>
        </div>

        <input
          ref={sheetInputRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            onAddFiles(e.target.files, 'sheet');
            e.target.value = '';
          }}
        />

        {isRasterizingSheet ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[#1d4ed8]/30 bg-[#eff4ff]/70 px-4 py-4 text-xs font-medium text-[#1d4ed8]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>در حال تبدیل صفحات PDF پاسخ‌برگ...</span>
          </div>
        ) : sheetFile ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#1d4ed8]/30 bg-[#eff4ff]/60 p-3">
            <div className="flex min-w-0 items-center gap-3">
              {sheetPreviewUrl ? (
                <img
                  src={sheetPreviewUrl}
                  alt="پیش‌نمایش پاسخ‌برگ"
                  referrerPolicy="no-referrer"
                  className="h-12 w-10 shrink-0 rounded object-cover border border-[#ddd9ce] bg-white"
                />
              ) : (
                <FileText className="h-6 w-6 shrink-0 text-[#1d4ed8]" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#16202e]">{sheetFile.name}</p>
                <p className="text-xs text-[#1d4ed8] flex items-center gap-1 mt-0.5 tabular-nums">
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {sheetPageCount > 1
                      ? `${toPersianDigits(sheetPageCount)} صفحه آماده نگارش روی همین فایل`
                      : 'روی همین پاسخ‌برگ نوشته می‌شود'}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearSheetFile}
              aria-label="حذف پاسخ‌برگ آپلود شده"
              className="cursor-pointer rounded-md p-1.5 text-[#516072] hover:bg-white hover:text-[#b91c1c]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => sheetInputRef.current?.click()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#c7c2b6] bg-[#faf9f6] px-4 py-3 text-sm font-medium text-[#374151] transition-colors hover:border-[#1d4ed8] hover:bg-[#eff4ff] hover:text-[#1d4ed8]"
            >
              <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>آپلود عکس یا PDF پاسخ‌برگ خام</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#efede7] p-1">
              <button
                type="button"
                onClick={() => onSheetTemplateChange('lined')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  sheetTemplate === 'lined'
                    ? 'bg-white text-[#16202e] shadow-xs'
                    : 'text-[#516072] hover:text-[#16202e]'
                }`}
              >
                پاسخ‌برگ خط‌دار
              </button>
              <button
                type="button"
                onClick={() => onSheetTemplateChange('bubble')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  sheetTemplate === 'bubble'
                    ? 'bg-white text-[#16202e] shadow-xs'
                    : 'text-[#516072] hover:text-[#16202e]'
                }`}
              >
                پاسخ‌برگ تستی
              </button>
            </div>
          </div>
        )}
      </section>

      <hr className="border-[#e8e4da]" />

      {/* Step 3: Exam mode & solving depth */}
      <section className="space-y-2.5">
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#516072]">نوع آزمون</span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#efede7] p-1">
            {(
              [
                { id: 'mixed', label: 'تشخیص خودکار' },
                { id: 'descriptive', label: 'تشریحی' },
                { id: 'mcq', label: 'تستی' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onExamModeChange(opt.id)}
                className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  examMode === opt.id
                    ? 'bg-white text-[#16202e] shadow-xs'
                    : 'text-[#516072] hover:text-[#16202e]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#516072]">دقت حل</span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#efede7] p-1">
            <button
              type="button"
              onClick={() => onComplexityChange('standard')}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                complexity === 'standard'
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              سریع (سوالات ساده)
            </button>
            <button
              type="button"
              onClick={() => onComplexityChange('complex')}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                complexity === 'complex'
                  ? 'bg-white text-[#16202e] shadow-xs'
                  : 'text-[#516072] hover:text-[#16202e]'
              }`}
            >
              عمیق (سوالات پیچیده)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div>
            <label htmlFor="student-name-input" className="mb-1 block text-xs text-[#516072]">
              نام روی برگه
            </label>
            <input
              id="student-name-input"
              type="text"
              value={studentName}
              onChange={(e) => onStudentNameChange(e.target.value)}
              placeholder="اختیاری"
              className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-1.5 text-xs text-[#16202e] placeholder:text-[#9aa3af] focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="subject-title-input" className="mb-1 block text-xs text-[#516072]">
              عنوان درس
            </label>
            <input
              id="subject-title-input"
              type="text"
              value={subjectTitle}
              onChange={(e) => onSubjectTitleChange(e.target.value)}
              placeholder="مثلاً ریاضی ۱۱"
              className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-1.5 text-xs text-[#16202e] placeholder:text-[#9aa3af] focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>
        </div>
        <details className="rounded-lg border border-[#e5e0d5] bg-[#faf9f6] p-2.5">
          <summary className="cursor-pointer text-xs font-medium text-[#334155]">استفاده از مدل حل اختصاصی (سازگار با OpenAI)</summary>
          <p className="mt-2 text-[11px] leading-relaxed text-[#64748b]">آدرس پایه API، شناسه مدل و کلید خود را وارد کنید. این تنظیم فقط در حافظه همین صفحه می‌ماند و با هر درخواست امن به سرور فرستاده می‌شود.</p>
          <div className="mt-2 grid gap-2">
            <input aria-label="آدرس پایه API مدل" placeholder="https://api.example.com/v1" value={solverModel.endpoint} onChange={(e) => onSolverModelChange({ ...solverModel, endpoint: e.target.value })} className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-2 text-xs" />
            <input aria-label="شناسه مدل حل" placeholder="model-name" value={solverModel.model} onChange={(e) => onSolverModelChange({ ...solverModel, model: e.target.value })} className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-2 text-xs" />
            <input aria-label="کلید API مدل" type="password" autoComplete="off" placeholder="کلید API (اختیاری برای مدل محلی)" value={solverModel.apiKey} onChange={(e) => onSolverModelChange({ ...solverModel, apiKey: e.target.value })} className="w-full rounded-lg border border-[#ddd9ce] bg-white px-3 py-2 text-xs" />
          </div>
        </details>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2.5 text-xs leading-relaxed text-[#991b1b]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary Action */}
      <button
        type="button"
        onClick={onSolve}
        disabled={isSolving || isRasterizingSheet}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1d4ed8] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
      >
        {isSolving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>در حال حل و نگارش دست‌خط...</span>
          </>
        ) : (
          <>
            <PenLine className="h-4 w-4" aria-hidden="true" />
            <span>حل و نگارش پاسخ‌برگ</span>
          </>
        )}
      </button>

      {/* Quick sample triggers */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e4da] pt-3 text-xs text-[#516072]">
        <span>آزمایش سریع با نمونه:</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onLoadSample('allameh')}
            className="cursor-pointer font-medium text-[#1d4ed8] underline-offset-4 hover:underline whitespace-nowrap"
          >
            فیزیک ۴ صفحه‌ای
          </button>
          <span aria-hidden="true" className="text-[#c7c2b6]">
            ·
          </span>
          <button
            type="button"
            onClick={() => onLoadSample('descriptive')}
            className="cursor-pointer font-medium text-[#1d4ed8] underline-offset-4 hover:underline whitespace-nowrap"
          >
            تشریحی
          </button>
          <span aria-hidden="true" className="text-[#c7c2b6]">
            ·
          </span>
          <button
            type="button"
            onClick={() => onLoadSample('mcq')}
            className="cursor-pointer font-medium text-[#1d4ed8] underline-offset-4 hover:underline whitespace-nowrap"
          >
            تستی
          </button>
        </div>
      </div>
    </div>
  );
}
