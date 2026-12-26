import React, { useEffect, useRef, useState } from 'react';
import {
  Globe2,
  ShieldCheck,
  AlertTriangle,
  Activity,
  FileCode2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import {
  BugDetectionResponse,
  ProjectMemoryResponse,
  FileItemResponse,
} from '../../types/api';

interface CodeHealthPayload {
  project_id: string;
  maintainability_index: number;
  total_files: number;
  total_lines: number;
  complex_functions: any[];
  potential_duplicate_symbols: any[];
  security_issue_count: number;
  test_coverage_percentage: number | null;
  coverage_available: boolean;
  recommendations: string[];
}

export const AegisCyberneticSection: React.FC = () => {
  const { selectedProject, systemHealth, setActiveScreen } = useApp();
  const globeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Real persisted telemetry state
  const [healthMetrics, setHealthMetrics] = useState<CodeHealthPayload | null>(null);
  const [bugReport, setBugReport] = useState<BugDetectionResponse | null>(null);
  const [memoryStats, setMemoryStats] = useState<ProjectMemoryResponse | null>(null);
  const [projectFiles, setProjectFiles] = useState<FileItemResponse[]>([]);
  const [dbLatency, setDbLatency] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Fetch genuine persisted metrics whenever selectedProject changes
  useEffect(() => {
    let isMounted = true;
    const fetchTelemetry = async () => {
      if (!selectedProject?.id) {
        setHealthMetrics(null);
        setBugReport(null);
        setMemoryStats(null);
        setProjectFiles([]);
        return;
      }
      setIsLoading(true);
      try {
        const [healthRes, bugRes, memRes, filesRes, sysRes] = await Promise.allSettled([
          apiClient.getCodeHealth(selectedProject.id),
          apiClient.getBugReport(selectedProject.id),
          apiClient.getProjectMemory(selectedProject.id),
          apiClient.getProjectFiles(selectedProject.id, { limit: 20 }),
          apiClient.getHealth(),
        ]);

        if (!isMounted) return;

        if (healthRes.status === 'fulfilled' && healthRes.value?.success && healthRes.value?.data) {
          setHealthMetrics(healthRes.value.data);
        } else {
          setHealthMetrics(null);
        }

        if (bugRes.status === 'fulfilled' && bugRes.value?.success && bugRes.value?.data) {
          setBugReport(bugRes.value.data);
        } else {
          setBugReport(null);
        }

        if (memRes.status === 'fulfilled' && memRes.value?.success && memRes.value?.data) {
          setMemoryStats(memRes.value.data);
        } else {
          setMemoryStats(null);
        }

        if (filesRes.status === 'fulfilled' && filesRes.value?.success && filesRes.value?.data) {
          setProjectFiles(filesRes.value.data.items || []);
        } else {
          setProjectFiles([]);
        }

        if (sysRes.status === 'fulfilled' && sysRes.value?.data?.database?.latency_ms !== undefined) {
          setDbLatency(sysRes.value.data.database.latency_ms);
        }
      } catch (err) {
        console.error('Failed to load Aegis telemetry:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchTelemetry();
    return () => {
      isMounted = false;
    };
  }, [selectedProject?.id]);

  // Animated Holographic Globe Canvas
  useEffect(() => {
    const canvas = globeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let rotation = 0;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) * 0.78;

    const points: { phi: number; theta: number; size: number }[] = [];
    const pointCount = 140;
    for (let i = 0; i < pointCount; i++) {
      points.push({
        phi: Math.acos(-1 + (2 * i) / pointCount),
        theta: Math.sqrt(pointCount * Math.PI) * i,
        size: 1.4 + (i % 3) * 0.4,
      });
    }

    const render = () => {
      rotation += 0.008;
      ctx.clearRect(0, 0, width, height);

      const radialGlow = ctx.createRadialGradient(
        centerX,
        centerY,
        radius * 0.2,
        centerX,
        centerY,
        radius * 1.2
      );
      radialGlow.addColorStop(0, 'rgba(0, 229, 255, 0.12)');
      radialGlow.addColorStop(0.6, 'rgba(6, 182, 212, 0.05)');
      radialGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = radialGlow;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.stroke();

      [-0.6, -0.3, 0, 0.3, 0.6].forEach((lat) => {
        const y = centerY + lat * radius;
        const rLat = radius * Math.sqrt(1 - lat * lat);
        ctx.beginPath();
        ctx.ellipse(centerX, y, rLat, rLat * 0.25, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      points.forEach((p, idx) => {
        const thetaRot = p.theta + rotation;
        const x3d = radius * Math.sin(p.phi) * Math.cos(thetaRot);
        const y3d = radius * Math.cos(p.phi);
        const z3d = radius * Math.sin(p.phi) * Math.sin(thetaRot);

        const alpha = Math.max(0.1, (z3d + radius) / (2 * radius));
        const projX = centerX + x3d;
        const projY = centerY + y3d;

        ctx.fillStyle = `rgba(0, 229, 255, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(projX, projY, p.size * (0.8 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();

        if (idx % 4 === 0 && idx < points.length - 2) {
          const next = points[idx + 1];
          const nTheta = next.theta + rotation;
          const nx3d = radius * Math.sin(next.phi) * Math.cos(nTheta);
          const ny3d = radius * Math.cos(next.phi);
          const nz3d = radius * Math.sin(next.phi) * Math.sin(nTheta);

          if (z3d > -radius * 0.3 && nz3d > -radius * 0.3) {
            ctx.strokeStyle = `rgba(59, 130, 246, ${alpha * 0.25})`;
            ctx.beginPath();
            ctx.moveTo(projX, projY);
            ctx.lineTo(centerX + nx3d, centerY + ny3d);
            ctx.stroke();
          }
        }
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  // Strictly derived honest values (NO fabricated defaults)
  const isSample =
    selectedProject?.name?.toLowerCase().includes('core architecture') ||
    selectedProject?.name?.toLowerCase().includes('sample');

  const indexedFilesCount = memoryStats?.total_files_indexed ?? selectedProject?.total_files ?? 0;
  const indexedSymbolsCount = memoryStats?.total_symbols_extracted ?? 0;
  const indexedRelationsCount = memoryStats?.total_relationships ?? 0;
  const hasIndexedFiles = indexedFilesCount > 0;

  // Real maintainability score from backend AST computation (null if no files indexed)
  const realScore =
    hasIndexedFiles && healthMetrics && healthMetrics.maintainability_index > 0
      ? Math.round(healthMetrics.maintainability_index)
      : null;

  const scoreLabel =
    realScore !== null
      ? realScore >= 80
        ? 'Healthy'
        : realScore >= 60
        ? 'Moderate'
        : 'Needs Refactoring'
      : 'Not Scanned';

  // Real bug detection results
  const totalIssues = bugReport?.total_issues_found ?? null;
  const criticalIssues =
    bugReport?.issues?.filter(
      (i) => i.severity === 'critical' || i.severity === 'high'
    ).length ?? 0;

  // Real AST node count (files + symbols)
  const activeGraphNodes = indexedFilesCount + indexedSymbolsCount;

  // Real DB latency from live /health endpoint
  const effectiveLatency = dbLatency ?? systemHealth?.database?.latency_ms ?? null;
  const displayLatency =
    effectiveLatency !== null ? `${effectiveLatency.toFixed(2)} ms` : 'Unmeasured';

  // Real per-file line counts for the distribution bar chart
  const maxLines = Math.max(1, ...projectFiles.map((f) => f.line_count || 1));

  return (
    <div className="bg-gradient-to-b from-[#090E1A] to-[#040711] border border-cyan-500/20 rounded-3xl p-6 md:p-8 backdrop-blur-2xl shadow-2xl relative overflow-hidden font-mono">
      {/* Background cyber radial glow */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-10 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-6 border-b border-[#1F2428]/80 gap-4 relative z-10">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-cyan-400 text-xs font-mono mb-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            Aegis AI Security & Code Health Operations
          </div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-3">
            Live AST Code Health & Static Security Posture
          </h2>
          <div className="flex items-center flex-wrap gap-2 text-xs text-slate-400 mt-1 max-w-2xl">
            <span>Active Target:</span>
            {selectedProject ? (
              <>
                <span className="font-semibold text-cyan-300">{selectedProject.name}</span>
                {isSample ? (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px]">
                    Sample Project
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[10px]">
                    User Repository
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-500 italic">No repository selected</span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveScreen('bugs')}
            className="px-3 py-1.5 rounded-[4px] text-xs font-medium bg-[#111315] border border-[#1F2428] text-slate-300 hover:text-white hover:border-cyan-500/40 transition-all"
          >
            Inspect Bug Report
          </button>
          <button
            onClick={() => setActiveScreen('graph')}
            className="px-3 py-1.5 rounded-[4px] text-xs font-medium bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 transition-all"
          >
            Open Code Graph
          </button>
        </div>
      </div>

      {/* Main Grid: AST Health Gauge + Graph Topology Globe + File Complexity Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 relative z-10">
        {/* 1. Code Maintainability & Health Arc Gauge */}
        <div className="lg:col-span-4 bg-[#08090B]/75 border border-[#1F2428]/80 rounded-[4px] p-5 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <div>
              <div className="text-xs font-semibold text-slate-300">AST Maintainability Score</div>
              <div className="text-[10px] text-slate-500">Computed from indexed symbols & lines</div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                realScore !== null
                  ? 'bg-emerald-950 text-emerald-400 border-emerald-800/50'
                  : 'bg-[#111315] text-slate-400 border-[#1F2428]'
              }`}
            >
              {isLoading ? 'Loading...' : realScore !== null ? '● Computed' : '○ Unscanned'}
            </span>
          </div>

          <div className="relative flex flex-col items-center justify-center my-4">
            <svg viewBox="0 0 200 120" className="w-56 h-36">
              <path
                d="M 20 110 A 80 80 0 0 1 180 110"
                fill="none"
                stroke="#1E293B"
                strokeWidth="14"
                strokeLinecap="round"
              />
              {realScore !== null ? (
                <path
                  d="M 20 110 A 80 80 0 0 1 180 110"
                  fill="none"
                  stroke={realScore >= 80 ? '#00E5FF' : realScore >= 60 ? '#F59E0B' : '#EF4444'}
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray="251.3"
                  strokeDashoffset={Math.max(0, 251.3 - (realScore / 100) * 251.3)}
                />
              ) : (
                <path
                  d="M 20 110 A 80 80 0 0 1 180 110"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="14"
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                />
              )}
            </svg>

            <div className="absolute top-14 flex flex-col items-center">
              <div className="flex items-baseline">
                <span className="text-3xl font-extrabold text-white tracking-tight font-mono">
                  {realScore !== null ? realScore : '--'}
                </span>
                <span className="text-xs text-slate-400 ml-1">/100</span>
              </div>
              <span
                className={`text-xs font-semibold mt-0.5 ${
                  realScore !== null ? 'text-cyan-400' : 'text-slate-500'
                }`}
              >
                {scoreLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#1F2428]/60 text-xs text-slate-400">
            <span>Static Scan Findings</span>
            {totalIssues === null ? (
              <span className="font-mono text-slate-500">Not scanned</span>
            ) : (
              <span
                className={`font-mono font-bold flex items-center gap-1 ${
                  criticalIssues > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {criticalIssues > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                {criticalIssues} Critical / {totalIssues} Total
              </span>
            )}
          </div>
        </div>

        {/* 2. Holographic Code Graph Topology Globe */}
        <div className="lg:col-span-4 bg-[#08090B]/75 border border-[#1F2428]/80 rounded-[4px] p-5 flex flex-col items-center justify-between relative overflow-hidden">
          <div className="w-full flex justify-between items-center mb-1">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-semibold text-slate-200">Code Topology Radar</span>
            </div>
            <span className="text-xs font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/50">
              {activeGraphNodes} AST Nodes
            </span>
          </div>

          <div className="relative w-56 h-56 flex items-center justify-center">
            <canvas
              ref={globeCanvasRef}
              width={224}
              height={224}
              className="w-full h-full"
            />
          </div>

          <div className="w-full flex items-center justify-between pt-2 border-t border-[#1F2428]/60 text-[11px] text-slate-400">
            <span>Status: {hasIndexedFiles ? 'Indexed' : 'Awaiting Upload'}</span>
            <span className="font-mono text-cyan-400 font-semibold">
              {indexedRelationsCount} Relationships
            </span>
          </div>
        </div>

        {/* 3. Real Indexed File Scale & DB Latency */}
        <div className="lg:col-span-4 bg-[#08090B]/75 border border-[#1F2428]/80 rounded-[4px] p-5 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <div>
              <div className="text-xs font-semibold text-slate-300">Indexed Repository Footprint</div>
              <div className="text-[10px] text-slate-500">Persisted files & lines in database</div>
            </div>
            <div className="flex items-center gap-1 text-xs text-cyan-400 font-mono">
              <Activity className="w-3.5 h-3.5" />
              <span>{hasIndexedFiles ? 'Persisted' : 'Empty'}</span>
            </div>
          </div>

          <div className="my-2">
            <div className="text-2xl font-bold text-white font-mono">
              {healthMetrics ? healthMetrics.total_lines.toLocaleString() : '0'}{' '}
              <span className="text-xs text-slate-500 font-sans font-normal">Lines of Code</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
              <FileCode2 className="w-3 h-3 text-cyan-400" />
              <span>
                {indexedFilesCount} files · {indexedSymbolsCount} symbols ·{' '}
                {healthMetrics?.complex_functions?.length ?? 0} complex fn(s)
              </span>
            </div>
          </div>

          {/* Real per-file line-count distribution bars (or honest empty state) */}
          {projectFiles.length > 0 ? (
            <div className="h-20 flex items-end gap-1.5 pt-4">
              {projectFiles.slice(0, 16).map((file) => {
                const pct = Math.max(12, Math.round(((file.line_count || 1) / maxLines) * 100));
                return (
                  <div
                    key={file.id}
                    className="flex-1 bg-gradient-to-t from-cyan-600/40 to-cyan-400 rounded-t-sm hover:brightness-125 transition-all group relative cursor-pointer"
                    style={{ height: `${pct}%` }}
                  >
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-[#111315] border border-cyan-500/50 text-[9px] text-cyan-300 px-1.5 py-0.5 rounded pointer-events-none whitespace-nowrap z-20">
                      {file.filename}: {file.line_count}L
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-20 flex items-center justify-center border border-dashed border-[#1F2428] rounded-[4px] text-[11px] text-slate-500">
              No indexed files to chart yet
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#1F2428]/60 text-xs text-slate-400">
            <span>Database Ping Latency</span>
            <span className="font-mono text-cyan-400 font-semibold">{displayLatency}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
