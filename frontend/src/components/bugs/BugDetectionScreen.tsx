import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Play,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { BugReportItem, BugDetectionResponse } from '../../types/api';

export const BugDetectionScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [report, setReport] = useState<BugDetectionResponse | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState<BugReportItem | null>(null);

  const fetchBugReport = async () => {
    if (!selectedProject) return;
    setIsScanning(true);
    try {
      const res = await apiClient.scanForBugs(
        selectedProject.id,
        undefined,
        severityFilter || undefined
      );
      if (res.success && res.data) {
        setReport(res.data);
        if (res.data.issues.length > 0 && !selectedIssue) {
          setSelectedIssue(res.data.issues[0]);
        }
      }
    } catch (err: any) {
      console.error('Failed to run bug scan:', err);
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    fetchBugReport();
  }, [selectedProject?.id, severityFilter]);

  const getSeverityBadge = (sev: string) => {
    switch (sev.toLowerCase()) {
      case 'critical':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'high':
        return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
      case 'medium':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-teal-500/20 text-teal-300 border-teal-500/40';
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-amber-400" />
            Static Bug Analysis & AI Explanations
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Detects SQL injections, hardcoded secrets, bare exceptions, and dangerous execution functions with AI remediation suggestions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-[#111315] border border-[#1F2428] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500 transition-colors"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <button
            onClick={fetchBugReport}
            disabled={isScanning || !selectedProject}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-semibold hover:brightness-110 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Scanning...' : 'Trigger Scan'}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase font-medium">Issues Detected</span>
            <p className="text-2xl font-bold text-white font-mono mt-1">{report?.total_issues_found ?? 0}</p>
          </div>
          <AlertTriangle className="w-6 h-6 text-amber-400" />
        </div>

        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase font-medium">Scan Engine</span>
            <p className="text-2xl font-bold text-teal-400 font-mono mt-1">AST Static</p>
          </div>
          <ShieldCheck className="w-6 h-6 text-teal-400" />
        </div>

        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase font-medium">Source Protection</span>
            <p className="text-sm font-semibold text-emerald-400 mt-1">Zero Source Mutation</p>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
        </div>
      </div>

      {/* 2-Column Findings Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left List of Issues (5 cols) */}
        <div className="md:col-span-5 bg-[#111315] border border-[#1F2428] rounded-[4px] flex flex-col min-h-[360px] min-w-0">
          <div className="p-3.5 border-b border-[#1F2428] bg-[#0A0C0E]/50 rounded-t-2xl text-xs font-semibold text-slate-300">
            Detected Findings ({report?.issues.length ?? 0})
          </div>

          <div className="divide-y divide-slate-800/60">
            {(!report || report.issues.length === 0) ? (
              <div className="p-12 text-center text-xs text-slate-500">
                {isScanning ? 'Running static analysis rules...' : 'No issues found matching this filter.'}
              </div>
            ) : (
              report.issues.map((issue) => {
                const isSelected = selectedIssue?.id === issue.id;
                return (
                  <button
                    key={issue.id}
                    onClick={() => setSelectedIssue(issue)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors ${
                      isSelected
                        ? 'bg-amber-500/10 border-l-2 border-amber-400'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase border ${getSeverityBadge(issue.severity)}`}>
                        {issue.severity}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">Line {issue.line_number ?? 'N/A'}</span>
                    </div>
                    <p className="font-semibold text-xs text-white truncate">{issue.title}</p>
                    <p className="font-mono text-[11px] text-slate-400 truncate">{issue.file_path}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Pane (7 cols) */}
        <div className="md:col-span-7 bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 min-h-[360px] space-y-5 min-w-0">
          {selectedIssue ? (
            <>
              <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
                <div>
                  <span className={`px-2.5 py-0.5 rounded text-xs font-mono font-semibold uppercase border ${getSeverityBadge(selectedIssue.severity)}`}>
                    {selectedIssue.severity} Severity
                  </span>
                  <h2 className="text-lg font-bold text-white mt-2">{selectedIssue.title}</h2>
                </div>
              </div>

              {/* Exact Location */}
              <div className="bg-[#0A0A0A] p-3.5 rounded-[4px] border border-[#1F2428] font-mono text-xs flex items-center justify-between">
                <span className="text-slate-400">Location:</span>
                <span className="text-teal-300">
                  {selectedIssue.file_path} : Line {selectedIssue.line_number ?? 1}
                </span>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Issue Details</h3>
                <p className="text-xs text-slate-300 leading-relaxed bg-[#0A0C0E]/80 p-4 rounded-[4px] border border-slate-850">
                  {selectedIssue.description}
                </p>
              </div>

              {/* Remediation & Suggested Fix */}
              {selectedIssue.suggested_fix && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Recommended Remediation
                  </h3>
                  <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-[4px] text-xs text-emerald-200 leading-relaxed font-mono whitespace-pre-wrap">
                    {selectedIssue.suggested_fix}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Select an issue from the list to view exact code line details and AI remediation.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
