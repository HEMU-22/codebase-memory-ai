import React from 'react';
import { CodeToken, TOKEN_COLORS } from './tokenizer';

interface TypedCodeViewProps {
  lines: CodeToken[][];
  /** Number of characters visible when rendered statically (e.g., reduced motion or mobile). */
  visibleChars?: number;
  showCursor?: boolean;
  /** Optional ref for direct DOM-driven typing (zero React re-renders on scroll). */
  containerRef?: React.RefObject<HTMLDivElement>;
}

/**
 * Renders pre-tokenized code lines.
 * Marked `aria-hidden="true"` because `AccessibleTranscript` supplies the full plain text.
 * When `containerRef` is provided, every character is mounted once as a lightweight span with
 * `data-char-idx` so scroll events toggle visibility directly on the DOM without calling `setState`.
 */
export const TypedCodeView: React.FC<TypedCodeViewProps> = ({
  lines,
  visibleChars,
  showCursor = false,
  containerRef,
}) => {
  let cursor = 0;

  // Static mode (used for reduced motion, mobile, and unit tests)
  if (!containerRef) {
    const maxChars = visibleChars ?? Number.MAX_SAFE_INTEGER;
    let remaining = maxChars;

    return (
      <pre aria-hidden="true" className="m-0 p-0 whitespace-pre font-mono text-[13px] leading-6">
        {lines.map((lineTokens, lineIdx) => {
          const lineNodes: React.ReactNode[] = [];
          for (let t = 0; t < lineTokens.length; t++) {
            const tok = lineTokens[t];
            if (remaining <= 0) break;
            const slice = tok.value.slice(0, remaining);
            remaining -= tok.value.length;
            lineNodes.push(
              <span key={t} style={{ color: TOKEN_COLORS[tok.kind] }}>
                {slice}
              </span>
            );
          }
          const isCursorHere =
            showCursor &&
            (remaining <= 0 || lineIdx === lines.length - 1) &&
            (lineIdx === 0 || remaining > -1000);
          if (lineIdx < lines.length - 1) {
            remaining -= 1; // newline character
          }
          return (
            <div key={lineIdx} className="min-h-6 leading-6">
              {lineNodes}
              {showCursor && isCursorHere && lineIdx === lines.length - 1 && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[1.1em] align-middle ml-0.5 bg-[#80E6AE] animate-pulse"
                />
              )}
            </div>
          );
        })}
      </pre>
    );
  }

  // Zero-re-render DOM mode for scroll-driven typing on desktop
  return (
    <div ref={containerRef} aria-hidden="true">
      <pre className="m-0 p-0 whitespace-pre font-mono text-[13px] leading-6">
        {lines.map((lineTokens, lineIdx) => {
          const spans: React.ReactNode[] = [];
          for (let t = 0; t < lineTokens.length; t++) {
            const tok = lineTokens[t];
            const color = TOKEN_COLORS[tok.kind];
            spans.push(
              <span key={t} style={{ color }}>
                {Array.from(tok.value).map((ch, cIdx) => {
                  const idx = cursor++;
                  return (
                    <span key={cIdx} data-c={idx} style={{ visibility: idx === 0 ? 'visible' : 'hidden' }}>
                      {ch}
                    </span>
                  );
                })}
              </span>
            );
          }
          if (lineIdx < lines.length - 1) {
            cursor++; // account for newline character
          }
          return (
            <div key={lineIdx} className="min-h-6 leading-6">
              {spans}
            </div>
          );
        })}
      </pre>
    </div>
  );
};
