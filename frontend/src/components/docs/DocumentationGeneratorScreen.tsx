import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Copy,
  Check,
  RefreshCw,
  Layers,
  Code2,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { ProjectDocumentationResponse } from '../../types/api';

export const DocumentationGeneratorScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [docType, setDocType] = useState<string>('full');
  const [docData, setDocData] = useState<ProjectDocumentationResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDocumentation = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.getProjectDocumentation(selectedProject.id, docType);
      if (res.success && res.data) {
        setDocData(res.data);
      } else {
        setErrorMsg('Failed to generate documentation.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error communicating with documentation engine.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProject) {
      fetchDocumentation();
    }
  }, [selectedProject?.id, docType]);

  const handleCopy = () => {
    if (!docData?.markdown_content) return;
    navigator.clipboard.writeText(docData.markdown_content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!docData?.markdown_content || !selectedProject) return;
    const blob = new Blob([docData.markdown_content], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${selectedProject.name.toLowerCase().replace(/\s+/g, '_')}_docs.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 sm:p-8 max-w-6xl mx-auto space-y-6 select-none font-sans">
      {/* Header */}
      <div className="pb-5 border-b border-[#1F2428] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[4px] bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <FileText className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Codebase Documentation Generator
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Generate verifiable, production-ready technical specifications grounded directly in extracted AST concrete syntax trees.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <button
            onClick={fetchDocumentation}
            disabled={isLoading || !selectedProject}
            className="flex items-center gap-2 px-3.5 py-2 rounded-[4px] bg-[#091526] border border-[#1F2428] text-xs font-mono text-slate-300 hover:text-white hover:bg-[#0E2038] transition-all disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Regenerate</span>
          </button>

          <button
            onClick={handleCopy}
            disabled={!docData?.markdown_content}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[#091526] border border-[#1F2428] text-xs font-mono text-slate-300 hover:text-white hover:bg-[#0E2038] transition-all disabled:opacity-40"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy Markdown'}</span>
          </button>

          <button
            onClick={handleDownload}
            disabled={!docData?.markdown_content}
            className="flex items-center gap-2 px-4 py-2 rounded-[4px] bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-cyan-500/20 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .MD</span>
          </button>
        </div>
      </div>

      {/* Filter / Scope Selector & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[4px] bg-[#111315] border border-[#1F2428]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-slate-400">Documentation Scope:</span>
          <div className="flex rounded-lg bg-[#070E1A] p-0.5 border border-[#1F2428] text-xs font-mono">
            {[
              { id: 'full', label: 'Complete System' },
              { id: 'overview', label: 'Architecture Overview' },
              { id: 'functions', label: 'Functions & Methods' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setDocType(t.id)}
                className={`px-3 py-1 rounded-md transition-colors ${
                  docType === t.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {docData && (
          <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
            <span className="flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>{docData.total_symbols_documented} Symbols</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-400" />
              <span>{docData.total_files_covered} Files</span>
            </span>
          </div>
        )}
      </div>

      {/* Main Content Viewer */}
      {!selectedProject ? (
        <div className="py-24 text-center rounded-[4px] bg-[#111315]/40 border border-[#1F2428] p-8">
          <BookOpen className="w-10 h-10 text-slate-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-200">No Project Selected</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Select a project from the top navigation or upload a codebase to generate automated technical documentation.
          </p>
        </div>
      ) : isLoading ? (
        <div className="py-24 text-center rounded-[4px] bg-[#111315]/40 border border-[#1F2428] p-8 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
          <span className="text-xs font-mono text-slate-300">
            Extracting AST symbol definitions, relationships, and generating markdown...
          </span>
        </div>
      ) : errorMsg ? (
        <div className="p-4 rounded-[4px] bg-red-950/40 border border-red-500/30 text-red-300 text-xs">
          {errorMsg}
        </div>
      ) : (
        <div className="rounded-[4px] bg-gradient-to-br from-[#0F1115] via-[#091424] to-[#0A0A0A] border border-[#1F2428] p-6 shadow-2xl">
          <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed select-text font-normal">
            {docData?.markdown_content}
          </pre>
        </div>
      )}
    </div>
  );
};
