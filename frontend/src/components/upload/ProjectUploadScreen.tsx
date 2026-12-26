import React, { useState } from 'react';
import {
  UploadCloud,
  FileArchive,
  FileCode2,
  CheckCircle2,
  AlertCircle,
  Play,
  Cpu,
  Github,
  FolderPlus,
  Loader2,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/api';

interface RejectedEntry {
  filename: string;
  reason: string;
  code?: string;
}

type GitHubStage = 'idle' | 'cloning' | 'indexing' | 'done' | 'error';

export const ProjectUploadScreen: React.FC = () => {
  const { selectedProject, refreshProjects, setSelectedProject } = useApp();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'zip' | 'file' | 'create' | 'github'>('zip');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [githubBranch, setGithubBranch] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [githubStage, setGithubStage] = useState<GitHubStage>('idle');
  const [githubResult, setGithubResult] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedEntry[]>([]);
  const [uploadStatus, setUploadStatus] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [isGeneratingEmbeddings, setIsGeneratingEmbeddings] = useState(false);
  const [jobProgress, setJobProgress] = useState<string | null>(null);

  // 1. Create a New Project
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    setIsUploading(true);
    setUploadStatus(null);

    try {
      const res = await apiClient.createProject({
        name: newProjectName.trim(),
        description: newProjectDesc.trim() || undefined,
      });

      if (res.success && res.data) {
        const msg = `Project "${res.data.name}" created.`;
        setUploadStatus({ type: 'success', text: `${msg} ID: ${res.data.id}` });
        showToast(msg, 'success', 3000);
        await refreshProjects();
        setSelectedProject(res.data);
        setNewProjectName('');
        setNewProjectDesc('');
      }
    } catch (err: any) {
      setUploadStatus({ type: 'error', text: err.message || 'Failed to create project.' });
    } finally {
      setIsUploading(false);
    }
  };

  // 2. Upload ZIP or Individual File (auto-creates project if none selected; backend auto-extracts & auto-indexes)
  const handleFileUpload = async () => {
    if (!selectedFile) {
      setUploadStatus({ type: 'error', text: 'Please select a file to upload.' });
      return;
    }

    setIsUploading(true);
    setUploadStatus(null);
    setRejectedFiles([]);
    setJobProgress('Uploading, validating, and running AST indexing...');

    try {
      let targetProject = selectedProject;
      if (!targetProject) {
        const derivedName = selectedFile.name.replace(/\.[^/.]+$/, '').trim() || 'Uploaded Project';
        setJobProgress(`Creating project "${derivedName}"...`);
        const created = await apiClient.createProject({
          name: derivedName,
          description: `Uploaded from ${selectedFile.name}`,
        });
        if (!created.success || !created.data) {
          throw new Error(created.message || 'Could not auto-create project for upload.');
        }
        targetProject = created.data;
        setSelectedProject(targetProject);
        setJobProgress('Uploading, validating, and running AST indexing...');
      }

      const isZip = selectedFile.name.toLowerCase().endsWith('.zip');
      const res = isZip
        ? await apiClient.uploadZip(targetProject.id, selectedFile)
        : await apiClient.uploadFile(targetProject.id, selectedFile);

      const data = res.data;
      const rejected: RejectedEntry[] = data?.rejected_files || [];
      setRejectedFiles(rejected);

      if (res.success && data) {
        const indexed = data.files_indexed ?? 0;
        const symbols = data.symbols_extracted ?? 0;
        const summary =
          indexed > 0
            ? `Uploaded "${selectedFile.name}" and indexed ${indexed} file(s) (${symbols} symbols).`
            : `Uploaded "${selectedFile.name}". No indexable source files were found.`;

        setUploadStatus({ type: indexed > 0 ? 'success' : 'info', text: summary });
        setJobProgress(
          data.job_id
            ? `Job ${data.job_id.slice(0, 8)} · ${indexed} files indexed · ${symbols} symbols · ${data.relationships_extracted ?? 0} relationships`
            : null
        );
        if (indexed > 0) {
          showToast(summary, 'success', 3500);
        }
        setSelectedFile(null);
        await refreshProjects();
      } else {
        const reason = rejected[0]?.reason || res.message || 'Upload rejected.';
        setUploadStatus({ type: 'error', text: reason });
        setJobProgress(null);
      }
    } catch (err: any) {
      setUploadStatus({ type: 'error', text: err.message || 'Upload failed.' });
      setJobProgress(null);
    } finally {
      setIsUploading(false);
    }
  };

  // 3. Manual Re-Index Trigger
  const handleTriggerIndexing = async () => {
    if (!selectedProject) return;
    setIsIndexing(true);
    setJobProgress('Scanning directory and extracting Tree-sitter AST symbols...');
    setUploadStatus(null);

    try {
      const res = await apiClient.triggerAnalysis({ project_id: selectedProject.id });
      if (res.success && res.data) {
        const msg = `Indexed ${res.data.files_processed} files, ${res.data.symbols_extracted} symbols, and ${res.data.relationships_extracted} relationships.`;
        setJobProgress(msg);
        setUploadStatus({
          type: res.data.files_processed > 0 ? 'success' : 'info',
          text: res.data.files_processed > 0 ? `Analysis complete: ${msg}` : 'No indexable files found for this project.',
        });
        if (res.data.files_processed > 0) {
          showToast(`Indexed ${res.data.files_processed} files.`, 'success', 3000);
        }
        await refreshProjects();
      }
    } catch (err: any) {
      setUploadStatus({ type: 'error', text: err.message || 'Indexing failed.' });
      setJobProgress(null);
    } finally {
      setIsIndexing(false);
    }
  };

  // 4. Generate Embeddings for Semantic RAG Search
  const handleGenerateEmbeddings = async () => {
    if (!selectedProject) return;
    setIsGeneratingEmbeddings(true);
    setUploadStatus(null);

    try {
      const res = await apiClient.generateEmbeddings(selectedProject.id, 'mock', true);
      if (res.success && res.data) {
        const msg = `Generated ${res.data.embeddings_generated} embeddings from ${res.data.chunks_created} chunks.`;
        setUploadStatus({ type: 'success', text: msg });
        showToast(msg, 'success', 3000);
        await refreshProjects();
      }
    } catch (err: any) {
      setUploadStatus({ type: 'error', text: err.message || 'Embeddings generation failed.' });
    } finally {
      setIsGeneratingEmbeddings(false);
    }
  };

  // 5. Real GitHub Repository Import (POST /api/v1/projects/{project_id}/github-import)
  const handleGithubImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim()) {
      setUploadStatus({ type: 'error', text: 'Please enter a GitHub repository URL.' });
      return;
    }
    let targetProject = selectedProject;
    if (!targetProject) {
      const parts = githubUrl.trim().replace(/\.git$/, '').split('/').filter(Boolean);
      const repoName = parts[parts.length - 1] || 'GitHub Project';
      try {
        const created = await apiClient.createProject({
          name: repoName,
          description: `Imported from ${githubUrl.trim()}`,
        });
        if (!created.success || !created.data) {
          throw new Error(created.message || 'Could not auto-create project.');
        }
        targetProject = created.data;
        setSelectedProject(targetProject);
      } catch (err: any) {
        setUploadStatus({ type: 'error', text: err.message || 'Could not auto-create project.' });
        return;
      }
    }
    const cleanUrl = githubUrl.trim();
    if (!cleanUrl) {
      setUploadStatus({ type: 'error', text: 'Please enter a GitHub repository URL.' });
      return;
    }

    const tokenToSend = githubToken.trim() || undefined;
    setGithubToken(''); // Write-only: clear immediately from UI state
    setGithubStage('cloning');
    setGithubResult(null);
    setUploadStatus(null);
    setJobProgress('Cloning repository (shallow, single-branch, hooks disabled)...');

    try {
      const res = await apiClient.importGithubRepo(targetProject.id, {
        repo_url: cleanUrl,
        branch: githubBranch.trim() || undefined,
        token: tokenToSend,
      });

      if (res.success && res.data) {
        setGithubStage('done');
        const msg = `Imported ${res.data.owner}/${res.data.repo}: ${res.data.files_indexed} files indexed (${res.data.symbols_extracted} symbols).`;
        setGithubResult(msg);
        setJobProgress(`Job ${res.data.job_id.slice(0, 8)} · ${res.data.files_indexed} files · ${res.data.symbols_extracted} symbols`);
        setUploadStatus({ type: 'success', text: msg });
        showToast(msg, 'success', 3500);
        await refreshProjects();
      } else {
        setGithubStage('error');
        setUploadStatus({ type: 'error', text: res.message || 'GitHub import failed.' });
        setJobProgress(null);
      }
    } catch (err: any) {
      setGithubStage('error');
      setUploadStatus({ type: 'error', text: err.message || 'GitHub import failed.' });
      setJobProgress(null);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-8">
      <div>
        <div className="flex items-center gap-2 cmai-eyebrow mb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--cmai-accent)]" />
          <span>05 · INGESTION PIPELINE</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5">
          <UploadCloud className="w-6 h-6 text-[#80E6AE]" />
          Upload & Index
        </h1>
        <p className="text-sm text-[#9CA3AF] mt-1">
          Upload ZIP archives, source files, or import directly from GitHub. Files are validated, extracted safely, and AST-indexed automatically.
        </p>
      </div>

      {/* Progress Banner */}
      {jobProgress && (
        <div className="p-3.5 bg-[#80E6AE]/10 border border-[#80E6AE]/25 rounded-[12px] text-xs font-mono text-[#80E6AE] flex items-center gap-2">
          {(isUploading || isIndexing || githubStage === 'cloning') && (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          )}
          <span>{jobProgress}</span>
        </div>
      )}

      {/* Active Project Context */}
      <div className="bg-[#111315] border border-[#1F2428] rounded-[16px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="cmai-eyebrow">Target Project Context</span>
          <p className="text-sm font-semibold text-white mt-1">
            {selectedProject ? selectedProject.name : 'No Project Selected'}
          </p>
          <p className="text-xs font-mono text-[#848D9A]">
            {selectedProject
              ? `${selectedProject.id} · ${selectedProject.total_files || 0} indexed files`
              : 'Select or create a project to upload into'}
          </p>
        </div>

        {selectedProject && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTriggerIndexing}
              disabled={isIndexing || isUploading}
              className="flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-white/[0.05] text-[#F5F7FA] border border-white/[0.12] hover:border-[#80E6AE]/40 text-xs font-medium transition-all disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 text-[#80E6AE] ${isIndexing ? 'animate-spin' : ''}`} />
              {isIndexing ? 'Indexing...' : 'Re-Run Indexing'}
            </button>
            <button
              type="button"
              onClick={handleGenerateEmbeddings}
              disabled={isGeneratingEmbeddings}
              className="flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[#80E6AE]/12 text-[#80E6AE] border border-[#80E6AE]/30 hover:bg-[#80E6AE]/20 text-xs font-medium transition-all disabled:opacity-50"
            >
              <Cpu className={`w-3.5 h-3.5 ${isGeneratingEmbeddings ? 'animate-spin' : ''}`} />
              {isGeneratingEmbeddings ? 'Vectorizing...' : 'Generate Embeddings'}
            </button>
          </div>
        )}
      </div>

      {/* Status Alert */}
      {uploadStatus && (
        <div
          role={uploadStatus.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-[12px] text-xs flex items-start gap-3 border ${
            uploadStatus.type === 'success'
              ? 'bg-[#80E6AE]/10 text-[#80E6AE] border-[#80E6AE]/30'
              : uploadStatus.type === 'error'
              ? 'bg-rose-500/10 text-[#FCA5A5] border-rose-500/30'
              : 'bg-[#7DD3FC]/10 text-[#7DD3FC] border-[#7DD3FC]/30'
          }`}
        >
          {uploadStatus.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{uploadStatus.text}</span>
        </div>
      )}

      {/* Per-file rejection list */}
      {rejectedFiles.length > 0 && (
        <div className="p-4 rounded-[12px] bg-[#111315] border border-rose-500/25 space-y-2">
          <p className="text-xs font-semibold text-[#FCA5A5]">Rejected Files ({rejectedFiles.length})</p>
          <ul className="space-y-1 text-xs font-mono text-[#9CA3AF]">
            {rejectedFiles.map((r, idx) => (
              <li key={`${r.filename}-${idx}`}>
                <span className="text-white">{r.filename}</span> — {r.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upload Mode Tabs */}
      <div className="border-b border-[#1F2428] flex flex-wrap gap-5">
        {[
          { id: 'zip', label: 'ZIP Archive', Icon: FileArchive },
          { id: 'file', label: 'Single File', Icon: FileCode2 },
          { id: 'create', label: 'Create Project', Icon: FolderPlus },
          { id: 'github', label: 'GitHub Repository', Icon: Github },
        ].map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as typeof activeTab)}
              className={`pb-3 text-xs font-medium transition-colors flex items-center gap-2 border-b-2 ${
                active
                  ? 'text-[#80E6AE] border-[#80E6AE]'
                  : 'text-[#9CA3AF] border-transparent hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: ZIP Archive Upload */}
      {activeTab === 'zip' && (
        <div className="bg-[#111315] border border-[#1F2428] rounded-[16px] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-[14px] bg-[#80E6AE]/10 border border-[#80E6AE]/25 text-[#80E6AE] flex items-center justify-center mx-auto">
            <FileArchive className="w-7 h-7" />
          </div>
          <div>
            <h3 className="font-display font-semibold text-white text-base">Upload Codebase Archive (.zip)</h3>
            <p className="text-xs text-[#9CA3AF] max-w-md mx-auto mt-1">
              Hardened against Zip-Slip traversal attacks and size limits. Automatically extracts and runs AST indexing.
            </p>
          </div>
          <div className="max-w-md mx-auto">
            <input
              type="file"
              accept=".zip"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#9CA3AF] file:mr-4 file:py-2 file:px-4 file:rounded-[8px] file:border-0 file:text-xs file:font-semibold file:bg-[#80E6AE]/12 file:text-[#80E6AE] hover:file:bg-[#80E6AE]/20 cursor-pointer"
            />
          </div>
          {selectedFile && (
            <p className="text-xs text-[#F5F7FA] font-mono">
              Selected: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
            </p>
          )}
          <button
            type="button"
            onClick={handleFileUpload}
            disabled={!selectedFile || isUploading}
            className="px-6 py-2.5 rounded-[10px] bg-[#80E6AE] text-[#070A09] font-semibold text-xs hover:bg-[#9AF0C0] transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
          >
            {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isUploading ? 'Uploading & Indexing...' : 'Upload & Index Archive'}
          </button>
        </div>
      )}

      {/* Tab 2: Single File Upload */}
      {activeTab === 'file' && (
        <div className="bg-[#111315] border border-[#1F2428] rounded-[16px] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-[14px] bg-[#80E6AE]/10 border border-[#80E6AE]/25 text-[#80E6AE] flex items-center justify-center mx-auto">
            <FileCode2 className="w-7 h-7" />
          </div>
          <div>
            <h3 className="font-display font-semibold text-white text-base">Upload Single Source File or PDF Document</h3>
            <p className="text-xs text-[#9CA3AF] max-w-md mx-auto mt-1">
              Supports .pdf (text-based, up to 500 pages) and source files (.py, .ts, .tsx, .js, .jsx, .java, .c, .cpp, .h, .hpp, .sql). Indexed immediately after upload.
            </p>
          </div>
          <div className="max-w-md mx-auto">
            <input
              type="file"
              accept=".pdf,.py,.ts,.tsx,.js,.jsx,.java,.c,.cpp,.h,.hpp,.sql"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#9CA3AF] file:mr-4 file:py-2 file:px-4 file:rounded-[8px] file:border-0 file:text-xs file:font-semibold file:bg-[#80E6AE]/12 file:text-[#80E6AE] hover:file:bg-[#80E6AE]/20 cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={handleFileUpload}
            disabled={!selectedFile || isUploading}
            className="px-6 py-2.5 rounded-[10px] bg-[#80E6AE] text-[#070A09] font-semibold text-xs hover:bg-[#9AF0C0] transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
          >
            {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isUploading ? 'Uploading & Indexing...' : 'Upload & Index File'}
          </button>
        </div>
      )}

      {/* Tab 3: Create New Project */}
      {activeTab === 'create' && (
        <form onSubmit={handleCreateProject} className="bg-[#111315] border border-[#1F2428] rounded-[16px] p-6 space-y-4">
          <h3 className="font-display font-semibold text-white text-base">Create New Project Namespace</h3>
          <div>
            <label htmlFor="new-project-name" className="text-xs font-medium text-[#F5F7FA] block mb-1.5">
              Project Name *
            </label>
            <input
              id="new-project-name"
              type="text"
              required
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g. Microservices Auth Engine"
              className="w-full bg-[#0A0C0E] border border-white/[0.1] rounded-[10px] px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#80E6AE]"
            />
          </div>
          <div>
            <label htmlFor="new-project-desc" className="text-xs font-medium text-[#F5F7FA] block mb-1.5">
              Description
            </label>
            <textarea
              id="new-project-desc"
              rows={3}
              value={newProjectDesc}
              onChange={(e) => setNewProjectDesc(e.target.value)}
              placeholder="Brief summary of repository purpose and architecture"
              className="w-full bg-[#0A0C0E] border border-white/[0.1] rounded-[10px] px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#80E6AE]"
            />
          </div>
          <button
            type="submit"
            disabled={isUploading || !newProjectName.trim()}
            className="px-6 py-2.5 rounded-[10px] bg-[#80E6AE] text-[#070A09] font-semibold text-xs hover:bg-[#9AF0C0] transition-all disabled:opacity-50"
          >
            {isUploading ? 'Creating...' : 'Create Project'}
          </button>
        </form>
      )}

      {/* Tab 4: Real GitHub Repository Import */}
      {activeTab === 'github' && (
        <form onSubmit={handleGithubImport} className="bg-[#111315] border border-[#1F2428] rounded-[16px] p-6 space-y-5">
          <div>
            <h3 className="font-display font-semibold text-white text-base flex items-center gap-2">
              <Github className="w-5 h-5 text-[#80E6AE]" />
              Clone & Index GitHub Repository
            </h3>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Accepts only <code className="font-mono text-[#F5F7FA]">https://github.com/owner/repo</code> URLs. Clones shallowly with hooks disabled, strips <code className="font-mono">.git</code>, and indexes automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="gh-repo-url" className="text-xs font-medium text-[#F5F7FA] block mb-1.5">
                Repository URL *
              </label>
              <input
                id="gh-repo-url"
                type="url"
                required
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="w-full bg-[#0A0C0E] border border-white/[0.1] rounded-[10px] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#80E6AE]"
              />
            </div>
            <div>
              <label htmlFor="gh-branch" className="text-xs font-medium text-[#F5F7FA] block mb-1.5">
                Branch (optional)
              </label>
              <input
                id="gh-branch"
                type="text"
                value={githubBranch}
                onChange={(e) => setGithubBranch(e.target.value)}
                placeholder="main"
                className="w-full bg-[#0A0C0E] border border-white/[0.1] rounded-[10px] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#80E6AE]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gh-token" className="text-xs font-medium text-[#F5F7FA] flex items-center gap-1.5 mb-1.5">
              <Lock className="w-3.5 h-3.5 text-[#80E6AE]" />
              Private Repo Token (optional, write-only)
            </label>
            <input
              id="gh-token"
              type="password"
              autoComplete="off"
              value={githubToken}
              onChange={(e) => setGithubToken(e.target.value)}
              placeholder="ghp_... (stored encrypted at rest, never shown again)"
              className="w-full bg-[#0A0C0E] border border-white/[0.1] rounded-[10px] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#80E6AE]"
            />
          </div>

          {/* Stage Indicator */}
          {githubStage !== 'idle' && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className={githubStage === 'cloning' ? 'text-[#80E6AE]' : 'text-[#848D9A]'}>
                1. Clone
              </span>
              <span className="text-white/20">→</span>
              <span className={githubStage === 'indexing' ? 'text-[#80E6AE]' : 'text-[#848D9A]'}>
                2. Strip .git &amp; Index
              </span>
              <span className="text-white/20">→</span>
              <span className={githubStage === 'done' ? 'text-[#80E6AE]' : githubStage === 'error' ? 'text-[#FCA5A5]' : 'text-[#848D9A]'}>
                {githubStage === 'error' ? '3. Failed' : '3. Complete'}
              </span>
            </div>
          )}

          {githubResult && (
            <p className="text-xs font-mono text-[#80E6AE]">{githubResult}</p>
          )}

          <button
            type="submit"
            disabled={githubStage === 'cloning' || !githubUrl.trim()}
            className="px-6 py-2.5 rounded-[10px] bg-[#80E6AE] text-[#070A09] font-semibold text-xs hover:bg-[#9AF0C0] transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
          >
            {githubStage === 'cloning' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {githubStage === 'cloning' ? 'Cloning & Indexing...' : 'Clone & Index Repository'}
          </button>
        </form>
      )}
    </div>
  );
};
