import React, { useState, useEffect } from 'react';
import {
  Activity,
  Server,
  Database,
  RefreshCw,
  Wrench,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Terminal,
  HardDrive,
  Sparkles,
  ArrowRight,
  Trash2,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient, diagnosticLogs, subscribeToApiLogs } from '../../services/api';
import { FullDiagnosticsResponse, ApiLogItem, DiagnosticCheckItem } from '../../types/api';

export const SystemDiagnosticsScreen: React.FC = () => {
  const { user, refreshProjects } = useApp();
  const [diagnostics, setDiagnostics] = useState<FullDiagnosticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [repairRunning, setRepairRunning] = useState<string | null>(null);
  const [pendingRepair, setPendingRepair] = useState<{ action: string; label: string; description: string } | null>(null);
  const [repairNotice, setRepairNotice] = useState<{ success: boolean; message: string } | null>(null);
  const [networkLogs, setNetworkLogs] = useState<ApiLogItem[]>(diagnosticLogs);
  const [logFilter, setLogFilter] = useState<'all' | 'errors'>('all');

  // Subscribe to live API network calls
  useEffect(() => {
    const unsubscribe = subscribeToApiLogs((updatedLogs) => {
      setNetworkLogs(updatedLogs);
    });
    return unsubscribe;
  }, []);

  // Run diagnostics on mount
  useEffect(() => {
    runDiagnostics();
  }, []);

  const runDiagnostics = async () => {
    setIsLoading(true);
    setDiagError(null);
    setRepairNotice(null);
    try {
      const data = await apiClient.getFullDiagnostics();
      setDiagnostics(data);
    } catch (err: any) {
      console.error('Failed to run diagnostics:', err);
      setDiagError(err.message || 'Unable to reach backend diagnostics endpoint.');
      setDiagnostics(null);
    } finally {
      setIsLoading(false);
    }
  };

  const requestRepairConfirmation = (action: string, label: string, description: string) => {
    setPendingRepair({ action, label, description });
  };

  const handleConfirmedRepair = async () => {
    if (!pendingRepair) return;
    const action = pendingRepair.action;
    setPendingRepair(null);
    setRepairRunning(action);
    setRepairNotice(null);
    try {
      const res = await apiClient.executeRepair(action);
      setRepairNotice({ success: res.success, message: res.message });
      await runDiagnostics();
      await refreshProjects();
    } catch (err: any) {
      setRepairNotice({ success: false, message: err.message || 'Repair action failed' });
    } finally {
      setRepairRunning(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PASS':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/60">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> PASS
          </span>
        );
      case 'FAIL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-rose-950/80 text-rose-400 border border-rose-800/60">
            <XCircle className="w-3 h-3 text-rose-400" /> FAIL
          </span>
        );
      case 'BLOCKED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-950/80 text-amber-400 border border-amber-800/60">
            <AlertTriangle className="w-3 h-3 text-amber-400" /> BLOCKED
          </span>
        );
      case 'WARNING':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-yellow-950/80 text-yellow-400 border border-yellow-800/60">
            <AlertTriangle className="w-3 h-3 text-yellow-400" /> WARNING
          </span>
        );
    }
  };

  const filteredLogs = networkLogs.filter((log) => {
    if (logFilter === 'errors') {
      return log.status === 'ERROR' || (typeof log.status === 'number' && log.status >= 400);
    }
    return true;
  });

  return (
    <div className="min-h-full bg-[#030712] text-white flex flex-col p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-cyan-500/20 gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-cyan-400 text-xs font-mono mb-2">
            <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
            System Control & Verification Hub
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3">
            In-App Debug & System Health Center
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time telemetry, automated diagnostic tests, API traffic logs, and self-healing repair actions.
          </p>
        </div>

        {/* Global Action: Run Full Diagnostics */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-[#111315] border border-[#1F2428] text-xs font-mono">
            <span className="text-slate-400">Health:</span>
            {diagnostics ? (
              <span
                className={`font-bold ${
                  diagnostics.overall_status === 'PASS'
                    ? 'text-emerald-400'
                    : diagnostics.overall_status === 'DEGRADED'
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }`}
              >
                ● {diagnostics.overall_status}
              </span>
            ) : (
              <span className="text-slate-500">Checking...</span>
            )}
          </div>

          <button
            onClick={runDiagnostics}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 rounded-[4px] bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs transition-all shadow-lg shadow-cyan-500/20 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Run Full Diagnostics
          </button>
        </div>
      </div>

      {/* Diagnostics Fetch Error Alert */}
      {diagError && (
        <div className="p-4 rounded-[4px] border bg-rose-950/60 border-rose-500/50 text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Diagnostics error: {diagError}</span>
          </div>
          <button
            onClick={runDiagnostics}
            className="px-2.5 py-1 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* Explicit Confirmation Banner before Modifying Data */}
      {pendingRepair && (
        <div className="p-4 rounded-[4px] border bg-amber-950/70 border-amber-500/60 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-amber-100">Confirm Repair Action: {pendingRepair.label}</div>
              <p className="text-amber-300/90 mt-0.5">{pendingRepair.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setPendingRepair(null)}
              className="px-3 py-1.5 rounded-lg bg-[#111315] border border-slate-700 text-slate-300 hover:text-white font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirmedRepair}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold"
            >
              Confirm & Execute
            </button>
          </div>
        </div>
      )}

      {/* Repair Notice Alert */}
      {repairNotice && (
        <div
          className={`p-4 rounded-[4px] border text-xs flex items-center justify-between ${
            repairNotice.success
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
              : 'bg-rose-950/60 border-rose-500/50 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {repairNotice.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{repairNotice.message}</span>
          </div>
          <button
            onClick={() => setRepairNotice(null)}
            className="text-xs text-slate-400 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Row 1: Four Telemetry Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Backend Server */}
        <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-cyan-400" /> Backend Service
            </span>
            <span className={`w-2 h-2 rounded-full ${diagnostics ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {diagnostics ? `API v${diagnostics.system.version}` : isLoading ? 'Checking...' : 'Offline'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
            <span>Python: {diagnostics?.system.python || '--'}</span>
            <span className={diagnostics ? 'text-cyan-400' : isLoading ? 'text-amber-400' : 'text-rose-400'}>
              {diagnostics ? 'HTTP 200' : isLoading ? 'Probing...' : 'Unreachable'}
            </span>
          </div>
        </div>

        {/* Database Engine */}
        <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-cyan-400" /> Database Engine
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-950 text-cyan-400 border border-cyan-800/50">
              {diagnostics?.database.engine || '--'}
            </span>
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {diagnostics ? (diagnostics.database.status === 'connected' ? 'Connected' : 'Degraded') : 'Unknown'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
            <span>
              Latency: {diagnostics?.database.latency_ms !== undefined ? `${diagnostics.database.latency_ms} ms` : '--'}
            </span>
            <span className={diagnostics?.database.status === 'connected' ? 'text-emerald-400' : 'text-amber-400'}>
              {diagnostics?.database.status === 'connected' ? 'Tables Ok' : 'Check DB'}
            </span>
          </div>
        </div>

        {/* Auth Subsystem */}
        <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-cyan-400" /> Authentication
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-950 text-cyan-400 border border-cyan-800/50">
              JWT HMAC-SHA256
            </span>
          </div>
          <div className="text-base font-bold text-white truncate font-mono">
            {user?.email || 'Not Signed In'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
            <span>Name: {user?.name || 'Guest'}</span>
            <span className="text-cyan-400 font-mono">PBKDF2-SHA256</span>
          </div>
        </div>

        {/* Vector Store */}
        <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-cyan-400" /> Vector Memory
            </span>
            <span className="text-xs font-mono text-cyan-400">
              1536 dim
            </span>
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {diagnostics?.metrics.embeddings ?? 0}{' '}
            <span className="text-xs text-slate-400 font-sans font-normal">Vectors</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
            <span>{diagnostics?.metrics.projects ?? 0} Projects</span>
            <span>{diagnostics?.metrics.files ?? 0} Files</span>
          </div>
        </div>
      </div>

      {/* Row 2: Comprehensive Diagnostic Checklist Table */}
      <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-5 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Diagnostic Verification Checklist</h2>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Updated: {diagnostics?.timestamp || 'Just now'}
          </span>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2428] text-slate-400 font-mono text-[11px]">
                <th className="pb-3 font-semibold">CHECK ITEM</th>
                <th className="pb-3 font-semibold">CATEGORY</th>
                <th className="pb-3 font-semibold">STATUS</th>
                <th className="pb-3 font-semibold">DETAILS</th>
                <th className="pb-3 font-semibold">RECOMMENDATION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {(diagnostics?.checks || []).map((chk: DiagnosticCheckItem) => (
                <tr key={chk.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 font-medium text-slate-200">{chk.name}</td>
                  <td className="py-3 font-mono text-slate-400 text-[11px]">{chk.category}</td>
                  <td className="py-3">{getStatusBadge(chk.status)}</td>
                  <td className="py-3 text-slate-300 max-w-sm">{chk.details}</td>
                  <td className="py-3 text-slate-400 text-[11px]">
                    {chk.recommendation || <span className="text-slate-600 font-mono">Optimal</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Row 3: Automated Self-Healing & Safe Repair Station */}
      <div className="bg-gradient-to-b from-slate-900/70 to-slate-950/90 border border-cyan-800/40 rounded-[4px] p-5 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Safe Automated Self-Healing Repairs</h2>
          </div>
          <span className="text-[11px] text-cyan-400 font-mono">Zero Data Overwrite Guarantee</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          {/* Action 1: Seed Sample Codebase */}
          <div className="bg-[#08090B]/85 border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                Seed Architectural Sample Codebase
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Loads 'Codebase Memory Core Architecture' with real multi-file Python modules (auth, security, router, database) and AST symbols.
              </p>
            </div>
            <button
              onClick={() =>
                requestRepairConfirmation(
                  'seed_sample_project',
                  'Seed Sample Repository',
                  'Creates the clearly labeled sample project "Codebase Memory Core Architecture" if not already present. Existing user repositories are never modified.'
                )
              }
              disabled={repairRunning !== null}
              className="mt-4 px-3.5 py-2 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-300 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
            >
              {repairRunning === 'seed_sample_project' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
              Seed Sample Repository
            </button>
          </div>

          {/* Action 2: Validate & Ensure Schema */}
          <div className="bg-[#08090B]/85 border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                <Database className="w-4 h-4 text-cyan-400" />
                Validate Database Tables
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Executes SQLAlchemy metadata validation to ensure all required tables, vector columns, and foreign keys exist.
              </p>
            </div>
            <button
              onClick={() =>
                requestRepairConfirmation(
                  'init_tables',
                  'Validate Database Tables',
                  'Runs non-destructive CREATE TABLE IF NOT EXISTS checks across all ORM models. Existing rows remain untouched.'
                )
              }
              disabled={repairRunning !== null}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[#111315] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
            >
              {repairRunning === 'init_tables' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Ensure Tables Exist
            </button>
          </div>

          {/* Action 3: Clean Stale Background Jobs */}
          <div className="bg-[#08090B]/85 border border-[#1F2428]/80 rounded-[4px] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                <Clock className="w-4 h-4 text-amber-400" />
                Purge Stale Analysis Jobs
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Marks stuck "running" analysis jobs as failed so pending queues are unblocked. Does not delete indexed files.
              </p>
            </div>
            <button
              onClick={() =>
                requestRepairConfirmation(
                  'clean_stale_jobs',
                  'Clean Stale Analysis Jobs',
                  'Marks any stuck running analysis jobs as failed in the analysis_jobs table. Project files and symbols are unaffected.'
                )
              }
              disabled={repairRunning !== null}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[#111315] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
            >
              {repairRunning === 'clean_stale_jobs' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              Clean Stale Jobs
            </button>
          </div>
        </div>
      </div>

      {/* Row 4: Live API Request & Frontend Error Inspector */}
      <div className="bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-5 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Live Network Traffic & Error Log</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#0A0A0A] border border-[#1F2428] rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setLogFilter('all')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  logFilter === 'all' ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({networkLogs.length})
              </button>
              <button
                onClick={() => setLogFilter('errors')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  logFilter === 'errors' ? 'bg-rose-500 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Errors Only (
                {
                  networkLogs.filter(
                    (l) => l.status === 'ERROR' || (typeof l.status === 'number' && l.status >= 400)
                  ).length
                }
                )
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 max-h-96 overflow-y-auto min-h-0 space-y-1.5 pr-1 font-mono text-xs scrollbar-thin">
          {filteredLogs.length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              No network requests or errors recorded yet.
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isErr =
                log.status === 'ERROR' || (typeof log.status === 'number' && log.status >= 400);
              return (
                <div
                  key={log.id}
                  className={`p-2 rounded-lg border flex items-center justify-between text-[11px] ${
                    isErr
                      ? 'bg-rose-950/40 border-rose-800/50 text-rose-300'
                      : 'bg-[#08090B]/75 border-[#1F2428]/60 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="text-slate-500 text-[10px]">{log.timestamp}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        log.method === 'GET'
                          ? 'bg-cyan-950 text-cyan-400'
                          : log.method === 'POST'
                          ? 'bg-blue-950 text-blue-400'
                          : 'bg-purple-950 text-purple-400'
                      }`}
                    >
                      {log.method}
                    </span>
                    <span className="truncate">{log.url}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 ml-3">
                    {log.latencyMs !== undefined && (
                      <span className="text-[10px] text-slate-500">{log.latencyMs}ms</span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isErr
                          ? 'bg-rose-900/80 text-rose-200'
                          : 'bg-emerald-950 text-emerald-400'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
