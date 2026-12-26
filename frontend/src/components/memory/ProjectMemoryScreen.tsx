import React, { useState, useEffect } from 'react';
import {
  Cpu,
  RefreshCw,
  Database,
  Layers,
  FileCode2,
  CheckCircle2,
  Zap,
  HardDrive,
  Activity,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { ProjectMemoryResponse } from '../../types/api';

export const ProjectMemoryScreen: React.FC = () => {
  const { selectedProject, systemHealth } = useApp();
  const [memory, setMemory] = useState<ProjectMemoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMemory = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    try {
      const res = await apiClient.getProjectMemory(selectedProject.id);
      if (res.success && res.data) {
        setMemory(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load project memory:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMemory();
  }, [selectedProject?.id]);

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Cpu className="w-6 h-6 text-teal-400" />
            Project AI Memory & Vector Index State
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time status of vector embeddings, symbol memory, and database persistence layer.
          </p>
        </div>

        <button
          onClick={fetchMemory}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#111315] border border-[#1F2428] text-slate-300 hover:bg-slate-800 text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Memory
        </button>
      </div>

      {/* Memory Status Banner */}
      <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-[4px] bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Memory Status</span>
            <h2 className="text-lg font-bold text-white capitalize mt-0.5">
              {memory?.memory_status === 'active' ? (
                <span className="text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Active & Search Ready
                </span>
              ) : memory?.memory_status === 'indexed_needs_embedding' ? (
                <span className="text-amber-400">Files Indexed (Vectors Pending)</span>
              ) : (
                <span className="text-slate-400">Empty Memory State</span>
              )}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Project Context: <span className="font-mono text-teal-300">{selectedProject?.name || 'No project selected'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-center">
            <span className="text-slate-500 block text-[10px]">VECTOR DIM</span>
            <span className="text-teal-300 font-bold">{memory?.vector_dimension || 1536}</span>
          </div>
          <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] text-center">
            <span className="text-slate-500 block text-[10px]">EMBEDDING MODEL</span>
            <span className="text-slate-200">{memory?.embedding_model || 'text-embedding-3-small'}</span>
          </div>
        </div>
      </div>

      {/* Memory Breakdown Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-1">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <FileCode2 className="w-4 h-4 text-teal-400" /> Indexed Files
          </span>
          <p className="text-2xl font-bold font-mono text-white">{memory?.total_files_indexed ?? 0}</p>
        </div>

        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-1">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-400" /> Extracted Symbols
          </span>
          <p className="text-2xl font-bold font-mono text-white">{memory?.total_symbols_extracted ?? 0}</p>
        </div>

        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-1">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400" /> Relationships
          </span>
          <p className="text-2xl font-bold font-mono text-white">{memory?.total_relationships ?? 0}</p>
        </div>

        <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 space-y-1">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-cyan-400" /> Vector Records
          </span>
          <p className="text-2xl font-bold font-mono text-white">{memory?.total_embeddings ?? 0}</p>
        </div>
      </div>

      {/* Database & Vector Store Configuration */}
      <div className="bg-[#111315] border border-[#1F2428] rounded-[4px] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Database className="w-4 h-4 text-teal-400" />
          Persistence Layer Telemetry
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
          <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428]">
            <span className="text-slate-500 block text-[10px]">Database Engine:</span>
            <span className="text-emerald-400">{systemHealth?.database?.engine || 'sqlite'}</span>
          </div>

          <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428]">
            <span className="text-slate-500 block text-[10px]">Vector Acceleration:</span>
            <span className="text-teal-300">
              {systemHealth?.database?.pgvector_enabled ? 'HNSW pgvector Index' : 'Deterministic Vector Store'}
            </span>
          </div>

          <div className="p-3 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428]">
            <span className="text-slate-500 block text-[10px]">Project Data Isolation:</span>
            <span className="text-emerald-400">Strict Foreign-Key Scoping</span>
          </div>
        </div>
      </div>
    </div>
  );
};
