import { ShowcaseChapter, getChapterSource } from './content';
import { tokenizeCode } from './tokenizer';

export interface ChapterTimeline {
  chapterId: string;
  source: string;
  weights: number[];
  /** Cumulative weight after character i (length === source.length). */
  cumulative: number[];
  totalWeight: number;
}

/** Deterministic string hash (FNV-1a 32-bit) for seeding PRNG per item/chapter id. */
export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 deterministic PRNG returning values in [0, 1). */
export function createSeededRandom(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shared human-paced keystroke weight timeline builder (used by BOTH the
 * login showcase and TerminalTyper in Live Assist).
 *
 * Rules:
 * - Normal characters: 1.0 ± 15% deterministic seeded jitter
 * - Leading indentation spaces: 0.4 per space
 * - Inside string literal or comment: 0.8 ± 15% jitter
 * - After '.', ',', ';', ':', '{', '(', ')': >= 2.5 (short pause)
 * - Immediately after '\n': >= 4.0 (thinking pause)
 * - Extra pause before closing '}': +2.5
 */
export function buildTextTimeline(source: string, seed: string): ChapterTimeline {
  const rand = createSeededRandom(seed);

  // Mark character indices belonging to string literals or comments
  const fastMask = new Uint8Array(source.length);
  const tokens = tokenizeCode(source);
  let pos = 0;
  for (const tok of tokens) {
    if (tok.kind === 'string' || tok.kind === 'comment') {
      for (let i = pos; i < pos + tok.value.length && i < source.length; i++) {
        fastMask[i] = 1;
      }
    }
    pos += tok.value.length;
  }

  // Mark leading indentation spaces on each line
  const indentMask = new Uint8Array(source.length);
  let atLineStart = true;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\n') {
      atLineStart = true;
    } else if (atLineStart && (ch === ' ' || ch === '\t')) {
      indentMask[i] = 1;
    } else {
      atLineStart = false;
    }
  }

  const weights: number[] = [];
  const cumulative: number[] = [];
  let sum = 0;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    const jitter = 0.85 + rand() * 0.3; // ±15%

    let w = 1.0 * jitter;
    if (indentMask[i] === 1) {
      w = 0.4;
    } else if (fastMask[i] === 1) {
      w = 0.8 * jitter;
    }

    if (prev === '.' || prev === ',' || prev === ';' || prev === ':' || prev === '{' || prev === '(' || prev === ')') {
      w = Math.max(w, 2.5);
    }
    if (prev === '\n') {
      w = Math.max(w, 4.0);
    }
    if (ch === '}') {
      w += 2.5;
    }

    sum += w;
    weights.push(w);
    cumulative.push(sum);
  }

  return {
    chapterId: seed,
    source,
    weights,
    cumulative,
    totalWeight: sum,
  };
}

/** Builds a timeline for a login showcase chapter using the shared rules. */
export function buildChapterTimeline(chapter: ShowcaseChapter): ChapterTimeline {
  return buildTextTimeline(getChapterSource(chapter), chapter.id);
}

/**
 * Maps a normalized fraction (0..1) along a cumulative weight timeline
 * to the exact character count (0..source.length) via O(log n) binary search.
 */
export function fractionToCharIndex(timeline: ChapterTimeline, fraction: number): number {
  const n = timeline.cumulative.length;
  if (n === 0 || timeline.totalWeight <= 0) return 0;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  if (clamped <= 0) return 0;
  if (clamped >= 1) return n;

  const target = clamped * timeline.totalWeight;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (timeline.cumulative[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo + 1;
}

/** Precomputes timelines for all chapters keyed by chapter id. */
export function buildTimelineCache(chapters: ShowcaseChapter[]): Record<string, ChapterTimeline> {
  const cache: Record<string, ChapterTimeline> = {};
  for (const ch of chapters) {
    cache[ch.id] = buildChapterTimeline(ch);
  }
  return cache;
}
