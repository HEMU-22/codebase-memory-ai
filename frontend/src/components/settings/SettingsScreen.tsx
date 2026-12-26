import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  User,
  Shield,
  Save,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Activity,
  RefreshCw,
  KeyRound,
  Trash2,
  AlertTriangle,
  Zap,
  BellOff,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast, FocusModeOption } from '../../context/ToastContext';
import { apiClient } from '../../services/api';
import { AIProviderInfo, ProviderKeyStatus } from '../../types/api';

const BYOK_IDS = new Set([
  'openai',
  'anthropic',
  'gemini',
  'groq',
  'openrouter',
  'mistral',
  'local_bridge',
]);

function formatContextTokens(tokens?: number): string {
  if (!tokens) return '—';
  if (tokens >= 1000000) return `${Math.round(tokens / 1000000)}M ctx`;
  return `${Math.round(tokens / 1000)}k ctx`;
}

export const SettingsScreen: React.FC = () => {
  const { user } = useApp();
  const { showToast, focusMode, setFocusMode } = useToast();
  const [selectedProvider, setSelectedProvider] = useState<string>('groq');
  const [liveAssistEnabled, setLiveAssistEnabled] = useState<boolean>(true);
  const [liveAssistIdleSec, setLiveAssistIdleSec] = useState<number>(7);
  const [liveAssistBudget, setLiveAssistBudget] = useState<number>(100);
  const [embeddingProvider, setEmbeddingProvider] = useState<string>('mock');
  const [externalConsent, setExternalConsent] = useState<boolean>(true);
  const [autoFallbackEnabled, setAutoFallbackEnabled] = useState<boolean>(true);
  const [savedStatus, setSavedStatus] = useState<boolean>(false);

  // Live provider & BYOK vault state
  const [providers, setProviders] = useState<AIProviderInfo[]>([]);
  const [keyStatuses, setKeyStatuses] = useState<Record<string, ProviderKeyStatus>>({});
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [savingKeyFor, setSavingKeyFor] = useState<string | null>(null);
  const [deletingKeyFor, setDeletingKeyFor] = useState<string | null>(null);
  const [confirmDeleteProvider, setConfirmDeleteProvider] = useState<string | null>(null);
  const [settingDefaultFor, setSettingDefaultFor] = useState<string | null>(null);
  const [isLoadingProviders, setIsLoadingProviders] = useState<boolean>(false);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { status: string; latency_ms?: number; message: string }>
  >({});

  const loadProviders = async () => {
    setIsLoadingProviders(true);
    try {
      const [provRes, keysRes] = await Promise.all([
        apiClient.getAIProviders(),
        apiClient.listProviderKeys().catch(() => null),
      ]);
      if (provRes && provRes.providers) {
        setProviders(provRes.providers);
        if (provRes.default_provider) {
          setSelectedProvider(provRes.default_provider);
        }
        if (typeof provRes.auto_fallback_enabled === 'boolean') {
          setAutoFallbackEnabled(provRes.auto_fallback_enabled);
        }
      }
      if (keysRes && Array.isArray(keysRes.keys)) {
        const map: Record<string, ProviderKeyStatus> = {};
        keysRes.keys.forEach((k) => {
          map[k.provider] = k;
        });
        setKeyStatuses(map);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load AI providers.', 'error', 3500);
    } finally {
      setIsLoadingProviders(false);
    }
  };

  useEffect(() => {
    loadProviders();
    apiClient
      .getLiveAssistSettings()
      .then((la) => {
        setLiveAssistEnabled(la.enabled);
        setLiveAssistIdleSec(la.idle_seconds);
        setLiveAssistBudget(la.daily_budget);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTestPing = async (providerId: string) => {
    setTestingProvider(providerId);
    try {
      const res = await apiClient.testAIProvider(providerId);
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          status: res.status,
          latency_ms: res.latency_ms,
          message: res.message,
        },
      }));
      showToast(
        `${providerId.toUpperCase()} test: ${res.status}`,
        res.status === 'online' ? 'success' : res.status === 'unconfigured' ? 'warning' : 'error',
        3000
      );
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          status: 'offline',
          message: err.message || 'Connection test failed',
        },
      }));
      showToast(`Failed to ping ${providerId}.`, 'error', 3000);
    } finally {
      setTestingProvider(null);
    }
  };

  const handleSaveKey = async (providerId: string) => {
    const raw = (keyInputs[providerId] || '').trim();
    if (!raw) {
      showToast('Enter an API key before saving.', 'warning', 3000);
      return;
    }
    setSavingKeyFor(providerId);
    try {
      await apiClient.saveProviderKey({ provider: providerId, api_key: raw });
      // Immediately scrub plaintext key from component memory
      setKeyInputs((prev) => ({ ...prev, [providerId]: '' }));
      showToast(`Encrypted key saved for ${providerId.toUpperCase()}.`, 'success', 3000);
      await loadProviders();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save API key.', 'error', 3500);
    } finally {
      setSavingKeyFor(null);
    }
  };

  const handleConfirmDeleteKey = async () => {
    if (!confirmDeleteProvider) return;
    const providerId = confirmDeleteProvider;
    setDeletingKeyFor(providerId);
    try {
      const res = await apiClient.deleteProviderKey(providerId);
      setConfirmDeleteProvider(null);
      showToast(
        res.configured
          ? `Removed BYOK key for ${providerId.toUpperCase()}. Falling back to backend/.env.`
          : `Removed BYOK key for ${providerId.toUpperCase()}.`,
        'info',
        3000
      );
      await loadProviders();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete API key.', 'error', 3500);
    } finally {
      setDeletingKeyFor(null);
    }
  };

  const handleSetDefault = async (providerId: string) => {
    setSettingDefaultFor(providerId);
    try {
      const res = await apiClient.setDefaultProvider(providerId);
      setSelectedProvider(res.default_provider);
      showToast(`Default provider set to ${res.default_provider.toUpperCase()}.`, 'success', 3000);
      await loadProviders();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update default provider.', 'error', 3500);
    } finally {
      setSettingDefaultFor(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await Promise.all([
        apiClient.setDefaultProvider(selectedProvider),
        apiClient.updateLiveAssistSettings({
          enabled: liveAssistEnabled,
          idle_seconds: liveAssistIdleSec,
          daily_budget: liveAssistBudget,
        }),
      ]);
      setSavedStatus(true);
      showToast('AI Gateway & Live Assist preferences saved.', 'success', 3000);
      setTimeout(() => setSavedStatus(false), 2500);
    } catch (err: any) {
      showToast(err?.message || 'Failed to persist preferences.', 'error', 3500);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-8 font-sans">
      {/* Header */}
      <div className="pb-5 border-b border-[#1F2428] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-cyan-400" />
            Settings & AI Provider Hub
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Model-independent AI Gateway with encrypted BYOK key vault, capability routing, and automatic fallback.
          </p>
        </div>

        <button
          onClick={loadProviders}
          disabled={isLoadingProviders}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#111315] border border-[#1E3A5F] text-xs font-mono text-slate-300 hover:text-white hover:bg-[#12233B] transition-all disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingProviders ? 'animate-spin' : ''}`} />
          <span>Refresh Providers</span>
        </button>
      </div>

      {/* Fallback Chain Summary Banner */}
      <div className="rounded-[4px] bg-[#091526] border border-[#1F2428] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Zap className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
          <div className="text-[11px] text-slate-300 leading-relaxed">
            <span className="font-semibold text-white">Active Fallback Chain: </span>
            <span className="font-mono text-cyan-300">
              {selectedProvider} → next configured cloud → ollama → local_bridge → mock (Offline Mode badge)
            </span>
          </div>
        </div>
        <span
          className={`text-[10px] font-mono px-2.5 py-1 rounded-full border shrink-0 self-start sm:self-auto ${
            autoFallbackEnabled
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-400 border-slate-700'
          }`}
        >
          Auto-Fallback: {autoFallbackEnabled ? 'ON' : 'OFF'}
        </span>
      </div>

      {savedStatus && (
        <div className="p-4 rounded-[4px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>AI provider orchestration preferences saved successfully.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        {/* Section 1: AI Provider Orchestration Hub */}
        <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115] to-[#111315] border border-[#1F2428] p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                Discovered AI Providers & Encrypted BYOK Vault
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                API keys are Fernet-encrypted at rest on the backend, write-only, and never returned after saving.
              </p>
            </div>
            <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-2.5 py-1 rounded">
              {providers.length} Providers Available
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers.map((p) => {
              const testResult = testResults[p.id];
              const isSelected = selectedProvider === p.id;
              const isPinging = testingProvider === p.id;
              const keyStatus = keyStatuses[p.id];
              const supportsByok = BYOK_IDS.has(p.id);
              const caps = p.capabilities;

              const source: 'byok' | 'env' | 'local' | 'none' =
                keyStatus?.source && keyStatus.source !== 'none'
                  ? keyStatus.source
                  : p.source || 'none';
              const needsReentry = Boolean(keyStatus?.needs_reentry);

              const sourceBadge = needsReentry
                ? { label: 'Needs Re-entry', cls: 'bg-red-500/10 text-red-300 border-red-500/30' }
                : source === 'byok'
                ? { label: 'BYOK Encrypted', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' }
                : source === 'env'
                ? { label: '.env Key', cls: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30' }
                : source === 'local'
                ? { label: 'Local', cls: 'bg-purple-500/10 text-purple-300 border-purple-500/30' }
                : { label: 'Not Configured', cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30' };

              return (
                <div
                  key={p.id}
                  className={`rounded-[4px] p-4 border transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#0E2038] border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400/40'
                      : 'bg-[#091526]/80 border-[#1F2428] hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => handleSetDefault(p.id)}
                        className="flex items-center gap-2 text-left"
                        title="Set as default provider"
                      >
                        <div
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            isSelected ? 'border-cyan-400 bg-cyan-400' : 'border-slate-600'
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[#0A0A0A]" />}
                        </div>
                        <h3 className="text-xs font-semibold text-white tracking-wide">{p.name}</h3>
                      </button>

                      <span
                        className={`text-[9px] font-mono font-medium px-2 py-0.5 rounded-full border uppercase shrink-0 ${sourceBadge.cls}`}
                      >
                        {sourceBadge.label}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">{p.description}</p>

                    {/* Capability Pills */}
                    {caps && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#111315] border border-slate-700/80 text-slate-300">
                          {formatContextTokens(caps.max_context_tokens)}
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#111315] border border-slate-700/80 text-slate-300 uppercase">
                          {caps.cost_tier.replace('_', ' ')}
                        </span>
                        {caps.supports_streaming && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-800/40 text-cyan-300">
                            Streaming
                          </span>
                        )}
                        {caps.supports_json_mode && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/40 text-emerald-300">
                            JSON Mode
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-1 pt-2 border-t border-[#1F2428] text-[10px] font-mono">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Default Model:</span>
                        <span className="text-slate-200 font-semibold truncate max-w-[200px]">
                          {p.default_model}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Limits:</span>
                        <span className="text-cyan-300 truncate max-w-[210px]">
                          {p.free_tier_limits}
                        </span>
                      </div>
                    </div>

                    {/* Write-only BYOK Key Vault Control */}
                    {supportsByok && (
                      <div className="mt-3 pt-2.5 border-t border-[#1F2428] space-y-2">
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                          <KeyRound className="w-3 h-3 text-cyan-400" />
                          <span>
                            {source === 'byok'
                              ? 'Stored encrypted key (write-only — enter new value to rotate)'
                              : `Enter ${p.env_var} (stored encrypted)`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            autoComplete="new-password"
                            placeholder={source === 'byok' ? 'Replace stored key...' : 'Paste API key...'}
                            value={keyInputs[p.id] || ''}
                            onChange={(e) =>
                              setKeyInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="flex-1 min-w-0 bg-[#060E1A] border border-[#1A2E4C] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                          />
                          <button
                            type="button"
                            disabled={savingKeyFor === p.id || !(keyInputs[p.id] || '').trim()}
                            onClick={() => handleSaveKey(p.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-[10px] font-semibold transition-all disabled:opacity-40 shrink-0"
                          >
                            {savingKeyFor === p.id ? 'Saving...' : 'Save Key'}
                          </button>
                          {(source === 'byok' || needsReentry) && (
                            <button
                              type="button"
                              disabled={deletingKeyFor === p.id}
                              onClick={() => setConfirmDeleteProvider(p.id)}
                              className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 transition-all shrink-0"
                              title="Delete stored BYOK key"
                              aria-label={`Delete stored key for ${p.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bottom Actions: Set Default / Test Ping / Docs */}
                  <div className="mt-3 pt-2.5 border-t border-[#1F2428] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestPing(p.id)}
                        disabled={isPinging}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#07111E] border border-[#1C3352] text-[10px] font-mono text-cyan-300 hover:text-white hover:bg-[#0E2038] transition-all disabled:opacity-50"
                      >
                        <Activity className={`w-3 h-3 ${isPinging ? 'animate-spin' : ''}`} />
                        <span>{isPinging ? 'Pinging...' : 'Test Ping'}</span>
                      </button>

                      {!isSelected && (
                        <button
                          type="button"
                          disabled={settingDefaultFor === p.id}
                          onClick={() => handleSetDefault(p.id)}
                          className="px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[10px] font-mono text-slate-300 hover:text-white transition-all disabled:opacity-50"
                        >
                          {settingDefaultFor === p.id ? 'Setting...' : 'Set Default'}
                        </button>
                      )}
                      {isSelected && (
                        <span className="text-[10px] font-mono text-cyan-400 font-semibold">
                          Default
                        </span>
                      )}
                    </div>

                    <a
                      href={p.docs_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-400 transition-colors"
                    >
                      <span>Docs</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>

                  {testResult && (
                    <div
                      className={`mt-2 p-2 rounded text-[10px] font-mono ${
                        testResult.status === 'online'
                          ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                          : testResult.status === 'unconfigured'
                          ? 'bg-amber-950/60 border border-amber-500/40 text-amber-300'
                          : 'bg-red-950/60 border border-red-500/40 text-red-300'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold mb-0.5">
                        <span className="uppercase">{testResult.status}</span>
                        {testResult.latency_ms !== undefined && (
                          <span>{testResult.latency_ms.toFixed(1)} ms</span>
                        )}
                      </div>
                      <p className="break-words">{testResult.message}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Embedding Provider Selection */}
          <div className="pt-4 border-t border-[#1F2428] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1 font-medium">
                Active Code Embedding Vector Engine
              </label>
              <select
                value={embeddingProvider}
                onChange={(e) => setEmbeddingProvider(e.target.value)}
                className="w-full bg-[#060E1A] border border-[#1A2E4C] rounded-[4px] px-3.5 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
              >
                <option value="mock">Deterministic Mock (1536d Offline • Zero Egress)</option>
                <option value="openai">OpenAI (text-embedding-3-small • 1536d)</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1 font-medium">
                Storage & Database Architecture
              </label>
              <input
                type="text"
                readOnly
                value="PostgreSQL (pgvector 1536d) + SQLite Auto-Fallback"
                className="w-full bg-[#060E1A] border border-[#1A2E4C] rounded-[4px] px-3.5 py-2.5 text-xs text-slate-400 focus:outline-none font-mono cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Live Assist & Notification Focus Mode (Phases 2 & 7) */}
        <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115] to-[#111315] border border-[#1F2428] p-6 shadow-xl space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            Live Assist &amp; Low-Interruption Focus Mode
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-center justify-between p-3.5 rounded-[4px] bg-[#060E1A] border border-[#1F2428] text-xs text-slate-200 cursor-pointer">
              <span>Live Assist</span>
              <input
                type="checkbox"
                checked={liveAssistEnabled}
                onChange={(e) => setLiveAssistEnabled(e.target.checked)}
                className="rounded bg-[#111315] border-slate-700 text-cyan-500"
              />
            </label>
            <div className="p-3.5 rounded-[4px] bg-[#060E1A] border border-[#1F2428] space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Idle Trigger</span>
                <span className="font-mono text-cyan-300">{liveAssistIdleSec}s</span>
              </div>
              <input
                type="range"
                min={5}
                max={10}
                value={liveAssistIdleSec}
                onChange={(e) => setLiveAssistIdleSec(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div className="p-3.5 rounded-[4px] bg-[#060E1A] border border-[#1F2428] space-y-1">
              <label className="text-xs text-slate-300 block">Daily Budget</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={liveAssistBudget}
                onChange={(e) => setLiveAssistBudget(Number(e.target.value))}
                className="w-full bg-[#0B1220] border border-[#1A2E4C] rounded-lg px-2.5 py-1 text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 p-3.5 rounded-[4px] bg-[#060E1A] border border-[#1F2428]">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <BellOff className="w-4 h-4 text-amber-300" />
              <span>Focus Mode (suppresses Tier 1 badges &amp; Tier 2 toasts)</span>
            </div>
            <select
              value={focusMode}
              onChange={(e) => setFocusMode(e.target.value as FocusModeOption)}
              className="bg-[#0B1220] border border-[#1A2E4C] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="off">Off</option>
              <option value="30m">30 minutes</option>
              <option value="1h">1 hour</option>
              <option value="indefinite">Until I turn it off</option>
            </select>
          </div>
        </div>

        {/* Section 3: Privacy & Security Consent Gate */}
        <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115] to-[#111315] border border-[#1F2428] p-6 shadow-xl space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            Privacy & Source Code Security Gates
          </h2>

          <div className="flex items-start gap-3 p-4 bg-[#060E1A] rounded-[4px] border border-[#1F2428]">
            <input
              type="checkbox"
              id="consent"
              checked={externalConsent}
              onChange={(e) => setExternalConsent(e.target.checked)}
              className="mt-1 rounded bg-[#111315] border-slate-700 text-cyan-500 focus:ring-cyan-500 cursor-pointer"
            />
            <label htmlFor="consent" className="text-xs text-slate-300 leading-relaxed cursor-pointer">
              <span className="font-semibold text-white block mb-0.5">
                Allow External AI Processing (Explicit User Consent)
              </span>
              Strict security verification: Codebase Memory AI will never transmit repository files or code chunks to external cloud LLM providers without explicit user consent. When disabled, only local models (Ollama / Local Bridge) and offline deterministic engines execute.
            </label>
          </div>
        </div>

        {/* Section 3: Developer Profile */}
        <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115] to-[#111315] border border-[#1F2428] p-6 shadow-xl space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-400" />
            Developer Profile
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Full Name</label>
              <input
                type="text"
                readOnly
                value={user?.name || 'Local Workspace User'}
                className="w-full bg-[#060E1A] border border-[#1A2E4C] rounded-[4px] px-3.5 py-2 text-xs text-slate-200 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Email Address</label>
              <input
                type="email"
                readOnly
                value={user?.email || 'Not signed in'}
                className="w-full bg-[#060E1A] border border-[#1A2E4C] rounded-[4px] px-3.5 py-2 text-xs text-slate-200 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-between flex-wrap gap-3 pt-2 pb-6">
          <p className="text-[11px] text-slate-500 font-mono">
            BYOK keys stored Fernet-encrypted in SQLite/Postgres; <code className="text-slate-400">backend/.env</code> remains fallback.
          </p>

          <button
            type="submit"
            className="flex items-center gap-2 px-6 py-2.5 rounded-[4px] bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-cyan-500/20 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Preferences
          </button>
        </div>
      </form>

      {/* Tier 3 Styled In-App Confirmation Modal for Deleting Stored BYOK Key */}
      {confirmDeleteProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0A0A]/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-key-title"
        >
          <div className="w-full max-w-md rounded-[4px] bg-[#111315] border border-red-500/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-[4px] bg-red-500/10 border border-red-500/30 text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-key-title" className="text-sm font-semibold text-white">
                  Delete stored {confirmDeleteProvider.toUpperCase()} API key?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  The encrypted key will be permanently removed from the vault. If no key is set in{' '}
                  <code className="text-slate-300">backend/.env</code>, requests will fall back to the next configured provider or offline mode.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProvider(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingKeyFor === confirmDeleteProvider}
                onClick={handleConfirmDeleteKey}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {deletingKeyFor === confirmDeleteProvider ? 'Deleting...' : 'Delete Key'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
