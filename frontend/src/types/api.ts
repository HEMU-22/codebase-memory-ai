// Core API and Data Models matching FastAPI schemas

export interface APIResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface PaginatedData<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface DatabaseHealthInfo {
  status: string;
  engine: string;
  latency_ms: number;
  pgvector_enabled: boolean;
  tables_accessible: boolean;
  info?: Record<string, any>;
}

export interface HealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  project: string;
  version: string;
  environment: string;
  database: DatabaseHealthInfo;
}

export interface ProjectResponse {
  id: string;
  name: string;
  description?: string;
  repository_url?: string;
  status: string;
  total_files: number;
  source_files?: number;
  document_files?: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectCreate {
  name: string;
  description?: string;
  repository_url?: string;
}

export interface FileItemResponse {
  id: string;
  project_id: string;
  path: string;
  filename: string;
  extension: string;
  language: string;
  size_bytes: number;
  line_count: number;
  status: string;
  error_message?: string;
  created_at: string;
}

export interface SymbolItemResponse {
  id: string;
  project_id: string;
  file_id: string;
  name: string;
  kind: string; // 'function' | 'class' | 'interface' | 'method' | 'variable'
  return_type?: string;
  parameters: any[];
  signature?: string;
  docstring?: string;
  start_line: number;
  end_line: number;
  start_col?: number;
  end_col?: number;
  parent_symbol_id?: string;
  created_at: string;
}

export interface RelationshipItemResponse {
  id: string;
  project_id: string;
  file_id: string;
  source_symbol_id?: string;
  target_symbol_id?: string;
  relationship_type: string; // 'calls' | 'imports' | 'inherits' | 'defines' | 'references'
  target_name: string;
  line_number: number;
  metadata_json?: Record<string, any>;
  created_at: string;
}

export interface AnalysisTriggerRequest {
  project_id: string;
  target_paths?: string[];
  languages?: string[];
}

export interface AnalysisJobResponse {
  job_id: string;
  project_id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  files_processed: number;
  symbols_extracted: number;
  relationships_extracted: number;
  error_message?: string;
  started_at?: string;
  completed_at?: string;
}

export interface EmbeddingsGenerationResponse {
  project_id: string;
  files_chunked: number;
  chunks_created: number;
  embeddings_generated: number;
  status: string;
  provider: string;
}

export interface SearchResultChunkResponse {
  chunk_id: string;
  project_id: string;
  file_id: string;
  file_path: string;
  language: string;
  start_line: number;
  end_line: number;
  chunk_type: string;
  symbol_name?: string;
  symbol_kind?: string;
  content: string;
  score: number;
}

export interface SearchResponse {
  project_id: string;
  query: string;
  total_results: number;
  results: SearchResultChunkResponse[];
}

export interface SourceCitation {
  file_path: string;
  start_line?: number;
  end_line?: number;
  snippet?: string;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  citations?: SourceCitation[];
  model_used?: string;
  provider_used?: string;
  fallback_triggered?: boolean;
  offline_mode?: boolean;
  fallback_reason?: string;
}

export interface ChatResponse {
  project_id: string;
  query: string;
  response: string;
  citations: SourceCitation[];
  model_used?: string;
  provider_used?: string;
  fallback_triggered?: boolean;
  offline_mode?: boolean;
  fallback_reason?: string;
  capabilities_used?: Partial<ProviderCapabilities>;
  is_placeholder: boolean;
  created_at: string;
}

export interface BugReportItem {
  id: string;
  file_path: string;
  line_number?: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  suggested_fix?: string;
}

export interface BugDetectionResponse {
  project_id: string;
  total_issues_found: number;
  issues: BugReportItem[];
  scanned_at: string;
  status: string;
  is_placeholder: boolean;
}

export interface GraphNodePosition {
  x: number;
  y: number;
}

export interface GraphNode {
  id: string;
  type: string;
  data: Record<string, any>;
  position: GraphNodePosition;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface CodeGraphResponse {
  project_id: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ProjectMemoryResponse {
  project_id: string;
  total_files_indexed: number;
  total_symbols_extracted: number;
  total_relationships: number;
  total_embeddings: number;
  embedding_model: string;
  vector_dimension: number;
  memory_status: 'active' | 'indexed_needs_embedding' | 'empty';
}

// --- Advanced Feature Types ---

export interface DependencyPathNode {
  file_path: string;
  symbol_name?: string;
  relationship_type: string;
  line_number?: number;
}

export interface ImpactRadarResponse {
  target_identifier: string;
  target_type: 'file' | 'symbol';
  impact_level: 'Low' | 'Medium' | 'High';
  total_dependents: number;
  directly_dependent_files: string[];
  indirectly_dependent_files: string[];
  dependency_paths: DependencyPathNode[];
  summary: string;
}

export interface ArchitecturalLayer {
  name: string;
  file_count: number;
  detected_files: string[];
  description: string;
}

export interface ProjectXRayResponse {
  project_id: string;
  layers: ArchitecturalLayer[];
  key_relationships: Array<{ from: string; to: string; type: string }>;
  detected_frameworks: string[];
  total_files: number;
}

export interface OnboardingFlowStep {
  step: number;
  title: string;
  category: string;
  file_path: string;
  line_range?: string;
  explanation: string;
}

export interface OnboardingGuideResponse {
  project_id: string;
  project_name: string;
  level: 'Beginner' | 'Advanced';
  high_level_intro: string;
  entry_points: string[];
  key_directories: Array<{ directory: string; description: string }>;
  guided_path: OnboardingFlowStep[];
}

export interface CodeHealthMetricsResponse {
  project_id: string;
  maintainability_index: number;
  total_files: number;
  total_lines: number;
  complex_functions: Array<{
    name: string;
    file_id?: string;
    lines: number;
    start_line: number;
    end_line: number;
  }>;
  potential_duplicate_symbols: Array<{ name: string; occurrences: number }>;
  security_issue_count: number;
  test_coverage_percentage?: number | null;
  recommendations: string[];
  coverage_available: boolean;
}

export interface MultilingualExplanationResponse {
  file_path: string;
  symbol_name?: string;
  language: string;
  level: string;
  explanation: string;
  preserved_code_snippet: string;
  source_citation: string;
}

export interface PreChangeRiskAssessment {
  target: string;
  target_type: string;
  risk_level: 'Low' | 'Medium' | 'High' | 'Critical';
  affected_files: string[];
  affected_symbols: string[];
  risk_factors: string[];
  suggested_verification_steps: string[];
  tests_executed: boolean;
}

export interface SavedProjectMemoryItem {
  id: string;
  project_id: string;
  type: 'conversation' | 'explanation' | 'reference';
  title: string;
  content: string;
  citations?: SourceCitation[];
  created_at: string;
}

export interface ProviderCapabilities {
  supports_streaming: boolean;
  max_context_tokens: number;
  supports_json_mode: boolean;
  supports_code: boolean;
  cost_tier: 'free' | 'free_tier' | 'paid' | 'local';
  requires_api_key: boolean;
  is_local_bridge: boolean;
}

export interface AIProviderInfo {
  id: string;
  name: string;
  category: 'free_tier' | 'self_hosted' | 'commercial' | 'mock';
  is_configured: boolean;
  source?: 'byok' | 'env' | 'local' | 'none';
  default_model: string;
  free_tier_limits: string;
  docs_url: string;
  env_var: string;
  description: string;
  capabilities?: ProviderCapabilities;
}

export interface ProvidersListResponse {
  default_provider: string;
  auto_fallback_enabled?: boolean;
  providers: AIProviderInfo[];
}

export interface ProviderTestResponse {
  provider: string;
  status: 'online' | 'unconfigured' | 'offline';
  latency_ms?: number;
  message: string;
}

export interface ProviderKeyStatus {
  provider: string;
  configured: boolean;
  source: 'byok' | 'env' | 'none';
  needs_reentry: boolean;
  default_model?: string | null;
  is_default: boolean;
}

export interface ProviderKeysListResponse {
  default_provider: string;
  keys: ProviderKeyStatus[];
}

export interface SetProviderKeyRequest {
  provider: string;
  api_key: string;
  default_model?: string;
}

export interface SetProviderKeyResponse {
  provider: string;
  configured: boolean;
  source: string;
  is_default: boolean;
}

export interface DeleteProviderKeyResponse {
  provider: string;
  deleted: boolean;
  configured: boolean;
}

export interface UserAuthResponse {
  access_token: string;
  token_type: string;
  user: {
    id: string;
    email: string;
    full_name?: string;
    is_active: boolean;
    created_at?: string;
  };
}

export interface ProjectDocumentationResponse {
  project_id: string;
  project_name: string;
  doc_type: string;
  markdown_content: string;
  total_symbols_documented: number;
  total_files_covered: number;
  generated_at: string;
}

// --- In-App System Health & Diagnostics Types ---
export interface DiagnosticCheckItem {
  id: string;
  name: string;
  category: string;
  status: 'PASS' | 'FAIL' | 'BLOCKED' | 'WARNING';
  details: string;
  recommendation?: string;
}

export interface FullDiagnosticsResponse {
  timestamp: string;
  overall_status: 'PASS' | 'DEGRADED' | 'FAIL';
  system: {
    os: string;
    python: string;
    project: string;
    version: string;
    environment: string;
    upload_dir: string;
  };
  database: {
    engine: string;
    status: string;
    latency_ms: number;
    pgvector_enabled: boolean;
  };
  metrics: {
    users: number;
    projects: number;
    files: number;
    symbols: number;
    relationships: number;
    embeddings: number;
    jobs: number;
  };
  ai_providers: Record<
    string,
    {
      status: string;
      latency_ms?: number;
      message: string;
    }
  >;
  checks: DiagnosticCheckItem[];
}

export interface RepairActionResponse {
  action: string;
  success: boolean;
  message: string;
  affected_records: number;
  details?: Record<string, any>;
}

export interface ApiLogItem {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  status: number | 'PENDING' | 'ERROR';
  latencyMs?: number;
  error?: string;
}

// --- Phase 2 & 3: Live Assist & Trust Verification Types ---
export type VerificationStatus = 'Verified' | 'Partially verified' | 'Unverified';

export interface VerificationEvidence {
  check_name: string;
  command: string;
  exit_code: number;
  passed: boolean;
  output_excerpt: string;
}

export interface LiveAssistSettings {
  enabled: boolean;
  idle_seconds: number;
  daily_budget: number;
  min_interval_seconds: number;
  snoozed_files: string[];
  used_today: number;
}

export interface AssistProposal {
  id: string;
  project_id?: string | null;
  file_path: string;
  intent: string;
  action_type: 'explain' | 'complete' | 'alternative' | 'ask' | string;
  title: string;
  reason: string;
  explanation?: string | null;
  base_sha256?: string | null;
  proposed_content?: string | null;
  diff_text: string;
  files_touched_count: number;
  verification_status: VerificationStatus;
  verification_evidence: VerificationEvidence[];
  provider_used?: string | null;
  offline_mode: boolean;
  status: 'pending' | 'applied' | 'dismissed' | 'reverted' | 'conflict' | string;
  applied_at?: string | null;
  reverted_at?: string | null;
  restored_content?: string;
  created_at?: string | null;
}

// --- Phases 4, 5 & 6: Website Intelligence Types ---
export interface DesignSpecRecord {
  id: string;
  project_id?: string | null;
  schema_version: string;
  source_label: string;
  source_origin?: string | null;
  behind_login: boolean;
  spec: Record<string, any>;
  created_at?: string | null;
}

export interface RecreationPatchRecord {
  id: string;
  spec_id: string;
  project_id: string;
  target_path: string;
  disk_path?: string;
  component_name: string;
  proposed_content: string;
  diff_text: string;
  conflict_report: {
    has_conflicts: boolean;
    name_collisions: string[];
    route_collisions: string[];
    reused_components: Array<{ role: string; component: string; path: string }>;
    new_dependencies: string[];
    design_system?: { tailwind_config?: string | null; theme_files?: string[] };
    action_required?: string;
  };
  verification_status: VerificationStatus;
  verification_evidence: VerificationEvidence[];
  new_dependencies: string[];
  status: 'pending' | 'applied' | 'rolled_back' | string;
  preview_html?: string;
  applied_at?: string | null;
  rolled_back_at?: string | null;
  created_at?: string | null;
}


