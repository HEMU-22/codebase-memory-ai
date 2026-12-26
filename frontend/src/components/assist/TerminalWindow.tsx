import React from 'react';
import { X } from 'lucide-react';

export interface TerminalWindowProps {
  title: string;
  titleExtra?: React.ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  isTyping?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Phase UI-4 All-Dark TerminalWindow shell (zero light/white surfaces):
 * - Header: #111315 with 1px #1F2428 border and mint prompt indicator
 * - Body: #0A0A0A monospace
 */
export const TerminalWindow: React.FC<TerminalWindowProps> = ({
  title,
  titleExtra,
  onClose,
  closeLabel = 'Close window',
  isTyping = false,
  className = '',
  bodyClassName = '',
  children,
}) => {
  return (
    <div
      className={`rounded-[4px] overflow-hidden border bg-[var(--term-bg)] text-[var(--term-text)] transition-shadow duration-base ${
        isTyping ? 'border-[var(--term-accent)]/60' : 'border-[var(--term-border)]'
      } ${className}`}
      style={{
        boxShadow: isTyping ? 'var(--term-glow-typing)' : 'var(--term-glow-idle)',
      }}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--term-surface)] text-[var(--term-text)] border-b border-[var(--term-border)] shrink-0">
        <div className="flex items-center gap-2 min-w-0 font-mono text-[11px]">
          <span className="text-[var(--term-accent)] shrink-0" aria-hidden="true">❯</span>
          <span className="font-semibold tracking-tight truncate">{title}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {titleExtra}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="p-1 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-accent)] hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--term-accent)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        className={`font-mono text-[13px] leading-[1.6] bg-[var(--term-bg)] text-[var(--term-text)] ${bodyClassName}`}
      >
        {children}
      </div>
    </div>
  );
};
