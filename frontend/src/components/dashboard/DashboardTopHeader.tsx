import React, { useState } from 'react';
import { Search, Bell, RefreshCw, LogOut, Settings as SettingsIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface DashboardTopHeaderProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const DashboardTopHeader: React.FC<DashboardTopHeaderProps> = ({
  onRefresh,
  isRefreshing = false,
}) => {
  const { user, selectedProject, systemHealth, setActiveScreen, logout } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Authenticated user's actual name or fallback
  const displayName = user?.name || (user?.email ? user.email.split('@')[0] : 'Developer');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setActiveScreen('search');
    }
  };

  return (
    <div className="w-full pb-6 border-b border-[#1F2428] flex flex-col lg:flex-row lg:items-center justify-between gap-5 font-mono select-none">
      {/* 1. Personalized Welcome Heading & Description */}
      <div className="min-w-0">
        <div className="flex items-center flex-wrap gap-2.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7FF] whitespace-nowrap">
            Welcome back, <span className="text-[#80E6AE]">{displayName}</span> 👋
          </h1>
          {selectedProject && (
            <div className="hidden sm:inline-flex items-center gap-1.5 shrink-0">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[#80E6AE]/10 text-[#80E6AE] border border-[#80E6AE]/30 whitespace-nowrap">
                {selectedProject.name}
              </span>
              {selectedProject.name.toLowerCase().includes('core architecture') || selectedProject.name.toLowerCase().includes('sample') ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                  Sample Project
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 whitespace-nowrap">
                  User Repository
                </span>
              )}
            </div>
          )}
        </div>
        <p className="text-xs sm:text-sm text-[#94A3B8] mt-1 max-w-xl">
          Here is the real-time AST code intelligence, semantic memory, and security posture across your repositories.
        </p>
      </div>

      {/* 2. Global Search Field, Notifications, Refresh & User Avatar */}
      <div className="flex items-center flex-wrap gap-3">
        {/* Global Search with Ctrl + K */}
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64 md:w-72">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#94A3B8]">
            <Search className="w-4 h-4 text-[#80E6AE]" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search symbols, files, AST..."
            className="w-full pl-9 pr-20 py-2 rounded-[4px] bg-[#111315] border border-[#1F2428] text-xs text-[#F5F7FF] placeholder-[#94A3B8] focus:outline-none focus:border-[#80E6AE] focus:ring-1 focus:ring-[#80E6AE]/30 transition-all shadow-inner"
          />
          <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-[10px] font-mono text-[#94A3B8]">
              Ctrl + K
            </kbd>
          </div>
        </form>

        {/* Refresh Button */}
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2.5 rounded-[4px] bg-[#111315] border border-[#1F2428] text-[#94A3B8] hover:text-[#80E6AE] hover:border-[#80E6AE]/30 transition-all cursor-pointer"
            title="Refresh database metrics"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#80E6AE]' : ''}`} />
          </button>
        )}

        {/* Notifications Icon with Badge */}
        <div className="relative">
          <button
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative p-2.5 rounded-[4px] bg-[#111315] border border-[#1F2428] text-[#94A3B8] hover:text-[#F5F7FF] hover:border-[#80E6AE]/30 transition-all cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#80E6AE] shadow-[0_0_8px_#80E6AE]" />
          </button>

          {/* Notifications Dropdown */}
          {notificationsOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 rounded-[4px] bg-[#111315] border border-white/[0.12] p-3 shadow-2xl z-50 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#1F2428] mb-2 font-semibold text-white">
                <span>System Notifications</span>
                <span className="text-[10px] text-[#00E89A]">All Systems Normal</span>
              </div>
              <div className="space-y-2 text-[11px] text-[#94A3B8]">
                <div className="p-2 rounded-lg bg-white/[0.02] border border-[#1F2428]">
                  <p className="text-white font-medium">Tree-sitter AST Ready</p>
                  <p className="text-[10px]">Multi-language parsing operational for Python, TS, JS, Java, C, C++, SQL.</p>
                </div>
                <div className="p-2 rounded-lg bg-white/[0.02] border border-[#1F2428]">
                  <p className="text-white font-medium">
                    Storage Engine: {(systemHealth?.database?.engine || 'sqlite').toUpperCase()}
                  </p>
                  <p className="text-[10px]">
                    {systemHealth?.database?.pgvector_enabled
                      ? 'PostgreSQL pgvector similarity active.'
                      : 'SQLite local persistence with deterministic vector cosine fallback active.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Avatar & Dropdown */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center space-x-2 pl-1.5 pr-2.5 py-1 rounded-[4px] bg-[#111315] border border-[#1F2428] hover:border-[#80E6AE]/40 transition-all cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#80E6AE] to-[#7DD3FC] flex items-center justify-center text-xs font-bold text-[#000000]">
              {displayName.substring(0, 2).toUpperCase()}
            </div>
            <span className="hidden sm:inline text-xs font-medium text-white truncate max-w-[100px]">
              {displayName}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 rounded-[4px] bg-[#111315] border border-white/[0.12] p-1.5 shadow-2xl z-50 text-xs">
              <div className="px-3 py-2 border-b border-[#1F2428] mb-1">
                <p className="font-semibold text-white truncate">{displayName}</p>
                <p className="text-[10px] text-[#94A3B8] truncate">{user?.email || 'dev@codebase.ai'}</p>
              </div>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  setActiveScreen('settings');
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg text-[#F5F7FF] hover:bg-white/[0.06] flex items-center space-x-2"
              >
                <SettingsIcon className="w-3.5 h-3.5 text-[#80E6AE]" />
                <span>Account Settings</span>
              </button>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center space-x-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
