import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import { SHOWCASE_CHAPTERS, ShowcaseChapter } from './content';
import { buildTokenCache } from './tokenizer';
import { buildTimelineCache } from './timeline';
import { chapterStartProgress, mapScrollToTyping } from './progress';
import { EditorChrome } from './EditorChrome';
import { TypedCodeView } from './TypedCodeView';
import { ChapterNav } from './ChapterNav';
import { AccessibleTranscript } from './AccessibleTranscript';
import { FloatingEditor3D } from './FloatingEditor3D';

// Pre-tokenize and precompute human-paced keystroke timelines once at module load
const TOKEN_CACHE = buildTokenCache(SHOWCASE_CHAPTERS);
const TIMELINE_CACHE = buildTimelineCache(SHOWCASE_CHAPTERS);

interface FeatureShowcaseProps {
  /** Optional override for tests and storybook previews. */
  chapters?: ShowcaseChapter[];
  /** Explicit reduced-motion flag (falls back to system media query). */
  reducedMotion?: boolean;
}

interface ScrollDrivenShowcaseProps {
  chapters: ShowcaseChapter[];
  tokenCache: ReturnType<typeof buildTokenCache>;
  timelineCache: ReturnType<typeof buildTimelineCache>;
}

const ScrollDrivenShowcase: React.FC<ScrollDrivenShowcaseProps> = ({
  chapters,
  tokenCache,
  timelineCache,
}) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isTyping, setIsTyping] = useState<boolean>(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const codeContainerRef = useRef<HTMLDivElement>(null);
  const lastTypedRef = useRef<number>(-1);
  const activeIndexRef = useRef<number>(0);
  const cursorElRef = useRef<HTMLSpanElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef<boolean>(false);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  // Pure Framer Motion transforms (zero setState per scroll event)
  const progressBarScaleX = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const typedProgress = useTransform(scrollYProgress, (p) =>
    mapScrollToTyping(p, chapters, timelineCache)
  );

  const setCursorTypingState = (typing: boolean) => {
    const cursorEl = cursorElRef.current;
    if (cursorEl) {
      cursorEl.className = typing
        ? 'cmai-cursor cmai-cursor-typing'
        : 'cmai-cursor cmai-cursor-idle';
    }
    if (isTypingRef.current !== typing) {
      isTypingRef.current = typing;
      setIsTyping(typing);
    }
  };

  const applyTypedCharsToDom = (typedCount: number) => {
    const root = codeContainerRef.current;
    if (!root) return;
    const spans = root.querySelectorAll<HTMLSpanElement>('[data-c]');
    let lastVisible: HTMLSpanElement | null = null;

    spans.forEach((span) => {
      const idx = Number(span.dataset.c);
      const visible = idx < typedCount;
      span.style.visibility = visible ? 'visible' : 'hidden';
      if (visible) lastVisible = span;
    });

    let cursorEl = cursorElRef.current;
    if (!cursorEl) {
      cursorEl = document.createElement('span');
      cursorEl.setAttribute('aria-hidden', 'true');
      cursorEl.className = 'cmai-cursor cmai-cursor-idle';
      cursorElRef.current = cursorEl;
    }

    if (lastVisible) {
      (lastVisible as HTMLSpanElement).after(cursorEl);
    } else if (spans.length > 0) {
      spans[0].before(cursorEl);
    }
  };

  // Drive character reveal directly on DOM; only update React state on chapter boundary or idle edge
  useMotionValueEvent(typedProgress, 'change', (state) => {
    if (state.activeChapterIndex !== activeIndexRef.current) {
      activeIndexRef.current = state.activeChapterIndex;
      lastTypedRef.current = -1;
      setActiveIndex(state.activeChapterIndex);
    }
    if (state.typedChars !== lastTypedRef.current) {
      lastTypedRef.current = state.typedChars;
      applyTypedCharsToDom(state.typedChars);

      // Keep cursor solid & brighten glow while actively typing, then blink after 280ms idle
      setCursorTypingState(true);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        setCursorTypingState(false);
      }, 280);
    }
  });

  useEffect(() => {
    const current = mapScrollToTyping(scrollYProgress.get(), chapters, timelineCache);
    const initialCount = Math.max(1, current.typedChars);
    lastTypedRef.current = initialCount;
    applyTypedCharsToDom(initialCount);
  }, [activeIndex, chapters, scrollYProgress, timelineCache]);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, []);

  const handleSelectChapter = (idx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.offsetHeight - window.innerHeight);
    const targetY = track.offsetTop + chapterStartProgress(idx, chapters.length) * maxScroll;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const activeChapter = chapters[activeIndex] || chapters[0];
  const activeLines = tokenCache[activeChapter.id] || [];

  return (
    <section
      ref={trackRef}
      aria-label="Codebase Memory AI feature showcase"
      data-testid="showcase-scroll"
      className="relative w-full bg-[#000000] text-[#F1F5F9]"
      style={{ height: `${chapters.length * 90}vh` }}
    >
      <AccessibleTranscript chapters={chapters} />

      <div className="sticky top-0 h-screen flex flex-col justify-between px-6 lg:px-10 xl:px-14 py-7 overflow-hidden">
        {/* Top brand bar + scroll progress */}
        <div className="space-y-3.5 relative z-20">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#80E6AE] shadow-[0_0_10px_rgba(128,230,174,0.7)]" aria-hidden="true" />
              <span className="font-mono text-xs font-semibold tracking-wider text-[#F1F5F9] uppercase">
                Codebase Memory AI
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#9CA3AF]">
              scroll to type · {String(activeIndex + 1).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}
            </span>
          </div>

          <div className="h-[2px] w-full bg-white/[0.08] overflow-hidden rounded-full" aria-hidden="true">
            <motion.div
              className="h-full bg-[#80E6AE] origin-left"
              style={{ scaleX: progressBarScaleX }}
            />
          </div>
        </div>

        {/* Center 3D floating virtual editor */}
        <div className="my-auto relative z-10">
          <FloatingEditor3D isTyping={isTyping}>
            <EditorChrome
              chapters={chapters}
              activeIndex={activeIndex}
              onSelectChapter={handleSelectChapter}
              lineCount={activeLines.length}
              enableDepth={true}
            >
              <TypedCodeView
                key={activeChapter.id}
                lines={activeLines}
                containerRef={codeContainerRef}
              />
            </EditorChrome>
          </FloatingEditor3D>
        </div>

        {/* Bottom chapter indicator buttons (arrow-key accessible) */}
        <div className="flex items-center justify-between gap-4 flex-wrap relative z-20">
          <ChapterNav
            chapters={chapters}
            activeIndex={activeIndex}
            onSelect={handleSelectChapter}
          />
          <span className="font-mono text-[11px] text-[#9CA3AF]">
            {activeChapter.fileName}
          </span>
        </div>
      </div>
    </section>
  );
};

