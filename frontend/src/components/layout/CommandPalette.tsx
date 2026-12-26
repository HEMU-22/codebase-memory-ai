import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

const COMMANDS = [
  { id: 'dashboard', label: 'Dashboard', group: 'Workspace' },
  { id: 'explorer', label: 'Projects', group: 'Workspace' },
  { id: 'memory', label: 'Code Memory', group: 'Workspace' },
  { id: 'search', label: 'Search', group: 'Workspace' },
  { id: 'upload', label: 'Upload & Index', group: 'Workspace' },
  { id: 'health', label: 'Insights', group: 'Code Intelligence' },
  { id: 'graph', label: 'Synaptic Graph', group: 'Code Intelligence' },
  { id: 'radar', label: 'Impact Radar', group: 'Code Intelligence' },
  { id: 'xray', label: 'Project X-Ray', group: 'Code Intelligence' },
  { id: 'bugs', label: 'Bug Detection', group: 'Code Intelligence' },
  { id: 'risk', label: 'Risk Checker', group: 'Code Intelligence' },
  { id: 'onboarding', label: 'AI Onboarding', group: 'Code Intelligence' },
  { id: 'multilingual', label: 'Multilingual (తెలుగు)', group: 'Code Intelligence' },
  { id: 'bookmarks', label: 'Smart Memory', group: 'Code Intelligence' },
  { id: 'docs', label: 'Documentation', group: 'Code Intelligence' },
  { id: 'chat', label: 'AI Assistant (RAG)', group: 'Assist & Build' },
  { id: 'workspace', label: 'Code & Site Workspace', group: 'Assist & Build' },
  { id: 'editor', label: 'Inline Editor (LSP)', group: 'Assist & Build' },
  { id: 'voice', label: 'Voice Assistant', group: 'Assist & Build' },
  { id: 'website-intel', label: 'Website Intel (MV3)', group: 'Assist & Build' },
  { id: 'redesign', label: 'Redesign Studio', group: 'Assist & Build' },
  { id: 'diagnostics', label: 'System Health', group: 'Account & Ops' },
  { id: 'settings', label: 'Settings & AI Hub', group: 'Account & Ops' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const { setActiveScreen } = useApp();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        setActiveScreen(filtered[activeIndex].id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, activeIndex, onClose, setActiveScreen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-start justify-center pt-[12vh] px-4 bg-[#0A0A0A]/80 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search and jump to screen"
        className="w-full max-w-xl rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] shadow-[var(--term-glow-typing)] overflow-hidden font-mono"
      >
        <div className="flex items-center justify-between px-3 py-2 bg-[var(--term-bg)] border-b border-[var(--term-border)]">
          <div className="flex items-center gap-2 text-[11px] text-[var(--term-muted)]">
            <span className="text-[var(--term-accent)]">❯</span>
            <span>command-palette</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search palette"
            className="p-1 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-accent)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Terminal prompt input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#1F2428] font-mono">
          <span className="text-[var(--term-accent)] font-bold shrink-0" aria-hidden="true">❯</span>
          <Search className="w-3.5 h-3.5 text-[var(--term-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="jump to workspace, tool, or setting..."
            className="flex-1 bg-transparent text-[13px] text-[var(--term-body-fg)] placeholder-[#8A8F98] focus:outline-none"
          />
        </div>

        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5 divide-y divide-white/[0.04]">
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-[var(--cmai-text-muted)]">
              No matching screens found.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <li key={item.id} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      setActiveScreen(item.id);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-left transition-colors ${
                      active
                        ? 'bg-white/[0.07] text-[var(--cmai-text)]'
                        : 'text-[var(--cmai-text-muted)] hover:text-[var(--cmai-text)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          active ? 'bg-[var(--cmai-accent)]' : 'bg-white/15'
                        }`}
                      />
                      <span className="text-sm font-medium truncate">{item.label}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[10px] text-[var(--cmai-text-subtle)] uppercase tracking-wider">
                        {item.group}
                      </span>
                      <ArrowUpRight className={`w-3.5 h-3.5 ${active ? 'text-[var(--cmai-accent)]' : 'opacity-30'}`} />
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
