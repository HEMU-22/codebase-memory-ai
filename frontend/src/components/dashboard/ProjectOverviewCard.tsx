import React, { useState } from 'react';
import { Plus, MoreVertical, FolderGit2, Code2, ArrowUpRight, Clock, Trash2, MessageSquareCode } from 'lucide-react';
import { ProjectResponse } from '../../types/api';
import { useApp } from '../../context/AppContext';

interface ProjectOverviewCardProps {
  projects?: ProjectResponse[];
  onSelectProject?: (proj: ProjectResponse) => void;
  selectedProjectId?: string;
  onDeleteProject?: (id: string) => void;
}

export const ProjectOverviewCard: React.FC<ProjectOverviewCardProps> = ({
  projects: propProjects,
  onSelectProject: propOnSelect,
  selectedProjectId: propSelectedId,
  onDeleteProject,
}) => {
  const {
    projects: contextProjects,
    selectedProject,
    setSelectedProject,
    setActiveScreen,
  } = useApp();

  const projects = propProjects || contextProjects;
  const onSelectProject = propOnSelect || setSelectedProject;
  const selectedProjectId = propSelectedId || selectedProject?.id;
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Format date nicely
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="rounded-[4px] bg-[#111315] border border-[#1F2428] p-5 sm:p-6 shadow-[0_10px_30px_rgba(0,0,0,0.5)] font-mono select-none">
      {/* Header: Title + New Project Button */}
      <div className="flex items-center justify-between pb-4 border-b border-[#1F2428] mb-4">
        <div>
          <h2 className="text-lg font-bold text-[#F5F7FF] tracking-tight">Project Overview</h2>
          <p className="text-xs text-[#94A3B8]">Connected repositories and AST semantic indices</p>
        </div>

        <button
          onClick={() => setActiveScreen('upload')}
          className="px-3.5 py-2 rounded-[4px] bg-gradient-to-r from-[#80E6AE] to-[#7DD3FC] hover:brightness-110 text-xs font-semibold text-[#000000] shadow-[0_0_15px_rgba(0,217,245,0.3)] transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Projects List or Empty State */}
      {projects.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-14 h-14 rounded-[4px] bg-[#80E6AE]/10 border border-[#80E6AE]/20 flex items-center justify-center text-[#80E6AE]">
            <FolderGit2 className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">No Projects Found</h3>
            <p className="text-xs text-[#94A3B8] max-w-sm mt-1">
              Upload your repository (ZIP archive or source tree) to initiate full Tree-sitter AST parsing and vector embeddings.
            </p>
          </div>
          <button
            onClick={() => setActiveScreen('upload')}
            className="mt-2 px-4 py-2 rounded-[4px] text-xs font-semibold text-[#000000] bg-[#80E6AE] hover:bg-[#00c5de] shadow-lg transition-all"
          >
            Upload Your First Project
          </button>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.04]">
          {projects.map((proj) => {
            const isSelected = selectedProjectId === proj.id;
            return (
              <div
                key={proj.id}
                onClick={() => onSelectProject(proj)}
                className={`py-3.5 px-3 rounded-[4px] transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group ${
                  isSelected
                    ? 'bg-[#80E6AE]/[0.06] border border-[#80E6AE]/30'
                    : 'hover:bg-white/[0.02] border border-transparent'
                }`}
              >
                {/* Left: Project Icon, Name, Description, Languages */}
                <div className="flex items-start space-x-3.5">
                  <div
                    className={`w-10 h-10 rounded-[4px] flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-[#80E6AE]/20 border-[#80E6AE]/40 text-[#80E6AE]'
                        : 'bg-white/[0.04] border-[#1F2428] text-[#94A3B8] group-hover:text-white'
                    }`}
                  >
                    <FolderGit2 className="w-5 h-5" />
                  </div>

                  <div className="leading-tight">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                      <span className="font-semibold text-sm text-[#F5F7FF] group-hover:text-[#80E6AE] transition-colors">
                        {proj.name}
                      </span>
                      {proj.name.toLowerCase().includes('core architecture') || proj.name.toLowerCase().includes('sample') ? (
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Sample Project
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          User Repository
                        </span>
                      )}
                      {isSelected && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[#80E6AE]/20 text-[#80E6AE] border border-[#80E6AE]/30">
                          Active
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#94A3B8] mt-1 line-clamp-1 max-w-md">
                      {proj.description || 'Parsed repository workspace ready for AI semantic queries.'}
                    </p>

                    <div className="flex items-center space-x-3 text-[11px] text-[#94A3B8] mt-2">
                      <span className="flex items-center space-x-1">
                        <Code2 className="w-3.5 h-3.5 text-[#80E6AE]" />
                        <span>
                          {typeof proj.source_files === 'number' && typeof proj.document_files === 'number' && proj.document_files > 0
                            ? `${proj.source_files} source · ${proj.document_files} pdf`
                            : `${proj.total_files || 0} files`}
                        </span>
                      </span>
                      <span className="flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
                        <span>Updated {formatDate(proj.updated_at || proj.created_at)}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Honest Status Pill & Action Menu */}
                <div className="flex items-center space-x-3 sm:self-center self-end relative">
                  {(() => {
                    const s = (proj.status || '').toLowerCase();
                    const files = proj.total_files || 0;
                    if (s === 'error' || s === 'failed') {
                      return (
                        <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-mono uppercase bg-[#FCA5A5]/10 text-[#FCA5A5] border border-[#FCA5A5]/40">
                          [error]
                        </span>
                      );
                    }
                    if (s === 'limited') {
                      return (
                        <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-mono uppercase bg-[#FDE68A]/10 text-[#FDE68A] border border-[#FDE68A]/40">
                          [limited]
                        </span>
                      );
                    }
                    if (s === 'running' || s === 'indexing') {
                      return (
                        <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-mono uppercase bg-[#93B4D8]/10 text-[#93B4D8] border border-[#93B4D8]/40">
                          [indexing]
                        </span>
                      );
                    }
                    if (files === 0) {
                      return (
                        <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-mono uppercase bg-[#FDE68A]/10 text-[#FDE68A] border border-[#FDE68A]/40">
                          [no files]
                        </span>
                      );
                    }
                    return (
                      <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-mono uppercase bg-[#80E6AE]/10 text-[#80E6AE] border border-[#80E6AE]/40">
                        [ready]
                      </span>
                    );
                  })()}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMenuId(activeMenuId === proj.id ? null : proj.id);
                    }}
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {/* Dropdown Menu */}
                  {activeMenuId === proj.id && (
                    <div className="absolute right-0 top-full mt-1 w-44 rounded-[4px] bg-[#111315] border border-white/[0.12] p-1.5 shadow-2xl z-40 text-xs">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(proj);
                          setActiveScreen('explorer');
                          setActiveMenuId(null);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-[#F5F7FF] hover:bg-white/[0.06] flex items-center space-x-2"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#80E6AE]" />
                        <span>Open in Explorer</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(proj);
                          setActiveScreen('chat');
                          setActiveMenuId(null);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-[#F5F7FF] hover:bg-white/[0.06] flex items-center space-x-2"
                      >
                        <MessageSquareCode className="w-3.5 h-3.5 text-[#A855F7]" />
                        <span>Ask AI Code Chat</span>
                      </button>
                      {onDeleteProject && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProject(proj.id);
                            setActiveMenuId(null);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center space-x-2 border-t border-[#1F2428] mt-1 pt-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Project</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
