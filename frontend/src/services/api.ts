// Centralized typed HTTP client connecting to backend FastAPI routes

import {
  APIResponse,
  HealthResponse,
  ProjectResponse,
  ProjectCreate,
  PaginatedData,
  FileItemResponse,
  SymbolItemResponse,
  RelationshipItemResponse,
  AnalysisTriggerRequest,
  AnalysisJobResponse,
  EmbeddingsGenerationResponse,
  SearchResponse,
  ChatResponse,
  BugDetectionResponse,
  CodeGraphResponse,
  ProjectMemoryResponse,
  ProvidersListResponse,
  ProviderTestResponse,
  ProviderKeysListResponse,
  SetProviderKeyRequest,
  SetProviderKeyResponse,
  DeleteProviderKeyResponse,
  UserAuthResponse,
  ProjectDocumentationResponse,
  FullDiagnosticsResponse,
  RepairActionResponse,
  ApiLogItem,
  LiveAssistSettings,
  AssistProposal,
  DesignSpecRecord,
  RecreationPatchRecord,
} from '../types/api';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1';

// Global Diagnostic API Network Log Store
export const diagnosticLogs: ApiLogItem[] = [];
let logListeners: ((logs: ApiLogItem[]) => void)[] = [];

export function subscribeToApiLogs(listener: (logs: ApiLogItem[]) => void) {
  logListeners.push(listener);
  return () => {
    logListeners = logListeners.filter((l) => l !== listener);
  };
}

function pushApiLog(item: ApiLogItem) {
  diagnosticLogs.unshift(item);
  if (diagnosticLogs.length > 100) {
    diagnosticLogs.pop();
  }
  logListeners.forEach((l) => l([...diagnosticLogs]));
}

