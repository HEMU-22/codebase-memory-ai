import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--term-accent)] text-[var(--term-accent-fg)] border border-[var(--term-accent)] hover:bg-[var(--term-accent-hover)] font-semibold',
  secondary:
    'bg-[var(--term-surface)] text-[var(--term-text)] border border-[var(--term-border)] hover:border-[var(--term-accent)] hover:text-[var(--term-accent)]',
  ghost:
    'bg-transparent text-[var(--term-muted)] border border-transparent hover:text-[var(--term-accent)] hover:border-[var(--term-border)]',
  danger:
    'bg-transparent text-[var(--term-red)] border border-[var(--term-red)]/40 hover:bg-[#FCA5A5]/10 hover:border-[var(--term-red)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-[11px] rounded-[4px] gap-1.5',
  md: 'h-9 px-3.5 text-xs rounded-[4px] gap-2',
  lg: 'h-10 px-4 text-xs rounded-[4px] gap-2',
};

/** Terminal-style square/4px Button component. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      fullWidth = false,
      disabled,
      className = '',
      type = 'button',
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        className={`inline-flex items-center justify-center font-mono select-none transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--term-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0A] disabled:opacity-45 disabled:cursor-not-allowed ${
          VARIANT_CLASSES[variant]
        } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
        {...props}
      >
        {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
