import React, { useRef } from 'react';
import { ShowcaseChapter } from './content';

interface ChapterNavProps {
  chapters: ShowcaseChapter[];
  activeIndex: number;
  onSelect: (index: number) => void;
}

/**
 * Keyboard-accessible chapter indicator buttons (01..06).
 * ArrowLeft / ArrowRight / Home / End move focus and jump between chapters.
 */
export const ChapterNav: React.FC<ChapterNavProps> = ({ chapters, activeIndex, onSelect }) => {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let targetIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      targetIdx = (idx + 1) % chapters.length;
    } else if (e.key === 'ArrowLeft') {
      targetIdx = (idx - 1 + chapters.length) % chapters.length;
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = chapters.length - 1;
    }
    if (targetIdx !== null) {
      e.preventDefault();
      buttonRefs.current[targetIdx]?.focus();
      onSelect(targetIdx);
    }
  };

  return (
    <nav aria-label="Showcase chapters" className="flex flex-wrap items-center gap-2">
      {chapters.map((chapter, idx) => {
        const isActive = idx === activeIndex;
        return (
          <button
            key={chapter.id}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            data-chapter-button={chapter.id}
            aria-current={isActive ? 'step' : undefined}
            onClick={() => onSelect(idx)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000000] ${
              isActive
                ? 'bg-[#80E6AE] text-[#0B0D0F] font-semibold'
                : 'bg-white/[0.04] text-[#CBD5E1] hover:text-white border border-white/[0.1]'
            }`}
          >
            {String(idx + 1).padStart(2, '0')}
            <span className="sr-only"> — {chapter.title}</span>
          </button>
        );
      })}
    </nav>
  );
};
