import React, { useState } from 'react';
import { Search, SlidersHorizontal, Download, Check } from 'lucide-react';

interface PageHeaderProps {
  onSearch?: (query: string) => void;
  onFilterClick?: () => void;
  onDownloadReport?: () => void;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  onSearch,
  onFilterClick,
  onDownloadReport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    if (onSearch) onSearch(e.target.value);
  };

  const handleDownload = () => {
    if (onDownloadReport) onDownloadReport();
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2400);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 font-['Outfit']">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Dashboard
        </h1>
      </div>

      {/* Action Controls: Search, Filter, Download report */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search Input with ⌘ + Space Hint */}
        <div className="relative flex-1 sm:w-72 md:w-80">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A198BA]">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search"
            className="w-full pl-9 pr-24 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-sm text-white placeholder-[#A198BA] focus:outline-none focus:border-[#C584FE]/50 focus:ring-1 focus:ring-[#C584FE]/30 transition-all backdrop-blur-md shadow-sm"
          />
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
            <kbd className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.1] text-[10px] font-mono text-[#D4C8FF]/70">
              ⌘ + Space
            </kbd>
          </div>
        </div>

        {/* Filter Icon Button */}
        <button
          onClick={onFilterClick}
          className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-[#D4C8FF]/80 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer backdrop-blur-md"
          title="Filter metrics"
          aria-label="Filter metrics"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {/* Download Report Button (Dark glass with 1px border) */}
        <button
          onClick={handleDownload}
          className="px-4 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] text-sm font-medium text-white transition-all cursor-pointer backdrop-blur-md flex items-center space-x-2 shadow-sm active:scale-95"
        >
          {downloadSuccess ? (
            <>
              <Check className="w-4 h-4 text-[#00E890]" />
              <span className="text-[#00E890]">Report Exported</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4 text-[#D4C8FF]" />
              <span>Download report</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
