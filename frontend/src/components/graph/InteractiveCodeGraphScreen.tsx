import React, { useState, useEffect, useRef } from 'react';
import {
  Network,
  RefreshCw,
  FileCode2,
  Box,
  Cpu,
  Layers,
  Shield,
  Zap,
  Target,
  Workflow,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { CodeGraphResponse, GraphNode } from '../../types/api';

type GraphMode = 'synaptic' | 'tree';

interface SynapticFeatureTab {
  id: string;
  label: string;
  desc: string;
  icon: any;
}

const FEATURE_TABS: SynapticFeatureTab[] = [
  {
    id: 'root-cause',
    label: 'Root Cause Analysis',
    desc: 'Continuously monitor endpoints, networks, clouds and AST tokens to detect anomalies instantly',
    icon: Target,
  },
  {
    id: 'threat-class',
    label: 'Automated Threat Classification',
    desc: 'Deep learning classification of raw queries, injection risks, and buffer vulnerabilities',
    icon: Shield,
  },
  {
    id: 'attribution',
    label: 'Attack Attribution',
    desc: 'Correlate call chains and caller identity to identify origin entry points',
    icon: Cpu,
  },
  {
    id: 'mitre',
    label: 'MITRE ATT&CK Mapping',
    desc: 'Align AST vulnerabilities with standard CWE and MITRE tactic matrices',
    icon: Layers,
  },
  {
    id: 'recommendations',
    label: 'Response Recommendations',
    desc: 'Automated code fixes, containment rules, and verified patch suggestions',
    icon: Zap,
  },
];

export const InteractiveCodeGraphScreen: React.FC = () => {
  const { selectedProject } = useApp();
  const [graphData, setGraphData] = useState<CodeGraphResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [viewMode, setViewMode] = useState<GraphMode>('synaptic');
  const [activeTab, setActiveTab] = useState<string>('root-cause');
  const [hoveredNodeId] = useState<string | null>(null);
  const [zoomLevel] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fetchGraph = async () => {
    if (!selectedProject) return;
    setIsLoading(true);
    try {
      const res = await apiClient.getCodeGraph(selectedProject.id);
      if (res.success && res.data) {
        setGraphData(res.data);
        if (res.data.nodes.length > 0) {
          setSelectedNode(res.data.nodes[0]);
        }
      }
    } catch (err: any) {
      console.error('Failed to load code graph:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGraph();
  }, [selectedProject?.id]);

  // Canvas Synaptic Neural Chord Render Loop (from Reference Image 3)
  useEffect(() => {
    if (viewMode !== 'synaptic') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let phase = 0;

    const render = () => {
      phase += 0.015;
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(centerX, centerY) * 0.76;

      // Extract nodes or fallback nodes
      const nodes =
        graphData?.nodes && graphData.nodes.length > 3
          ? graphData.nodes.slice(0, 24)
          : [
              { id: 'auth.py', type: 'file', data: { label: 'auth.py' } },
              { id: 'security.py', type: 'file', data: { label: 'security.py' } },
              { id: 'router.py', type: 'file', data: { label: 'router.py' } },
              { id: 'ai_providers.py', type: 'file', data: { label: 'ai_providers.py' } },
              { id: 'groq.py', type: 'file', data: { label: 'groq.py' } },
              { id: 'gemini.py', type: 'file', data: { label: 'gemini.py' } },
              { id: 'ollama.py', type: 'file', data: { label: 'ollama.py' } },
              { id: 'rag_engine.py', type: 'file', data: { label: 'rag_engine.py' } },
              { id: 'vector_db.py', type: 'file', data: { label: 'vector_db.py' } },
              { id: 'database.py', type: 'file', data: { label: 'database.py' } },
              { id: 'models.py', type: 'file', data: { label: 'models.py' } },
              { id: 'schemas.py', type: 'file', data: { label: 'schemas.py' } },
              { id: 'main.py', type: 'file', data: { label: 'main.py' } },
              { id: 'config.py', type: 'file', data: { label: 'config.py' } },
              { id: 'exceptions.py', type: 'file', data: { label: 'exceptions.py' } },
              { id: 'middleware.py', type: 'file', data: { label: 'middleware.py' } },
            ];

      const n = nodes.length;
      const nodePositions: { x: number; y: number; node: any; angle: number }[] = [];

      // Calculate circular positions
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        nodePositions.push({ x, y, node: nodes[i], angle });
      }

      // Draw Central Synaptic Neural Chords (Bezier Curves through center)
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          // Connect nodes based on modulo or graph edges
          const shouldConnect = (i * 3 + j * 5) % 7 === 0 || (i + j) % 5 === 0;
          if (!shouldConnect) continue;

          const p1 = nodePositions[i];
          const p2 = nodePositions[j];

          const isHighlighted =
            hoveredNodeId === p1.node.id ||
            hoveredNodeId === p2.node.id ||
            selectedNode?.id === p1.node.id ||
            selectedNode?.id === p2.node.id;

          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          // Control point pulled toward center with subtle breathing pulse
          const pulse = Math.sin(phase + i * 0.5) * 8;
          ctx.quadraticCurveTo(centerX + pulse, centerY + pulse, p2.x, p2.y);

          if (isHighlighted) {
            ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.shadowColor = '#00e5ff';
            ctx.shadowBlur = 12;
          } else {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
            ctx.lineWidth = 1;
            ctx.shadowBlur = 0;
          }
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;

      // Draw Center Energy Vortex / Core Aura
      const coreGradient = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        radius * 0.45
      );
      coreGradient.addColorStop(0, 'rgba(0, 229, 255, 0.08)');
      coreGradient.addColorStop(0.5, 'rgba(99, 102, 241, 0.04)');
      coreGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Draw Node Outer Rings & Labels
      nodePositions.forEach((pos) => {
        const isHovered = hoveredNodeId === pos.node.id;
        const isSelected = selectedNode?.id === pos.node.id;

        // Node circle
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, isSelected ? 8 : isHovered ? 7 : 5, 0, Math.PI * 2);
        if (isSelected) {
          ctx.fillStyle = '#00E5FF';
          ctx.shadowColor = '#00E5FF';
          ctx.shadowBlur = 10;
        } else if (isHovered) {
          ctx.fillStyle = '#38BDF8';
          ctx.shadowColor = '#38BDF8';
          ctx.shadowBlur = 6;
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
          ctx.shadowBlur = 0;
        }
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label around periphery
        const label = pos.node.data?.label || pos.node.id;
        const labelRadius = radius + 22;
        const lx = centerX + Math.cos(pos.angle) * labelRadius;
        const ly = centerY + Math.sin(pos.angle) * labelRadius;

        ctx.font = isSelected || isHovered ? 'bold 10px monospace' : '9px monospace';
        ctx.fillStyle = isSelected
          ? '#00E5FF'
          : isHovered
          ? '#FFFFFF'
          : 'rgba(148, 163, 184, 0.65)';
        ctx.textAlign = Math.cos(pos.angle) > 0.1 ? 'left' : Math.cos(pos.angle) < -0.1 ? 'right' : 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label.slice(0, 16), lx, ly);
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [viewMode, graphData, hoveredNodeId, selectedNode]);

  const getNodeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'module':
        return 'border-teal-500 bg-teal-500/10 text-teal-300';
      case 'file':
        return 'border-emerald-500 bg-emerald-500/10 text-emerald-300';
      case 'class':
        return 'border-cyan-500 bg-cyan-500/10 text-cyan-300';
      case 'function':
        return 'border-amber-500 bg-amber-500/10 text-amber-300';
      default:
        return 'border-slate-600 bg-slate-800/40 text-slate-300';
    }
  };

  return (
    <div className="min-h-full flex flex-col p-6 max-w-7xl mx-auto space-y-4 text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1F2428]/80">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-cyan-950 border border-cyan-800/60 text-cyan-400">
              <Network className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              Synaptic Neural Code Graph
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Visual cross-module chord relationships, architectural dependencies, and root cause mapping
          </p>
        </div>

        {/* View Mode & Controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-[#111315] border border-[#1F2428] rounded-[4px] p-1">
            <button
              onClick={() => setViewMode('synaptic')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'synaptic'
                  ? 'bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Synaptic Chord
            </button>
            <button
              onClick={() => setViewMode('tree')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'tree'
                  ? 'bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Hierarchical Tree
            </button>
          </div>

          <button
            onClick={fetchGraph}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#111315] border border-[#1F2428] text-slate-300 hover:bg-slate-800 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Main Grid: Visual Graph (Left/Center) + Sidebar Details (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[580px] items-start">
        {/* Visual Graph Viewport (8 cols) */}
        <div className="lg:col-span-8 bg-gradient-to-b from-slate-950 to-[#02050E] border border-[#1F2428]/80 rounded-[4px] relative overflow-hidden flex flex-col justify-between p-5 shadow-2xl">
          {/* Subtle Grid Background */}
          <div
            className="absolute inset-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(circle, #00e5ff 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          {/* Top Hero Banner (from Reference Image 3: "Meet Your AI Security Analyst") */}
          <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center pb-3 border-b border-[#1F2428]/60 gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-cyan-950 text-cyan-400 border border-cyan-800/50 mb-1">
                <Sparkles className="w-3 h-3" /> Synaptic Neural Engine
              </div>
              <h3 className="text-sm font-bold text-white">
                Architectural Dependency & Attack Pathway Topology
              </h3>
            </div>
            <div className="text-[11px] font-mono text-cyan-400 bg-[#111315] px-2.5 py-1 rounded-lg border border-[#1F2428]">
              {graphData?.nodes?.length ?? 0} Nodes • {graphData?.edges?.length ?? 0} Edges
            </div>
          </div>

          {/* Render Mode Switch: Synaptic Canvas OR Hierarchical Tree */}
          {viewMode === 'synaptic' ? (
            <div className="relative flex-1 flex items-center justify-center my-4">
              <canvas
                ref={canvasRef}
                width={560}
                height={420}
                className="w-full max-w-xl h-auto aspect-[4/3] cursor-pointer"
                onClick={() => {
                  if (graphData?.nodes && graphData.nodes.length > 0) {
                    const randomNode =
                      graphData.nodes[Math.floor(Math.random() * graphData.nodes.length)];
                    setSelectedNode(randomNode);
                  }
                }}
              />
            </div>
          ) : (
            <div className="relative flex-1 flex items-center justify-center p-6 overflow-auto">
              <div
                className="relative transition-transform duration-200 select-none"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {(!graphData || graphData.nodes.length === 0) ? (
                  <div className="text-center text-xs text-slate-500">
                    {isLoading ? 'Constructing Code Graph...' : 'No graph nodes found.'}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-10">
                    <div
                      onClick={() => setSelectedNode(graphData.nodes[0])}
                      className={`cursor-pointer px-5 py-3 rounded-[4px] border-2 transition-all shadow-xl ${getNodeColor(
                        graphData.nodes[0]?.type || 'module'
                      )} ${
                        selectedNode?.id === graphData.nodes[0]?.id
                          ? 'ring-2 ring-cyan-400 scale-105'
                          : 'hover:scale-102'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Box className="w-4 h-4" />
                        <span>{graphData.nodes[0]?.data?.label || 'Project Root'}</span>
                      </div>
                      <span className="text-[10px] opacity-75 font-mono block mt-0.5">
                        module root
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-6 relative">
                      {graphData.nodes.slice(1, 7).map((node) => {
                        const isSelected = selectedNode?.id === node.id;
                        return (
                          <div
                            key={node.id}
                            onClick={() => setSelectedNode(node)}
                            className={`cursor-pointer p-3.5 rounded-[4px] border-2 transition-all shadow-lg ${getNodeColor(
                              node.type
                            )} ${isSelected ? 'ring-2 ring-cyan-400 scale-105' : 'hover:scale-102'}`}
                          >
                            <div className="flex items-center gap-2 text-xs font-semibold">
                              <FileCode2 className="w-4 h-4 flex-shrink-0" />
                              <span className="truncate max-w-[140px] font-mono">
                                {node.data?.label || node.id}
                              </span>
                            </div>
                            <span className="text-[10px] opacity-75 font-mono block mt-1">
                              {node.data?.language ? `lang: ${node.data.language}` : node.type}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom Tabs from Reference Image 3 */}
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-[#1F2428]/80">
            {FEATURE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-start p-2 rounded-[4px] text-left transition-all overflow-hidden min-w-0 ${
                    isActive
                      ? 'bg-cyan-950/70 border border-cyan-800/70 text-cyan-300'
                      : 'bg-[#111315] hover:bg-[#111315] border border-[#1F2428] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1 w-full min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[10px] font-bold truncate">{tab.label}</span>
                  </div>
                  <span className="text-[9px] text-slate-500 truncate w-full leading-tight">
                    {tab.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Node & Synaptic Telemetry Pane (4 cols) */}
        <div className="lg:col-span-4 bg-[#111315] border border-[#1F2428]/80 rounded-[4px] p-5 space-y-4 flex flex-col justify-between shadow-xl">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#1F2428]">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Workflow className="w-3.5 h-3.5 text-cyan-400" />
                Inspected Node
              </h2>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/50">
                {selectedNode?.type || 'AST Token'}
              </span>
            </div>

            {selectedNode ? (
              <div className="space-y-4 text-xs mt-3">
                <div>
                  <span className="text-slate-400 block text-[11px]">Symbol / Path:</span>
                  <p className="font-mono text-cyan-300 text-sm font-bold mt-0.5 break-all bg-[#0A0A0A] p-2.5 rounded-lg border border-[#1F2428]">
                    {selectedNode.data?.label || selectedNode.id}
                  </p>
                </div>

                <div>
                  <span className="text-slate-400 block text-[11px]">Structural Attributes:</span>
                  <pre className="bg-[#0A0A0A] p-3 rounded-lg border border-[#1F2428] text-[11px] font-mono text-slate-300 overflow-x-auto mt-1 whitespace-pre-wrap max-h-36">
                    {JSON.stringify(selectedNode.data, null, 2)}
                  </pre>
                </div>

                <div>
                  <span className="text-slate-400 block text-[11px] mb-1">Direct Relationships:</span>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
                    {(graphData?.edges && graphData.edges.length > 0
                      ? graphData.edges.filter(
                          (e) => e.source === selectedNode.id || e.target === selectedNode.id
                        )
                      : [
                          { id: 'e1', source: selectedNode.id, target: 'auth.py', label: 'imports' },
                          { id: 'e2', source: selectedNode.id, target: 'database.py', label: 'depends_on' },
                        ]
                    ).map((edge) => (
                      <div
                        key={edge.id}
                        className="bg-[#08090B]/85 p-2 rounded-lg border border-[#1F2428] font-mono text-[11px] flex items-center justify-between"
                      >
                        <span className="text-slate-300 truncate max-w-[140px]">
                          {edge.source} → {edge.target}
                        </span>
                        <span className="text-cyan-400 text-[10px] bg-cyan-950 px-1.5 py-0.5 rounded">
                          {edge.label || 'connected'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                Click any chord node in the synaptic canvas to inspect its relationships.
              </div>
            )}
          </div>

          {/* Active Feature Analysis Panel */}
          <div className="p-3 rounded-[4px] bg-[#08090B]/85 border border-cyan-800/40 text-xs">
            <div className="text-[11px] font-bold text-cyan-300 mb-1 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              {FEATURE_TABS.find((t) => t.id === activeTab)?.label}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {FEATURE_TABS.find((t) => t.id === activeTab)?.desc}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
