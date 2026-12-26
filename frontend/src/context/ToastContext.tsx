import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';
export type FocusModeOption = 'off' | '30m' | '1h' | 'indefinite';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

interface ToastContextType {
  showToast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
  dismissToast: (id: string) => void;
  // Phase 7: Low-interruption notification tiers & Focus Mode
  focusMode: FocusModeOption;
  focusModeUntil: number | null;
  isFocusActive: boolean;
  setFocusMode: (mode: FocusModeOption) => void;
  silentBadgeCount: number;
  incrementSilentBadge: (delta?: number) => void;
  clearSilentBadge: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const VARIANT_STYLES: Record<ToastVariant, { dotColor: string; label: string; Icon: React.FC<{ className?: string }> }> = {
  success: {
    dotColor: 'bg-[#80E6AE]',
    label: 'Success',
    Icon: CheckCircle2,
  },
  info: {
    dotColor: 'bg-[#7DD3FC]',
    label: 'Notice',
    Icon: Info,
  },
  warning: {
    dotColor: 'bg-[#FDE68A]',
    label: 'Warning',
    Icon: AlertTriangle,
  },
  error: {
    dotColor: 'bg-[#FCA5A5]',
    label: 'Error',
    Icon: XCircle,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [focusMode, setFocusModeState] = useState<FocusModeOption>('off');
  const [focusModeUntil, setFocusModeUntil] = useState<number | null>(null);
  const [silentBadgeCount, setSilentBadgeCount] = useState<number>(0);
  const timersRef = useRef<Map<string, number>>(new Map());

  const isFocusActive =
    focusMode === 'indefinite' || (focusModeUntil !== null && Date.now() < focusModeUntil);

  const setFocusMode = useCallback((mode: FocusModeOption) => {
    setFocusModeState(mode);
    if (mode === '30m') {
      setFocusModeUntil(Date.now() + 30 * 60 * 1000);
    } else if (mode === '1h') {
      setFocusModeUntil(Date.now() + 60 * 60 * 1000);
    } else {
      setFocusModeUntil(null);
    }
  }, []);

  // Automatically clear timed Focus Mode once expired
  useEffect(() => {
    if (focusModeUntil === null) return;
    const remaining = focusModeUntil - Date.now();
    if (remaining <= 0) {
      setFocusModeState('off');
      setFocusModeUntil(null);
      return;
    }
    const tid = window.setTimeout(() => {
      setFocusModeState('off');
      setFocusModeUntil(null);
    }, remaining);
    return () => window.clearTimeout(tid);
  }, [focusModeUntil]);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success', durationMs: number = 3000) => {
      // Phase 7: Focus Mode suppresses all Tier 2 toasts
      const active =
        focusMode === 'indefinite' || (focusModeUntil !== null && Date.now() < focusModeUntil);
      if (active) return;

      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = { id, message, variant, durationMs };

      setToasts((prev) => [...prev.slice(-3), item]);

      if (durationMs > 0) {
        const timerId = window.setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
        timersRef.current.set(id, timerId);
      }
    },
    [focusMode, focusModeUntil]
  );

  const incrementSilentBadge = useCallback(
    (delta: number = 1) => {
      const active =
        focusMode === 'indefinite' || (focusModeUntil !== null && Date.now() < focusModeUntil);
      if (active) return;
      setSilentBadgeCount((prev) => prev + delta);
    },
    [focusMode, focusModeUntil]
  );

  const clearSilentBadge = useCallback(() => {
    setSilentBadgeCount(0);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider
      value={{
        showToast,
        dismissToast,
        focusMode,
        focusModeUntil,
        isFocusActive,
        setFocusMode,
        silentBadgeCount,
        incrementSilentBadge,
        clearSilentBadge,
      }}
    >
      {children}
      <div
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
        aria-live="polite"
        aria-atomic="true"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const { dotColor, label } = VARIANT_STYLES[toast.variant];
            const textColor =
              toast.variant === 'error'
                ? 'text-[var(--term-red)]'
                : toast.variant === 'warning'
                ? 'text-[var(--term-amber)]'
                : toast.variant === 'info'
                ? 'text-[#7DD3FC]'
                : 'text-[var(--term-accent)]';
            return (
              <motion.div
                key={toast.id}
                role="status"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className="pointer-events-auto rounded-[4px] overflow-hidden border border-[var(--term-border)] bg-[var(--term-surface)] text-[var(--term-text)] shadow-[var(--term-glow-idle)]"
              >
                <div className="flex items-center justify-between px-2.5 py-1 bg-[var(--term-bg)] border-b border-[var(--term-border)] font-mono text-[10px] text-[var(--term-muted)]">
                  <span className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                    <span className="uppercase">[{label.toLowerCase()}]</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    className="p-0.5 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-accent)] transition-colors"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-start gap-2 px-2.5 py-2 font-mono text-[12px] leading-relaxed text-[var(--term-text)]">
                  <span className={`shrink-0 select-none ${textColor}`} aria-hidden="true">❯</span>
                  <span className="flex-1 break-words">{toast.message}</span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
