import React from 'react';

export type CardVariant = 'glass' | 'solid';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

/** Flat raised terminal panel (#111315, 1px #1F2428 border, 4px corners). */
export const Card: React.FC<CardProps> = ({
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...props
}) => {
  const interactiveClasses = interactive
    ? 'transition-colors duration-fast hover:border-[var(--term-accent)]/60'
    : '';

  return (
    <div
      className={`bg-[var(--term-surface)] border border-[var(--term-border)] rounded-[4px] ${interactiveClasses} ${PADDING_MAP[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
