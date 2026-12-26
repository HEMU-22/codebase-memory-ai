import React, { useCallback, useEffect, useState } from 'react';
import {
  Palette,
  Sparkles,
  Layout,
  Play,
  Square,
  ExternalLink,
  Download,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  RotateCcw,
  Monitor,
  Tablet,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';

type StudioMode = 'theme' | 'recreate' | 'redesign';
type Viewport = 'desktop' | 'tablet' | 'mobile';

const BACKEND_ORIGIN = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1').replace(/\/api\/v1\/?$/, '');
const VP_WIDTH: Record<Viewport, string> = { desktop: '100%', tablet: '768px', mobile: '375px' };

export const RedesignStudioScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<any[]>([]);
  const [session, setSession] = useState<any | null>(null);
  const [mode, setMode] = useState<StudioMode>('theme');
  const [primaryColor, setPrimaryColor] = useState('#80E6AE');
  const [bgColor, setBgColor] = useState('#000000');
  const [borderRadius, setBorderRadius] = useState('12px');
  const [componentName, setComponentName] = useState('AdaptedNavbar');
  const [targetPage, setTargetPage] = useState('index.html');
  const [pendingPlan, setPendingPlan] = useState<any | null>(null);
  const [viewport, setViewport] = useState<Viewport>('desktop');
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [secretBlockMessage, setSecretBlockMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiClient.listRedesignSessions();
      setSessions(res.sessions || []);
      if (session) {
        const refreshed = (res.sessions || []).find((s: any) => s.session_id === session.session_id);
        if (refreshed) {
          setSession(refreshed);
          setPendingPlan(refreshed.pending_plan || null);
        }
      }
    } catch {
      // Keep honest empty state
    }
  }, [session]);

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartSession = async () => {
    if (!selectedProject) {
      showToast('Select a project first.', 'warning', 3000);
      return;
    }
    setIsBusy(true);
    try {
      const s = await apiClient.startRedesignSession(selectedProject.id);
      setSession(s);
      setPendingPlan(null);
      setSessions((prev) => [s, ...prev]);
      showToast(`Started isolated working copy (${s.session_id}).`, 'success', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Failed to start session.', 'error', 3500);
    } finally {
      setIsBusy(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (!session) return;
    setIsBusy(true);
    try {
      const options =
        mode === 'theme'
          ? { primary_color: primaryColor, background_color: bgColor, border_radius: borderRadius }
          : mode === 'recreate'
          ? { component_name: componentName, primary_color: primaryColor, background_color: bgColor }
          : { target_page: targetPage };
      const plan = await apiClient.createRedesignPlan(session.session_id, mode, options);
      setPendingPlan(plan);
      showToast('Change plan ready for review. Approve before any edit.', 'info', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Could not generate change plan.', 'error', 3500);
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprovePlan = async () => {
    if (!session || !pendingPlan) return;
    setIsBusy(true);
    try {
      const patch = await apiClient.approveRedesignPlan(session.session_id, pendingPlan.plan_id);
      setPendingPlan(null);
      await loadSessions();
      showToast(`Applied Patch #${patch.number} (${patch.verification_status}).`, 'success', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Failed to apply plan.', 'error', 3500);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRollback = async (patchNum: number) => {
    if (!session) return;
    setIsBusy(true);
    try {
      await apiClient.rollbackRedesignSession(session.session_id, patchNum);
      await loadSessions();
      showToast(`Rolled back to patch #${patchNum}.`, 'info', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Rollback failed.', 'error', 3000);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePreviewToggle = async (start: boolean) => {
    if (!session) return;
    try {
      if (start) {
        const res = await apiClient.startRedesignPreview(session.session_id);
        setSession((prev: any) => ({
          ...prev,
          preview_running: res.preview_running,
          preview_url: res.preview_url,
          sandbox_mode: res.sandbox_mode,
          sandbox_notice: res.sandbox_notice,
        }));
        showToast(res.sandbox_mode === 'docker' ? 'Preview running in Docker container.' : 'Preview running.', 'success', 2500);
      } else {
        await apiClient.stopRedesignPreview(session.session_id);
        setSession((prev: any) => ({ ...prev, preview_running: false }));
        showToast('Preview stopped.', 'info', 2500);
      }
    } catch (err: any) {
      showToast(err?.message || 'Preview action failed.', 'warning', 3500);
    }
  };

  const handleDownload = async () => {
    if (!session) return;
    try {
      const blob = await apiClient.downloadRedesignZip(session.session_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `redesign-${session.session_id}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded verified redesign package.', 'success', 3000);
    } catch (err: any) {
      const msg = String(err?.message || 'Download blocked.');
      if (msg.toLowerCase().includes('secret scan')) {
        // Tier 3 blocking modal for download blocked by secret scan
        setSecretBlockMessage(msg);
      } else {
        showToast(msg, 'error', 3500);
      }
    }
  };

  const handleApplyToOriginal = async () => {
    if (!session) return;
    setIsBusy(true);
    try {
      const res = await apiClient.applyRedesignToOriginal(session.session_id, true);
      setShowApplyModal(false);
      await loadSessions();
      showToast(`Applied ${res.files.length} file(s) to original project.`, 'success', 3500);
    } catch (err: any) {
      setShowApplyModal(false);
      showToast(err?.message || 'Apply refused.', 'warning', 4000);
    } finally {
      setIsBusy(false);
    }
  };

  const activePatches = (session?.patches || []).filter((p: any) => !p.reverted);
  const changedFileSet = Array.from(
    new Set(activePatches.flatMap((p: any) => (p.files || []).map((f: any) => f.path)))
  ) as string[];
  const fullPreviewUrl = session
    ? /^https?:\/\//.test(session.preview_url || '')
      ? session.preview_url
      : `${BACKEND_ORIGIN}${session.preview_url}`
    : '';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5 font-sans">
      {/* Header */}
      <div className="pb-4 border-b border-[#1F2428] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Palette className="w-6 h-6 text-[#80E6AE]" />
            Project Redesign Studio
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Isolated working copy (`backend/workspaces/`), change-plan approval, preview in new tab, secret-scanned zip export, and hash-guarded Apply.
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy || !selectedProject}
          onClick={handleStartSession}
          className="px-4 py-2 rounded-[4px] bg-gradient-to-r from-[#80E6AE] to-[#7DD3FC] text-[#000000] text-xs font-semibold disabled:opacity-40 self-start sm:self-auto"
        >
          + Start Session ({selectedProject?.name || 'Select Project'})
        </button>
      </div>

      {/* Session Selector */}
      {sessions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400">Active Sessions:</span>
          {sessions.map((s) => (
            <button
              key={s.session_id}
              type="button"
              onClick={() => {
                setSession(s);
                setPendingPlan(s.pending_plan || null);
              }}
              className={`px-3 py-1 rounded-lg text-[11px] font-mono border ${
                session?.session_id === s.session_id
                  ? 'bg-[#80E6AE]/20 border-[#80E6AE] text-[#80E6AE]'
                  : 'bg-[#111315] border-white/10 text-slate-300'
              }`}
            >
              {s.session_id} · {s.framework?.label || 'project'}
            </button>
          ))}
        </div>
      )}

      {!session ? (
        <div className="rounded-[4px] border border-dashed border-white/15 p-10 text-center text-xs text-slate-400">
          Click <strong className="text-white">Start Session</strong> to create a safe working copy of your project. Original files are never edited until you explicitly click Apply.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Mode selector, Change Plan & Approval */}
          <div className="lg:col-span-4 rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-4">
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'theme', label: 'Theme', Icon: Palette },
                  { id: 'recreate', label: 'Recreate', Icon: Sparkles },
                  { id: 'redesign', label: 'Redesign', Icon: Layout },
                ] as Array<{ id: StudioMode; label: string; Icon: React.FC<{ className?: string }> }>
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold border ${
                    mode === id
                      ? 'bg-[#80E6AE]/20 border-[#80E6AE] text-[#80E6AE]'
                      : 'bg-[#000000] border-white/10 text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {mode === 'theme' && (
              <div className="space-y-2.5 text-xs">
                <label className="flex items-center justify-between text-slate-300">
                  Primary Color
                  <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
                </label>
                <label className="flex items-center justify-between text-slate-300">
                  Background Color
                  <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                </label>
                <label className="block text-slate-300">
                  Border Radius
                  <input
                    type="text"
                    value={borderRadius}
                    onChange={(e) => setBorderRadius(e.target.value)}
                    className="mt-1 w-full bg-[#000000] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </label>
              </div>
            )}

            {mode === 'recreate' && (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-300">
                  Component Name
                  <input
                    type="text"
                    value={componentName}
                    onChange={(e) => setComponentName(e.target.value)}
                    className="mt-1 w-full bg-[#000000] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </label>
              </div>
            )}

            {mode === 'redesign' && (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-300">
                  Target Page (one page at a time)
                  <input
                    type="text"
                    value={targetPage}
                    onChange={(e) => setTargetPage(e.target.value)}
                    className="mt-1 w-full bg-[#000000] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </label>
              </div>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={handleGeneratePlan}
              className="w-full py-2 rounded-lg bg-[#80E6AE]/20 hover:bg-[#80E6AE]/30 border border-[#80E6AE]/40 text-[#80E6AE] text-xs font-semibold"
            >
              Generate Change Plan
            </button>

            {pendingPlan && (
              <div className="p-3 rounded-[4px] bg-[#000000] border border-amber-500/40 space-y-2.5">
                <div className="text-[11px] font-semibold text-amber-300 uppercase font-mono">
                  Plan Awaiting Approval ({pendingPlan.mode})
                </div>
                <div className="space-y-1.5">
                  {pendingPlan.files.map((f: any, idx: number) => (
                    <div key={idx} className="text-[11px] text-slate-300">
                      <code className="text-[#80E6AE]">{f.path}</code>
                      <p className="text-[10px] text-slate-400">{f.reason}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleApprovePlan}
                  className="w-full py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold"
                >
                  Approve Plan &amp; Apply to Working Copy
                </button>
              </div>
            )}
          </div>

          {/* CENTER: Preview Controls & Honest Sandbox Notice */}
          <div className="lg:col-span-4 rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-white">Preview Sandbox</h2>
              <span
                className={`text-[9px] font-mono px-2 py-0.5 rounded-full border ${
                  session.preview_running
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {session.preview_running ? 'Preview Running' : 'Stopped'}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-200 leading-relaxed">
              {session.sandbox_notice}
            </div>

            <div className="flex flex-wrap gap-2">
              {!session.preview_running ? (
                <button
                  type="button"
                  onClick={() => handlePreviewToggle(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5" /> Start Preview
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handlePreviewToggle(false)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-semibold"
                  >
                    <Square className="w-3 h-3" /> Stop
                  </button>
                  <a
                    href={fullPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#80E6AE]/20 border border-[#80E6AE]/40 text-[#80E6AE] text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open New Tab
                  </a>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {([
                { id: 'desktop', Icon: Monitor },
                { id: 'tablet', Icon: Tablet },
                { id: 'mobile', Icon: Smartphone },
              ] as Array<{ id: Viewport; Icon: React.FC<{ className?: string }> }>).map(({ id, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewport(id)}
                  className={`p-1.5 rounded-md border ${
                    viewport === id ? 'bg-[#80E6AE]/20 border-[#80E6AE] text-[#80E6AE]' : 'bg-[#000000] border-white/10 text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
              <span className="text-[10px] font-mono text-slate-500 ml-1">
                {session.framework?.label}
              </span>
            </div>

            {session.preview_running && (
              <div className="rounded-[4px] bg-[#000000] border border-white/10 p-2 flex justify-center overflow-x-auto">
                <iframe
                  title="Redesign preview"
                  sandbox="allow-scripts"
                  src={fullPreviewUrl}
                  style={{ width: VP_WIDTH[viewport], height: '240px' }}
                  className="rounded-lg border border-white/10 bg-white"
                />
              </div>
            )}
          </div>

          {/* RIGHT: Patch List, Download ZIP & Apply to Original */}
          <div className="lg:col-span-4 rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-3">
            <h2 className="text-xs font-semibold text-white">
              Patches ({activePatches.length})
            </h2>

            {session.patches?.length === 0 ? (
              <p className="text-xs text-slate-500">No patches applied to working copy yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
                {session.patches.map((p: any) => (
                  <div
                    key={p.number}
                    className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                      p.reverted ? 'bg-[#111315] border-white/5 opacity-55' : 'bg-[#000000] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-white font-semibold">
                        #{p.number} {p.mode}
                      </span>
                      <span className="text-[9px] uppercase text-amber-300">{p.reverted ? 'reverted' : p.verification_status}</span>
                    </div>
                    {!p.reverted && (
                      <button
                        type="button"
                        onClick={() => handleRollback(p.number - 1)}
                        className="flex items-center gap-1 text-[10px] text-amber-300 hover:underline"
                      >
                        <RotateCcw className="w-3 h-3" /> Roll back before #{p.number}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                disabled={activePatches.length === 0}
                onClick={handleDownload}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#80E6AE]/20 hover:bg-[#80E6AE]/30 border border-[#80E6AE]/40 text-[#80E6AE] text-xs font-semibold disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" /> Download Verified ZIP
              </button>

              <button
                type="button"
                disabled={changedFileSet.length === 0}
                onClick={() => setShowApplyModal(true)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-40"
              >
                <Upload className="w-3.5 h-3.5" /> Apply to Original Project
              </button>
            </div>

            {session.applied_to_original && (
              <div className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Applied to original (backup retained).
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tier 3 Modal: Apply to Original Confirmation */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[4px] bg-[#111315] border border-emerald-500/40 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300" />
              Confirm Apply to Original Project
            </h3>
            <p className="text-xs text-slate-300">
              The following {changedFileSet.length} file(s) will be updated after hash verification against your baseline:
            </p>
            <ul className="max-h-40 overflow-y-auto space-y-1 text-[11px] font-mono text-[#80E6AE] bg-[#000000] p-3 rounded-lg border border-white/10">
              {changedFileSet.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowApplyModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs">
                Cancel
              </button>
              <button type="button" disabled={isBusy} onClick={handleApplyToOriginal} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold">
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tier 3 Modal: Download Blocked by Secret Scan */}
      {secretBlockMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/80 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[4px] bg-[#111315] border border-rose-500/50 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-rose-300 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" />
              Download Blocked by Secret Scan
            </h3>
            <p className="text-xs text-slate-200 leading-relaxed">{secretBlockMessage}</p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSecretBlockMessage(null)} className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
