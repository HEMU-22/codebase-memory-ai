import React, { useState } from 'react';
import {
  Search,
  Zap,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { SearchResultChunkResponse } from '../../types/api';

export const SemanticSearchScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [query, setQuery] = useState('');
  const [filePathFilter, setFilePathFilter] = useState('');
  const [topK, setTopK] = useState(5);
  const [results, setResults] = useState<SearchResultChunkResponse[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !selectedProject) return;

    setIsSearching(true);
    setHasSearched(true);
    try {
      const res = await apiClient.searchCodebase(
        selectedProject.id,
        query.trim(),
        filePathFilter.trim() || undefined,
        topK
      );
      if (res.success && res.data) {
        setResults(res.data.results);
      }
    } catch (err: any) {
      console.error('Semantic search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const sampleSearches = [
    'JWT token validation and session auth',
    'Database connection pool and engine',
    'Tree-sitter AST grammar parser',
    'SQL injection vulnerability pattern',
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
          <Zap className="w-6 h-6 text-emerald-400" />
          Semantic Code Search
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Search your codebase by natural language intent and conceptual meaning. Utilizes 1536-dimensional vector similarity boosted by keyword scoring.
        </p>
      </div>

      {/* Search Input Box */}
      <form onSubmit={handleSearch} className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by intent, e.g., 'where are user tokens decoded?'"
            className="w-full bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] pl-12 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">File Filter:</span>
              <input
                type="text"
                value={filePathFilter}
                onChange={(e) => setFilePathFilter(e.target.value)}
                placeholder="e.g. auth.py"
                className="bg-[#0A0A0A] border border-[#1F2428] rounded-lg px-2.5 py-1 text-slate-300 text-xs focus:outline-none focus:border-emerald-500 font-mono w-28"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">Top Results:</span>
              <select
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="bg-[#0A0A0A] border border-[#1F2428] rounded-lg px-2 py-1 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
              >
                <option value={3}>3 chunks</option>
                <option value={5}>5 chunks</option>
                <option value={10}>10 chunks</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={!query.trim() || isSearching || !selectedProject}
            className="w-full sm:w-auto px-6 py-2.5 rounded-[4px] bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Sparkles className={`w-4 h-4 ${isSearching ? 'animate-spin' : ''}`} />
            {isSearching ? 'Computing Similarity...' : 'Semantic Search'}
          </button>
        </div>
      </form>

      {/* Suggested Search Prompts */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-slate-500">Try searching:</span>
        {sampleSearches.map((s, idx) => (
          <button
            key={idx}
            onClick={() => setQuery(s)}
            className="text-[11px] bg-[#111315] border border-[#1F2428] hover:border-emerald-500/30 text-slate-300 hover:text-emerald-300 px-3 py-1 rounded-lg transition-colors"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Results Container */}
      <div className="space-y-4">
        {hasSearched && results.length === 0 && !isSearching && (
          <div className="p-12 text-center bg-[#111315] border border-[#1F2428] rounded-[4px] text-xs text-slate-400 space-y-2">
            <p className="font-semibold text-slate-300 text-sm">No semantic matches found</p>
            <p>Make sure you have generated embeddings under the "Upload & Index" screen for this project.</p>
          </div>
        )}

        {results.map((res, index) => (
          <div
            key={res.chunk_id || index}
            className="p-5 bg-[#111315] border border-[#1F2428] rounded-[4px] space-y-3 hover:border-slate-700 transition-colors"
          >
            {/* Header info */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileCode2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span className="font-mono text-xs font-semibold text-white">{res.file_path}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-teal-300 border border-slate-700 uppercase">
                  {res.symbol_name ? `${res.symbol_kind}: ${res.symbol_name}` : res.chunk_type}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono text-slate-400">
                  Lines {res.start_line} - {res.end_line}
                </span>
                <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                  Score: {(res.score * 100).toFixed(0)}%
                </span>
              </div>
            </div>

            {/* Code Snippet Box */}
            <pre className="bg-[#0A0A0A] p-4 rounded-[4px] text-xs font-mono text-slate-300 overflow-x-auto border border-slate-850 whitespace-pre scrollbar-thin scrollbar-thumb-slate-800">
              <code>{res.content}</code>
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
};
