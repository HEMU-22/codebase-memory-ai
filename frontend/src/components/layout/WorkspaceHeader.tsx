import React, { useState } from 'react';
import { BellOff, Menu } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FocusModeOption, useToast } from '../../context/ToastContext';

interface WorkspaceHeaderProps {
  onOpenPalette: () => void;
  onOpenMobileMenu: () => void;
}

const ROUTE_PATHS: Record<string, string> = {
  dashboard: '~/dashboard',
  explorer: '~/projects',
  memory: '~/memory',
  search: '~/search',
  upload: '~/upload',
  health: '~/insights',
  graph: '~/graph',
  radar: '~/impact-radar',
  xray: '~/x-ray',
  bugs: '~/bugs',
  risk: '~/risk-checker',
  onboarding: '~/onboarding',
  multilingual: '~/multilingual',
  bookmarks: '~/bookmarks',
  docs: '~/docs',
  chat: '~/chat',
  workspace: '~/workspace',
  editor: '~/editor',
  voice: '~/voice',
  'website-intel': '~/website-intel',
  redesign: '~/redesign-studio',
  diagnostics: '~/diagnostics',
  settings: '~/settings',
};

const FOCUS_OPTIONS: { id: FocusModeOption; label: string }[] = [
  { id: 'off', label: 'off' },
  { id: '30m', label: '30m' },
  { id: '1h', label: '1h' },
  { id: 'indefinite', label: 'until-off' },
];

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  onOpenPalette,
  onOpenMobileMenu,
}) => {
  const { activeScreen, selectedProject } = useApp();
  const { focusMode, isFocusActive, setFocusMode } = useToast();
  const [focusMenuOpen, setFocusMenuOpen] = useState(false);

  const path = ROUTE_PATHS[activeScreen] || `~/${activeScreen}`;

  return (
    <header className="sticky top-0 z-20 shrink-0 h-12 px-4 sm:px-6 flex items-center justify-between gap-3 bg-[var(--term-bg)] border-b border-[var(--term-border)] font-mono">
      {/* Left: Mobile trigger + terminal prompt line */}
      <div className="flex items-center gap-2.5 min-w-0 text-xs">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 -ml-1 rounded-[4px] border border-[var(--term-border)] text-[var(--term-muted)] hover:text-[var(--term-accent)] hover:border-[var(--term-accent)]"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="hidden md:inline text-[var(--term-accent)] font-semibold">
            user@codebase-memory
          </span>
          <span className="hidden md:inline text-[var(--term-muted)]">:</span>
          <span className="text-[var(--term-info)] font-medium truncate">{path}</span>
          <span className="text-[var(--term-accent)] font-bold">$</span>
          {selectedProject && (
            <span className="hidden sm:inline text-[11px] text-[var(--term-muted)] truncate max-w-[200px]">
              --project={selectedProject.name}
            </span>
          )}
        </div>
      </div>

      {/* Right: Bracketed terminal controls */}
      <div className="flex items-center gap-2 shrink-0 text-[11px]">
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Open search palette (Ctrl+K)"
          className="h-7 px-2.5 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] text-[var(--term-muted)] hover:text-[var(--term-accent)] hover:border-[var(--term-accent)] transition-colors"
        >
          [search: ctrl+k]
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setFocusMenuOpen((v) => !v)}
            aria-expanded={focusMenuOpen}
            aria-haspopup="menu"
            title="Focus Mode suppresses Tier 1 badges and Tier 2 toasts"
            className={`h-7 px-2.5 rounded-[4px] border inline-flex items-center gap-1.5 transition-colors ${
              isFocusActive
                ? 'bg-[var(--term-accent)]/10 border-[var(--term-accent)] text-[var(--term-accent)]'
                : 'bg-[var(--term-surface)] border-[var(--term-border)] text-[var(--term-muted)] hover:text-[var(--term-text)] hover:border-[var(--term-accent)]'
            }`}
          >
            <BellOff className="w-3 h-3" />
            <span>[focus: {isFocusActive ? focusMode : 'off'}]</span>
          </button>

          {focusMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setFocusMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                aria-label="Focus mode duration"
                className="absolute right-0 mt-1.5 w-36 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] p-1 z-40"
              >
                {FOCUS_OPTIONS.map((opt) => {
                  const active = focusMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        setFocusMode(opt.id);
                        setFocusMenuOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1 rounded-[4px] text-[11px] font-mono transition-colors ${
                        active
                          ? 'text-[var(--term-accent)] bg-white/[0.05]'
                          : 'text-[var(--term-muted)] hover:text-[var(--term-text)] hover:bg-white/[0.04]'
                      }`}
                    >
                      {active ? '> ' : '  '}{opt.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
