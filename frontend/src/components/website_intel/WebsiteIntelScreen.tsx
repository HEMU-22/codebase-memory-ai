import React, { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  Upload,
  Sparkles,
  Wrench,
  Palette,
  BookOpen,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Monitor,
  Tablet,
  Smartphone,
  RotateCcw,
  Trash2,
  Lock,
  Layers,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { DesignSpecRecord, RecreationPatchRecord, VerificationStatus } from '../../types/api';

type ModeKey = 'recreate' | 'improve' | 'transform' | 'learn';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

const VIEWPORT_WIDTH: Record<ViewportSize, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
};

const VER_BADGE: Record<VerificationStatus, string> = {
  Verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Partially verified': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Unverified: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

export const WebsiteIntelScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const { showToast } = useToast();

  const [specs, setSpecs] = useState<DesignSpecRecord[]>([]);
  const [patches, setPatches] = useState<RecreationPatchRecord[]>([]);
  const [selectedSpecId, setSelectedSpecId] = useState<string>('');
  const [rawJsonInput, setRawJsonInput] = useState<string>('');
  const [activeMode, setActiveMode] = useState<ModeKey>('learn');
  const [modeResult, setModeResult] = useState<any>(null);
  const [activePatch, setActivePatch] = useState<RecreationPatchRecord | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [componentName, setComponentName] = useState<string>('AdaptedSection');
  const [strategy, setStrategy] = useState<'spec_based' | 'spec_visual' | 'token_transfer'>('spec_based');
  const [themeAccent, setThemeAccent] = useState<string>('#80E6AE');
  const [themeBg, setThemeBg] = useState<string>('#000000');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [conflictModalPatch, setConflictModalPatch] = useState<RecreationPatchRecord | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  const loadData = useCallback(async () => {
    try {
      const [specsRes, patchesRes] = await Promise.all([
        apiClient.listDesignSpecs(selectedProject?.id),
        apiClient.listRecreationPatches(selectedProject?.id),
      ]);
      setSpecs(specsRes.specs || []);
      setPatches(patchesRes.patches || []);
      if (!selectedSpecId && specsRes.specs?.length) {
        setSelectedSpecId(specsRes.specs[0].id);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not load Website Intelligence specs.', 'error', 3500);
    }
  }, [selectedProject?.id, selectedSpecId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleImportJson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawJsonInput.trim()) return;
    try {
      const parsed = JSON.parse(rawJsonInput);
      const saved = await apiClient.ingestDesignSpec({
        project_id: selectedProject?.id,
        spec: parsed,
      });
      setRawJsonInput('');
      setSpecs((prev) => [saved, ...prev]);
      setSelectedSpecId(saved.id);
      showToast('Design Spec saved and scrubbed for privacy.', 'success', 3000);
    } catch (err: any) {
      showToast(`Invalid Design Spec JSON: ${err.message}`, 'error', 3500);
    }
  };

  const handleDeleteSpec = async (specId: string) => {
    try {
      await apiClient.deleteDesignSpec(specId);
      setSpecs((prev) => prev.filter((s) => s.id !== specId));
      if (selectedSpecId === specId) {
        setSelectedSpecId('');
        setModeResult(null);
      }
      showToast('Removed Design Spec.', 'info', 2500);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete spec.', 'error', 3000);
    }
  };

  const handleRunMode = async (mode: ModeKey) => {
    if (!selectedSpecId) {
      showToast('Select or import a Design Spec first.', 'warning', 3000);
      return;
    }
    setActiveMode(mode);
    setIsBusy(true);
    try {
      const res = await apiClient.runWebsiteIntelMode(selectedSpecId, {
        mode,
        project_id: selectedProject?.id,
        component_name: componentName,
        strategy,
        theme_override:
          mode === 'transform'
            ? { background: themeBg, accent: themeAccent, surface: '#0F1115', font: 'Outfit, system-ui, sans-serif' }
            : undefined,
      });
      setModeResult(res);
      showToast(`Completed ${mode.toUpperCase()} analysis.`, 'info', 2500);
    } catch (err: any) {
      showToast(err?.message || 'Mode failed.', 'error', 3000);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrepareRecreation = async () => {
    if (!selectedSpecId || !selectedProject) {
      showToast('Select both a Design Spec and an active project.', 'warning', 3000);
      return;
    }
    setIsBusy(true);
    try {
      const patch = await apiClient.createRecreationPatch(selectedSpecId, {
        project_id: selectedProject.id,
        component_name: componentName,
        strategy,
        theme_override: { background: themeBg, accent: themeAccent, surface: '#0F1115' },
      });
      setActivePatch(patch);
      setPatches((prev) => [patch, ...prev]);
      showToast('Prepared project-aware patch with conflict check.', 'success', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Recreation failed.', 'error', 3500);
    } finally {
      setIsBusy(false);
    }
  };

  const handleApplyPatch = async (
    patch: RecreationPatchRecord,
    resolution: 'apply' | 'rename' | 'replace' = 'apply',
    newName?: string,
    confirmOverwrite: boolean = false
  ) => {
    if (patch.conflict_report?.has_conflicts && patch.conflict_report.name_collisions?.length > 0 && resolution === 'apply') {
      setRenameValue(`${patch.component_name}Alt`);
      setConflictModalPatch(patch);
      return;
    }
    try {
      const updated = await apiClient.applyRecreationPatch(patch.id, {
        resolution,
        new_component_name: newName,
        confirm_overwrite: confirmOverwrite,
        write_to_disk: true,
      });
      setActivePatch(updated);
      setPatches((prev) => prev.map((p) => (p.id === patch.id ? updated : p)));
      setConflictModalPatch(null);
      showToast(`Applied ${updated.target_path}. 1-click rollback available.`, 'success', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Failed to apply patch.', 'error', 3500);
    }
  };

  const handleRollback = async (patch: RecreationPatchRecord) => {
    try {
      const updated = await apiClient.rollbackRecreationPatch(patch.id);
      setActivePatch(updated);
      setPatches((prev) => prev.map((p) => (p.id === patch.id ? updated : p)));
      showToast(`Rolled back ${patch.target_path}.`, 'info', 3000);
    } catch (err: any) {
      showToast(err?.message || 'Rollback failed.', 'error', 3500);
    }
  };

  const selectedSpec = specs.find((s) => s.id === selectedSpecId) || null;

  return (
    <div className="p-6 sm:p-8 max-w-6xl mx-auto space-y-6 font-sans">
      {/* Header */}
      <div className="pb-4 border-b border-[#1F2428] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Globe className="w-6 h-6 text-[#80E6AE]" />
            Website Intelligence
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Inspect Design Specs captured by the Manifest V3 extension and adapt original structural patterns to your project.
          </p>
        </div>
        <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 self-start">
          Privacy scrubbed · No proprietary assets copied
        </span>
      </div>

      {/* Top Row: Spec Selector + JSON Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-white">Captured Design Specs ({specs.length})</h2>
            <span className="text-[10px] font-mono text-slate-500">browser-extension/ (MV3)</span>
          </div>
          {specs.length === 0 ? (
            <div className="rounded-[4px] border border-dashed border-white/10 p-5 text-center text-xs text-slate-500">
              No Design Specs yet. Load <code className="text-slate-300">browser-extension/</code> in Chrome or paste a Design Spec JSON on the right.
            </div>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1 scrollbar-thin">
              {specs.map((sp) => (
                <div
                  key={sp.id}
                  onClick={() => setSelectedSpecId(sp.id)}
                  className={`cursor-pointer rounded-[4px] p-3 border flex items-center justify-between gap-2 transition-colors ${
                    sp.id === selectedSpecId
                      ? 'bg-[#0E2038] border-[#80E6AE]/60'
                      : 'bg-[#111315] border-[#1F2428] hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-white truncate">{sp.source_label}</span>
                      {sp.behind_login && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <Lock className="w-2.5 h-2.5" /> Auth Page
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono truncate">
                      {sp.source_origin || 'local import'} · schema v{sp.schema_version}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSpec(sp.id);
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                    aria-label="Delete spec"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleImportJson} className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-2.5">
          <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-[#80E6AE]" /> Import Design Spec JSON
          </h2>
          <textarea
            value={rawJsonInput}
            onChange={(e) => setRawJsonInput(e.target.value)}
            rows={5}
            placeholder='{"schema_version":"1.0","page":{"title":"Sample"},"tokens":{"colors":["#000000","#80E6AE"],"font_sizes":["14px"]},"structure":{"landmarks":["header","main"]}}'
            className="w-full rounded-lg bg-[#000000] border border-white/10 p-2.5 text-[11px] font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#80E6AE]/60"
          />
          <button
            type="submit"
            disabled={!rawJsonInput.trim()}
            className="px-4 py-1.5 rounded-lg bg-[#80E6AE] text-[#000000] text-xs font-semibold disabled:opacity-40"
          >
            Validate, Scrub &amp; Save Spec
          </button>
        </form>
      </div>

      {/* Mode Controls & Recreation Settings */}
      {selectedSpec && (
        <div className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'learn', label: 'Learn', Icon: BookOpen },
                  { id: 'improve', label: 'Improve', Icon: Wrench },
                  { id: 'transform', label: 'Transform', Icon: Palette },
                  { id: 'recreate', label: 'Recreate', Icon: Sparkles },
                ] as Array<{ id: ModeKey; label: string; Icon: React.FC<{ className?: string }> }>
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleRunMode(id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] text-xs font-semibold border transition-all ${
                    activeMode === id
                      ? 'bg-[#80E6AE]/20 border-[#80E6AE] text-[#80E6AE]'
                      : 'bg-[#111315] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as any)}
                aria-label="Recreation strategy"
                className="bg-[#000000] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-300 focus:outline-none focus:border-[#80E6AE]"
              >
                <option value="spec_based">Strategy: Spec-Based</option>
                <option value="spec_visual">Strategy: Spec + Visual</option>
                <option value="token_transfer">Strategy: Token Transfer Only</option>
              </select>
              <input
                type="text"
                value={componentName}
                onChange={(e) => setComponentName(e.target.value)}
                aria-label="Target component name"
                className="bg-[#000000] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white w-40 focus:outline-none focus:border-[#80E6AE]"
              />
              <input
                type="color"
                value={themeBg}
                onChange={(e) => setThemeBg(e.target.value)}
                title="Background token"
                className="w-7 h-7 rounded bg-transparent border border-white/10 cursor-pointer"
              />
              <input
                type="color"
                value={themeAccent}
                onChange={(e) => setThemeAccent(e.target.value)}
                title="Accent token"
                className="w-7 h-7 rounded bg-transparent border border-white/10 cursor-pointer"
              />
              <button
                type="button"
                disabled={isBusy || !selectedProject}
                onClick={handlePrepareRecreation}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#80E6AE] to-[#7DD3FC] text-[#000000] text-xs font-semibold disabled:opacity-40"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Project-Aware Patch</span>
              </button>
            </div>
          </div>

          {/* Mode Output */}
          {modeResult && (
            <div className="rounded-[4px] bg-[#000000] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-white uppercase font-mono">
                  {modeResult.mode} Mode Result
                </span>
                {modeResult.verification && (
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      VER_BADGE[modeResult.verification.status as VerificationStatus] || VER_BADGE.Unverified
                    }`}
                  >
                    {modeResult.verification.status}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">{modeResult.license_notice}</p>

              {modeResult.mode === 'learn' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#0B1220] border border-white/5 space-y-1">
                    <div className="font-semibold text-[#80E6AE]">Structure &amp; Layout</div>
                    <p className="text-slate-300 font-mono text-[11px]">
                      Landmarks: {(modeResult.structure_summary?.landmarks || []).join(', ') || 'None detected'}
                    </p>
                    <p className="text-slate-300 font-mono text-[11px]">
                      Flexbox: {modeResult.layout_explanation?.uses_flexbox ? 'Yes' : 'No'} · Grid:{' '}
                      {modeResult.layout_explanation?.uses_grid ? 'Yes' : 'No'}
                    </p>
                    <p className="text-slate-400 text-[11px]">
                      Inaccessible cross-origin stylesheets: {modeResult.layout_explanation?.inaccessible_stylesheets ?? 0}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B1220] border border-white/5 space-y-1">
                    <div className="font-semibold text-[#80E6AE]">Detected Technologies (No code generated)</div>
                    {(modeResult.technologies || []).length === 0 ? (
                      <p className="text-slate-500 text-[11px]">No framework hints recorded in spec.</p>
                    ) : (
                      (modeResult.technologies || []).map((t: any, idx: number) => (
                        <div key={idx} className="text-[11px] text-slate-200 font-mono">
                          {t.name} ({Math.round((t.confidence || 0) * 100)}%) — {(t.signals || []).join('; ')}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {modeResult.mode === 'improve' && (
                <div className="space-y-2">
                  {(modeResult.improvements || []).map((imp: any) => (
                    <div key={imp.rank} className="p-3 rounded-lg bg-[#0B1220] border border-white/10 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          #{imp.rank} {imp.category}
                        </span>
                        <span className="text-[10px] font-mono text-amber-300">{imp.measured_value}</span>
                      </div>
                      <p className="text-slate-400 text-[11px]">{imp.recommendation}</p>
                    </div>
                  ))}
                </div>
              )}

              {modeResult.theme_tokens_css && (
                <pre className="p-3 rounded-lg bg-[#0B1220] border border-white/10 text-[11px] font-mono text-emerald-300 overflow-x-auto">
                  {modeResult.theme_tokens_css}
                </pre>
              )}

              {modeResult.preview_html && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">Sandboxed Visual Preview</div>
                  <iframe
                    title="Mode preview"
                    sandbox=""
                    srcDoc={modeResult.preview_html}
                    className="w-full h-56 rounded-lg border border-white/10 bg-[#000000]"
                  />
                </div>
              )}

              {modeResult.code && (
                <pre className="p-3 rounded-lg bg-[#0B1220] border border-white/10 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-72">
                  {modeResult.code}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* Phase 6: Project-Aware Patch Approval Gate & Responsive Preview */}
      {activePatch && (
        <div className="rounded-[4px] bg-[#111315] border border-[#80E6AE]/30 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Patch Preview: <code className="text-[#80E6AE]">{activePatch.target_path}</code>
              </h2>
              <p className="text-[11px] text-slate-400">
                Status: {activePatch.status} · Reused components:{' '}
                {activePatch.conflict_report.reused_components.map((c) => c.component).join(', ') || 'None'}
              </p>
              {activePatch.status === 'applied' && activePatch.disk_path && (
                <p className="text-[10px] font-mono text-emerald-300 mt-0.5 break-all">
                  Saved on disk: {activePatch.disk_path}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-mono px-2.5 py-1 rounded-full border ${
                  VER_BADGE[activePatch.verification_status] || VER_BADGE.Unverified
                }`}
              >
                {activePatch.verification_status}
              </span>
              {activePatch.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => handleApplyPatch(activePatch)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold"
                >
                  Approve &amp; Apply
                </button>
              )}
              {activePatch.status === 'applied' && (
                <button
                  type="button"
                  onClick={() => handleRollback(activePatch)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rollback
                </button>
              )}
            </div>
          </div>

          {activePatch.conflict_report.has_conflicts && (
            <div className="p-3 rounded-[4px] bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Conflict detected:</strong>{' '}
                {activePatch.conflict_report.name_collisions.join(', ')}{' '}
                {activePatch.new_dependencies.length > 0 &&
                  `· New dependencies flagged: ${activePatch.new_dependencies.join(', ')}`}
              </div>
            </div>
          )}

          {/* Responsive Preview */}
          {activePatch.preview_html && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-300">Isolated Preview</span>
                {(
                  [
                    { id: 'desktop', Icon: Monitor },
                    { id: 'tablet', Icon: Tablet },
                    { id: 'mobile', Icon: Smartphone },
                  ] as Array<{ id: ViewportSize; Icon: React.FC<{ className?: string }> }>
                ).map(({ id, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewport(id)}
                    className={`p-1.5 rounded-md border ${
                      viewport === id
                        ? 'bg-[#80E6AE]/20 border-[#80E6AE] text-[#80E6AE]'
                        : 'bg-[#000000] border-white/10 text-slate-400'
                    }`}
                    aria-label={`${id} preview`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
              <div className="rounded-[4px] bg-[#000000] border border-white/10 p-3 flex justify-center overflow-x-auto">
                <iframe
                  title="Component preview"
                  sandbox=""
                  srcDoc={activePatch.preview_html}
                  style={{ width: VIEWPORT_WIDTH[viewport], height: '240px' }}
                  className="rounded-lg border border-white/10 bg-[#000000] transition-all"
                />
              </div>
            </div>
          )}

          <pre className="p-3 rounded-[4px] bg-[#000000] border border-white/10 text-[10px] font-mono text-slate-200 overflow-x-auto max-h-60">
            {activePatch.diff_text}
          </pre>
        </div>
      )}

      {/* Patch History */}
      {patches.length > 0 && (
        <div className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-4 space-y-2">
          <h3 className="text-xs font-semibold text-white">Recreation Patch History</h3>
          <div className="space-y-1.5">
            {patches.slice(0, 6).map((p) => (
              <div
                key={p.id}
                onClick={() => setActivePatch(p)}
                className="cursor-pointer p-2.5 rounded-lg bg-[#111315] border border-white/5 hover:border-[#80E6AE]/40 flex items-center justify-between text-[11px] font-mono"
              >
                <span className="text-slate-200 truncate">{p.target_path}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-400 uppercase">{p.status}</span>
                  {p.status === 'applied' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : p.status === 'rolled_back' ? (
                    <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tier 3 Conflict Resolution Modal */}
      {conflictModalPatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[4px] bg-[#111315] border border-amber-500/40 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white">Component Name Conflict Detected</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              <code>{conflictModalPatch.conflict_report.name_collisions.join(', ')}</code> already exists in this project. Choose to rename or explicitly replace it.
            </p>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full bg-[#000000] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-white"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflictModalPatch(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApplyPatch(conflictModalPatch, 'replace', undefined, true)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Replace Existing
              </button>
              <button
                type="button"
                onClick={() => handleApplyPatch(conflictModalPatch, 'rename', renameValue, false)}
                className="px-3 py-1.5 rounded-lg bg-[#80E6AE] text-[#000000] text-xs font-semibold"
              >
                Rename &amp; Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
