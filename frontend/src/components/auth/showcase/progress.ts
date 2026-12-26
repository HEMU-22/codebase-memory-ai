import { ShowcaseChapter, getChapterSource } from './content';
import { ChapterTimeline, buildChapterTimeline, fractionToCharIndex } from './timeline';

export interface ScrollTypingState {
  activeChapterIndex: number;
  activeChapterId: string;
  chapterProgress: number; // 0..1 within active chapter
  typedChars: number; // 0..totalChars in active chapter
  totalChars: number;
}

/**
 * Pure, deterministic bidirectional mapping from global scroll progress (0..1)
 * to the active chapter index and character count using human-paced cumulative weights.
 * Scrolling up reverses cleanly along the exact same timeline.
 */
export function mapScrollToTyping(
  scrollProgress: number,
  chapters: ShowcaseChapter[],
  timelineCache?: Record<string, ChapterTimeline>
): ScrollTypingState {
  if (chapters.length === 0) {
    return {
      activeChapterIndex: 0,
      activeChapterId: '',
      chapterProgress: 0,
      typedChars: 0,
      totalChars: 0,
    };
  }

  const clamped = Math.max(0, Math.min(1, Number.isFinite(scrollProgress) ? scrollProgress : 0));
  const count = chapters.length;
  const scaled = clamped * count;
  const idx = Math.min(count - 1, Math.floor(scaled));
  const localRaw = clamped >= 1 ? 1 : scaled - idx;

  // Complete typing by 82% of each chapter's scroll slice so readers can pause and inspect
  const typingFraction = Math.min(1, localRaw / 0.82);
  const chapter = chapters[idx];
  const timeline = timelineCache?.[chapter.id] ?? buildChapterTimeline(chapter);
  const totalChars = getChapterSource(chapter).length;
  const typedChars = fractionToCharIndex(timeline, typingFraction);

  return {
    activeChapterIndex: idx,
    activeChapterId: chapter.id,
    chapterProgress: localRaw,
    typedChars,
    totalChars,
  };
}

/** Scroll progress (0..1) positioned to show a chapter fully typed and comfortably framed. */
export function chapterStartProgress(index: number, totalChapters: number): number {
  if (totalChapters <= 0) return 0;
  const clampedIdx = Math.max(0, Math.min(totalChapters - 1, index));
  return Math.min(1, (clampedIdx + 0.85) / totalChapters);
}
