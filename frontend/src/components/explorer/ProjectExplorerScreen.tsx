import React, { useState, useEffect } from 'react';
import {
  FolderGit2,
  FileCode2,
  Search,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { FileItemResponse, SymbolItemResponse, RelationshipItemResponse } from '../../types/api';

export const ProjectExplorerScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [files, setFiles] = useState<FileItemResponse[]>([]);
  const [symbols, setSymbols] = useState<SymbolItemResponse[]>([]);
  const [relationships, setRelationships] = useState<RelationshipItemResponse[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileItemResponse | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [activeTab, setActiveTab] = useState<'symbols' | 'relationships'>('symbols');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!selectedProject) return;
    loadProjectData();
  }, [selectedProject?.id, languageFilter]);

  const loadProjectData = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    try {
      const [filesRes, symsRes, relsRes] = await Promise.all([
        apiClient.getProjectFiles(selectedProject.id, {
          language: languageFilter || undefined,
          limit: 100,
        }),
        apiClient.getProjectSymbols(selectedProject.id, { limit: 150 }),
        apiClient.getProjectRelationships(selectedProject.id, { limit: 100 }),
      ]);

      if (filesRes.success && filesRes.data) {
        setFiles(filesRes.data.items);
        if (filesRes.data.items.length > 0 && !selectedFile) {
          setSelectedFile(filesRes.data.items[0]);
        }
      }
      if (symsRes.success && symsRes.data) {
        setSymbols(symsRes.data.items);
      }
      if (relsRes.success && relsRes.data) {
        setRelationships(relsRes.data.items);
      }
    } catch (err) {
      console.error('Failed to load explorer data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredFiles = files.filter((f) =>
    f.path.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const fileSymbols = symbols.filter((s) => s.file_id === selectedFile?.id);
  const fileRelationships = relationships.filter((r) => r.file_id === selectedFile?.id);

  return (
    <div className="min-h-full flex flex-col p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <FolderGit2 className="w-6 h-6 text-teal-400" />
            Project File & AST Explorer
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Browse indexed source files, extracted AST symbols, class hierarchies, and call relationships.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter files..."
              className="bg-[#111315] border border-[#1F2428] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-teal-500 transition-colors w-44"
            />
          </div>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="bg-[#111315] border border-[#1F2428] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-teal-500 transition-colors"
          >
            <option value="">All Languages</option>
            <option value="python">Python</option>
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="java">Java</option>
            <option value="c">C</option>
            <option value="cpp">C++</option>
            <option value="sql">SQL</option>
          </select>
        </div>
      </div>

      {/* Main 2-Column Explorer Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Column: File Tree / List (5 cols) */}
        <div className="md:col-span-5 bg-[#111315] border border-[#1F2428] rounded-[4px] flex flex-col min-w-0">
          <div className="p-3.5 border-b border-[#1F2428] bg-[#0A0C0E]/50 rounded-t-2xl flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Source Files ({filteredFiles.length})</span>
            <span className="text-[10px] text-slate-500 font-mono">AST Indexed</span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {filteredFiles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isLoading ? 'Loading indexed files...' : 'No indexed files match this filter.'}
              </div>
            ) : (
              filteredFiles.map((f) => {
                const isSelected = selectedFile?.id === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFile(f)}
                    className={`w-full text-left p-3 flex items-center justify-between text-xs transition-colors ${
                      isSelected
                        ? 'bg-teal-500/15 text-teal-300 border-l-2 border-teal-400'
                        : 'text-slate-300 hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <FileCode2 className={`w-4 h-4 flex-shrink-0 ${isSelected ? 'text-teal-400' : 'text-slate-500'}`} />
                      <div className="truncate">
                        <p className="font-mono text-xs truncate">{f.path}</p>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {f.language} • {f.line_count} lines • {(f.size_bytes / 1024).toFixed(1)} KB
                        </span>
                      </div>
                    </div>
                    <ChevronRight className={`w-3.5 h-3.5 ${isSelected ? 'text-teal-400' : 'text-slate-600'}`} />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: AST Symbol & Relationship Inspector (7 cols) */}
        <div className="md:col-span-7 bg-[#111315] border border-[#1F2428] rounded-[4px] flex flex-col min-w-0">
          {/* Header of selected file */}
          <div className="p-4 border-b border-[#1F2428] bg-[#0A0C0E]/50 rounded-t-2xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-teal-400" />
                {selectedFile?.path || 'Select a file to inspect'}
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Language: <span className="text-teal-300 font-mono">{selectedFile?.language || 'N/A'}</span> • Lines: {selectedFile?.line_count || 0}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setActiveTab('symbols')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === 'symbols'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                Symbols ({fileSymbols.length})
              </button>
              <button
                onClick={() => setActiveTab('relationships')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === 'relationships'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                Relationships ({fileRelationships.length})
              </button>
            </div>
          </div>

          {/* Body Inspector */}
          <div className="p-4 space-y-3">
            {activeTab === 'symbols' ? (
              fileSymbols.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No extracted AST symbols found in this file. Run AST Indexing if not yet parsed.
                </div>
              ) : (
                fileSymbols.map((sym) => (
                  <div
                    key={sym.id}
                    className="p-3.5 bg-[#0A0C0E]/80 border border-[#1F2428] rounded-[4px] space-y-1.5 hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase bg-slate-800 text-teal-300 border border-slate-700">
                          {sym.kind}
                        </span>
                        <span className="font-mono text-xs font-bold text-white">{sym.name}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">
                        Lines {sym.start_line} - {sym.end_line}
                      </span>
                    </div>

                    {sym.signature && (
                      <p className="font-mono text-[11px] text-slate-400 bg-[#111315] px-2.5 py-1.5 rounded border border-[#1F2428]/80">
                        {sym.signature}
                      </p>
                    )}

                    {sym.parameters && sym.parameters.length > 0 && (
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span className="text-slate-500">Parameters:</span>
                        <span className="font-mono text-slate-300">{sym.parameters.join(', ')}</span>
                      </div>
                    )}
                  </div>
                ))
              )
            ) : fileRelationships.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No outbound or inbound relationships mapped for this file.
              </div>
            ) : (
              fileRelationships.map((rel) => (
                <div
                  key={rel.id}
                  className="p-3 bg-[#0A0C0E]/80 border border-[#1F2428] rounded-[4px] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      {rel.relationship_type}
                    </span>
                    <span className="font-mono text-slate-200">{rel.target_name}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">Line {rel.line_number}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
