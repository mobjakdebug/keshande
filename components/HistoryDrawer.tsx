'use client';

import { X, Trash2, Clock } from 'lucide-react';
import { toPersianDigits } from '@/lib/persian-utils';
import type { SavedSession } from '@/lib/types';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  sessions: SavedSession[];
  activeExamId: string;
  onSelectSession: (session: SavedSession) => void;
  onDeleteSession: (id: string) => void;
}

export default function HistoryDrawer({
  open,
  onClose,
  sessions,
  activeExamId,
  onSelectSession,
  onDeleteSession,
}: HistoryDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-[#16202e]/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="تاریخچه آزمون‌های ذخیره‌شده"
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[#ddd9ce] bg-[#faf9f6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#e5e0d5] bg-white px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#16202e]">تاریخچه آزمون‌ها</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">ذخیره‌شده روی همین دستگاه</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تاریخچه"
            className="cursor-pointer rounded-lg p-2 text-[#516072] hover:bg-[#efede7] hover:text-[#16202e]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-[#64748b]">
              <Clock className="h-6 w-6 opacity-50" aria-hidden="true" />
              <p className="text-sm font-medium text-[#334155]">هنوز آزمونی ذخیره نشده است</p>
              <p className="text-xs leading-relaxed">
                پس از حل هر آزمون، نسخه دست‌نویس آن به‌صورت خودکار اینجا نگه داشته می‌شود.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#e8e4da]">
              {sessions.map((session) => {
                const isActive = session.result.id === activeExamId;
                return (
                  <li key={session.result.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session);
                        onClose();
                      }}
                      className="min-w-0 flex-1 cursor-pointer text-right group"
                    >
                      <p
                        className={`truncate text-sm font-semibold transition-colors ${
                          isActive
                            ? 'text-[#1d4ed8]'
                            : 'text-[#16202e] group-hover:text-[#1d4ed8]'
                        }`}
                      >
                        {session.result.title}
                      </p>
                      <p className="mt-1 flex items-center gap-2 text-xs text-[#64748b] tabular-nums">
                        <span>{session.result.subjectSummary}</span>
                        <span aria-hidden="true">·</span>
                        <span>{toPersianDigits(session.result.questions.length)} سوال</span>
                        <span aria-hidden="true">·</span>
                        <span>{session.result.createdAt}</span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.result.id)}
                      aria-label={`حذف ${session.result.title}`}
                      className="cursor-pointer rounded-md p-2 text-[#94a3b8] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
