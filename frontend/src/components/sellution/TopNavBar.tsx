import React, { useState } from 'react';
import { Mail, Bell, ChevronDown, Menu, X } from 'lucide-react';

interface TopNavBarProps {
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeTab = 'Dashboard',
  onTabChange,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const tabs = [
    { id: 'Dashboard', label: 'Dashboard' },
    { id: 'Customers', label: 'Customers' },
    { id: 'Products', label: 'Products', hasDropdown: true },
    { id: 'Analytics', label: 'Analytics' },
    { id: 'Reports', label: 'Reports', badge: '12' },
  ];

  const handleTabClick = (tabId: string) => {
    if (onTabChange) onTabChange(tabId);
    if (tabId === 'Products') {
      setProductsOpen(!productsOpen);
    } else {
      setProductsOpen(false);
    }
  };

  return (
    <nav className="relative z-30 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between font-sans">
      {/* 1. Left: Hexagonal Cube Logo + "Sellution" Wordmark */}
      <div className="flex items-center space-x-3 cursor-pointer select-none">
        {/* Hexagonal Cube Icon with Green Gradient (#00E890) */}
        <div className="relative w-9 h-9 flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-9 h-9" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="cubeTop" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#34f5a9" />
                <stop offset="100%" stopColor="#00E890" />
              </linearGradient>
              <linearGradient id="cubeLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00E890" />
                <stop offset="100%" stopColor="#00a86b" />
              </linearGradient>
              <linearGradient id="cubeRight" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00c97d" />
                <stop offset="100%" stopColor="#007d4f" />
              </linearGradient>
              <filter id="cubeGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Isometric 3D Hex Cube */}
            <g filter="url(#cubeGlow)">
              {/* Top Face */}
              <polygon points="18,4 30,11 18,18 6,11" fill="url(#cubeTop)" />
              {/* Left Face */}
              <polygon points="6,11 18,18 18,32 6,25" fill="url(#cubeLeft)" />
              {/* Right Face */}
              <polygon points="18,18 30,11 30,25 18,32" fill="url(#cubeRight)" />
            </g>
          </svg>
        </div>

        {/* Wordmark */}
        <span className="text-xl font-bold tracking-tight text-white font-['Outfit']">
          Sellution
        </span>
      </div>

      {/* 2. Center: Pill-shaped Tab Group */}
      <div className="hidden lg:flex items-center bg-white/[0.04] border border-white/[0.08] p-1 rounded-full backdrop-blur-md shadow-inner">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <div key={tab.id} className="relative">
              <button
                onClick={() => handleTabClick(tab.id)}
                className={`relative px-4 py-1.5 rounded-full text-sm font-medium transition-all duration-200 flex items-center space-x-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#0E0717] font-semibold shadow-md'
                    : 'text-[#D4C8FF]/80 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span>{tab.label}</span>

                {/* Dropdown chevron for Products */}
                {tab.hasDropdown && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      productsOpen ? 'rotate-180 text-[#0E0717]' : 'text-[#D4C8FF]/60'
                    }`}
                  />
                )}

                {/* Green badge for Reports */}
                {tab.badge && (
                  <span className="bg-[#00E890] text-[#0E0717] text-[10px] font-bold px-1.5 py-0.2 rounded-full leading-tight shadow-sm">
                    {tab.badge}
                  </span>
                )}
              </button>

              {/* Products Submenu Dropdown */}
              {tab.hasDropdown && productsOpen && (
                <div className="absolute top-full mt-2 left-0 w-44 rounded-2xl bg-[#170E26]/95 border border-white/[0.1] shadow-2xl p-2 z-50 backdrop-blur-xl">
                  {['All Products', 'Categories', 'Inventory', 'Discounts'].map((item) => (
                    <button
                      key={item}
                      onClick={() => setProductsOpen(false)}
                      className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 3. Right: Mail, Bell, and User Profile Chip */}
      <div className="hidden md:flex items-center space-x-3">
        {/* Mail Button */}
        <button
          className="relative p-2.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#D4C8FF]/80 hover:text-white hover:bg-white/[0.08] transition-all"
          title="Messages"
          aria-label="Messages"
        >
          <Mail className="w-4 h-4" />
        </button>

        {/* Bell Button with Red Dot */}
        <button
          className="relative p-2.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#D4C8FF]/80 hover:text-white hover:bg-white/[0.08] transition-all"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
        </button>

        {/* User Chip */}
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center space-x-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] transition-all cursor-pointer"
          >
            {/* Avatar Placeholder: initials TD in lavender-purple gradient */}
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#6B3FA0] to-[#C584FE] flex items-center justify-center text-[11px] font-bold text-white shadow-sm">
              TD
            </div>

            <div className="text-left text-xs leading-tight">
              <span className="block font-semibold text-white">Tom Dawson</span>
              <span className="block text-[10px] text-[#A198BA]">@tom_dawson</span>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-[#D4C8FF]/60 transition-transform ${
                userMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* User Menu Dropdown */}
          {userMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-[#170E26]/95 border border-white/[0.1] shadow-2xl p-2 z-50 backdrop-blur-xl">
              <div className="px-3 py-2 border-b border-white/[0.06] mb-1">
                <p className="text-xs font-semibold text-white">Tom Dawson</p>
                <p className="text-[10px] text-[#A198BA]">tom.dawson@sellution.io</p>
              </div>
              <button
                onClick={() => setUserMenuOpen(false)}
                className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                Profile Settings
              </button>
              <button
                onClick={() => setUserMenuOpen(false)}
                className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                Billing & Teams
              </button>
              <button
                onClick={() => setUserMenuOpen(false)}
                className="w-full text-left px-3 py-1.5 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Hamburger Toggle */}
      <div className="flex md:hidden items-center space-x-2">
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-white"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Collapsible Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="absolute top-full left-4 right-4 mt-2 p-4 rounded-3xl bg-[#140A22]/95 border border-white/[0.1] shadow-2xl z-50 backdrop-blur-2xl md:hidden space-y-3">
          <div className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  handleTabClick(tab.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between ${
                  activeTab === tab.id
                    ? 'bg-white text-[#0E0717] font-semibold'
                    : 'text-[#D4C8FF] hover:bg-white/[0.05]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="bg-[#00E890] text-[#0E0717] text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#6B3FA0] to-[#C584FE] flex items-center justify-center text-xs font-bold text-white">
                TD
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Tom Dawson</p>
                <p className="text-[10px] text-[#A198BA]">@tom_dawson</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button className="p-2 rounded-full bg-white/[0.04] border border-white/[0.08] text-white">
                <Mail className="w-4 h-4" />
              </button>
              <button className="p-2 rounded-full bg-white/[0.04] border border-white/[0.08] text-white relative">
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};
