import React, { forwardRef } from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, error, id, className = '', rows = 4, ...props }, ref) => {
    const fieldId =
      id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
    const errorId = error && fieldId ? `${fieldId}-error` : undefined;

    return (
      <div className="w-full space-y-1.5 text-left">
        {(label || hint) && (
          <div className="flex justify-between items-center text-xs gap-2">
            {label && (
              <label htmlFor={fieldId} className="font-medium text-[var(--cmai-text)]">
                {label}
              </label>
            )}
            {hint && <span className="text-[var(--cmai-text-subtle)]">{hint}</span>}
          </div>
        )}

        <textarea
          id={fieldId}
          ref={ref}
          rows={rows}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          className={`w-full rounded-[10px] px-3.5 py-2.5 text-sm text-[var(--cmai-text)] placeholder-[#848D9A] glass-input focus-visible:outline-none resize-y ${
            error ? 'border-rose-400/70 focus:border-rose-400' : ''
          } ${className}`}
          {...props}
        />

        {error && (
          <p id={errorId} role="alert" className="text-xs text-[var(--cmai-error)]">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
