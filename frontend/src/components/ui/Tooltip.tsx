import React, { useState } from 'react';

export interface TooltipProps {
  content: string;
  children: React.ReactElement;
  position?: 'top' | 'bottom';
}

/** Lightweight hover/focus accessible terminal Tooltip. */
export const Tooltip: React.FC<TooltipProps> = ({ content, children, position = 'top' }) => {
  const [visible, setVisible] = useState(false);
  const posClasses =
    position === 'top' ? 'bottom-full mb-2 left-1/2 -translate-x-1/2' : 'top-full mt-2 left-1/2 -translate-x-1/2';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 px-2.5 py-1 rounded-[8px] bg-[var(--term-body-bg)] border border-[var(--term-border)] font-mono text-[11px] text-[var(--term-body-fg)] whitespace-nowrap shadow-[var(--term-glow-idle)] ${posClasses}`}
        >
          <span className="text-[var(--term-accent)] mr-1" aria-hidden="true">❯</span>
          {content}
        </span>
      )}
    </span>
  );
};
