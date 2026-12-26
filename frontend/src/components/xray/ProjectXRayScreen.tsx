import React, { useState, useEffect } from 'react';
import {
  Layers,
  Search,
  Maximize2,
  Minimize2,
  FileCode2,
  Database,
  Server,
  Layout,
  Cpu,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { ProjectXRayResponse, ArchitecturalLayer } from '../../types/api';

export const ProjectXRayScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [xrayData, setXrayData] = useState<ProjectXRayResponse | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<ArchitecturalLayer | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const fetchXRay = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    try {
      const res = await apiClient.getProjectXRay(selectedProject.id);
      if (res.success && res.data) {
        setXrayData(res.data);
        if (res.data.layers.length > 0 && !selectedLayer) {
          setSelectedLayer(res.data.layers[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load project X-Ray:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchXRay();
  }, [selectedProject?.id]);

  const getLayerIcon = (name: string) => {
    if (name.includes('Frontend')) return Layout;
    if (name.includes('Backend')) return Server;
    if (name.includes('Database')) return Database;
    return Cpu;
  };

  return (
    <div className="min-h-full flex flex-col p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Layers className="w-6 h-6 text-emerald-400" />
            Project X-Ray Architectural Topology
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Structural multi-tier visualization separating Frontend, Backend APIs, Database entities, and Core parsers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search layer files..."
              className="bg-[#111315] border border-[#1F2428] rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors w-44"
            />
          </div>

          <button
            onClick={() => setZoomLevel((z) => Math.max(0.7, z - 0.15))}
            className="p-1.5 rounded-lg bg-[#111315] border border-[#1F2428] text-slate-300 hover:bg-slate-800"
            title="Zoom Out"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-slate-400">{(zoomLevel * 100).toFixed(0)}%</span>
          <button
            onClick={() => setZoomLevel((z) => Math.min(1.5, z + 0.15))}
            className="p-1.5 rounded-lg bg-[#111315] border border-[#1F2428] text-slate-300 hover:bg-slate-800"
            title="Zoom In"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={fetchXRay}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111315] border border-[#1F2428] text-slate-300 hover:bg-slate-800 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Scan
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Column: Visual Architectural Canvas (8 cols) */}
        <div className="md:col-span-8 bg-[#0A0A0A] border border-[#1F2428] rounded-[4px] relative overflow-auto min-h-[500px] flex flex-col justify-center items-center p-8">
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(circle, #10b981 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          <div
            className="w-full max-w-xl space-y-6 transition-transform duration-200"
            style={{ transform: `scale(${zoomLevel})` }}
          >
            {(!xrayData || xrayData.layers.length === 0) ? (
              <div className="text-center text-xs text-slate-500 py-12">
                {isLoading ? 'Scanning repository architecture...' : 'No architectural files indexed yet.'}
              </div>
            ) : (
              xrayData.layers.map((layer, idx) => {
                const Icon = getLayerIcon(layer.name);
                const isSelected = selectedLayer?.name === layer.name;
                return (
                  <div key={idx} className="relative">
                    {/* Layer Card */}
                    <div
                      onClick={() => setSelectedLayer(layer)}
                      className={`cursor-pointer p-4 rounded-[4px] border-2 transition-all flex items-center justify-between ${
                        isSelected
                          ? 'border-emerald-400 bg-emerald-500/10 shadow-xl shadow-emerald-500/10 scale-102 ring-2 ring-emerald-500/20'
                          : 'border-[#1F2428] bg-[#111315] hover:border-slate-700 hover:bg-[#111315]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-[4px] bg-[#0A0A0A] border border-[#1F2428] flex items-center justify-center text-emerald-400">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-white text-xs">{layer.name}</h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">{layer.description}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-right">
                        <div>
                          <span className="text-xs font-mono font-bold text-emerald-400">{layer.file_count}</span>
                          <span className="text-[10px] text-slate-500 block">files</span>
                        </div>
                      </div>
                    </div>

                    {/* Flow Connector Line between tiers */}
                    {idx < xrayData.layers.length - 1 && (
                      <div className="w-0.5 h-6 bg-gradient-to-b from-emerald-500/40 to-slate-700 mx-auto" />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Layer Inspector & Files (4 cols) */}
        <div className="md:col-span-4 bg-[#111315] border border-[#1F2428] rounded-[4px] p-5 flex flex-col space-y-4 min-w-0">
          <div className="pb-3 border-b border-[#1F2428]">
            <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider block">
              Architectural Layer Inspector
            </span>
            <h2 className="text-sm font-bold text-white mt-1">
              {selectedLayer?.name || 'Select a Layer'}
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {selectedLayer?.description}
            </p>
          </div>

          <div className="space-y-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Files in this Tier ({selectedLayer?.detected_files.length || 0})
            </span>

            {(!selectedLayer || selectedLayer.detected_files.length === 0) ? (
              <p className="text-xs text-slate-500 text-center py-6">No files categorized in this layer.</p>
            ) : (
              selectedLayer.detected_files
                .filter((p) => p.toLowerCase().includes(searchFilter.toLowerCase()))
                .map((path, pIdx) => (
                  <div
                    key={pIdx}
                    className="p-2.5 bg-[#0A0A0A] rounded-[4px] border border-[#1F2428] font-mono text-[11px] text-slate-300 flex items-center justify-between hover:border-slate-700"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      <span className="truncate">{path}</span>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