class APIClient {
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<APIResponse<T>> {
    const url = `${BASE_URL}${endpoint}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('codebase_memory_token') : null;
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const headers = {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...options.headers,
    };

    const method = options.method || 'GET';
    const logId = String(Date.now()) + Math.random().toString(36).slice(2, 6);
    const startTime = performance.now();

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      const latencyMs = Math.round(performance.now() - startTime);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errData = await response.json();
          if (errData && errData.detail) {
            errorMessage = typeof errData.detail === 'string' ? errData.detail : JSON.stringify(errData.detail);
          } else if (errData && errData.message) {
            errorMessage = errData.message;
          }
        } catch {
          // fallback to text error
        }

        pushApiLog({
          id: logId,
          timestamp: new Date().toLocaleTimeString(),
          method,
          url: endpoint,
          status: response.status,
          latencyMs,
          error: errorMessage,
        });

        throw new Error(errorMessage);
      }

      pushApiLog({
        id: logId,
        timestamp: new Date().toLocaleTimeString(),
        method,
        url: endpoint,
        status: response.status,
        latencyMs,
      });

      const data: APIResponse<T> = await response.json();
      return data;
    } catch (err: any) {
      pushApiLog({
        id: logId,
        timestamp: new Date().toLocaleTimeString(),
        method,
        url: endpoint,
        status: 'ERROR',
        latencyMs: Math.round(performance.now() - startTime),
        error: err.message || 'Network connection failed',
      });
      console.error(`API Error on ${url}:`, err);
      throw err;
    }
  }

  // --- Health Checks ---
  async getHealth(): Promise<APIResponse<HealthResponse>> {
    return this.request<HealthResponse>('/health');
  }

  // --- Authentication ---
  async login(payload: { email: string; password: string }): Promise<UserAuthResponse> {
    const url = `${BASE_URL}/auth/login`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let errText = 'Login failed';
      try {
        const d = await res.json();
        errText = d.detail || d.message || errText;
      } catch {}
      throw new Error(errText);
    }
    return res.json();
  }

  async register(payload: { full_name: string; email: string; password: string }): Promise<UserAuthResponse> {
    const url = `${BASE_URL}/auth/register`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let errText = 'Registration failed';
      try {
        const d = await res.json();
        errText = d.detail || d.message || errText;
      } catch {}
      throw new Error(errText);
    }
    return res.json();
  }

  async forgotPassword(email: string): Promise<{ message: string; reset_token?: string }> {
    const url = `${BASE_URL}/auth/forgot-password`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return res.json();
  }

  // --- Projects ---
  async listProjects(): Promise<APIResponse<ProjectResponse[]>> {
    return this.request<ProjectResponse[]>('/projects');
  }

  async getProject(projectId: string): Promise<APIResponse<ProjectResponse>> {
    return this.request<ProjectResponse>(`/projects/${projectId}`);
  }

  async createProject(payload: ProjectCreate): Promise<APIResponse<ProjectResponse>> {
    return this.request<ProjectResponse>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteProject(projectId: string): Promise<APIResponse<{ message: string }>> {
    return this.request<{ message: string }>(`/projects/${projectId}`, {
      method: 'DELETE',
    });
  }

  // --- Project Files, Symbols & Relationships ---
  async getProjectFiles(
    projectId: string,
    params?: { language?: string; status?: string; limit?: number; offset?: number }
  ): Promise<APIResponse<PaginatedData<FileItemResponse>>> {
    const query = new URLSearchParams();
    if (params?.language) query.append('language', params.language);
    if (params?.status) query.append('status', params.status);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.offset) query.append('offset', String(params.offset));

    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedData<FileItemResponse>>(`/projects/${projectId}/files${qs}`);
  }

  async getProjectSymbols(
    projectId: string,
    params?: { kind?: string; name?: string; file_id?: string; limit?: number; offset?: number }
  ): Promise<APIResponse<PaginatedData<SymbolItemResponse>>> {
    const query = new URLSearchParams();
    if (params?.kind) query.append('kind', params.kind);
    if (params?.name) query.append('name', params.name);
    if (params?.file_id) query.append('file_id', params.file_id);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.offset) query.append('offset', String(params.offset));

    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedData<SymbolItemResponse>>(`/projects/${projectId}/symbols${qs}`);
  }

  async getProjectRelationships(
    projectId: string,
    params?: { relationship_type?: string; target_name?: string; limit?: number; offset?: number }
  ): Promise<APIResponse<PaginatedData<RelationshipItemResponse>>> {
    const query = new URLSearchParams();
    if (params?.relationship_type) query.append('relationship_type', params.relationship_type);
    if (params?.target_name) query.append('target_name', params.target_name);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.offset) query.append('offset', String(params.offset));

    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedData<RelationshipItemResponse>>(`/projects/${projectId}/relationships${qs}`);
  }

  async getProjectMemory(projectId: string): Promise<APIResponse<ProjectMemoryResponse>> {
    return this.request<ProjectMemoryResponse>(`/projects/${projectId}/memory`);
  }

  // --- Uploads (aligned with POST /api/v1/upload/{project_id}) ---
  private async uploadToProject(projectId: string, files: File[]): Promise<APIResponse<any>> {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));

    const endpoint = `/upload/${encodeURIComponent(projectId)}`;
    const url = `${BASE_URL}${endpoint}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('codebase_memory_token') : null;
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const logId = String(Date.now()) + Math.random().toString(36).slice(2, 6);
    const startTime = performance.now();

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: formData,
      });
      const latencyMs = Math.round(performance.now() - startTime);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errData = await response.json();
          if (errData?.detail) {
            errorMessage = typeof errData.detail === 'string' ? errData.detail : JSON.stringify(errData.detail);
          } else if (errData?.message) {
            errorMessage = errData.message;
          }
        } catch {
          // keep fallback status text
        }
        pushApiLog({
          id: logId,
          timestamp: new Date().toLocaleTimeString(),
          method: 'POST',
          url: endpoint,
          status: response.status,
          latencyMs,
          error: errorMessage,
        });
        throw new Error(`Upload failed: ${errorMessage}`);
      }

      pushApiLog({
        id: logId,
        timestamp: new Date().toLocaleTimeString(),
        method: 'POST',
        url: endpoint,
        status: response.status,
        latencyMs,
      });

      return response.json();
    } catch (err: any) {
      if (!String(err?.message || '').startsWith('Upload failed:')) {
        pushApiLog({
          id: logId,
          timestamp: new Date().toLocaleTimeString(),
          method: 'POST',
          url: endpoint,
          status: 'ERROR',
          latencyMs: Math.round(performance.now() - startTime),
          error: err.message || 'Network connection failed',
        });
      }
      throw err;
    }
  }

  async uploadFile(projectId: string, file: File): Promise<APIResponse<any>> {
    return this.uploadToProject(projectId, [file]);
  }

  async uploadZip(projectId: string, file: File): Promise<APIResponse<any>> {
    return this.uploadToProject(projectId, [file]);
  }

  async importGithubRepo(
    projectId: string,
    payload: { repo_url: string; branch?: string; token?: string }
  ): Promise<
    APIResponse<{
      project_id: string;
      job_id: string;
      repo_url: string;
      owner: string;
      repo: string;
      branch?: string | null;
      size_bytes: number;
      files_indexed: number;
      symbols_extracted: number;
      relationships_extracted: number;
      status: string;
    }>
  > {
    return this.request(`/projects/${encodeURIComponent(projectId)}/github-import`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase WS-1: Code & Site Workspace ---
  async getWorkspaceFiles(projectId: string): Promise<APIResponse<{ project_id: string; files: Array<{ path: string; size_bytes: number; sha256: string }> }>> {
    return this.request(`/workspace/${encodeURIComponent(projectId)}/files`);
  }

  async getWorkspaceFile(projectId: string, path: string): Promise<APIResponse<{ path: string; content: string; sha256: string; size_bytes: number }>> {
    return this.request(`/workspace/${encodeURIComponent(projectId)}/file?path=${encodeURIComponent(path)}`);
  }

  async saveWorkspaceFile(
    projectId: string,
    payload: { path: string; content: string; expected_hash?: string }
  ): Promise<APIResponse<{ path: string; sha256: string; size_bytes: number; created: boolean; backup_path?: string | null }>> {
    return this.request(`/workspace/${encodeURIComponent(projectId)}/file`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async getWorkspaceSaveManifest(projectId: string): Promise<
    APIResponse<{
      project_id: string;
      project_kind: 'static' | 'build';
      start_page?: string | null;
      run_command: string;
      file_count: number;
      secret_findings: Array<{ file: string; rule: string }>;
      blocked: boolean;
      files: Array<{ path: string; content: string; sha256: string; size_bytes: number }>;
    }>
  > {
    return this.request(`/workspace/${encodeURIComponent(projectId)}/save-manifest`);
  }

  getWorkspaceZipUrl(projectId: string): string {
    return `${BASE_URL}/workspace/${encodeURIComponent(projectId)}/download-zip`;
  }

  // --- Analysis & Indexing ---
  async triggerAnalysis(payload: AnalysisTriggerRequest): Promise<APIResponse<AnalysisJobResponse>> {
    return this.request<AnalysisJobResponse>('/analysis/trigger', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getAnalysisJob(jobId: string): Promise<APIResponse<AnalysisJobResponse>> {
    return this.request<AnalysisJobResponse>(`/analysis/${jobId}`);
  }

  async generateEmbeddings(
    projectId: string,
    provider: string = 'mock',
    allowConsent: boolean = true
  ): Promise<APIResponse<EmbeddingsGenerationResponse>> {
    return this.request<EmbeddingsGenerationResponse>('/analysis/embeddings', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        embedding_provider: provider,
        allow_external_consent: allowConsent,
      }),
    });
  }

  // --- Semantic Search ---
  async searchCodebase(
    projectId: string,
    query: string,
    filePath?: string,
    topK: number = 5
  ): Promise<APIResponse<SearchResponse>> {
    return this.request<SearchResponse>('/search', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        query,
        file_path: filePath,
        top_k: topK,
      }),
    });
  }

  // --- AI Code Chat ---
  async chatWithCodebase(
    projectId: string,
    query: string,
    conversationHistory: any[] = [],
    llmProvider?: string,
    allowGeneralFallback: boolean = false
  ): Promise<APIResponse<ChatResponse>> {
    return this.request<ChatResponse>('/chat', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        query,
        conversation_history: conversationHistory,
        llm_provider: llmProvider,
        allow_external_consent: true,
        allow_general_fallback: allowGeneralFallback,
      }),
    });
  }

  // --- Bug Detection ---
  async scanForBugs(
    projectId: string,
    filePath?: string,
    severityFilter?: string
  ): Promise<APIResponse<BugDetectionResponse>> {
    return this.request<BugDetectionResponse>('/bugs/scan', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        file_path: filePath,
        severity_filter: severityFilter,
      }),
    });
  }

  async getBugReport(projectId: string): Promise<APIResponse<BugDetectionResponse>> {
    return this.request<BugDetectionResponse>(`/bugs/${projectId}`);
  }

  // --- Code Graph ---
  async getCodeGraph(projectId: string): Promise<APIResponse<CodeGraphResponse>> {
    return this.request<CodeGraphResponse>(`/graph/${projectId}`);
  }

  // --- Advanced Code Intelligence Features ---
  async getImpactRadar(projectId: string, target: string): Promise<APIResponse<any>> {
    const query = new URLSearchParams({ target });
    return this.request<any>(`/advanced/${projectId}/impact-radar?${query.toString()}`);
  }

  async getProjectXRay(projectId: string): Promise<APIResponse<any>> {
    return this.request<any>(`/advanced/${projectId}/x-ray`);
  }

  async getOnboardingGuide(projectId: string, level: string = 'Beginner'): Promise<APIResponse<any>> {
    const query = new URLSearchParams({ level });
    return this.request<any>(`/advanced/${projectId}/onboarding?${query.toString()}`);
  }

  async getCodeHealth(projectId: string): Promise<APIResponse<any>> {
    return this.request<any>(`/advanced/${projectId}/code-health`);
  }

  async explainMultilingual(payload: {
    project_id: string;
    file_path: string;
    symbol_name?: string;
    language: string;
    level: string;
  }): Promise<APIResponse<any>> {
    return this.request<any>('/advanced/multilingual-explain', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getPreChangeRisk(projectId: string, target: string): Promise<APIResponse<any>> {
    const query = new URLSearchParams({ target });
    return this.request<any>(`/advanced/${projectId}/pre-change-risk?${query.toString()}`);
  }

  async getProjectDocumentation(projectId: string, docType: string = 'full'): Promise<APIResponse<ProjectDocumentationResponse>> {
    const query = new URLSearchParams({ doc_type: docType });
    return this.request<ProjectDocumentationResponse>(`/advanced/${projectId}/documentation?${query.toString()}`);
  }

  // --- AI Provider Discovery, BYOK Vault & Diagnostics ---
  private getAuthHeaders(includeJson: boolean = false): Record<string, string> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('codebase_memory_token') : null;
    const headers: Record<string, string> = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }

  async getAIProviders(): Promise<ProvidersListResponse> {
    const url = `${BASE_URL}/ai/providers`;
    const res = await fetch(url, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to fetch AI providers: ${res.statusText}`);
    return res.json();
  }

  async testAIProvider(provider: string): Promise<ProviderTestResponse> {
    const url = `${BASE_URL}/ai/providers/test`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ provider }),
    });
    if (!res.ok) throw new Error(`Provider test failed: ${res.statusText}`);
    return res.json();
  }

  async listProviderKeys(): Promise<ProviderKeysListResponse> {
    const url = `${BASE_URL}/ai/keys`;
    const res = await fetch(url, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to load BYOK key status: ${res.statusText}`);
    return res.json();
  }

  async saveProviderKey(payload: SetProviderKeyRequest): Promise<SetProviderKeyResponse> {
    const url = `${BASE_URL}/ai/keys`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const d = await res.json();
        msg = d.detail || msg;
      } catch {}
      throw new Error(`Failed to save key: ${msg}`);
    }
    return res.json();
  }

  async deleteProviderKey(provider: string): Promise<DeleteProviderKeyResponse> {
    const url = `${BASE_URL}/ai/keys/${encodeURIComponent(provider)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const d = await res.json();
        msg = d.detail || msg;
      } catch {}
      throw new Error(`Failed to delete key: ${msg}`);
    }
    return res.json();
  }

  async setDefaultProvider(provider: string): Promise<{ default_provider: string }> {
    const url = `${BASE_URL}/ai/default`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ provider }),
    });
    if (!res.ok) throw new Error(`Failed to set default provider: ${res.statusText}`);
    return res.json();
  }

  // --- In-App System Health & Diagnostics Center ---
  async getFullDiagnostics(): Promise<FullDiagnosticsResponse> {
    const url = `${BASE_URL}/diagnostics/full`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Diagnostics check failed: ${res.statusText}`);
    return res.json();
  }

  async executeRepair(action: string, projectId?: string): Promise<RepairActionResponse> {
    const url = `${BASE_URL}/diagnostics/repair`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, project_id: projectId }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Repair failed: ${err}`);
    }
    return res.json();
  }

  // --- Phase 2 & 3: Live Assist & Trust Verification ---
  async getLiveAssistSettings(): Promise<LiveAssistSettings> {
    const res = await fetch(`${BASE_URL}/live-assist/settings`, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to fetch Live Assist settings: ${res.statusText}`);
    return res.json();
  }

  async updateLiveAssistSettings(payload: {
    enabled?: boolean;
    idle_seconds?: number;
    daily_budget?: number;
  }): Promise<LiveAssistSettings> {
    const res = await fetch(`${BASE_URL}/live-assist/settings`, {
      method: 'PUT',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Failed to update Live Assist settings: ${res.statusText}`);
    return res.json();
  }

  async analyzeLiveAssistPause(payload: {
    project_id?: string;
    file_path: string;
    content: string;
    cursor_line: number;
    screen_name?: string;
    recent_edits?: string[];
    lint_messages?: string[];
    force?: boolean;
  }): Promise<{
    triggered: boolean;
    reason?: string;
    intent?: string;
    provider_used?: string;
    offline_mode?: boolean;
    proposals: AssistProposal[];
  }> {
    const res = await fetch(`${BASE_URL}/live-assist/analyze`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Live Assist analysis failed: ${res.statusText}`);
    return res.json();
  }

  async askLiveAssist(payload: {
    project_id?: string;
    file_path: string;
    content: string;
    cursor_line: number;
    question: string;
  }): Promise<{ triggered: boolean; intent?: string; proposals: AssistProposal[] }> {
    const res = await fetch(`${BASE_URL}/live-assist/ask`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Live Assist question failed: ${res.statusText}`);
    return res.json();
  }

  async listLiveAssistProposals(projectId?: string): Promise<{ pending_count: number; proposals: AssistProposal[] }> {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${BASE_URL}/live-assist/proposals${qs}`, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to list proposals: ${res.statusText}`);
    return res.json();
  }

  async applyLiveAssistProposal(
    proposalId: string,
    currentContent: string,
    confirmMultiFile: boolean = false
  ): Promise<AssistProposal> {
    const res = await fetch(`${BASE_URL}/live-assist/proposals/${encodeURIComponent(proposalId)}/apply`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ current_content: currentContent, confirm_multi_file: confirmMultiFile }),
    });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const d = await res.json();
        detail = d.detail || detail;
      } catch {}
      throw new Error(detail);
    }
    return res.json();
  }

  async undoLiveAssistProposal(proposalId: string): Promise<AssistProposal> {
    const res = await fetch(`${BASE_URL}/live-assist/proposals/${encodeURIComponent(proposalId)}/undo`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ write_to_disk: false }),
    });
    if (!res.ok) throw new Error(`Undo failed: ${res.statusText}`);
    return res.json();
  }

  async dismissLiveAssistProposal(proposalId: string): Promise<AssistProposal> {
    const res = await fetch(`${BASE_URL}/live-assist/proposals/${encodeURIComponent(proposalId)}/dismiss`, {
      method: 'POST',
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) throw new Error(`Dismiss failed: ${res.statusText}`);
    return res.json();
  }

  async snoozeLiveAssistFile(filePath: string, snoozed: boolean = true): Promise<{ snoozed_files: string[] }> {
    const res = await fetch(`${BASE_URL}/live-assist/snooze`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ file_path: filePath, snoozed }),
    });
    if (!res.ok) throw new Error(`Snooze failed: ${res.statusText}`);
    return res.json();
  }

  // --- Phases 4, 5 & 6: Website Intelligence ---
  async ingestDesignSpec(payload: {
    project_id?: string;
    source_label?: string;
    spec: Record<string, any>;
  }): Promise<DesignSpecRecord> {
    const res = await fetch(`${BASE_URL}/website-intel/specs`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Failed to save Design Spec: ${res.statusText}`);
    return res.json();
  }

  async listDesignSpecs(projectId?: string): Promise<{ specs: DesignSpecRecord[] }> {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${BASE_URL}/website-intel/specs${qs}`, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to fetch Design Specs: ${res.statusText}`);
    return res.json();
  }

  async deleteDesignSpec(specId: string): Promise<{ deleted: boolean }> {
    const res = await fetch(`${BASE_URL}/website-intel/specs/${encodeURIComponent(specId)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) throw new Error(`Failed to delete spec: ${res.statusText}`);
    return res.json();
  }

  async runWebsiteIntelMode(
    specId: string,
    payload: {
      mode: 'recreate' | 'improve' | 'transform' | 'learn';
      project_id?: string;
      component_name?: string;
      theme_override?: Record<string, string>;
      strategy?: 'spec_based' | 'spec_visual' | 'token_transfer';
    }
  ): Promise<any> {
    const res = await fetch(`${BASE_URL}/website-intel/specs/${encodeURIComponent(specId)}/mode`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Mode execution failed: ${res.statusText}`);
    return res.json();
  }

  async createRecreationPatch(
    specId: string,
    payload: {
      project_id: string;
      component_name?: string;
      theme_override?: Record<string, string>;
      strategy?: 'spec_based' | 'spec_visual' | 'token_transfer';
    }
  ): Promise<RecreationPatchRecord> {
    const res = await fetch(`${BASE_URL}/website-intel/specs/${encodeURIComponent(specId)}/recreate`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Recreation analysis failed: ${res.statusText}`);
    return res.json();
  }

  async listRecreationPatches(projectId?: string): Promise<{ patches: RecreationPatchRecord[] }> {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`${BASE_URL}/website-intel/recreate${qs}`, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to fetch patches: ${res.statusText}`);
    return res.json();
  }

  async applyRecreationPatch(
    patchId: string,
    payload: {
      resolution: 'apply' | 'rename' | 'replace';
      new_component_name?: string;
      confirm_overwrite?: boolean;
      write_to_disk?: boolean;
    }
  ): Promise<RecreationPatchRecord> {
    const res = await fetch(`${BASE_URL}/website-intel/recreate/${encodeURIComponent(patchId)}/apply`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const d = await res.json();
        msg = d.detail || msg;
      } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  async rollbackRecreationPatch(patchId: string): Promise<RecreationPatchRecord> {
    const res = await fetch(`${BASE_URL}/website-intel/recreate/${encodeURIComponent(patchId)}/rollback`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ write_to_disk: true }),
    });
    if (!res.ok) throw new Error(`Rollback failed: ${res.statusText}`);
    return res.json();
  }

  // --- Phase 2B: Inline Code Assist LSP REST Bridge ---
  async getInlineCompletion(payload: {
    file_path: string;
    content: string;
    line: number;
    character: number;
    seq: number;
    provider?: string;
    allow_external_consent?: boolean;
  }): Promise<{
    items: Array<{ insertText: string; kind: string }>;
    cancelled: boolean;
    cached: boolean;
    timed_out?: boolean;
    provider_used?: string;
    offline_mode?: boolean;
    latency_ms: number;
  }> {
    const res = await fetch(`${BASE_URL}/editor/completion`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Completion error: ${res.statusText}`);
    return res.json();
  }

  async getInlineDiagnostics(payload: {
    file_path: string;
    content: string;
    active_line?: number;
    include_active_line?: boolean;
  }): Promise<{
    uri: string;
    diagnostics: Array<{
      range: { start: { line: number; character: number }; end: { line: number; character: number } };
      severity: number;
      severity_label: string;
      code: string;
      source: string;
      message: string;
      data?: { title?: string; suggested_fix?: string; explanation?: string };
    }>;
    total_found: number;
    truncated: boolean;
    elapsed_ms: number;
  }> {
    const res = await fetch(`${BASE_URL}/editor/diagnostics`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Diagnostics error: ${res.statusText}`);
    return res.json();
  }

  async getInlineCodeActions(payload: {
    file_path: string;
    content: string;
    line: number;
    diagnostic_code?: string;
  }): Promise<{
    uri: string;
    line: number;
    actions: Array<{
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
    }>;
  }> {
    const res = await fetch(`${BASE_URL}/editor/code-actions`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Code actions error: ${res.statusText}`);
    return res.json();
  }

  async getInlineHover(payload: {
    file_path: string;
    content: string;
    line: number;
  }): Promise<{
    uri: string;
    hover: { contents: { kind: string; value: string }; range: any } | null;
  }> {
    const res = await fetch(`${BASE_URL}/editor/hover`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Hover error: ${res.statusText}`);
    return res.json();
  }

  // --- Phase 8: Project Redesign Studio ---
  async listRedesignSessions(): Promise<{ sessions: any[] }> {
    const res = await fetch(`${BASE_URL}/redesign/sessions`, { headers: this.getAuthHeaders(false) });
    if (!res.ok) throw new Error(`Failed to load sessions: ${res.statusText}`);
    return res.json();
  }

  async startRedesignSession(projectId: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ project_id: projectId }),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  async createRedesignPlan(sessionId: string, mode: 'theme' | 'recreate' | 'redesign', options: Record<string, any>): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/plan`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ mode, options }),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  async approveRedesignPlan(sessionId: string, planId: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/approve`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ plan_id: planId }),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  async rollbackRedesignSession(sessionId: string, targetPatchNumber: number): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/rollback`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ target_patch_number: targetPatchNumber }),
    });
    if (!res.ok) throw new Error(`Rollback failed: ${res.statusText}`);
    return res.json();
  }

  async startRedesignPreview(sessionId: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/preview/start`, {
      method: 'POST',
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  async stopRedesignPreview(sessionId: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/preview/stop`, {
      method: 'POST',
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) throw new Error(`Stop preview failed: ${res.statusText}`);
    return res.json();
  }

  async downloadRedesignZip(sessionId: string): Promise<Blob> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/download`, {
      headers: this.getAuthHeaders(false),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.blob();
  }

  async applyRedesignToOriginal(sessionId: string, confirmApply: boolean): Promise<any> {
    const res = await fetch(`${BASE_URL}/redesign/sessions/${encodeURIComponent(sessionId)}/apply`, {
      method: 'POST',
      headers: this.getAuthHeaders(true),
      body: JSON.stringify({ confirm_apply: confirmApply }),
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { const d = await res.json(); msg = d.detail || msg; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }
}

export const apiClient = new APIClient();
