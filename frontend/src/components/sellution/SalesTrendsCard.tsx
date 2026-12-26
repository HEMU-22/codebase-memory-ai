import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface HeatmapCell {
  day: string;
  time: string;
  value: number;
}

export const SalesTrendsCard: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState('Month');
  const [monthDropdownOpen, setMonthDropdownOpen] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const times = ['8 am', '12 am', '2 pm', '4 pm', '6 pm'];

  // Realistic sample heatmap data matrix (5 rows x 7 cols)
  // Values categorized into 4 purple tiers: >1000, >500, >200, >100
  const matrix: number[][] = [
    // 8 am
    [120, 240, 680, 540, 720, 310, 150],
    // 12 am (noon)
    [320, 590, 1120, 1340, 890, 640, 420],
    // 2 pm
    [480, 890, 1240, 1480, 1190, 980, 560],
    // 4 pm
    [260, 620, 940, 1080, 820, 710, 380],
    // 6 pm
    [180, 340, 510, 680, 590, 430, 210],
  ];

  const getTierColor = (val: number) => {
    if (val > 1000) return 'bg-[#D4C8FF] text-[#0E0717]'; // Lightest lavender
    if (val > 500) return 'bg-[#9F6BDE] text-white'; // Medium purple
    if (val > 200) return 'bg-[#562E8A] text-white/80'; // Deep purple
    return 'bg-white/[0.05] text-[#A198BA]/40'; // Very dark, nearly invisible
  };

  return (
    <div className="relative rounded-[20px] bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-between font-['Outfit']">
      {/* Top Header: Title + Month Dropdown */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-semibold text-white tracking-tight">Sales Trends</h2>

        {/* Month Dropdown */}
        <div className="relative">
          <button
            onClick={() => setMonthDropdownOpen(!monthDropdownOpen)}
            className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
          >
            <span>{selectedMonth}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {monthDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-32 rounded-xl bg-[#170E28]/95 border border-white/[0.1] shadow-2xl p-1 z-40 backdrop-blur-xl">
              {['February', 'January', 'December', 'November'].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setSelectedMonth(m);
                    setMonthDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-colors"
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Heatmap Grid (Horizontally scrollable on mobile) */}
      <div className="w-full overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-white/10">
        <div className="min-w-[320px]">
          {/* Day Headers (Sun - Sat) */}
          <div className="grid grid-cols-8 gap-2 mb-2 text-center">
            <div className="text-[11px] text-[#A198BA] font-medium" />
            {days.map((day) => (
              <div key={day} className="text-[11px] text-[#A198BA] font-medium">
                {day}
              </div>
            ))}
          </div>

          {/* Time Rows & Cells */}
          <div className="space-y-2">
            {times.map((time, rowIdx) => (
              <div key={time} className="grid grid-cols-8 gap-2 items-center">
                {/* Time Label on Left */}
                <div className="text-[10px] text-[#A198BA] font-medium whitespace-nowrap text-right pr-2">
                  {time}
                </div>

                {/* 7 Columns of Cells */}
                {days.map((day, colIdx) => {
                  const val = matrix[rowIdx][colIdx];
                  const tierClass = getTierColor(val);

                  return (
                    <div
                      key={day}
                      onMouseEnter={() => setHoveredCell({ day, time, value: val })}
                      onMouseLeave={() => setHoveredCell(null)}
                      className={`relative aspect-square rounded-lg flex items-center justify-center cursor-pointer transition-all duration-150 hover:scale-110 hover:shadow-[0_0_12px_rgba(197,132,254,0.4)] ${tierClass}`}
                    >
                      {/* Cell Value on Hover */}
                      <span className="text-[10px] font-semibold opacity-0 hover:opacity-100 transition-opacity">
                        {val > 999 ? `${(val / 1000).toFixed(1)}k` : val}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hover Info Tooltip Bar */}
      <div className="h-6 flex items-center justify-between text-xs my-2 text-[#A198BA]">
        {hoveredCell ? (
          <span className="text-white font-medium">
            {hoveredCell.day} at {hoveredCell.time} —{' '}
            <span className="text-[#00E890]">${hoveredCell.value.toLocaleString()}</span> sales
          </span>
        ) : (
          <span className="text-[11px] text-[#A198BA]/70">Hover over any cell to inspect peak volume</span>
        )}
      </div>

      {/* Legend Below Heatmap Grid: Four tiers */}
      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between flex-wrap gap-2 text-[11px] text-[#A198BA]">
        <span className="text-xs font-medium text-white/80">Activity Volume</span>
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded bg-white/[0.05] border border-white/[0.08]" />
            <span>&lt;100</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded bg-[#562E8A]" />
            <span>&gt;200</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded bg-[#9F6BDE]" />
            <span>&gt;500</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded bg-[#D4C8FF]" />
            <span className="text-white font-medium">&gt;1000</span>
          </div>
        </div>
      </div>
    </div>
  );
};
