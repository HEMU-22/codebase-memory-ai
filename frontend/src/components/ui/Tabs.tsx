import React, { useRef } from 'react';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Accessible horizontal Tabs with ArrowLeft/ArrowRight/Home/End keyboard navigation.
 */
export const Tabs: React.FC<TabsProps> = ({
  items,
  activeId,
  onChange,
  ariaLabel = 'Tabs',
  className = '',
}) => {
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else return;

    e.preventDefault();
    onChange(items[next].id);
    btnRefs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--cmai-surface-1)] border border-[var(--cmai-border)] overflow-x-auto no-scrollbar ${className}`}
    >
      {items.map((item, idx) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap transition-all duration-fast ease-cmai-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cmai-accent)] ${
              isActive
                ? 'bg-[var(--cmai-surface-3)] text-[var(--cmai-text)] border border-[var(--cmai-border-strong)]'
                : 'text-[var(--cmai-text-muted)] border border-transparent hover:text-[var(--cmai-text)]'
            }`}
          >
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-white/[0.08] text-[var(--cmai-accent)]">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
