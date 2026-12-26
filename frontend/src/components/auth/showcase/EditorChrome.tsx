import React, { useEffect, useRef } from 'react';
import { ShowcaseChapter } from './content';

interface EditorChromeProps {
  chapters: ShowcaseChapter[];
  activeIndex: number;
  onSelectChapter?: (index: number) => void;
  lineCount: number;
  /** Enables translateZ depth separation inside the 3D floating stage. */
  enableDepth?: boolean;
  children: React.ReactNode;
}

/**
 * Virtual code editor window:
 * - 14px rounded corners, glass border
 * - Separate translateZ layers for title bar, tab strip, and code surface
 * - Horizontally scrollable tab bar with hidden scrollbar & active-tab auto-scroll
 */
export const EditorChrome: React.FC<EditorChromeProps> = ({
  chapters,
  activeIndex,
  onSelectChapter,
  lineCount,
  enableDepth = false,
  children,
}) => {
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = activeTabRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [activeIndex]);

  const activeChapter = chapters[activeIndex] || chapters[0];

  return (
    <div
      className="w-full rounded-[14px] border border-white/[0.1] bg-[#0B0C0E]/95 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
      style={enableDepth ? { transformStyle: 'preserve-3d' } : undefined}
    >
      {/* Title bar (highest Z layer) */}
      <div
        className="flex items-center justify-between px-3.5 py-2.5 bg-[#0E1013] border-b border-white/[0.06]"
        style={enableDepth ? { transform: 'translateZ(24px)' } : undefined}
      >
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]/80" />
        </div>
        <span className="font-mono text-[11px] text-[#9CA3AF] truncate max-w-[65%]">
          {activeChapter?.fileName} — codebase-memory-ai
        </span>
        <span className="w-10" aria-hidden="true" />
      </div>

      {/* Tab strip (mid Z layer, hidden scrollbar) */}
      <div
        className="flex items-center gap-0.5 px-2 pt-2 bg-[#0A0B0D] border-b border-white/[0.08] overflow-x-auto no-scrollbar"
        role="tablist"
        aria-label="Virtual source files"
        style={enableDepth ? { transform: 'translateZ(16px)' } : undefined}
      >
        {chapters.map((chapter, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={chapter.id}
              ref={isActive ? activeTabRef : undefined}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={-1}
              onClick={() => onSelectChapter?.(idx)}
              className={`shrink-0 px-3 py-1.5 text-[11px] font-mono rounded-t-md border-t border-x transition-colors ${
                isActive
                  ? 'bg-[#0B0C0E] text-[#80E6AE] border-white/[0.1] border-b-[#0B0C0E] -mb-px'
                  : 'bg-transparent text-[#9CA3AF] border-transparent hover:text-[#F1F5F9]'
              }`}
            >
              {chapter.fileName}
            </button>
          );
        })}
      </div>

      {/* Line gutter + code surface (base Z layer) */}
      <div
        className="flex font-mono text-[12.5px] leading-6 overflow-x-auto no-scrollbar"
        style={enableDepth ? { transform: 'translateZ(0px)' } : undefined}
      >
        <div
          aria-hidden="true"
          className="select-none py-4 pl-3 pr-3 text-right text-[#6B7280] bg-[#0B0C0E] border-r border-white/[0.06] shrink-0"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i} className="leading-6">
              {i + 1}
            </div>
          ))}
        </div>
        <div className="flex-1 min-w-0 py-4 px-4">{children}</div>
      </div>
    </div>
  );
};
