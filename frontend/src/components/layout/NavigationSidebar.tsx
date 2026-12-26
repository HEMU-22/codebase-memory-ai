import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface NavigationSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavItem {
  id: string;
  label: string;
  badge?: string;
}

export const NavigationSidebar: React.FC<NavigationSidebarProps> = ({
  mobileOpen = false,
  onCloseMobile,
}) => {
  const {
    activeScreen,
    setActiveScreen,
    projects,
    selectedProject,
    setSelectedProject,
    user,
    logout,
  } = useApp();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const navGroups: { label: string; items: NavItem[] }[] = [
    {
      label: 'workspace/',
      items: [
        { id: 'dashboard', label: 'dashboard' },
        { id: 'explorer', label: 'projects', badge: projects.length > 0 ? `${projects.length}` : undefined },
        { id: 'memory', label: 'code-memory' },
        { id: 'search', label: 'search' },
        { id: 'upload', label: 'upload-index' },
      ],
    },
    {
      label: 'intelligence/',
      items: [
        { id: 'health', label: 'insights' },
        { id: 'graph', label: 'synaptic-graph' },
        { id: 'radar', label: 'impact-radar' },
        { id: 'xray', label: 'project-x-ray' },
        { id: 'bugs', label: 'bug-detection' },
        { id: 'risk', label: 'risk-checker' },
        { id: 'onboarding', label: 'ai-onboarding' },
        { id: 'multilingual', label: 'multilingual' },
        { id: 'bookmarks', label: 'smart-memory' },
        { id: 'docs', label: 'documentation' },
      ],
    },
    {
      label: 'assist/',
      items: [
        { id: 'chat', label: 'ai-assistant', badge: 'rag' },
        { id: 'workspace', label: 'code-workspace', badge: 'ws' },
        { id: 'editor', label: 'inline-editor', badge: 'lsp' },
        { id: 'voice', label: 'voice-assistant' },
        { id: 'website-intel', label: 'website-intel' },
        { id: 'redesign', label: 'redesign-studio' },
      ],
    },
    {
      label: 'system/',
      items: [
        { id: 'diagnostics', label: 'diagnostics' },
        { id: 'settings', label: 'settings' },
      ],
    },
  ];

  const handleNavClick = (id: string) => {
    setActiveScreen(id);
    onCloseMobile?.();
  };

  const sidebarContent = (
    <aside
      aria-label="Primary navigation"
      className={`h-screen flex-shrink-0 flex flex-col justify-between overflow-y-auto overflow-x-hidden scrollbar-thin transition-[width] duration-fast select-none bg-[var(--term-bg)] border-r border-[var(--term-border)] font-mono ${
        isCollapsed ? 'w-14' : 'w-60'
      }`}
    >
      <div className="shrink-0">
        {/* Brand header */}
        <div className="h-12 px-3 border-b border-[var(--term-border)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-2 overflow-hidden text-left focus-visible:outline-none"
          >
            <span className="text-[var(--term-accent)] font-bold shrink-0">❯</span>
            {!isCollapsed && (
              <span className="text-xs font-bold tracking-tight text-[var(--term-text)] truncate">
                codebase-memory
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            className="hidden lg:flex p-1 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-accent)]"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded-[4px] text-[var(--term-muted)] hover:text-[var(--term-accent)]"
            aria-label="Close navigation menu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active project selector */}
        {!isCollapsed && (
          <div className="px-3 py-2.5 border-b border-[var(--term-border)]">
            <div className="flex items-center justify-between mb-1.5 text-[10px]">
              <span className="text-[var(--term-muted)] uppercase">project:</span>
              <button
                type="button"
                onClick={() => handleNavClick('upload')}
                className="text-[var(--term-accent)] hover:underline"
              >
                [+upload]
              </button>
            </div>
            <div className="relative">
              <select
                aria-label="Active project"
                value={selectedProject?.id || ''}
                onChange={(e) => {
                  const found = projects.find((p) => p.id === e.target.value);
                  if (found) setSelectedProject(found);
                }}
                className="w-full h-8 bg-[var(--term-surface)] text-[11px] text-[var(--term-text)] border border-[var(--term-border)] hover:border-[var(--term-accent)] rounded-[4px] px-2 pr-6 focus:outline-none focus:border-[var(--term-accent)] appearance-none cursor-pointer truncate"
              >
                {projects.length === 0 ? (
                  <option value="">(none indexed)</option>
                ) : (
                  projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name} ({proj.total_files || 0})
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-3 h-3 text-[var(--term-muted)] absolute right-2 top-2.5 pointer-events-none" />
            </div>
          </div>
        )}

        {/* File-tree navigation */}
        <nav className="px-2 py-2.5 space-y-3 text-xs">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!isCollapsed && (
                <div className="px-2 pb-1 text-[10px] text-[var(--term-muted)] font-semibold">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item, idx) => {
                  const isActive = activeScreen === item.id;
                  const isLast = idx === group.items.length - 1;
                  const branch = isLast ? '└─' : '├─';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      title={item.label}
                      className={`w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-[11.5px] transition-colors ${
                        isActive
                          ? 'bg-[var(--term-surface)] text-[var(--term-accent)] font-semibold'
                          : 'text-[var(--term-muted)] hover:text-[var(--term-text)] hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        {isCollapsed ? (
                          <span className="mx-auto text-[11px]">{item.label.slice(0, 2)}</span>
                        ) : (
                          <>
                            <span className="text-[var(--term-border)] select-none" aria-hidden="true">
                              {isActive ? '❯ ' : `${branch}`}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </>
                        )}
                      </span>
                      {!isCollapsed && item.badge && (
                        <span className="text-[9.5px] text-[var(--term-accent)] opacity-85 shrink-0">
                          [{item.badge}]
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer */}
      <div className="shrink-0 p-2.5 border-t border-[var(--term-border)] space-y-2 mt-auto text-[11px]">
        {!isCollapsed && (
          <div className="px-2 py-1.5 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] flex items-center justify-between">
            <span className="text-[var(--term-accent)]">* local</span>
            <span className="text-[var(--term-muted)]">{projects.length} repos</span>
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowUserMenu((v) => !v)}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] hover:border-[var(--term-accent)] transition-colors ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <span className="truncate text-[var(--term-text)]">
              {isCollapsed ? (user?.name || 'DV').slice(0, 2).toUpperCase() : user?.name || 'developer'}
            </span>
            {!isCollapsed && <ChevronDown className="w-3 h-3 text-[var(--term-muted)] shrink-0" />}
          </button>

          {showUserMenu && !isCollapsed && (
            <div className="absolute bottom-full mb-1.5 left-0 right-0 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] p-1 z-50 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  handleNavClick('settings');
                }}
                className="w-full text-left px-2 py-1 rounded-[4px] text-[var(--term-text)] hover:text-[var(--term-accent)] hover:bg-white/[0.04]"
              >
                &gt; settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  logout();
                }}
                className="w-full text-left px-2 py-1 rounded-[4px] text-[var(--term-red)] hover:bg-white/[0.04] flex items-center gap-1.5"
              >
                <LogOut className="w-3 h-3" />
                <span>sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0">{sidebarContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0A0A0A]/85" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
