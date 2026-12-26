import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Undo2,
  BellOff,
  Clock,
  EyeOff,
  Send,
  FileCode2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast, FocusModeOption } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { AssistProposal, LiveAssistSettings, VerificationStatus } from '../../types/api';
import { TerminalWindow } from '../assist/TerminalWindow';
import { TerminalTyper } from '../assist/TerminalTyper';

const DEFAULT_SCRATCH_CODE = `def calculate_discount(price: float, tier: str) -> float:
    # TODO: apply loyalty discount by tier
`;

const VERIFICATION_STYLES: Record<VerificationStatus, { cls: string; Icon: React.FC<{ className?: string }> }> = {
  Verified: {
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    Icon: CheckCircle2,
  },
  'Partially verified': {
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    Icon: AlertTriangle,
  },
  Unverified: {
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    Icon: ShieldAlert,
  },
};

export const LiveAssistPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { activeScreen, selectedProject } = useApp();
  const {
    showToast,
    focusMode,
    isFocusActive,
    setFocusMode,
    incrementSilentBadge,
    clearSilentBadge,
  } = useToast();

  const [settings, setSettings] = useState<LiveAssistSettings>({
    enabled: true,
    idle_seconds: 7,
    daily_budget: 100,
    min_interval_seconds: 30,
    snoozed_files: [],
    used_today: 0,
  });
  const [filePath, setFilePath] = useState<string>('scratch/pricing.py');
  const [editorCode, setEditorCode] = useState<string>(DEFAULT_SCRATCH_CODE);
  const [cursorLine, setCursorLine] = useState<number>(2);
  const [recentEdits, setRecentEdits] = useState<string[]>([]);
  const [question, setQuestion] = useState<string>('');
  const [proposals, setProposals] = useState<AssistProposal[]>([]);
  const [activeIntent, setActiveIntent] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('');
  const [expandedDiff, setExpandedDiff] = useState<Record<string, boolean>>({});
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const [idleRemaining, setIdleRemaining] = useState<number | null>(null);
  const [confirmMultiProposal, setConfirmMultiProposal] = useState<AssistProposal | null>(null);
  const [isTypingOutput, setIsTypingOutput] = useState(false);

  const idleTimerRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const isAnalyzingRef = useRef(false);
  isAnalyzingRef.current = isAnalyzing;

  const loadInitial = useCallback(async () => {
    try {
      const [cfg, list] = await Promise.all([
        apiClient.getLiveAssistSettings(),
        apiClient.listLiveAssistProposals(selectedProject?.id),
      ]);
      setSettings(cfg);
      setProposals(list.proposals || []);
    } catch {
      // Backend might be restarting; keep honest empty state
    }
  }, [selectedProject?.id]);

  useEffect(() => {
    if (isOpen) {
      clearSilentBadge();
      loadInitial();
    }
  }, [isOpen, clearSilentBadge, loadInitial]);

  const clearTimers = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setIdleRemaining(null);
  };

  const runAnalysis = useCallback(
    async (force: boolean = false) => {
      if (isAnalyzingRef.current) return;
      if (!force && !settings.enabled) return;

      setIsAnalyzing(true);
      setStatusNote(force ? 'Analyzing current code context...' : 'Pause detected — analyzing context...');
      try {
        const res = await apiClient.analyzeLiveAssistPause({
          project_id: selectedProject?.id,
          file_path: filePath,
          content: editorCode,
          cursor_line: cursorLine,
          screen_name: activeScreen,
          recent_edits: recentEdits.slice(-3),
          force,
        });
        if (!res.triggered) {
          setStatusNote(res.reason || 'Skipped.');
          return;
        }
        setActiveIntent(res.intent || 'unknown');
        setProposals((prev) => [...res.proposals, ...prev].slice(0, 20));
        setStatusNote(
          `Detected: ${(res.intent || 'unknown').replace('_', ' ')} (${res.offline_mode ? 'Offline Mode' : res.provider_used || 'AI'})`
        );
        if (!isOpen) {
          incrementSilentBadge(res.proposals.length);
        } else {
          showToast(`${res.proposals.length} Live Assist suggestion(s) ready.`, 'info', 3000);
        }
      } catch (err: any) {
        setStatusNote(err?.message || 'Live Assist request failed.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [
      activeScreen,
      cursorLine,
      editorCode,
      filePath,
      incrementSilentBadge,
      isOpen,
      recentEdits,
      selectedProject?.id,
      settings.enabled,
      showToast,
    ]
  );

  // Clean up timers on unmount
  useEffect(() => () => clearTimers(), []);

  const handleEditorChange = (nextVal: string, cursorPos: number) => {
    setEditorCode(nextVal);
    const lineNum = nextVal.slice(0, cursorPos).split('\n').length;
    setCursorLine(lineNum);
    setRecentEdits((prev) => [...prev.slice(-2), `edit@${lineNum}:${nextVal.length}`]);

    clearTimers();
    if (!settings.enabled || !isOpen) return;

    const delaySec = Math.max(5, Math.min(10, settings.idle_seconds || 7));
    setIdleRemaining(delaySec);
    countdownRef.current = window.setInterval(() => {
      setIdleRemaining((prev) => (prev !== null && prev > 1 ? prev - 1 : null));
    }, 1000);
    idleTimerRef.current = window.setTimeout(() => {
      clearTimers();
      runAnalysis(false);
    }, delaySec * 1000);
  };

  const handleToggleEnabled = async () => {
    try {
      const updated = await apiClient.updateLiveAssistSettings({ enabled: !settings.enabled });
      setSettings(updated);
      clearTimers();
      showToast(`Live Assist ${updated.enabled ? 'enabled' : 'paused'}.`, 'info', 2500);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update Live Assist.', 'error', 3000);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    setStatusNote('Answering question with current code context...');
    try {
      const res = await apiClient.askLiveAssist({
        project_id: selectedProject?.id,
        file_path: filePath,
        content: editorCode,
        cursor_line: cursorLine,
        question: question.trim(),
      });
      if (res.proposals?.length) {
        setProposals((prev) => [...res.proposals, ...prev].slice(0, 20));
        setActiveIntent(res.intent || 'unknown');
        setQuestion('');
        showToast('Suggestion card added for your question.', 'success', 2500);
      }
      setStatusNote('Question answered as a suggestion card.');
    } catch (err: any) {
      setStatusNote(err?.message || 'Question failed.');
      showToast(err?.message || 'Failed to ask Live Assist.', 'error', 3000);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleApply = async (prop: AssistProposal, confirmed: boolean = false) => {
    if (prop.files_touched_count > 1 && !confirmed) {
      setConfirmMultiProposal(prop);
      return;
    }
    try {
      const updated = await apiClient.applyLiveAssistProposal(prop.id, editorCode, confirmed);
      if (updated.proposed_content !== undefined && updated.proposed_content !== null) {
        setEditorCode(updated.proposed_content);
      }
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
      setConfirmMultiProposal(null);
      showToast('Applied proposal. Click Undo anytime to revert.', 'success', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Could not apply proposal.', 'warning', 3500);
    }
  };

  const handleUndo = async (prop: AssistProposal) => {
    try {
      const updated = await apiClient.undoLiveAssistProposal(prop.id);
      if (updated.restored_content !== undefined) {
        setEditorCode(updated.restored_content);
      }
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
      showToast('Reverted applied change.', 'info', 2500);
    } catch (err: any) {
      showToast(err?.message || 'Undo failed.', 'error', 3000);
    }
  };

  const handleDismiss = async (prop: AssistProposal) => {
    try {
      const updated = await apiClient.dismissLiveAssistProposal(prop.id);
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
    } catch (err: any) {
      showToast(err?.message || 'Dismiss failed.', 'error', 2500);
    }
  };

  const handleSnoozeFile = async () => {
    const isSnoozed = settings.snoozed_files.includes(filePath);
    try {
      const res = await apiClient.snoozeLiveAssistFile(filePath, !isSnoozed);
      setSettings((prev) => ({ ...prev, snoozed_files: res.snoozed_files }));
      showToast(
        !isSnoozed ? `Snoozed Live Assist for ${filePath}.` : `Unsnoozed ${filePath}.`,
        'info',
        2500
      );
    } catch (err: any) {
      showToast(err?.message || 'Snooze failed.', 'error', 2500);
    }
  };

  if (!isOpen) return null;

  const isSnoozed = settings.snoozed_files.includes(filePath);

  const shortFileName = filePath.split(/[\\/]/).pop() || filePath || 'scratch.ts';

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] sm:w-[420px] max-w-[440px]">
      <TerminalWindow
        title={`live-assist — ${shortFileName}`}
        onClose={onClose}
        closeLabel="Close Live Assist panel"
        isTyping={isTypingOutput || isAnalyzing}
        titleExtra={
          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`px-2 py-0.5 rounded-[4px] text-[10px] font-mono font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--term-accent)] ${
              settings.enabled
                ? 'bg-[var(--term-accent)]/15 border-[var(--term-accent)]/50 text-[var(--term-accent)]'
                : 'bg-transparent border-[var(--term-border)] text-[var(--term-muted)]'
            }`}
          >
            {settings.enabled ? '[on]' : '[off]'}
          </button>
        }
        bodyClassName="flex flex-col max-h-[82vh]"
      >
      {/* Focus Mode & Snooze Bar */}
      <div className="px-3.5 py-2 border-b border-[#1F2428] bg-[#0A0A0A] flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] text-[var(--term-muted)]">
          <BellOff className={`w-3.5 h-3.5 ${isFocusActive ? 'text-[var(--term-amber)]' : 'text-[var(--term-muted)]'}`} />
          <select
            value={focusMode}
            onChange={(e) => setFocusMode(e.target.value as FocusModeOption)}
            aria-label="Focus Mode"
            className="bg-[#121417] border border-white/10 rounded px-1.5 py-0.5 text-[10px] font-mono text-[var(--term-body-fg)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#80E6AE]"
          >
            <option value="off">focus: off</option>
            <option value="30m">focus: 30m</option>
            <option value="1h">focus: 1h</option>
            <option value="indefinite">focus: until off</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleSnoozeFile}
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#80E6AE] ${
            isSnoozed
              ? 'border-[var(--term-amber)]/50 text-[var(--term-amber)]'
              : 'border-white/10 text-[var(--term-muted)] hover:text-white'
          }`}
        >
          <EyeOff className="w-3 h-3" />
          <span>{isSnoozed ? '[snoozed]' : '[snooze]'}</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin">
        {/* Scratch Editor for Live Pause Detection */}
        <div className="rounded-[4px] bg-[#000000] border border-[#1F2428] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <FileCode2 className="w-3.5 h-3.5 text-[#80E6AE] shrink-0" />
              <input
                type="text"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                aria-label="Active file path"
                className="w-full min-w-0 bg-transparent text-[11px] font-mono text-slate-200 focus:outline-none border-b border-transparent focus:border-[#80E6AE]/50"
              />
            </div>
            {idleRemaining !== null && (
              <span className="flex items-center gap-1 text-[10px] font-mono text-amber-300 shrink-0">
                <Clock className="w-3 h-3" />
                {idleRemaining}s
              </span>
            )}
          </div>

          <textarea
            value={editorCode}
            onChange={(e) => handleEditorChange(e.target.value, e.target.selectionStart)}
            rows={7}
            spellCheck={false}
            aria-label="Live Assist code editor buffer"
            className="w-full rounded-lg bg-[#0B1220] border border-[#1F2428] p-2.5 text-[11px] font-mono text-slate-100 leading-relaxed focus:outline-none focus:border-[#80E6AE]/50 resize-y"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono text-slate-500">
              Line {cursorLine} {activeIntent ? `· intent: ${activeIntent}` : ''}
            </span>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => runAnalysis(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#80E6AE]/15 hover:bg-[#80E6AE]/25 border border-[#80E6AE]/40 text-[#80E6AE] text-[10px] font-semibold disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Now'}</span>
            </button>
          </div>
          {statusNote && <p className="text-[10px] text-slate-400 font-mono">{statusNote}</p>}
        </div>

        {/* Free-text Ask Box */}
        <form onSubmit={handleAsk} className="flex items-center gap-1.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about this code..."
            className="flex-1 min-w-0 bg-[#000000] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#80E6AE]/60"
          />
          <button
            type="submit"
            disabled={!question.trim() || isAnalyzing}
            className="p-2 rounded-lg bg-[#80E6AE] text-[#000000] disabled:opacity-40 shrink-0"
            aria-label="Ask Live Assist"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Suggestion Cards Log */}
        <div className="space-y-3">
          {proposals.length === 0 ? (
            <div className="rounded-[4px] border border-dashed border-white/10 p-5 text-center text-xs text-slate-500">
              Pause typing for {settings.idle_seconds}s or click <strong className="text-slate-300">Analyze Now</strong> to inspect classified suggestions with diffs and verification evidence.
            </div>
          ) : (
            proposals.map((prop) => {
              const ver = VERIFICATION_STYLES[prop.verification_status] || VERIFICATION_STYLES.Unverified;
              const VerIcon = ver.Icon;
              const showDiff = Boolean(expandedDiff[prop.id]);
              const showEv = Boolean(expandedEvidence[prop.id]);

              return (
                <div
                  key={prop.id}
                  className={`rounded-[4px] border p-3.5 space-y-2.5 ${
                    prop.status === 'applied'
                      ? 'bg-emerald-950/20 border-emerald-500/35'
                      : prop.status === 'dismissed'
                      ? 'bg-[#111315] border-white/5 opacity-60'
                      : 'bg-[#111315] border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300">
                          {prop.action_type}
                        </span>
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#80E6AE]/10 text-[#80E6AE]">
                          {prop.intent.replace('_', ' ')}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border ${ver.cls}`}>
                          <VerIcon className="w-2.5 h-2.5" />
                          {prop.verification_status}
                        </span>
                        {prop.offline_mode && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                            Offline Mode
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-semibold text-white">{prop.title}</h3>
                    </div>
                    <span className="text-[9px] font-mono uppercase text-slate-500 shrink-0">
                      {prop.status}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-[var(--term-muted)]">
                    <span className="text-[var(--term-accent)]">$</span> classify: {prop.intent}
                  </div>
                  <p className="text-[12px] text-[var(--term-body-fg)] leading-relaxed">
                    <TerminalTyper
                      text={prop.reason}
                      seed={prop.id}
                      prompt="❯"
                      skipAnimation={isFocusActive || prop.status !== 'pending'}
                      onTypingChange={setIsTypingOutput}
                    />
                  </p>
                  {prop.explanation && (
                    <p className="text-[11px] text-[var(--term-muted)] leading-relaxed border-l-2 border-[var(--term-accent)]/35 pl-2.5">
                      {prop.explanation}
                    </p>
                  )}

                  {/* Toggle Diff / Verification Evidence */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {prop.diff_text && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDiff((prev) => ({ ...prev, [prop.id]: !prev[prop.id] }))
                        }
                        className="flex items-center gap-1 text-[10px] font-mono text-[#80E6AE] hover:underline"
                      >
                        {showDiff ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        Show diff
                      </button>
                    )}
                    {prop.verification_evidence?.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedEvidence((prev) => ({ ...prev, [prop.id]: !prev[prop.id] }))
                        }
                        className="flex items-center gap-1 text-[10px] font-mono text-slate-300 hover:underline"
                      >
                        {showEv ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        Evidence ({prop.verification_evidence.length})
                      </button>
                    )}
                  </div>

                  {showDiff && prop.diff_text && (
                    <pre className="p-2.5 rounded-lg bg-[#050608] border border-white/10 text-[11px] font-mono overflow-x-auto whitespace-pre leading-relaxed">
                      {prop.diff_text.split('\n').map((line, i) => {
                        const cls = line.startsWith('+')
                          ? 'text-[#80E6AE]'
                          : line.startsWith('-')
                          ? 'text-[#FCA5A5]'
                          : 'text-[#8A8F98]';
                        return (
                          <div key={i} className={cls}>
                            {line || ' '}
                          </div>
                        );
                      })}
                    </pre>
                  )}

                  {showEv && prop.verification_evidence?.length > 0 && (
                    <div className="space-y-1.5">
                      {prop.verification_evidence.map((ev, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded-lg text-[10px] font-mono border ${
                            ev.passed
                              ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                              : 'bg-rose-950/30 border-rose-500/30 text-rose-200'
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{ev.check_name}</span>
                            <span>exit {ev.exit_code}</span>
                          </div>
                          <div className="text-[9px] text-slate-400 truncate">{ev.command}</div>
                          <div className="mt-0.5 break-words">{ev.output_excerpt}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Terminal bracketed actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1F2428] font-mono">
                    {prop.status === 'pending' && prop.diff_text && (
                      <button
                        type="button"
                        onClick={() => handleApply(prop)}
                        className="px-2 py-0.5 rounded text-[11px] font-semibold text-[#80E6AE] hover:bg-[#80E6AE]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE]"
                      >
                        [apply]
                      </button>
                    )}
                    {prop.status === 'applied' && (
                      <button
                        type="button"
                        onClick={() => handleUndo(prop)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-[#FDE68A] hover:bg-[#FDE68A]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE68A]"
                      >
                        <Undo2 className="w-3 h-3" />
                        <span>[undo]</span>
                      </button>
                    )}
                    {prop.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleDismiss(prop)}
                        className="px-2 py-0.5 rounded text-[11px] text-[#8A8F98] hover:text-white hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80E6AE]"
                      >
                        [dismiss]
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Tier 3 Modal: Multi-file Apply Confirmation */}
      {confirmMultiProposal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-[4px] bg-[#111315] border border-amber-500/40 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Confirm Multi-File Change</h3>
            <p className="text-xs text-slate-300">
              This proposal touches {confirmMultiProposal.files_touched_count} files. Apply anyway?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMultiProposal(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApply(confirmMultiProposal, true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
              >
                Apply Change
              </button>
            </div>
          </div>
        </div>
      )}
      </TerminalWindow>
    </div>
  );
};
