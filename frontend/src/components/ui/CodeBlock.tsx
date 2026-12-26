import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { tokenizeCode, TOKEN_COLORS } from '../auth/showcase/tokenizer';

export interface CodeBlockProps {
  code: string;
  fileName?: string;
  showLineNumbers?: boolean;
  className?: string;
}

/**
 * Shared syntax-highlighted CodeBlock reusing the local showcase tokenizer
 * (zero heavy highlighter bundle).
 */
export const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  fileName,
  showLineNumbers = true,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => {
    const rawTokens = tokenizeCode(code);
    const out: typeof rawTokens[] = [[]];
    for (const tok of rawTokens) {
      if (tok.kind === 'whitespace' && tok.value.includes('\n')) {
        const parts = tok.value.split('\n');
        for (let i = 0; i < parts.length; i++) {
          if (parts[i].length > 0) out[out.length - 1].push({ kind: 'whitespace', value: parts[i] });
          if (i < parts.length - 1) out.push([]);
        }
      } else {
        out[out.length - 1].push(tok);
      }
    }
    return out;
  }, [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div
      className={`rounded-[12px] bg-[#07080A] border border-[var(--cmai-border)] overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--cmai-border)] bg-[#0C0E12]">
        <span className="font-mono text-[11px] text-[var(--cmai-text-muted)] truncate">
          {fileName || 'snippet.ts'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--cmai-text-muted)] hover:text-[var(--cmai-accent)] transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#80E6AE]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed">
        <pre className="m-0">
          <code>
            {lines.map((line, i) => (
              <div key={i} className="flex min-h-[1.5em]">
                {showLineNumbers && (
                  <span
                    aria-hidden="true"
                    className="w-8 shrink-0 pr-3 text-right select-none text-[#5F6978]"
                  >
                    {i + 1}
                  </span>
                )}
                <span className="whitespace-pre">
                  {line.length === 0 ? ' ' : line.map((tok, j) => (
                    <span key={j} style={{ color: TOKEN_COLORS[tok.kind] }}>
                      {tok.value}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
};
