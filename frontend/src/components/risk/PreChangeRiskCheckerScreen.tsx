import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { PreChangeRiskAssessment } from '../../types/api';

export const PreChangeRiskCheckerScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [target, setTarget] = useState('');
  const [availableTargets, setAvailableTargets] = useState<string[]>([]);
  const [assessment, setAssessment] = useState<PreChangeRiskAssessment | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    if (!selectedProject) return;
    loadCandidates();
  }, [selectedProject?.id]);

  const loadCandidates = async () => {
    if (!selectedProject) return;
    try {
      const [filesRes, symsRes] = await Promise.all([
        apiClient.getProjectFiles(selectedProject.id, { limit: 40 }),
        apiClient.getProjectSymbols(selectedProject.id, { limit: 40 }),
      ]);
      const list: string[] = [];
      if (symsRes.success && symsRes.data) {
        list.push(...symsRes.data.items.map((s) => s.name));
      }
      if (filesRes.success && filesRes.data) {
        list.push(...filesRes.data.items.map((f) => f.path));
      }
      setAvailableTargets(list);
      if (list.length > 0 && !target) {
        setTarget(list[0]);
      }
    } catch (err) {
      console.error('Failed to load targets for risk checker:', err);
    }
  };

  const handleRunAssessment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!target.trim() || !selectedProject) return;

    setIsLoading(true);
    setHasChecked(true);
    try {
      const res = await apiClient.getPreChangeRisk(selectedProject.id, target.trim());
      if (res.success && res.data) {
        setAssessment(res.data);
      }
    } catch (err) {
      console.error('Failed to run pre-change risk check:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const getRiskBadge = (level: string) => {
    switch (level.toLowerCase()) {
      case 'critical':
      case 'high':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'medium':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#1F2428]">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-amber-400" />
          Pre-Change Risk Checker & Regression Defense
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Evaluate dependencies, callers, and potential regression risks before modifying a function or file. Does not mutate source code.
        </p>
      </div>

      {/* Target Selector */}
      <form onSubmit={handleRunAssessment} className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8">
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              Component You Intend to Modify
            </label>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g. verify_token or auth/jwt.py"
              className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="md:col-span-4 flex items-end">
            <button
              type="submit"
              disabled={isLoading || !target.trim() || !selectedProject}
              className="w-full py-2.5 rounded-[4px] bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <ShieldAlert className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              {isLoading ? 'Assessing Risk...' : 'Analyze Pre-Change Risk'}
            </button>
          </div>
        </div>

        {availableTargets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1F2428]/60">
            <span className="text-[11px] text-slate-500">Quick Select:</span>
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

      {/* Assessment Output View */}
      {hasChecked && assessment && (
        <div className="space-y-6">
          {/* Risk Level Banner */}
          <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-[4px] bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Pre-Change Risk Level
                </span>
                <div className="flex items-center gap-3 mt-1">
                  <span className={`px-2.5 py-0.5 rounded text-xs font-mono font-bold uppercase border ${getRiskBadge(assessment.risk_level)}`}>
                    {assessment.risk_level} Risk
                  </span>
                  <span className="text-sm font-mono text-white font-semibold">
                    Target: `{assessment.target}`
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-xs font-mono text-center">
              <span className="text-slate-500 block text-[10px]">DOWNSTREAM CALLERS</span>
              <span className="text-amber-400 font-bold text-base">{assessment.affected_files.length} Files</span>
            </div>
          </div>

          {/* Risk Factors & Verification Checklist */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Risk Factors */}
            <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Detected Risk Factors
              </h2>

              <div className="space-y-2">
                {assessment.risk_factors.map((factor, idx) => (
                  <div key={idx} className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-xs text-slate-300 flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                    <span>{factor}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Suggested Verification Steps */}
            <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-emerald-400" />
                Suggested Verification Steps
              </h2>

              <div className="space-y-2">
                {assessment.suggested_verification_steps.map((step, idx) => (
                  <div key={idx} className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-xs text-slate-300 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
