import React from 'react';

export type BadgeVariant =
  | 'default'
  | 'accent'
  | 'verified'
  | 'partial'
  | 'unverified'
  | 'info';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'text-[var(--term-muted)] border-[var(--term-border)] bg-[var(--term-bg)]',
  accent: 'text-[var(--term-accent)] border-[var(--term-accent)]/40 bg-[var(--term-accent)]/10',
  verified: 'text-[var(--term-verified)] border-[var(--term-verified)]/40 bg-[var(--term-verified)]/10',
  partial: 'text-[var(--term-amber)] border-[var(--term-amber)]/40 bg-[var(--term-amber)]/10',
  unverified: 'text-[var(--term-red)] border-[var(--term-red)]/40 bg-[var(--term-red)]/10',
  info: 'text-[var(--term-info)] border-[var(--term-info)]/40 bg-[var(--term-info)]/10',
};

/** Terminal bracketed status badge (square 4px corners, monospace). */
export const Badge: React.FC<BadgeProps> = ({
  variant = 'default',
  dot = false,
  className = '',
  children,
  ...props
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border font-mono text-[10px] font-medium uppercase tracking-wide whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    {...props}
  >
    {dot && <span className="opacity-70" aria-hidden="true">*</span>}
    <span>[{children}]</span>
  </span>
);
