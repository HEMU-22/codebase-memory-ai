import React, { useState, useEffect } from 'react';
import {
  Radar,
  FileCode2,
  Layers,
  GitFork,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { ImpactRadarResponse } from '../../types/api';

export const CodeImpactRadarScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [target, setTarget] = useState('');
  const [availableTargets, setAvailableTargets] = useState<string[]>([]);
  const [radarData, setRadarData] = useState<ImpactRadarResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasEvaluated, setHasEvaluated] = useState(false);

  useEffect(() => {
    if (!selectedProject) return;
    loadSymbolsAndFiles();
  }, [selectedProject?.id]);

  const loadSymbolsAndFiles = async () => {
    if (!selectedProject) return;
    try {
      const [filesRes, symsRes] = await Promise.all([
        apiClient.getProjectFiles(selectedProject.id, { limit: 50 }),
        apiClient.getProjectSymbols(selectedProject.id, { limit: 50 }),
      ]);
      const targets: string[] = [];
      if (symsRes.success && symsRes.data) {
        targets.push(...symsRes.data.items.map((s) => s.name));
      }
      if (filesRes.success && filesRes.data) {
        targets.push(...filesRes.data.items.map((f) => f.path));
      }
      setAvailableTargets(targets);
      if (targets.length > 0 && !target) {
        setTarget(targets[0]);
      }
    } catch (err) {
      console.error('Failed to load targets for radar:', err);
    }
  };

  const handleCalculateImpact = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!target.trim() || !selectedProject) return;

    setIsLoading(true);
    setHasEvaluated(true);
    try {
      const res = await apiClient.getImpactRadar(selectedProject.id, target.trim());
      if (res.success && res.data) {
        setRadarData(res.data);
      }
    } catch (err) {
      console.error('Failed to calculate impact radar:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const getImpactBadge = (level: string) => {
    switch (level.toLowerCase()) {
      case 'high':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'medium':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#1F2428]">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Radar className="w-6 h-6 text-teal-400" />
          Code Impact Radar
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Analyzes real AST relationships to compute downstream blast radius and dependent call chains before modifying code.
        </p>
      </div>

      {/* Target Selection Form */}
      <form onSubmit={handleCalculateImpact} className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8">
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              Select or Type Target Symbol / File
            </label>
            <div className="relative">
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="e.g. verify_token or auth/jwt.py"
                className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-teal-500 transition-colors"
              />
            </div>
          </div>

          <div className="md:col-span-4 flex items-end">
            <button
              type="submit"
              disabled={isLoading || !target.trim() || !selectedProject}
              className="w-full py-2.5 rounded-[4px] bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-teal-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Radar className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              {isLoading ? 'Tracing Dependencies...' : 'Compute Impact Radius'}
            </button>
          </div>
        </div>

        {/* Quick Suggestions from Index */}
        {availableTargets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1F2428]/60">
            <span className="text-[11px] text-slate-500">Indexed Candidates:</span>
            {availableTargets.slice(0, 6).map((item, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => setTarget(item)}
                className="text-[11px] font-mono bg-[#0A0A0A] hover:bg-slate-800 border border-[#1F2428] text-slate-300 px-2 py-0.5 rounded transition-colors"
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Radar Results View */}
      {hasEvaluated && radarData && (
        <div className="space-y-6">
          {/* Top Impact Level Banner */}
          <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-[4px] bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
                <GitFork className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Computed Blast Radius
                </span>
                <div className="flex items-center gap-3 mt-1">
                  <span className={`px-2.5 py-0.5 rounded text-xs font-mono font-bold uppercase border ${getImpactBadge(radarData.impact_level)}`}>
                    {radarData.impact_level} Impact
                  </span>
                  <span className="text-sm font-mono text-white font-semibold">
                    Target: `{radarData.target_identifier}` ({radarData.target_type})
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2">{radarData.summary}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono text-center">
              <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428]">
                <span className="text-slate-500 block text-[10px]">DIRECT CALLERS</span>
                <span className="text-teal-300 font-bold text-base">{radarData.directly_dependent_files.length}</span>
              </div>
              <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428]">
                <span className="text-slate-500 block text-[10px]">TOTAL BLAST RADIUS</span>
                <span className="text-emerald-400 font-bold text-base">{radarData.total_dependents} files</span>
              </div>
            </div>
          </div>

          {/* 2-Column Dependency Paths */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Direct Dependents */}
            <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-teal-400" />
                Directly Dependent Files ({radarData.directly_dependent_files.length})
              </h2>

              <div className="space-y-1.5">
                {radarData.directly_dependent_files.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No direct dependents found.</p>
                ) : (
                  radarData.directly_dependent_files.map((file, idx) => (
                    <div key={idx} className="p-2.5 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] font-mono text-xs text-slate-200 flex items-center justify-between">
                      <span className="truncate">{file}</span>
                      <span className="text-[10px] text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20">Direct</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Downstream Relationship Paths */}
            <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                Dependency Invocations & Call Paths
              </h2>

              <div className="space-y-1.5">
                {radarData.dependency_paths.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No explicit invocation paths mapped.</p>
                ) : (
                  radarData.dependency_paths.map((node, idx) => (
                    <div key={idx} className="p-2.5 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] font-mono text-xs flex items-center justify-between">
                      <div className="truncate">
                        <span className="text-slate-300">{node.file_path}</span>
                        {node.symbol_name && (
                          <span className="text-slate-500 text-[11px] block">via `{node.symbol_name}`</span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 block">
                          {node.relationship_type}
                        </span>
                        {node.line_number && (
                          <span className="text-[10px] text-slate-500">Line {node.line_number}</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
