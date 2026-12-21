'use client';

import { Plus } from 'lucide-react';

interface TopBarProps {
  activePanel: 'studio' | 'solutions' | 'history';
  onOpenStudio: () => void;
  onOpenSolutions: () => void;
  onOpenHistory: () => void;
  onLoadSample: () => void;
  onNewExam: () => void;
  historyCount: number;
}

export default function TopBar({
  activePanel,
  onOpenStudio,
  onOpenSolutions,
  onOpenHistory,
  onLoadSample,
  onNewExam,
  historyCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#ddd9ce] bg-[#f5f4f0]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={onOpenStudio}
          className="cursor-pointer whitespace-nowrap shrink-0 text-[22px] font-bold tracking-tight text-[#16202e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1d4ed8]"
        >
          کشنده
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="منوی اصلی"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#516072]"
        >
          <button
            type="button"
            onClick={onOpenStudio}
            className={`cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
              activePanel === 'studio'
                ? 'border-[#1d4ed8] text-[#16202e]'
                : 'border-transparent hover:text-[#16202e]'
            }`}
          >
            استودیو
          </button>
          <button
            type="button"
            onClick={onOpenSolutions}
            className={`cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
              activePanel === 'solutions'
                ? 'border-[#1d4ed8] text-[#16202e]'
                : 'border-transparent hover:text-[#16202e]'
            }`}
          >
            پاسخ‌های تشریحی
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="cursor-pointer whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#16202e] transition-colors"
          >
            نمونه آماده
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className={`cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 tabular-nums ${
              activePanel === 'history'
                ? 'border-[#1d4ed8] text-[#16202e]'
                : 'border-transparent hover:text-[#16202e]'
            }`}
          >
            {historyCount > 0 ? `تاریخچه (${historyCount})` : 'تاریخچه'}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNewExam}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#16202e] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>آزمون جدید</span>
          </button>
        </div>
      </div>
    </header>
  );
}
