import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: React.ReactNode;
  rightElement?: React.ReactNode;
  error?: string;
  hint?: string;
}

/**
 * Shared token-driven Input component with label, helper hint, icon, and error state.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, icon, rightElement, error, hint, id, className = '', ...props }, ref) => {
    const inputId =
      id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
    const errorId = error && inputId ? `${inputId}-error` : undefined;

    return (
      <div className="w-full space-y-1.5 text-left">
        {(label || hint) && (
          <div className="flex justify-between items-center text-xs gap-2">
            {label && (
              <label htmlFor={inputId} className="font-medium text-[var(--cmai-text)]">
                {label}
              </label>
            )}
            {hint && <span className="text-[var(--cmai-text-subtle)]">{hint}</span>}
          </div>
        )}

        <div className="relative flex items-center">
          {icon && (
            <div className="absolute left-3 text-[var(--cmai-text-subtle)] pointer-events-none">
              {icon}
            </div>
          )}

          <input
            id={inputId}
            ref={ref}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={errorId}
            className={`w-full h-10 rounded-[10px] text-sm text-[var(--cmai-text)] placeholder-[#848D9A] glass-input focus-visible:outline-none ${
              icon ? 'pl-10' : 'pl-3.5'
            } ${rightElement ? 'pr-11' : 'pr-3.5'} ${
              error ? 'border-rose-400/70 focus:border-rose-400 focus:shadow-[0_0_0_3px_rgba(252,165,165,0.16)]' : ''
            } ${className}`}
            {...props}
          />

          {rightElement && (
            <div className="absolute right-3 text-[var(--cmai-text-muted)] flex items-center">
              {rightElement}
            </div>
          )}
        </div>

        {error && (
          <p id={errorId} role="alert" className="text-xs text-[var(--cmai-error)]">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
