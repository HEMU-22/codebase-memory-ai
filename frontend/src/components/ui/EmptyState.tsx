import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

/** Honest, calm EmptyState panel with optional CTA. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => (
  <div
    className={`flex flex-col items-center justify-center text-center px-6 py-12 rounded-[16px] bg-[var(--cmai-surface-1)] border border-dashed border-[var(--cmai-border-strong)] ${className}`}
  >
    {icon && (
      <div className="w-11 h-11 rounded-[12px] bg-[var(--cmai-surface-2)] border border-[var(--cmai-border)] flex items-center justify-center text-[var(--cmai-accent)] mb-4">
        {icon}
      </div>
    )}
    <h3 className="font-display text-base font-semibold text-[var(--cmai-text)]">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--cmai-text-muted)]">
      {description}
    </p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
