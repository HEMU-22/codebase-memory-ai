import React, { useMemo, useState } from 'react';
import { Eye, Trash2 } from 'lucide-react';
import { Button } from '../ui';

export interface ContextPreviewItem {
  id: string;
  file: string;
  lineRange: string;
  symbol: string;
  snippet: string;
}

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_\-]{16,}\b/g,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,})\b/g,
  /\bAIza[0-9A-Za-z\-_]{24,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
];

export function redactSecretsClient(text: string): string {
  let out = text || '';
  for (const rx of SECRET_PATTERNS) {
    out = out.replace(rx, '[REDACTED]');
  }
  return out;
}

export interface ContextPreviewPanelProps {
  items: ContextPreviewItem[];
  onConfirm: (redactedSelectedItems: ContextPreviewItem[]) => void;
  onCancel: () => void;
}

/**
 * Pre-call Context Preview (Gap 2 — Phase 4):
 * Redacts secrets BEFORE rendering and lets the developer remove any file,
 * line range, or symbol before confirming the outgoing AI provider request.
 */
export const ContextPreviewPanel: React.FC<ContextPreviewPanelProps> = ({
  items,
  onConfirm,
  onCancel,
}) => {
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());

  const redactedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        snippet: redactSecretsClient(item.snippet),
      })),
    [items]
  );

  const visibleItems = redactedItems.filter((item) => !removedIds.has(item.id));

  const handleRemove = (id: string) => {
    setRemovedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <div
      role="region"
      aria-label="Context preview before AI call"
      className="rounded-[4px] border border-[var(--term-border)] bg-[var(--term-surface)] font-mono text-xs text-[var(--term-text)] overflow-hidden"
    >
      <div className="px-3 py-2 bg-[var(--term-bg)] border-b border-[var(--term-border)] flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[var(--term-accent)] font-semibold">
          <Eye className="w-3.5 h-3.5" />
          <span>context preview ({visibleItems.length} items)</span>
        </span>
        <span className="text-[10px] text-[var(--term-muted)]">[secrets redacted]</span>
      </div>

      <div className="p-3 space-y-2 max-h-64 overflow-y-auto">
        {visibleItems.length === 0 ? (
          <p className="text-[11px] text-[var(--term-muted)]">no context items selected.</p>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-[4px] border border-[var(--term-border)] bg-[var(--term-bg)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate">
                  <span className="text-[var(--term-accent)]">{item.file}</span>
                  <span className="text-[var(--term-muted)]"> :{item.lineRange} · </span>
                  <span className="text-[var(--term-info)]">{item.symbol}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remove ${item.symbol}`}
                  className="p-1 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-red)]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <pre className="text-[10.5px] text-[var(--term-muted)] overflow-x-auto whitespace-pre-wrap break-all m-0">
                {item.snippet}
              </pre>
            </div>
          ))
        )}
      </div>

      <div className="px-3 py-2 border-t border-[var(--term-border)] bg-[var(--term-bg)] flex items-center justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          [cancel]
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={visibleItems.length === 0}
          onClick={() => onConfirm(visibleItems)}
        >
          [send to ai]
        </Button>
      </div>
    </div>
  );
};
