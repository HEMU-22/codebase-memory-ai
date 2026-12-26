import React, { useState, useEffect, useMemo } from 'react';
import {
  PieChart as PieIcon,
  Code2,
  GitBranch,
  Layers,
  FileCode,
  UploadCloud,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { FileItemResponse, SymbolItemResponse, ProjectMemoryResponse } from '../../types/api';

const LANGUAGE_COLORS: Record<string, string> = {
  python: '#38BDF8', // Sky / Cyan
  typescript: '#3B82F6', // Blue
  javascript: '#F59E0B', // Amber
  tsx: '#6366F1', // Indigo
  jsx: '#EC4899', // Pink
  html: '#F97316', // Orange
  css: '#A855F7', // Purple
  sql: '#10B981', // Emerald
  json: '#94A3B8', // Slate
  rust: '#EF4444', // Red
  go: '#06B6D4', // Cyan
  cpp: '#3B82F6',
  c: '#64748B',
  markdown: '#8B5CF6',
  other: '#64748B',
};

export const CodebaseInsightsCard: React.FC = () => {
  const { selectedProject, setActiveScreen } = useApp();
  const [files, setFiles] = useState<FileItemResponse[]>([]);
  const [symbols, setSymbols] = useState<SymbolItemResponse[]>([]);
  const [memory, setMemory] = useState<ProjectMemoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hoveredLanguage, setHoveredLanguage] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProject) {
      setFiles([]);
      setSymbols([]);
      setMemory(null);
      return;
    }

    let isMounted = true;
    const fetchInsights = async () => {
      setIsLoading(true);
      try {
        const [filesRes, symbolsRes, memRes] = await Promise.allSettled([
          apiClient.getProjectFiles(selectedProject.id, { limit: 100 }),
          apiClient.getProjectSymbols(selectedProject.id, { limit: 100 }),
          apiClient.getProjectMemory(selectedProject.id),
        ]);

        if (isMounted) {
          if (filesRes.status === 'fulfilled' && filesRes.value.success && filesRes.value.data) {
            setFiles(filesRes.value.data.items || []);
          } else {
            setFiles([]);
          }

          if (symbolsRes.status === 'fulfilled' && symbolsRes.value.success && symbolsRes.value.data) {
            setSymbols(symbolsRes.value.data.items || []);
          } else {
            setSymbols([]);
          }

          if (memRes.status === 'fulfilled' && memRes.value.success && memRes.value.data) {
            setMemory(memRes.value.data);
          } else {
            setMemory(null);
          }
        }
      } catch (err) {
        console.error('Failed to load codebase insights:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchInsights();
    return () => {
      isMounted = false;
    };
  }, [selectedProject?.id]);

  // Aggregate language distribution
  const languageStats = useMemo(() => {
    if (!files || files.length === 0) return [];

    const counts: Record<string, number> = {};
    let total = 0;

    files.forEach((file) => {
      const rawLang = (file.language || file.extension || 'other').toLowerCase().replace(/^\./, '');
      const normalizedLang =
        rawLang === 'py'
          ? 'python'
          : rawLang === 'ts'
          ? 'typescript'
          : rawLang === 'js'
          ? 'javascript'
          : rawLang;

      counts[normalizedLang] = (counts[normalizedLang] || 0) + 1;
      total += 1;
    });

    return Object.entries(counts)
      .map(([lang, count]) => ({
        language: lang,
        count,
        percentage: Math.round((count / total) * 100),
        color: LANGUAGE_COLORS[lang] || LANGUAGE_COLORS.other,
      }))
      .sort((a, b) => b.count - a.count);
  }, [files]);

  // Structural counts
  const totalLines = useMemo(() => {
    return files.reduce((acc, f) => acc + (f.line_count || 0), 0);
  }, [files]);

  const functionsCount = useMemo(() => {
    const fromSymbols = symbols.filter(
      (s) => s.kind === 'function' || s.kind === 'method'
    ).length;
    return fromSymbols > 0 ? fromSymbols : memory?.total_symbols_extracted || 0;
  }, [symbols, memory]);

  const classesCount = useMemo(() => {
    return symbols.filter((s) => s.kind === 'class' || s.kind === 'interface').length;
  }, [symbols]);

  const relationshipsCount = memory?.total_relationships || 0;

  // SVG Donut calculation
  const donutSegments = useMemo(() => {
    if (languageStats.length === 0) return [];
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    let accumulatedAngle = 0;

    return languageStats.map((stat) => {
      const strokeDash = (stat.percentage / 100) * circumference;
      const strokeDashoffset = -accumulatedAngle;
      accumulatedAngle += strokeDash;
      return {
        ...stat,
        strokeDash: `${strokeDash} ${circumference}`,
        strokeDashoffset,
      };
    });
  }, [languageStats]);

  return (
    <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115]/95 via-[#111315] to-[#0A0A0A] border border-[#1F2428] p-6 shadow-xl  relative overflow-hidden flex flex-col justify-between">
      {/* Background glow */}
      <div className="absolute -top-10 -left-10 w-44 h-44 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Card Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#1F2428] mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
            <PieIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white tracking-wide">Codebase Insights</h3>
            <p className="text-[11px] text-slate-400">Real AST distribution & structural metrics</p>
          </div>
        </div>

        {selectedProject && (
          <span className="text-[11px] font-mono text-slate-400 bg-[#091424] px-2.5 py-1 rounded-md border border-[#162945]">
            {files.length} indexed {files.length === 1 ? 'file' : 'files'}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
          <span className="text-xs">Analyzing AST symbols and languages...</span>
        </div>
      ) : !selectedProject || files.length === 0 ? (
        /* Empty State */
        <div className="py-12 flex flex-col items-center justify-center text-center px-4">
          <div className="w-12 h-12 rounded-[4px] bg-slate-800/60 border border-slate-700/60 flex items-center justify-center text-slate-400 mb-3">
            <FileCode className="w-6 h-6 text-slate-400" />
          </div>
          <h4 className="text-sm font-medium text-slate-200">No Codebase Files Indexed</h4>
          <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
            {selectedProject
              ? 'Upload source code files or a repository archive to extract real language metrics and AST symbols.'
              : 'Select or create a project to explore its structural intelligence.'}
          </p>
          <button
            onClick={() => setActiveScreen('upload')}
            className="mt-4 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-medium hover:bg-cyan-500/20 transition-all"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload Repository</span>
          </button>
        </div>
      ) : (
        /* Real Insights Content */
        <div className="space-y-6">
          {/* Donut Chart & Legend Row */}
          <div className="flex flex-col sm:flex-row items-center justify-around gap-6">
            {/* SVG Donut */}
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                {/* Background Ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="#12233B"
                  strokeWidth="10"
                />
                {/* Segments */}
                {donutSegments.map((seg, idx) => (
                  <circle
                    key={idx}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="10"
                    strokeDasharray={seg.strokeDash}
                    strokeDashoffset={seg.strokeDashoffset}
                    strokeLinecap="round"
                    className="transition-all duration-300 cursor-pointer hover:opacity-80"
                    onMouseEnter={() => setHoveredLanguage(seg.language)}
                    onMouseLeave={() => setHoveredLanguage(null)}
                  />
                ))}
              </svg>

              {/* Center Stat */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-xs font-mono font-bold text-white uppercase">
                  {hoveredLanguage || languageStats[0]?.language || 'Files'}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {hoveredLanguage
                    ? `${languageStats.find((l) => l.language === hoveredLanguage)?.percentage}%`
                    : `${files.length} total`}
                </span>
              </div>
            </div>

            {/* Language Legend */}
            <div className="flex-1 w-full max-w-[200px] space-y-2">
              {languageStats.slice(0, 4).map((stat) => (
                <div
                  key={stat.language}
                  onMouseEnter={() => setHoveredLanguage(stat.language)}
                  onMouseLeave={() => setHoveredLanguage(null)}
                  className={`flex items-center justify-between text-xs px-2 py-1 rounded transition-colors ${
                    hoveredLanguage === stat.language ? 'bg-[#152B47]' : 'hover:bg-[#0E1E34]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: stat.color }}
                    />
                    <span className="capitalize text-slate-300 font-medium">{stat.language}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-slate-400">{stat.count}</span>
                    <span className="text-cyan-400 font-semibold">{stat.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Structural Metrics Mini-Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#1F2428]">
            <div className="p-2.5 rounded-[4px] bg-[#091526]/80 border border-[#152844] text-center">
              <div className="flex items-center justify-center text-cyan-400 mb-1">
                <Code2 className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-white font-mono block">
                {functionsCount}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Functions</span>
            </div>

            <div className="p-2.5 rounded-[4px] bg-[#091526]/80 border border-[#152844] text-center">
              <div className="flex items-center justify-center text-blue-400 mb-1">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-white font-mono block">
                {classesCount}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Classes</span>
            </div>

            <div className="p-2.5 rounded-[4px] bg-[#091526]/80 border border-[#152844] text-center">
              <div className="flex items-center justify-center text-indigo-400 mb-1">
                <GitBranch className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-white font-mono block">
                {relationshipsCount}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Call Edges</span>
            </div>

            <div className="p-2.5 rounded-[4px] bg-[#091526]/80 border border-[#152844] text-center">
              <div className="flex items-center justify-center text-emerald-400 mb-1">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-white font-mono block">
                {totalLines > 0 ? totalLines.toLocaleString() : 'N/A'}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Total LOC</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
