import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildTextTimeline, fractionToCharIndex } from '../auth/showcase/timeline';

export interface TerminalTyperProps {
  text: string;
  /** Deterministic seed (e.g., suggestion ID) so rhythm is consistent & plays once. */
  seed: string;
  /** Optional prefix prompt rendered in mint (e.g., '❯' or '$'). */
  prompt?: string;
  /** Average milliseconds per weight unit (~16ms gives crisp human-paced reading). */
  msPerWeight?: number;
  /** Skip animation immediately (e.g., Focus Mode active or reduced motion). */
  skipAnimation?: boolean;
  /** Optional callback when typing state changes (used to brighten glow). */
  onTypingChange?: (isTyping: boolean) => void;
  /** Optional callback when typing completes (or is skipped). */
  onComplete?: () => void;
  className?: string;
}

/** Module-level set so reopening a panel shows already-played suggestions immediately. */
const playedSeeds = new Set<string>();

export function resetTerminalTyperCache(): void {
  playedSeeds.clear();
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shared human-paced typing component (Phase UI-3c):
 * - Reuses buildTextTimeline from the login showcase (zero duplication).
 * - Driven by requestAnimationFrame (never fixed-delay setInterval).
 * - Click or Esc completes immediately; exact text always shown at rest.
 * - aria-live="polite" only once typing finishes (no per-character spam).
 */
export const TerminalTyper: React.FC<TerminalTyperProps> = ({
  text,
  seed,
  prompt,
  msPerWeight = 16,
  skipAnimation = false,
  onTypingChange,
  onComplete,
  className = '',
}) => {
  const timeline = useMemo(() => buildTextTimeline(text, seed), [text, seed]);
  const shouldStartComplete =
    skipAnimation || prefersReducedMotion() || playedSeeds.has(seed) || text.length === 0;

  const [visibleCount, setVisibleCount] = useState<number>(shouldStartComplete ? text.length : 0);
  const [done, setDone] = useState<boolean>(shouldStartComplete);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const finishNow = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    playedSeeds.add(seed);
    setVisibleCount(text.length);
    setDone(true);
    onTypingChange?.(false);
    onComplete?.();
  };

  useEffect(() => {
    if (shouldStartComplete) {
      playedSeeds.add(seed);
      setVisibleCount(text.length);
      setDone(true);
      onTypingChange?.(false);
      return;
    }

    setVisibleCount(0);
    setDone(false);
    startTimeRef.current = null;
    onTypingChange?.(true);

    const totalDurationMs = Math.max(120, timeline.totalWeight * msPerWeight);

    const step = (ts: number) => {
      if (startTimeRef.current === null) startTimeRef.current = ts;
      const elapsed = ts - startTimeRef.current;
      const fraction = Math.min(1, elapsed / totalDurationMs);
      const nextCount = fractionToCharIndex(timeline, fraction);
      setVisibleCount(nextCount);

      if (fraction < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        playedSeeds.add(seed);
        setVisibleCount(text.length);
        setDone(true);
        onTypingChange?.(false);
        onComplete?.();
      }
    };

    rafRef.current = requestAnimationFrame(step);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, text, shouldStartComplete, msPerWeight]);

  const displayed = text.slice(0, visibleCount);

  return (
    <span
      onClick={() => {
        if (!done) finishNow();
      }}
      className={`inline whitespace-pre-wrap break-words ${!done ? 'cursor-pointer' : ''} ${className}`}
      aria-live={done ? 'polite' : 'off'}
      title={!done ? 'Click or press Esc to show full text' : undefined}
    >
      {prompt && (
        <span className="text-[var(--term-accent)] mr-1.5 select-none" aria-hidden="true">
          {prompt}
        </span>
      )}
      <span>{displayed}</span>
      <span
        aria-hidden="true"
        className={`cmai-block-cursor ${done ? 'cmai-block-cursor-idle' : 'cmai-block-cursor-typing'}`}
      />
    </span>
  );
};
