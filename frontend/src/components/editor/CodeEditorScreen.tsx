import React, { useCallback, useEffect, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  FileCode2,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { apiClient } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const SAMPLE_BUFFERS: Record<string, { fileName: string; code: string }> = {
  python: {
    fileName: 'scratch/app.py',
    code: `import os

def load_data(raw_text: str):
    try:
        return eval(raw_text)
    except:
        return None

def greet(name: str):
`,
  },
  typescript: {
    fileName: 'scratch/service.ts',
    code: `export interface UserRecord {
  id: string;
  name: string;
}

export function formatUser(user: UserRecord): string {
  return \`\${user.name} (\${user.id})\`;
}

export const buildGreeting = (name: string) => {
`,
  },
  javascript: {
    fileName: 'scratch/helper.js',
    code: `export function sumValues(list) {
  return list.reduce((acc, n) => acc + n, 0);
}
`,
  },
};

interface DiagnosticItem {
  range: { start: { line: number; character: number }; end: { line: number; character: number } };
  severity: number;
  severity_label: string;
  code: string;
  source: string;
  message: string;
  data?: { title?: string; suggested_fix?: string; explanation?: string };
}

interface QuickFixAction {
  title: string;
  kind: string;
  rule: string;
  explanation: string;
  verification_status: string;
  verification_summary?: string;
  diff_text: string;
  edit: {
    range: { start: { line: number; character: number }; end: { line: number; character: number } };
    newText: string;
  } | null;
}

export const CodeEditorScreen: React.FC = () => {
  const { showToast } = useToast();
  const [language, setLanguage] = useState<'python' | 'typescript' | 'javascript'>('python');
  const [filePath, setFilePath] = useState<string>(SAMPLE_BUFFERS.python.fileName);
  const [code, setCode] = useState<string>(SAMPLE_BUFFERS.python.code);
  const [completionProvider, setCompletionProvider] = useState<string>('mock');
  const [completionDelayMs, setCompletionDelayMs] = useState<number>(300);
  const [inlineEnabled, setInlineEnabled] = useState<boolean>(true);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [diagElapsedMs, setDiagElapsedMs] = useState<number | null>(null);
  const [lastCompletionMs, setLastCompletionMs] = useState<number | null>(null);
  const [cursorLine0, setCursorLine0] = useState<number>(0);
  const [quickFixes, setQuickFixes] = useState<QuickFixAction[]>([]);
  const [selectedFix, setSelectedFix] = useState<QuickFixAction | null>(null);
  const [explainText, setExplainText] = useState<string>('');

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const seqRef = useRef<number>(0);
  const diagTimerRef = useRef<number | null>(null);
  const activeLineTimerRef = useRef<number | null>(null);
  const providersRef = useRef<any[]>([]);
  const stateRef = useRef({
    filePath,
    language,
    completionProvider,
    completionDelayMs,
    inlineEnabled,
  });
  stateRef.current = {
    filePath,
    language,
    completionProvider,
    completionDelayMs,
    inlineEnabled,
  };

  const applyMarkers = useCallback((items: DiagnosticItem[]) => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor) return;
    const model = editor.getModel();
    if (!model) return;

    const markers = items.map((d) => ({
      startLineNumber: d.range.start.line + 1,
      startColumn: d.range.start.character + 1,
      endLineNumber: d.range.end.line + 1,
      endColumn: Math.max(d.range.end.character + 1, d.range.start.character + 2),
      message: `[${d.code}] ${d.message}`,
      severity:
        d.severity === 1
          ? monaco.MarkerSeverity.Error
          : d.severity === 2
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
      source: d.source,
    }));
    monaco.editor.setModelMarkers(model, 'codebase-memory-ai', markers);
  }, []);

  const runDiagnostics = useCallback(
    async (text: string, activeLine: number, includeActive: boolean) => {
      try {
        const res = await apiClient.getInlineDiagnostics({
          file_path: stateRef.current.filePath,
          content: text,
          active_line: activeLine,
          include_active_line: includeActive,
        });
        setDiagnostics(res.diagnostics || []);
        setDiagElapsedMs(res.elapsed_ms);
        applyMarkers(res.diagnostics || []);
      } catch {
        // Silent in inline editor to avoid interrupting typing
      }
    },
    [applyMarkers]
  );

  const scheduleDiagnostics = useCallback(
    (text: string, line0: number) => {
      if (diagTimerRef.current !== null) window.clearTimeout(diagTimerRef.current);
      if (activeLineTimerRef.current !== null) window.clearTimeout(activeLineTimerRef.current);

      // 300 ms debounce excluding active line while typing
      diagTimerRef.current = window.setTimeout(() => {
        runDiagnostics(text, line0, false);
      }, 300);

      // Reveal active line diagnostic after 1 s pause
      activeLineTimerRef.current = window.setTimeout(() => {
        runDiagnostics(text, line0, true);
      }, 1000);
    },
    [runDiagnostics]
  );

  const loadQuickFixesForLine = useCallback(
    async (line0: number) => {
      try {
        const res = await apiClient.getInlineCodeActions({
          file_path: stateRef.current.filePath,
          content: editorRef.current?.getValue() ?? code,
          line: line0,
        });
        setQuickFixes(res.actions || []);
      } catch {
        setQuickFixes([]);
      }
    },
    [code]
  );

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Clean up any prior providers
    providersRef.current.forEach((d) => d?.dispose?.());
    providersRef.current = [];

    // 1. Inline Ghost-Text Completion Provider (Tab accepts, Esc dismisses)
    const inlineProv = monaco.languages.registerInlineCompletionsProvider(
      ['python', 'typescript', 'javascript'],
      {
        provideInlineCompletions: async (model: any, position: any, _ctx: any, token: any) => {
          if (!stateRef.current.inlineEnabled) return { items: [] };
          const delay = stateRef.current.completionDelayMs;
          if (delay > 0) {
            await new Promise((r) => setTimeout(r, delay));
          }
          if (token.isCancellationRequested) return { items: [] };

          const seq = ++seqRef.current;
          try {
            const res = await apiClient.getInlineCompletion({
              file_path: stateRef.current.filePath,
              content: model.getValue(),
              line: position.lineNumber - 1,
              character: position.column - 1,
              seq,
              provider: stateRef.current.completionProvider,
            });
            setLastCompletionMs(res.latency_ms);
            if (token.isCancellationRequested || res.cancelled || !res.items?.length) {
              return { items: [] };
            }
            return {
              items: res.items.map((item) => ({
                insertText: item.insertText,
                range: new monaco.Range(
                  position.lineNumber,
                  position.column,
                  position.lineNumber,
                  position.column
                ),
              })),
            };
          } catch {
            return { items: [] };
          }
        },
        freeInlineCompletions: () => {},
      }
    );

    // 2. Hover Provider for Diagnostic Rules
    const hoverProv = monaco.languages.registerHoverProvider(
      ['python', 'typescript', 'javascript'],
      {
        provideHover: async (model: any, position: any) => {
          try {
            const res = await apiClient.getInlineHover({
              file_path: stateRef.current.filePath,
              content: model.getValue(),
              line: position.lineNumber - 1,
            });
            if (!res.hover) return null;
            return {
              contents: [{ value: res.hover.contents.value }],
            };
          } catch {
            return null;
          }
        },
      }
    );

    providersRef.current = [inlineProv, hoverProv];

    editor.onDidChangeCursorPosition((e: any) => {
      const ln0 = e.position.lineNumber - 1;
      setCursorLine0(ln0);
    });

    runDiagnostics(editor.getValue(), 0, true);
  };

  useEffect(() => {
    return () => {
      providersRef.current.forEach((d) => d?.dispose?.());
      if (diagTimerRef.current !== null) window.clearTimeout(diagTimerRef.current);
      if (activeLineTimerRef.current !== null) window.clearTimeout(activeLineTimerRef.current);
    };
  }, []);

  const handleLanguageChange = (nextLang: 'python' | 'typescript' | 'javascript') => {
    const sample = SAMPLE_BUFFERS[nextLang];
    setLanguage(nextLang);
    setFilePath(sample.fileName);
    setCode(sample.code);
    setQuickFixes([]);
    setSelectedFix(null);
    setExplainText('');
    window.setTimeout(() => runDiagnostics(sample.code, 0, true), 50);
  };

  const applySelectedFix = () => {
    if (!selectedFix?.edit || !editorRef.current || !monacoRef.current) return;
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const { start, end } = selectedFix.edit.range;
    editor.executeEdits('codebase-memory-ai-quickfix', [
      {
        range: new monaco.Range(start.line + 1, start.character + 1, end.line + 1, end.character + 1),
        text: selectedFix.edit.newText,
      },
    ]);
    const updated = editor.getValue();
    setCode(updated);
    setSelectedFix(null);
    setQuickFixes([]);
    runDiagnostics(updated, start.line, true);
    showToast(`Applied ${selectedFix.rule} quick fix.`, 'success', 2500);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4 font-sans">
      {/* Header */}
      <div className="pb-3 border-b border-[#1F2428] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileCode2 className="w-5 h-5 text-[#80E6AE]" />
            Inline Code Editor
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
              Monaco + LSP
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Ghost text (<kbd className="text-slate-200">Tab</kbd> accept · <kbd className="text-slate-200">Esc</kbd> dismiss), live AST/security squiggles, and inline quick fixes. Never edits files on its own.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as any)}
            aria-label="Editor language"
            className="bg-[#111315] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono"
          >
            <option value="python">Python</option>
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
          </select>

          <select
            value={completionProvider}
            onChange={(e) => setCompletionProvider(e.target.value)}
            aria-label="Inline completion engine"
            className="bg-[#111315] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-cyan-300 font-mono"
          >
            <option value="mock">Fast Local (Mock)</option>
            <option value="ollama">Ollama (Local)</option>
            <option value="gemini">Gemini</option>
            <option value="groq">Groq</option>
          </select>

          <select
            value={completionDelayMs}
            onChange={(e) => setCompletionDelayMs(Number(e.target.value))}
            aria-label="Completion pause delay"
            className="bg-[#111315] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 font-mono"
          >
            <option value={0}>Delay: 0ms (Fast)</option>
            <option value={300}>Delay: 300ms</option>
          </select>

          <button
            type="button"
            onClick={() => setInlineEnabled((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border ${
              inlineEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            Ghost: {inlineEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Main Split: Monaco + Diagnostics & Quick Fixes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-[4px] overflow-hidden border border-[#1F2428] bg-[#0B1220] shadow-xl">
          <div className="px-4 py-2 bg-[#08090B] border-b border-[#1F2428] flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-300">{filePath}</span>
            <div className="flex items-center gap-3 text-slate-500">
              <span>Ln {cursorLine0 + 1}</span>
              {diagElapsedMs !== null && <span>Diag: {diagElapsedMs}ms</span>}
              {lastCompletionMs !== null && <span>Comp: {lastCompletionMs}ms</span>}
            </div>
          </div>

          <Editor
            height="460px"
            language={language}
            theme="vs-dark"
            value={code}
            onChange={(val) => {
              const next = val ?? '';
              setCode(next);
              const ln = (editorRef.current?.getPosition()?.lineNumber || 1) - 1;
              scheduleDiagnostics(next, ln);
            }}
            onMount={handleMount}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              inlineSuggest: { enabled: inlineEnabled },
              automaticLayout: true,
              scrollBeyondLastLine: false,
            }}
          />
        </div>

        {/* Right Side: Diagnostics & Lightbulb Quick Fixes */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#80E6AE]" />
                Live Diagnostics ({diagnostics.length})
              </h2>
              <button
                type="button"
                onClick={() => loadQuickFixesForLine(cursorLine0)}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-semibold"
              >
                <Lightbulb className="w-3 h-3" />
                Quick Fix (L{cursorLine0 + 1})
              </button>
            </div>

            {diagnostics.length === 0 ? (
              <div className="text-xs text-emerald-300/80 flex items-center gap-1.5 py-2">
                <CheckCircle2 className="w-3.5 h-3.5" /> No issues detected.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1 scrollbar-thin">
                {diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const ln0 = d.range.start.line;
                      setCursorLine0(ln0);
                      editorRef.current?.setPosition({ lineNumber: ln0 + 1, column: d.range.start.character + 1 });
                      editorRef.current?.focus();
                      loadQuickFixesForLine(ln0);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-[#000000] border border-white/5 hover:border-[#80E6AE]/40 transition-colors space-y-0.5"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className={d.severity === 1 ? 'text-rose-300 font-semibold' : 'text-amber-300 font-semibold'}>
                        {d.code} · Line {d.range.start.line + 1}
                      </span>
                      <span className="text-slate-500 uppercase">{d.severity_label}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">{d.message}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick Fixes Panel */}
          {(quickFixes.length > 0 || explainText) && (
            <div className="rounded-[4px] bg-[#111315] border border-amber-500/30 p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Lightbulb Actions
              </h3>

              {quickFixes.map((a, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-[#000000] border border-white/10 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-100">{a.title}</span>
                    {a.edit && (
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${
                          a.verification_status === 'Unverified'
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        {a.verification_status}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    {a.edit ? (
                      <button
                        type="button"
                        onClick={() => setSelectedFix(a)}
                        className="px-2 py-1 rounded bg-[#80E6AE]/20 border border-[#80E6AE]/40 text-[#80E6AE] text-[10px] font-semibold"
                      >
                        Preview Diff
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setExplainText(a.explanation)}
                        className="px-2 py-1 rounded bg-white/10 text-slate-200 text-[10px]"
                      >
                        Explain
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {explainText && (
                <div className="p-2.5 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-[11px] text-cyan-100">
                  {explainText}
                </div>
              )}

              {selectedFix && (
                <div className="p-2.5 rounded-lg bg-[#0A0A0A]/50 border border-emerald-500/35 space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-300">
                    {selectedFix.verification_status === 'Unverified' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>Inline Diff ({selectedFix.verification_status})</span>
                  </div>
                  <pre className="text-[10px] font-mono text-slate-200 overflow-x-auto whitespace-pre">
                    {selectedFix.diff_text}
                  </pre>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedFix(null)}
                      className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-[10px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={applySelectedFix}
                      className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 text-[10px] font-semibold"
                    >
                      Replace with Fix
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
