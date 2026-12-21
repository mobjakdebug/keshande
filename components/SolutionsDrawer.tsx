'use client';

import { X, Plus, Trash2, Check } from 'lucide-react';
import { toPersianDigits } from '@/lib/persian-utils';
import type { SolvedExamResult, SolvedQuestion } from '@/lib/types';

interface SolutionsDrawerProps {
  open: boolean;
  onClose: () => void;
  exam: SolvedExamResult;
  selectedQuestionId: string | null;
  onSelectQuestion: (id: string) => void;
  onUpdateQuestion: (id: string, patch: Partial<SolvedQuestion>) => void;
  onDeleteQuestion: (id: string) => void;
  onAddQuestion: () => void;
}

export default function SolutionsDrawer({
  open,
  onClose,
  exam,
  selectedQuestionId,
  onSelectQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onAddQuestion,
}: SolutionsDrawerProps) {
  if (!open) return null;

  const pageCount = Math.max(1, exam.sheetPages?.length ?? 1);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-[#16202e]/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="پاسخ‌های تشریحی و ویرایش دست‌خط"
    >
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-[#ddd9ce] bg-[#faf9f6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#e5e0d5] bg-white px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#16202e]">پاسخ‌های تشریحی و ویرایش متن</h2>
            <p className="mt-0.5 text-xs text-[#64748b] tabular-nums">
              هر تغییری اینجا بدهید، بلافاصله روی صفحه مربوط در پاسخ‌برگ اعمال می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل پاسخ‌ها"
            className="cursor-pointer rounded-lg p-2 text-[#516072] hover:bg-[#efede7] hover:text-[#16202e]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="thin-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {exam.questions.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748b]">
              هنوز سوالی در این پاسخ‌برگ وجود ندارد.
            </p>
          ) : (
            exam.questions.map((q) => {
              const isSelected = q.id === selectedQuestionId;
              const pageNum = (q.pageIndex ?? 0) + 1;
              return (
                <article
                  key={q.id}
                  onClick={() => onSelectQuestion(q.id)}
                  className={`rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[#1d4ed8] bg-white shadow-xs'
                      : 'border-[#e5e0d5] bg-white hover:border-[#c7c2b6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-baseline gap-2 text-xs text-[#64748b]">
                      <span className="text-sm font-bold text-[#16202e] tabular-nums">
                        سوال {toPersianDigits(q.number)}
                      </span>
                      {pageCount > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#1d4ed8] tabular-nums">
                            صفحه {toPersianDigits(pageNum)}
                          </span>
                        </>
                      )}
                      {q.subject && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{q.subject}</span>
                        </>
                      )}
                      {q.finalResult && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#047857]">
                            جواب: {toPersianDigits(q.finalResult)}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteQuestion(q.id);
                      }}
                      aria-label={`حذف سوال ${q.number}`}
                      className="cursor-pointer rounded p-1 text-[#94a3b8] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-[#1e293b]">{q.promptSummary}</p>

                  {exam.mode === 'mcq' ? (
                    <div className="mt-3 space-y-2">
                      <span className="block text-xs text-[#64748b]">گزینه انتخاب‌شده:</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4].map((opt) => {
                          const active = q.selectedOption === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateQuestion(q.id, {
                                  selectedOption: opt,
                                  finalResult: `گزینه ${opt}`,
                                  handwrittenAnswer: `گزینه ${opt}`,
                                  bubble: q.bubble ? { ...q.bubble, optionIndex: opt } : undefined,
                                });
                              }}
                              className={`flex h-9 w-12 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                                active
                                  ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                                  : 'border-[#ddd9ce] bg-[#f7f5f0] text-[#334155] hover:border-[#1d4ed8]'
                              }`}
                            >
                              {toPersianDigits(opt)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-1.5">
                      <label
                        htmlFor={`hw-edit-${q.id}`}
                        className="block text-xs font-medium text-[#516072]"
                      >
                        متن دست‌نویس روی برگه (پشتیبانی از \frac، \sqrt و \box):
                      </label>
                      <textarea
                        id={`hw-edit-${q.id}`}
                        value={q.handwrittenAnswer}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, { handwrittenAnswer: e.target.value })
                        }
                        rows={3}
                        className="w-full rounded-lg border border-[#ddd9ce] bg-[#faf9f6] px-3 py-2 text-xs leading-relaxed text-[#16202e] focus:border-[#1d4ed8] focus:bg-white focus:outline-none"
                      />
                    </div>
                  )}

                  {q.fullExplanation && (
                    <div className="mt-3 border-t border-[#f0ede6] pt-2.5 text-xs leading-relaxed text-[#516072]">
                      <span className="font-semibold text-[#334155]">توضیح کامل: </span>
                      <span className="whitespace-pre-line">{toPersianDigits(q.fullExplanation)}</span>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#516072]">
                    {pageCount > 1 && (
                      <label
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>صفحه:</span>
                        <select
                          value={q.pageIndex ?? 0}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, { pageIndex: Number(e.target.value) })
                          }
                          className="rounded border border-[#ddd9ce] bg-[#faf9f6] px-1.5 py-0.5 text-xs text-[#16202e] focus:border-[#1d4ed8] focus:outline-none"
                        >
                          {Array.from({ length: pageCount }).map((_, idx) => (
                            <option key={idx} value={idx}>
                              {toPersianDigits(idx + 1)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={q.showNumber !== false}
                        onChange={(e) =>
                          onUpdateQuestion(q.id, { showNumber: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#1d4ed8]"
                      />
                      <span>شماره سوال</span>
                    </label>
                    {exam.mode !== 'mcq' && (
                      <>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={Boolean(q.boxFinal)}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, { boxFinal: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-[#1d4ed8]"
                          />
                          <span>کادر دور جواب</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={Boolean(q.underlineFinal)}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, { underlineFinal: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-[#1d4ed8]"
                          />
                          <span>خط زیر جواب</span>
                        </label>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#e5e0d5] bg-white px-5 py-3.5">
          {exam.mode !== 'mcq' ? (
            <button
              type="button"
              onClick={onAddQuestion}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ddd9ce] bg-white px-3.5 py-2 text-xs font-medium text-[#16202e] hover:border-[#1d4ed8] hover:text-[#1d4ed8]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>افزودن پاسخ دستی</span>
            </button>
          ) : (
            <span className="text-xs text-[#64748b]">روی هر گزینه بزنید تا برگه آپدیت شود</span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#16202e] px-4 py-2 text-xs font-medium text-white hover:bg-[#1d4ed8]"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تایید و بستن</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