export const FeatureShowcase: React.FC<FeatureShowcaseProps> = ({
  chapters = SHOWCASE_CHAPTERS,
  reducedMotion,
}) => {
  const tokenCache = useMemo(
    () => (chapters === SHOWCASE_CHAPTERS ? TOKEN_CACHE : buildTokenCache(chapters)),
    [chapters]
  );
  const timelineCache = useMemo(
    () => (chapters === SHOWCASE_CHAPTERS ? TIMELINE_CACHE : buildTimelineCache(chapters)),
    [chapters]
  );

  const [systemReduced, setSystemReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    const onReduce = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    const onDesktop = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mqReduce.addEventListener?.('change', onReduce);
    mqDesktop.addEventListener?.('change', onDesktop);
    return () => {
      mqReduce.removeEventListener?.('change', onReduce);
      mqDesktop.removeEventListener?.('change', onDesktop);
    };
  }, []);

  const isReduced = reducedMotion ?? systemReduced;
  const enableScrollTyping = isDesktop && !isReduced;

  if (enableScrollTyping) {
    return (
      <ScrollDrivenShowcase
        chapters={chapters}
        tokenCache={tokenCache}
        timelineCache={timelineCache}
      />
    );
  }

  // Static stacked view (reduced motion OR mobile < 1024px): no tilt, no float, no blink, no pin
  return (
    <section
      aria-label="Codebase Memory AI feature showcase"
      data-testid="showcase-static"
      className="w-full bg-[#000000] text-[#F1F5F9] px-5 py-10 sm:px-8 lg:px-12 space-y-8"
    >
      <AccessibleTranscript chapters={chapters} />

      <div className="space-y-2">
        <div className="font-mono text-xs uppercase tracking-widest text-[#80E6AE]">
          // codebase-memory-ai
        </div>
        <p className="font-mono text-xs text-[#CBD5E1]">
          {chapters.length} virtual source modules showing how the platform works.
        </p>
      </div>

      <div className="space-y-6">
        {chapters.map((chapter, idx) => {
          const lines = tokenCache[chapter.id] || [];
          return (
            <div key={chapter.id} id={`showcase-chapter-${chapter.id}`}>
              <EditorChrome
                chapters={chapters}
                activeIndex={idx}
                lineCount={lines.length}
                enableDepth={false}
              >
                <TypedCodeView lines={lines} showCursor={false} />
              </EditorChrome>
            </div>
          );
        })}
      </div>
    </section>
  );
};
