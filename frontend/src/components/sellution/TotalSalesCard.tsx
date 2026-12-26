import React, { useState, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';

type Timeframe = '1 year' | '6 month' | '3 month' | '1 month';

interface SalesPoint {
  label: string;
  projected: number;
  actual: number;
  dateStr: string;
}

const mockDataMap: Record<Timeframe, { points: SalesPoint[]; total: string }> = {
  '1 year': {
    points: [
      { label: 'Jan', projected: 8200, actual: 7100, dateStr: '15 Jan, 2025' },
      { label: 'Mar', projected: 9500, actual: 8800, dateStr: '15 Mar, 2025' },
      { label: 'May', projected: 11200, actual: 10400, dateStr: '15 May, 2025' },
      { label: 'Jul', projected: 12400, actual: 11100, dateStr: '15 Jul, 2025' },
      { label: 'Sep', projected: 13900, actual: 12800, dateStr: '15 Sep, 2025' },
      { label: 'Nov', projected: 14500, actual: 10200, dateStr: '8 Feb, 2025' },
    ],
    total: '$148,200',
  },
  '6 month': {
    points: [
      { label: 'Jul', projected: 6200, actual: 5100, dateStr: '12 Jul, 2024' },
      { label: 'Aug', projected: 7800, actual: 6900, dateStr: '18 Aug, 2024' },
      { label: 'Sep', projected: 9400, actual: 8800, dateStr: '22 Sep, 2024' },
      { label: 'Oct', projected: 11100, actual: 12400, dateStr: '14 Oct, 2024' },
      { label: 'Nov', projected: 12800, actual: 11600, dateStr: '26 Nov, 2024' },
      { label: 'Dec', projected: 14500, actual: 10200, dateStr: '8 Feb, 2025' },
    ],
    total: '$72,500',
  },
  '3 month': {
    points: [
      { label: 'Dec', projected: 10200, actual: 9400, dateStr: '10 Dec, 2024' },
      { label: 'Jan', projected: 12600, actual: 11800, dateStr: '15 Jan, 2025' },
      { label: 'Feb', projected: 14500, actual: 10200, dateStr: '8 Feb, 2025' },
    ],
    total: '$31,400',
  },
  '1 month': {
    points: [
      { label: 'Week 1', projected: 3100, actual: 2800, dateStr: '1 Feb, 2025' },
      { label: 'Week 2', projected: 7200, actual: 6100, dateStr: '8 Feb, 2025' },
      { label: 'Week 3', projected: 10800, actual: 9500, dateStr: '15 Feb, 2025' },
      { label: 'Week 4', projected: 14500, actual: 10200, dateStr: '22 Feb, 2025' },
    ],
    total: '$28,600',
  },
};

export const TotalSalesCard: React.FC = () => {
  const [timeframe, setTimeframe] = useState<Timeframe>('6 month');
  const [hoverIndex, setHoverIndex] = useState<number | null>(5); // Default hover point on last point (8 Feb, 2025)
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const timeframes: Timeframe[] = ['1 year', '6 month', '3 month', '1 month'];
  const activeData = mockDataMap[timeframe];
  const points = activeData.points;

  // Chart coordinate mapping
  const chartWidth = 560;
  const chartHeight = 220;
  const paddingLeft = 45;
  const paddingRight = 20;
  const paddingTop = 25;
  const paddingBottom = 35;

  const yMax = 16000;
  const yMin = 0;

  const getX = (idx: number) => {
    const usableWidth = chartWidth - paddingLeft - paddingRight;
    return paddingLeft + (idx / (points.length - 1)) * usableWidth;
  };

  const getY = (val: number) => {
    const usableHeight = chartHeight - paddingTop - paddingBottom;
    const ratio = (val - yMin) / (yMax - yMin);
    return chartHeight - paddingBottom - ratio * usableHeight;
  };

  // Generate SVG path curves (cubic bezier smoothing)
  const generateSmoothPath = (type: 'projected' | 'actual') => {
    if (points.length === 0) return '';
    const coords = points.map((p, idx) => ({
      x: getX(idx),
      y: getY(type === 'projected' ? p.projected : p.actual),
    }));

    let path = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i === 0 ? 0 : i - 1];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return path;
  };

  const projectedPath = generateSmoothPath('projected');
  const actualPath = generateSmoothPath('actual');

  // Closed area path for green actual revenue gradient fill
  const actualAreaPath = `${actualPath} L ${getX(points.length - 1)} ${chartHeight - paddingBottom} L ${getX(0)} ${chartHeight - paddingBottom} Z`;

  // Handle Mouse Over SVG
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const relativeX = (mouseX / rect.width) * chartWidth;

    let closestIdx = 0;
    let minDiff = Infinity;
    points.forEach((_, idx) => {
      const px = getX(idx);
      const diff = Math.abs(px - relativeX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoverIndex(closestIdx);
    setMousePos({ x: mouseX, y: mouseY });
  };

  const currentHoverPoint = hoverIndex !== null ? points[hoverIndex] : points[points.length - 1];
  const activeX = hoverIndex !== null ? getX(hoverIndex) : getX(points.length - 1);
  const activeProjectedY = currentHoverPoint ? getY(currentHoverPoint.projected) : 0;
  const activeActualY = currentHoverPoint ? getY(currentHoverPoint.actual) : 0;

  return (
    <div
      ref={containerRef}
      className="relative rounded-[20px] bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl p-6 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-between font-['Outfit'] overflow-hidden transition-all duration-300"
    >
      {/* Top Card Header: Title + Segmented Timeframe Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <h2 className="text-xl font-semibold text-white tracking-tight">Total Sales</h2>

        {/* Segmented Toggle: 1 year | 6 month | 3 month | 1 month */}
        <div className="flex items-center bg-white/[0.04] border border-white/[0.08] p-1 rounded-xl">
          {timeframes.map((tf) => (
            <button
              key={tf}
              onClick={() => {
                setTimeframe(tf);
                setHoverIndex(mockDataMap[tf].points.length - 1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                timeframe === tf
                  ? 'bg-white/[0.12] text-white shadow-sm font-semibold'
                  : 'text-[#A198BA] hover:text-[#D4C8FF]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* SVG Interactive Line Chart */}
      <div className="relative w-full h-[240px] flex items-center justify-center">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-full overflow-visible select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(points.length - 1)}
        >
          <defs>
            {/* Green Gradient Fill for Actual Revenue */}
            <linearGradient id="actualGreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#00E890" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#00E890" stopOpacity="0.0" />
            </linearGradient>

            {/* Glowing Drop Shadow for Lines */}
            <filter id="purpleGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="greenGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Horizontal Gridlines & Y-Axis Labels ($1k, $5k, $10k, $15k) */}
          {[1000, 5000, 10000, 15000].map((val) => {
            const y = getY(val);
            return (
              <g key={val}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={chartWidth - paddingRight}
                  y2={y}
                  stroke="rgba(255, 255, 255, 0.06)"
                  strokeDasharray="4 4"
                />
                <text
                  x={paddingLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#A198BA"
                  fontSize="10"
                  fontFamily="Outfit"
                >
                  ${val >= 1000 ? `${val / 1000}k` : val}
                </text>
              </g>
            );
          })}

          {/* X-Axis Labels */}
          {points.map((pt, idx) => (
            <text
              key={pt.label}
              x={getX(idx)}
              y={chartHeight - 12}
              textAnchor="middle"
              fill={idx === hoverIndex ? '#FFFFFF' : '#A198BA'}
              fontSize="11"
              fontWeight={idx === hoverIndex ? '600' : '400'}
              fontFamily="Outfit"
            >
              {pt.label}
            </text>
          ))}

          {/* Actual Revenue Gradient Area Fill */}
          <path d={actualAreaPath} fill="url(#actualGreenGrad)" />

          {/* Series 1: Projected Revenue (Purple #C584FE) */}
          <path
            d={projectedPath}
            fill="none"
            stroke="#C584FE"
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#purpleGlow)"
          />

          {/* Series 2: Actual Revenue (Green #00E890) */}
          <path
            d={actualPath}
            fill="none"
            stroke="#00E890"
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#greenGlow)"
          />

          {/* Vertical Crosshair Line at Hovered Point */}
          {currentHoverPoint && (
            <line
              x1={activeX}
              y1={paddingTop}
              x2={activeX}
              y2={chartHeight - paddingBottom}
              stroke="#D4C8FF"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.85"
            />
          )}

          {/* Glowing Dots at Active Hover Point */}
          {currentHoverPoint && (
            <>
              {/* Projected Revenue Dot (Purple) */}
              <circle cx={activeX} cy={activeProjectedY} r="7" fill="#C584FE" opacity="0.25" />
              <circle
                cx={activeX}
                cy={activeProjectedY}
                r="4.5"
                fill="#C584FE"
                stroke="#0E0717"
                strokeWidth="2"
              />

              {/* Actual Revenue Dot (Green) */}
              <circle cx={activeX} cy={activeActualY} r="7" fill="#00E890" opacity="0.3" />
              <circle
                cx={activeX}
                cy={activeActualY}
                r="4.5"
                fill="#00E890"
                stroke="#0E0717"
                strokeWidth="2"
              />
            </>
          )}
        </svg>

        {/* Hover Tooltip Card: Date with Arrow, Projected $, Actual $ */}
        {currentHoverPoint && (
          <div
            className="absolute pointer-events-none z-30 transition-all duration-150 ease-out"
            style={{
              left: mousePos
                ? `${Math.max(10, Math.min(mousePos.x - 70, (containerRef.current?.clientWidth || 500) - 170))}px`
                : `${(activeX / chartWidth) * 100}%`,
              top: '12px',
            }}
          >
            <div className="rounded-xl bg-[#170E28]/95 border border-white/[0.12] p-3 shadow-2xl backdrop-blur-xl space-y-1.5 min-w-[150px]">
              {/* Date Header with Arrow Icon */}
              <div className="flex items-center justify-between text-[11px] text-[#A198BA] border-b border-white/[0.08] pb-1">
                <span>{currentHoverPoint.dateStr}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#00E890]" />
              </div>

              {/* Projected Revenue Value */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C584FE] shadow-[0_0_6px_#C584FE]" />
                  <span className="text-[#A198BA] text-[11px]">Projected</span>
                </div>
                <span className="font-semibold text-white">
                  ${currentHoverPoint.projected.toLocaleString()}.00
                </span>
              </div>

              {/* Actual Revenue Value */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00E890] shadow-[0_0_6px_#00E890]" />
                  <span className="text-[#A198BA] text-[11px]">Actual</span>
                </div>
                <span className="font-semibold text-[#00E890]">
                  ${currentHoverPoint.actual.toLocaleString()}.00
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer: Total Sales in Timeframe + Legend */}
      <div className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-white font-medium">
          <span className="text-[#A198BA]">Total sales in {timeframe}: </span>
          <span className="font-semibold text-white">{activeData.total}</span>
        </div>

        {/* Legend */}
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C584FE]" />
            <span className="text-[#A198BA] text-xs">Projected Revenue</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00E890]" />
            <span className="text-[#A198BA] text-xs">Actual Revenue</span>
          </div>
        </div>
      </div>
    </div>
  );
};
