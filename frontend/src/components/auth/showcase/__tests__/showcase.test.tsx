import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SHOWCASE_CHAPTERS, getChapterSource } from '../content';
import { tokenizeCode, tokenizeChapterLines } from '../tokenizer';
import { mapScrollToTyping, chapterStartProgress } from '../progress';
import { buildChapterTimeline, buildTimelineCache, fractionToCharIndex } from '../timeline';
import { FeatureShowcase } from '../FeatureShowcase';

describe('Login Showcase — progress mapping', () => {
  it('maps scroll 0..1 to chapters and character counts forward and backward', () => {
    const start = mapScrollToTyping(0, SHOWCASE_CHAPTERS);
    expect(start.activeChapterIndex).toBe(0);
    expect(start.typedChars).toBe(0);

    const mid = mapScrollToTyping(0.5, SHOWCASE_CHAPTERS);
    expect(mid.activeChapterIndex).toBe(3);

    const end = mapScrollToTyping(1, SHOWCASE_CHAPTERS);
    expect(end.activeChapterIndex).toBe(SHOWCASE_CHAPTERS.length - 1);
    expect(end.typedChars).toBe(end.totalChars);

    // Reversibility: scrolling back up reduces typedChars cleanly
    const forward = mapScrollToTyping(0.08, SHOWCASE_CHAPTERS);
    const backward = mapScrollToTyping(0.03, SHOWCASE_CHAPTERS);
    expect(backward.activeChapterIndex).toBe(forward.activeChapterIndex);
    expect(backward.typedChars).toBeLessThan(forward.typedChars);

    // Chapter jump helper lands inside the intended chapter with full text typed
    for (let i = 0; i < SHOWCASE_CHAPTERS.length; i++) {
      const p = chapterStartProgress(i, SHOWCASE_CHAPTERS.length);
      const mapped = mapScrollToTyping(p, SHOWCASE_CHAPTERS);
      expect(mapped.activeChapterIndex).toBe(i);
      expect(mapped.typedChars).toBe(mapped.totalChars);
    }
  });
});

describe('Login Showcase — tokenizer & source integrity', () => {
  it('classifies keywords, strings, comments, numbers, and punctuation', () => {
    const sample = '// hi\nexport const count = 7; // end';
    const tokens = tokenizeCode(sample);

    expect(tokens.some((t) => t.kind === 'comment' && t.value === '// hi')).toBe(true);
    expect(tokens.some((t) => t.kind === 'keyword' && t.value === 'export')).toBe(true);
    expect(tokens.some((t) => t.kind === 'keyword' && t.value === 'const')).toBe(true);
    expect(tokens.some((t) => t.kind === 'identifier' && t.value === 'count')).toBe(true);
    expect(tokens.some((t) => t.kind === 'number' && t.value === '7')).toBe(true);
    expect(tokens.some((t) => t.kind === 'punctuation' && t.value === ';')).toBe(true);

    const strTokens = tokenizeCode('summary: "Hello world"');
    expect(strTokens.some((t) => t.kind === 'string' && t.value === '"Hello world"')).toBe(true);
  });

  it('reconstructs every chapter source identically after tokenizing (no lost content)', () => {
    expect(SHOWCASE_CHAPTERS).toHaveLength(6);
    for (const chapter of SHOWCASE_CHAPTERS) {
      const expected = getChapterSource(chapter);
      const tokenizedLines = tokenizeChapterLines(chapter);
      const reconstructed = tokenizedLines
        .map((line) => line.map((tok) => tok.value).join(''))
        .join('\n');
      expect(reconstructed).toBe(expected);
    }
  });
});

describe('Login Showcase — human-paced typing timeline', () => {
  it('generates deterministic weights for the same chapter id', () => {
    const chapter = SHOWCASE_CHAPTERS[0];
    const first = buildChapterTimeline(chapter);
    const second = buildChapterTimeline(chapter);

    expect(first.weights).toEqual(second.weights);
    expect(first.cumulative).toEqual(second.cumulative);
    expect(first.totalWeight).toBeCloseTo(second.totalWeight, 10);
  });

  it('applies pause and indentation weight rules accurately', () => {
    const synthetic = {
      id: 'rule-check',
      fileName: 'rule.ts',
      title: 'Rule check',
      description: 'Verifies keystroke weights.',
      lines: ['export const x = {', '  a: 1,', '};'],
    };
    const tl = buildChapterTimeline(synthetic);
    const src = tl.source;

    // After '\n' -> >= 4.0
    const afterNewline = src.indexOf('\n') + 1;
    expect(tl.weights[afterNewline]).toBeGreaterThanOrEqual(4.0);

    // Second leading indent space (not right after '\n') -> 0.4
    const secondIndent = afterNewline + 1;
    expect(src[secondIndent]).toBe(' ');
    expect(tl.weights[secondIndent]).toBe(0.4);

    // After ',' -> >= 2.5
    const afterComma = src.indexOf(',') + 1;
    expect(tl.weights[afterComma]).toBeGreaterThanOrEqual(2.5);

    // Before closing '}' -> includes +2.5 pause
    const closingBrace = src.indexOf('}');
    expect(tl.weights[closingBrace]).toBeGreaterThanOrEqual(2.5);
  });

  it('maps fractions monotonically and reversibly over cumulative weights', () => {
    const cache = buildTimelineCache(SHOWCASE_CHAPTERS);
    const tl = cache[SHOWCASE_CHAPTERS[0].id];

    expect(fractionToCharIndex(tl, 0)).toBe(0);
    expect(fractionToCharIndex(tl, 1)).toBe(tl.source.length);

    const low = fractionToCharIndex(tl, 0.25);
    const high = fractionToCharIndex(tl, 0.75);
    expect(high).toBeGreaterThan(low);

    // Map scroll with explicit cache
    const forward = mapScrollToTyping(0.08, SHOWCASE_CHAPTERS, cache);
    const backward = mapScrollToTyping(0.03, SHOWCASE_CHAPTERS, cache);
    expect(backward.activeChapterIndex).toBe(forward.activeChapterIndex);
    expect(backward.typedChars).toBeLessThan(forward.typedChars);
  });
});

describe('Login Showcase — reduced motion rendering', () => {
  it('renders all six chapters stacked and fully typed with no scroll pinning', () => {
    render(<FeatureShowcase reducedMotion={true} />);

    const staticRoot = screen.getByTestId('showcase-static');
    expect(staticRoot).toBeTruthy();

    // Accessible transcript carries all 6 full chapter sources
    const transcript = screen.getByTestId('showcase-accessible-transcript');
    for (const chapter of SHOWCASE_CHAPTERS) {
      expect(transcript.textContent).toContain(getChapterSource(chapter));
      expect(staticRoot.textContent).toContain(chapter.fileName);
    }
  });
});
