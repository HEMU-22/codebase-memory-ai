import React from 'react';
import { ArrowUpRight, ArrowUp } from 'lucide-react';

export const ResultsCard: React.FC = () => {
  // 12-segment semicircle gauge geometry
  // Semicircle spans 180 degrees from -180 deg (left) to 0 deg (right)
  const totalSegments = 12;
  const filledCount = 9; // 9 active segments, 3 unfilled segments

  const segmentColors = [
    '#00E890', // 1: Mint green
    '#05F29B', // 2: Mint green
    '#10B981', // 3: Medium emerald
    '#059669', // 4: Deep green
    '#34D399', // 5: Green
    '#84CC16', // 6: Lime-yellow transition
    '#FBBF24', // 7: Yellow
    '#FDE68A', // 8: Light yellow
    '#FFF3B0', // 9: Pale yellow
    'rgba(197, 132, 254, 0.15)', // 10: Unfilled dim grey-purple
    'rgba(197, 132, 254, 0.15)', // 11: Unfilled dim grey-purple
    'rgba(197, 132, 254, 0.15)', // 12: Unfilled dim grey-purple
  ];

  // Calculate coordinates for 12 segments along an arc
  const radius = 80;
  const centerX = 110;
  const centerY = 95;

  const segments = Array.from({ length: totalSegments }, (_, i) => {
    // Angle in radians from Math.PI (180 deg) to 0 (0 deg)
    const angle = Math.PI - (i / (totalSegments - 1)) * Math.PI;
    const x = centerX + radius * Math.cos(angle);
    const y = centerY - radius * Math.sin(angle);
    // Rotation so the segment pill points outward
    const rotDeg = 90 - (angle * 180) / Math.PI;

    return {
      x,
      y,
      rotDeg,
      color: segmentColors[i],
      isFilled: i < filledCount,
    };
  });

  return (
    <div className="relative rounded-[20px] bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-between font-['Outfit']">
      {/* Top Header: Title + Top-Right Diagonal Arrow Button */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xl font-semibold text-white tracking-tight">Results</h2>

        {/* Diagonal Arrow Icon Button */}
        <button
          className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[#D4C8FF] hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
          title="View detailed results"
          aria-label="View detailed results"
        >
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>

      {/* Semicircle Gauge Center Stage */}
      <div className="relative w-full flex flex-col items-center justify-center my-1">
        {/* SVG Gauge with 12 Rounded Segments */}
        <svg viewBox="0 0 220 120" className="w-56 h-32 overflow-visible select-none">
          <defs>
            <filter id="segmentGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {segments.map((seg, idx) => (
            <g
              key={idx}
              transform={`translate(${seg.x}, ${seg.y}) rotate(${seg.rotDeg})`}
              filter={seg.isFilled ? 'url(#segmentGlow)' : undefined}
            >
              {/* Rounded capsule segment */}
              <rect
                x="-4"
                y="-13"
                width="8"
                height="26"
                rx="4"
                ry="4"
                fill={seg.color}
                className="transition-all duration-300 hover:scale-110"
              />
            </g>
          ))}
        </svg>

        {/* Center Inside Gauge: $16,000 Large White + Total profit */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-center pointer-events-none">
          <span className="block text-3xl font-bold tracking-tight text-white">
            $16,000
          </span>
          <span className="block text-xs uppercase tracking-wider text-[#A198BA] font-medium mt-0.5">
            Total profit
          </span>
        </div>
      </div>

      {/* Footer Pill: Green ↑ 5.96% Badge + Description Note */}
      <div className="pt-3 border-t border-white/[0.06] flex items-center space-x-2.5">
        {/* Green Badge */}
        <span className="inline-flex items-center space-x-0.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-[#00E890]/15 text-[#00E890] border border-[#00E890]/30 shrink-0">
          <ArrowUp className="w-3 h-3" />
          <span>5.96%</span>
        </span>

        {/* Informative text */}
        <p className="text-[11px] text-[#A198BA] leading-tight">
          Your profit have increased by <strong className="text-white font-medium">$900</strong> in the last month
        </p>
      </div>
    </div>
  );
};
