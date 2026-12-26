import React, { useState } from 'react';
import { Check, Copy, Download, FolderOpen, ShieldAlert } from 'lucide-react';
import { Badge, Button, Modal } from '../ui';

export interface SaveManifest {
  project_id: string;
  project_kind: 'static' | 'build';
  start_page?: string | null;
  run_command: string;
  file_count: number;
  secret_findings: Array<{ file: string; rule: string }>;
  blocked: boolean;
  files: Array<{ path: string; content: string; sha256: string; size_bytes: number }>;
}

interface SaveToLocalModalProps {
  isOpen: boolean;
  onClose: () => void;
  manifest: SaveManifest | null;
  zipUrl: string;
  errorMessage?: string | null;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';
}

export const SaveToLocalModal: React.FC<SaveToLocalModalProps> = ({
  isOpen,
  onClose,
  manifest,
  zipUrl,
  errorMessage,
}) => {
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const canPickFolder = supportsDirectoryPicker();

  const handleSaveToFolder = async () => {
    if (!manifest || manifest.blocked) return;
    setSaving(true);
    setSaveError(null);
    setSavedPath(null);

    try {
      const dirHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      for (const f of manifest.files) {
        const parts = f.path.split('/').filter(Boolean);
        let current = dirHandle;
        for (let i = 0; i < parts.length - 1; i++) {
          current = await current.getDirectoryHandle(parts[i], { create: true });
        }
        const fileHandle = await current.getFileHandle(parts[parts.length - 1], { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(f.content);
        await writable.close();
      }
      setSavedPath(dirHandle.name || 'selected folder');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setSaveError(err?.message || 'Could not write to the selected folder.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCommand = async () => {
    if (!manifest) return;
    try {
      await navigator.clipboard.writeText(manifest.run_command);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Save Workspace to Local Computer"
      description="Destination folder is selected strictly by you via the browser picker. Backend never writes to arbitrary paths."
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            [close]
          </Button>
          {manifest && !manifest.blocked && (
            <>
              <a
                href={zipUrl}
                download
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] border border-[var(--term-border)] text-[11px] font-mono text-[var(--term-text)] hover:border-[var(--term-accent)] hover:text-[var(--term-accent)] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>[download zip]</span>
              </a>
              {canPickFolder && (
                <Button variant="primary" size="sm" isLoading={saving} onClick={handleSaveToFolder}>
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>[save to folder]</span>
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <div className="space-y-4 font-mono text-xs">
        {(errorMessage || manifest?.blocked) && (
          <div role="alert" className="p-3 rounded-[4px] border border-[#FCA5A5]/40 bg-[#FCA5A5]/10 text-[#FCA5A5] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">[secret_scan_blocked]</p>
              <p className="mt-0.5">
                {errorMessage ||
                  `Secret detected in '${manifest?.secret_findings?.[0]?.file}' (${manifest?.secret_findings?.[0]?.rule}). Remove it before saving.`}
              </p>
            </div>
          </div>
        )}

        {saveError && (
          <div role="alert" className="p-3 rounded-[4px] border border-[#FCA5A5]/40 bg-[#FCA5A5]/10 text-[#FCA5A5]">
            {saveError}
          </div>
        )}

        {!canPickFolder && manifest && !manifest.blocked && (
          <div className="p-2.5 rounded-[4px] border border-[#FDE68A]/40 bg-[#FDE68A]/10 text-[#FDE68A] text-[11px]">
            Your browser does not support File System Access API folder saving. Use [download zip] instead.
          </div>
        )}

        {manifest && !manifest.blocked && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="verified">secret-scan: pass</Badge>
              <Badge variant="info">{manifest.project_kind}</Badge>
              <Badge variant="default">{manifest.file_count} files</Badge>
            </div>

            <div className="max-h-48 overflow-y-auto border border-[var(--term-border)] rounded-[4px] bg-[var(--term-bg)] divide-y divide-[var(--term-border)]">
              {manifest.files.map((f) => (
                <div key={f.path} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-[var(--term-text)]">{f.path}</span>
                  <span className="text-[var(--term-muted)] shrink-0">{f.size_bytes}B</span>
                </div>
              ))}
            </div>

            {savedPath && (
              <div className="p-3 rounded-[4px] border border-[var(--term-accent)]/40 bg-[var(--term-accent)]/10 space-y-2">
                <p className="text-[var(--term-accent)] font-semibold">
                  ❯ saved {manifest.file_count} file(s) to folder: {savedPath}
                </p>
                {manifest.project_kind === 'static' && manifest.start_page ? (
                  <p className="text-[var(--term-text)] text-[11px]">
                    Open <code>{savedPath}/{manifest.start_page}</code> directly in your browser to view it.
                  </p>
                ) : (
                  <div className="flex items-center justify-between gap-2 p-2 rounded-[4px] bg-[var(--term-bg)] border border-[var(--term-border)]">
                    <code className="text-[11px] text-[var(--term-accent)] truncate">
                      $ {manifest.run_command}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCommand}
                      className="text-[var(--term-muted)] hover:text-[var(--term-accent)] shrink-0 inline-flex items-center gap-1 text-[10px]"
                    >
                      {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCmd ? 'copied' : 'copy'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
