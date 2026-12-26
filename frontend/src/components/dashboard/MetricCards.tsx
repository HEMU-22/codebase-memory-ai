import React, { useEffect, useState } from 'react';
import { FolderGit2, Cpu, Sparkles, Target, ArrowUpRight } from 'lucide-react';
import { ProjectResponse, ProjectMemoryResponse } from '../../types/api';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';

interface MetricCardsProps {
  projects?: ProjectResponse[];
  memory?: ProjectMemoryResponse | null;
  isLoading?: boolean;
}

export const MetricCards: React.FC<MetricCardsProps> = ({
  projects: propProjects,
  memory: propMemory,
  isLoading = false,
}) => {
  const { projects: contextProjects, selectedProject, systemHealth } = useApp();
  const projects = propProjects || contextProjects;

  const [fetchedMemory, setFetchedMemory] = useState<ProjectMemoryResponse | null>(null);
  const [loadingMemory, setLoadingMemory] = useState<boolean>(false);

  useEffect(() => {
    if (propMemory !== undefined) return;
    if (!selectedProject?.id) {
      setFetchedMemory(null);
      return;
    }

    let mounted = true;
    setLoadingMemory(true);
    apiClient
      .getProjectMemory(selectedProject.id)
      .then((res) => {
        if (mounted && res.success && res.data) {
          setFetchedMemory(res.data);
        }
      })
      .catch(() => {
        if (mounted) setFetchedMemory(null);
      })
      .finally(() => {
        if (mounted) setLoadingMemory(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedProject?.id, propMemory]);

  const memory = propMemory ?? fetchedMemory;
  const busy = isLoading || loadingMemory;

  const totalProjects = projects.length;
  const totalFiles =
    memory?.total_files_indexed ??
    projects.reduce((acc, p) => acc + (p.total_files || 0), 0);
  const totalSymbols = memory?.total_symbols_extracted ?? 0;
  const totalEmbeddings = memory?.total_embeddings ?? 0;

  const dbEngine = systemHealth?.database?.engine || 'sqlite';
  const isPgVector = Boolean(systemHealth?.database?.pgvector_enabled);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 font-mono select-none">
      {/* CARD A: TOTAL PROJECTS */}
      <div className="relative rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] hover:border-[#80E6AE]/40 transition-all duration-300 group overflow-hidden">
        <div className="absolute top-0 right-0 w-28 h-28 bg-[#80E6AE]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#80E6AE]/15 transition-all" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
            Total Projects
          </span>
          <div className="w-9 h-9 rounded-[4px] bg-[#80E6AE]/10 border border-[#80E6AE]/30 flex items-center justify-center text-[#80E6AE] shadow-[0_0_12px_rgba(0,217,245,0.25)]">
            <FolderGit2 className="w-4 h-4" />
          </div>
        </div>

        <div className="flex items-baseline space-x-2 relative z-10">
          <span className="text-3xl font-bold text-[#F5F7FF] tracking-tight font-mono">
            {busy ? '...' : totalProjects}
          </span>
          <span className="text-xs text-[#00E89A] flex items-center font-medium">
            <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
            <span>Persisted</span>
          </span>
        </div>

        <div className="mt-3 pt-3 border-t border-[#1F2428] flex items-center justify-between text-[11px] text-[#94A3B8] relative z-10">
          <span>{totalFiles} indexed source files</span>
          <span className="font-mono text-[10px] text-[#80E6AE]">
            {selectedProject ? selectedProject.name.slice(0, 14) : 'None'}
          </span>
        </div>
      </div>

      {/* CARD B: CODE MEMORIES (REAL PERSISTED EMBEDDING COUNT ONLY) */}
      <div className="relative rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] hover:border-[#A855F7]/40 transition-all duration-300 group overflow-hidden">
        <div className="absolute top-0 right-0 w-28 h-28 bg-[#A855F7]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#A855F7]/15 transition-all" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
            Code Memories
          </span>
          <div className="w-9 h-9 rounded-[4px] bg-[#A855F7]/10 border border-[#A855F7]/30 flex items-center justify-center text-[#A855F7] shadow-[0_0_12px_rgba(168,85,247,0.25)]">
            <Cpu className="w-4 h-4" />
          </div>
        </div>

        <div className="flex items-baseline space-x-2 relative z-10">
          <span className="text-3xl font-bold text-[#F5F7FF] tracking-tight font-mono">
            {busy ? '...' : totalEmbeddings}
          </span>
          <span className="text-xs text-[#A855F7] font-medium">vector chunks</span>
        </div>

        <div className="mt-3 pt-3 border-t border-[#1F2428] flex items-center justify-between text-[11px] text-[#94A3B8] relative z-10">
          <span>
            {memory?.vector_dimension || 1536}d · {isPgVector ? 'pgvector' : `${dbEngine} fallback`}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {totalEmbeddings > 0 ? 'Indexed' : 'Not Embedded'}
          </span>
        </div>
      </div>

      {/* CARD C: AI INSIGHTS / AST SYMBOLS */}
      <div className="relative rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] hover:border-[#00E89A]/40 transition-all duration-300 group overflow-hidden">
        <div className="absolute top-0 right-0 w-28 h-28 bg-[#00E89A]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#00E89A]/15 transition-all" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
            Extracted Symbols
          </span>
          <div className="w-9 h-9 rounded-[4px] bg-[#00E89A]/10 border border-[#00E89A]/30 flex items-center justify-center text-[#00E89A] shadow-[0_0_12px_rgba(0,232,154,0.25)]">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>

        <div className="flex items-baseline space-x-2 relative z-10">
          <span className="text-3xl font-bold text-[#F5F7FF] tracking-tight font-mono">
            {busy ? '...' : totalSymbols}
          </span>
          <span className="text-xs text-[#00E89A] font-medium">AST nodes</span>
        </div>

        <div className="mt-3 pt-3 border-t border-[#1F2428] flex items-center justify-between text-[11px] text-[#94A3B8] relative z-10">
          <span>{memory?.total_relationships ?? 0} call & import edges</span>
          <span className="font-mono text-[10px] text-[#00E89A]">Tree-sitter</span>
        </div>
      </div>

      {/* CARD D: RETRIEVAL GROUNDING STATUS */}
      <div className="relative rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] hover:border-[#7DD3FC]/40 transition-all duration-300 group overflow-hidden">
        <div className="absolute top-0 right-0 w-28 h-28 bg-[#7DD3FC]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#7DD3FC]/15 transition-all" />

        <div className="flex items-center justify-between mb-3 relative z-10">
          <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
            RAG Grounding
          </span>
          <div className="w-9 h-9 rounded-[4px] bg-[#7DD3FC]/10 border border-[#7DD3FC]/30 flex items-center justify-center text-[#7DD3FC] shadow-[0_0_12px_rgba(38,139,255,0.25)]">
            <Target className="w-4 h-4" />
          </div>
        </div>

        <div className="flex items-baseline space-x-2 relative z-10">
          <span className="text-2xl font-bold text-[#F5F7FF] tracking-tight font-mono">
            {totalEmbeddings > 0 ? 'Citation-Ready' : 'Awaiting Index'}
          </span>
        </div>

        <div className="mt-3 pt-3 border-t border-[#1F2428] flex items-center justify-between text-[11px] text-[#94A3B8] relative z-10">
          <span className={totalEmbeddings > 0 ? 'text-[#00E89A] font-semibold' : 'text-amber-400 font-semibold'}>
            {totalEmbeddings > 0 ? 'Source-Verified' : 'Generate Embeddings'}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#7DD3FC]/15 text-[#7DD3FC] text-[10px] font-mono border border-[#7DD3FC]/30">
            File + Line Citations
          </span>
        </div>
      </div>
    </div>
  );
};
