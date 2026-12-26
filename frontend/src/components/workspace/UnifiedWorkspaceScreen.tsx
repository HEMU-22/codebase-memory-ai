import React, { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  ExternalLink,
  FileCode2,
  FolderGit2,
  Palette,
  Save,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { Badge, Button, EmptyState } from '../ui';
import { SaveManifest, SaveToLocalModal } from './SaveToLocalModal';

type WorkspaceMode = 'manual' | 'theme' | 'redesign';

interface WsFileMeta {
  path: string;
  size_bytes: number;
  sha256: string;
}

interface DiagnosticItem {
  range?: { start?: { line: number; character: number } };
  severity_label?: string;
  code?: string;
  message: string;
}

export const UnifiedWorkspaceScreen: React.FC = () => {
  const { selectedProject, setActiveScreen } = useApp();
  const { showToast } = useToast();

  const [mode, setMode] = useState<WorkspaceMode>('manual');
  const [files, setFiles] = useState<WsFileMeta[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [diskHash, setDiskHash] = useState<string | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);

  // Live diagnostics & ghost text
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [ghostText, setGhostText] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const diagTimerRef = useRef<number | null>(null);
  const diagCacheRef = useRef<Map<string, DiagnosticItem[]>>(new Map());

  // Save to local modal
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveManifest, setSaveManifest] = useState<SaveManifest | null>(null);
  const [saveManifestErr, setSaveManifestErr] = useState<string | null>(null);

  const projectId = selectedProject?.id || null;

  const openFile = useCallback(
    async (path: string) => {
      if (!projectId) return;
      try {
        const res = await apiClient.getWorkspaceFile(projectId, path);
        if (res.success && res.data) {
          setActivePath(res.data.path);
          setContent(res.data.content);
          setDiskHash(res.data.sha256);
          setDirty(false);
          setGhostText(null);
          setOpenTabs((prev) => (prev.includes(res.data.path) ? prev : [...prev, res.data.path]));
        }
      } catch (err: any) {
        showToast(err?.message || `Failed to open ${path}`, 'error', 3000);
      }
    },
    [projectId, showToast]
  );

  const loadFiles = useCallback(async () => {
    if (!projectId) {
      setFiles([]);
      setOpenTabs([]);
      setActivePath(null);
      setContent('');
      return;
    }
    setLoadingFiles(true);
    try {
      const res = await apiClient.getWorkspaceFiles(projectId);
      const list = res.data?.files || [];
      setFiles(list);
      if (list.length > 0 && !activePath) {
        const preferred =
          list.find((f) => f.path.endsWith('index.html')) ||
          list.find((f) => f.path.endsWith('.tsx') || f.path.endsWith('.ts') || f.path.endsWith('.py')) ||
          list[0];
        await openFile(preferred.path);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed loading workspace files.', 'error', 3000);
    } finally {
      setLoadingFiles(false);
    }
  }, [projectId, activePath, openFile, showToast]);

  useEffect(() => {
    setActivePath(null);
    setOpenTabs([]);
    setContent('');
    setDiagnostics([]);
    loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Debounced live diagnostics (300ms debounce, cached by path + length/slice)
  useEffect(() => {
    if (!projectId || !activePath) return;
    if (diagTimerRef.current !== null) window.clearTimeout(diagTimerRef.current);

    const cacheKey = `${activePath}:${content.length}:${content.slice(0, 120)}`;
    const cached = diagCacheRef.current.get(cacheKey);
    if (cached) {
      setDiagnostics(cached);
      return;
    }

    diagTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiClient.getInlineDiagnostics({
          file_path: activePath,
          content,
          active_line: cursorPos.line - 1,
        });
        const items = (res?.diagnostics || []) as DiagnosticItem[];
        diagCacheRef.current.set(cacheKey, items);
        setDiagnostics(items);
      } catch {
        // Keep silent while typing
      }
    }, 300);

    return () => {
      if (diagTimerRef.current !== null) window.clearTimeout(diagTimerRef.current);
    };
  }, [projectId, activePath, content]);

  const handleSaveFile = async () => {
    if (!projectId || !activePath) return;
    setSaving(true);
    try {
      const res = await apiClient.saveWorkspaceFile(projectId, {
        path: activePath,
        content,
        expected_hash: diskHash,
      });
      if (res.success && res.data) {
        setDiskHash(res.data.sha256);
        setDirty(false);
        showToast(
          res.data.backup_path
            ? `Saved ${activePath} (backup created).`
            : `Saved ${activePath} to working copy.`,
          'success',
          2800
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'Save failed (check conflict or secret scan).', 'error', 4000);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSaveModal = async () => {
    if (!projectId) return;
    setSaveManifest(null);
    setSaveManifestErr(null);
    setSaveOpen(true);
    try {
      const res = await apiClient.getWorkspaceSaveManifest(projectId);
      setSaveManifest(res.data);
    } catch (err: any) {
      setSaveManifestErr(err?.message || 'Save manifest blocked or unavailable.');
    }
  };

  const completionSeqRef = useRef(0);

  const handleRequestGhost = async () => {
    if (!projectId || !activePath) return;
    completionSeqRef.current += 1;
    try {
      const res = await apiClient.getInlineCompletion({
        file_path: activePath,
        content,
        line: cursorPos.line - 1,
        character: cursorPos.col - 1,
        seq: completionSeqRef.current,
      });
      const text = res?.items?.[0]?.insertText || '';
      if (text) {
        setGhostText(text);
        showToast('Inline suggestion ready — click [accept] or [dismiss].', 'info', 2500);
      } else {
        showToast('No inline suggestion at current cursor.', 'info', 2000);
      }
    } catch (err: any) {
      showToast(err?.message || 'Suggestion unavailable.', 'error', 2500);
    }
  };

  const language = (() => {
    const p = (activePath || '').toLowerCase();
    if (p.endsWith('.py')) return 'python';
    if (p.endsWith('.ts') || p.endsWith('.tsx')) return 'typescript';
    if (p.endsWith('.js') || p.endsWith('.jsx')) return 'javascript';
    if (p.endsWith('.html')) return 'html';
    if (p.endsWith('.css')) return 'css';
    if (p.endsWith('.json')) return 'json';
    return 'plaintext';
  })();

  if (!selectedProject) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <EmptyState
          icon={<FolderGit2 className="w-5 h-5" />}
          title="no project selected"
          description="Select or upload a project to open its working copy in the Code & Site Workspace."
          action={
            <Button variant="primary" onClick={() => setActiveScreen('upload')}>
              [upload project]
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3rem)] bg-[var(--term-bg)] text-[var(--term-text)] font-mono">
      {/* Top Mode & Action Bar */}
      <div className="shrink-0 px-4 py-2 border-b border-[var(--term-border)] bg-[var(--term-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {(['manual', 'theme', 'redesign'] as WorkspaceMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-[4px] border text-[11px] transition-colors ${
                mode === m
                  ? 'border-[var(--term-accent)] text-[var(--term-accent)] bg-[var(--term-accent)]/10'
                  : 'border-[var(--term-border)] text-[var(--term-muted)] hover:text-[var(--term-text)]'
              }`}
            >
              [{m}]
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleRequestGhost}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>[suggest]</span>
          </Button>
          <Button size="sm" variant="secondary" isLoading={saving} disabled={!dirty || !activePath} onClick={handleSaveFile}>
            <Save className="w-3.5 h-3.5" />
            <span>[save{dirty ? '*' : ''}]</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={handleOpenSaveModal}>
            <span>[save to local]</span>
          </Button>
          <Button size="sm" variant="primary" onClick={() => setActiveScreen('redesign')}>
            <ExternalLink className="w-3.5 h-3.5" />
            <span>[preview / studio]</span>
          </Button>
        </div>
      </div>

      {/* Main 3-pane split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Working-copy file tree */}
        <aside className="lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--term-border)] bg-[var(--term-bg)] overflow-y-auto p-2.5 space-y-1 max-h-40 lg:max-h-none">
          <div className="px-2 py-1 text-[10px] uppercase text-[var(--term-muted)] border-b border-[var(--term-border)] mb-1">
            working-copy/ ({files.length})
          </div>
          {loadingFiles ? (
            <p className="px-2 py-3 text-[11px] text-[var(--term-muted)]">loading files...</p>
          ) : files.length === 0 ? (
            <p className="px-2 py-3 text-[11px] text-[var(--term-muted)]">
              no source files found. upload files first.
            </p>
          ) : (
            files.map((f) => {
              const active = f.path === activePath;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => openFile(f.path)}
                  className={`w-full text-left px-2 py-1 rounded-[4px] text-[11px] flex items-center gap-1.5 truncate transition-colors ${
                    active
                      ? 'bg-[var(--term-surface)] text-[var(--term-accent)] font-semibold'
                      : 'text-[var(--term-muted)] hover:text-[var(--term-text)] hover:bg-white/[0.03]'
                  }`}
                >
                  <FileCode2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">{f.path}</span>
                </button>
              );
            })
          )}
        </aside>

        {/* Center: Tabs + Monaco */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0A0A0A]">
          {openTabs.length > 0 && (
            <div className="shrink-0 flex items-center gap-1 px-2 py-1 border-b border-[var(--term-border)] bg-[var(--term-surface)] overflow-x-auto no-scrollbar">
              {openTabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => openFile(t)}
                  className={`px-2.5 py-1 rounded-[4px] text-[11px] whitespace-nowrap border ${
                    t === activePath
                      ? 'border-[var(--term-accent)]/50 text-[var(--term-accent)] bg-[var(--term-bg)]'
                      : 'border-transparent text-[var(--term-muted)] hover:text-[var(--term-text)]'
                  }`}
                >
                  {t.split('/').pop()}
                </button>
              ))}
            </div>
          )}

          {ghostText && (
            <div className="shrink-0 px-3 py-2 border-b border-[var(--term-accent)]/40 bg-[var(--term-accent)]/10 text-[11px] flex items-center justify-between gap-2">
              <span className="truncate text-[var(--term-accent)]">❯ suggestion: {ghostText}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setContent((prev) => `${prev}${prev.endsWith('\n') ? '' : '\n'}${ghostText}`);
                    setDirty(true);
                    setGhostText(null);
                  }}
                  className="text-[var(--term-accent)] font-semibold hover:underline"
                >
                  [accept]
                </button>
                <button
                  type="button"
                  onClick={() => setGhostText(null)}
                  className="text-[var(--term-muted)] hover:text-white"
                >
                  [dismiss]
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0">
            {activePath ? (
              <Editor
                height="100%"
                theme="vs-dark"
                language={language}
                value={content}
                onChange={(val) => {
                  setContent(val ?? '');
                  setDirty(true);
                }}
                onMount={(editor) => {
                  editor.onDidChangeCursorPosition((ev) => {
                    setCursorPos({ line: ev.position.lineNumber, col: ev.position.column });
                  });
                }}
                options={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 13,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--term-muted)]">
                select a file from working-copy/ to edit.
              </div>
            )}
          </div>
        </section>

        {/* Right: AI Diagnostics / Theme / Redesign Panel */}
        <aside className="lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--term-border)] bg-[var(--term-bg)] overflow-y-auto p-3 space-y-3 text-xs">
          {mode !== 'manual' && (
            <div className="p-3 rounded-[4px] border border-[var(--term-border)] bg-[var(--term-surface)] space-y-2">
              <div className="flex items-center gap-1.5 text-[var(--term-accent)] font-semibold">
                <Palette className="w-3.5 h-3.5" />
                <span>mode: [{mode}]</span>
              </div>
              <p className="text-[11px] text-[var(--term-muted)] leading-relaxed">
                {mode === 'theme'
                  ? 'Theme mode changes only colors, typography, spacing, radius, and tokens. Markup stays intact.'
                  : 'Redesign mode proposes a page-level layout & accessibility plan. Original files are never modified.'}
              </p>
              <Button size="sm" variant="primary" fullWidth onClick={() => setActiveScreen('redesign')}>
                [open plan &amp; preview studio]
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[10px] uppercase text-[var(--term-muted)] border-b border-[var(--term-border)] pb-1">
              <span>diagnostics</span>
              <span>[{diagnostics.length}]</span>
            </div>
            {diagnostics.length === 0 ? (
              <p className="text-[11px] text-[var(--term-accent)]">[ok] no issues detected.</p>
            ) : (
              diagnostics.map((d, i) => (
                <div
                  key={i}
                  className="p-2 rounded-[4px] border border-[var(--term-amber)]/35 bg-[var(--term-surface)] space-y-1 text-[11px]"
                >
                  <div className="flex items-center gap-1 text-[var(--term-amber)]">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span className="font-semibold">{d.code || d.severity_label || 'issue'}</span>
                  </div>
                  <p className="text-[var(--term-text)]">{d.message}</p>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Status Bar */}
      <footer className="shrink-0 h-7 px-3 border-t border-[var(--term-border)] bg-[var(--term-surface)] flex items-center justify-between gap-4 text-[10.5px] text-[var(--term-muted)] overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-3 whitespace-nowrap">
          <span className="text-[var(--term-accent)]">[{language}]</span>
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>{diagnostics.length} diagnostics</span>
        </div>
        <div className="flex items-center gap-2 whitespace-nowrap">
          <Badge variant="info">working-copy</Badge>
          <Badge variant="verified">original protected</Badge>
        </div>
      </footer>

      <SaveToLocalModal
        isOpen={saveOpen}
        onClose={() => setSaveOpen(false)}
        manifest={saveManifest}
        errorMessage={saveManifestErr}
        zipUrl={projectId ? apiClient.getWorkspaceZipUrl(projectId) : ''}
      />
    </div>
  );
};
