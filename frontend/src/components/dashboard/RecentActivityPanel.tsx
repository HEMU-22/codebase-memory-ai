import React from 'react';
import {
  Activity,
  Upload,
  Cpu,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  FolderGit2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const RecentActivityPanel: React.FC = () => {
  const { projects, selectedProject, setActiveScreen } = useApp();

  // Generate activities from actual projects and system records
  const activities = React.useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      description: string;
      timestamp: string;
      icon: any;
      iconColor: string;
      badge: string;
      badgeColor: string;
      targetScreen?: string;
    }> = [];

    // Add events from actual projects in DB
    projects.forEach((proj) => {
      // 1. Upload / Creation event
      const dateStr = proj.created_at
        ? new Date(proj.created_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Recently';

      list.push({
        id: `upload-${proj.id}`,
        title: `Project Registered: ${proj.name}`,
        description: `${proj.total_files || 0} files tracked in codebase repository`,
        timestamp: dateStr,
        icon: Upload,
        iconColor: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
        badge: 'Upload',
        badgeColor: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
        targetScreen: 'upload',
      });

      // 2. AST Parsing & indexing event if files > 0
      if (proj.total_files && proj.total_files > 0) {
        list.push({
          id: `index-${proj.id}`,
          title: `AST Indexing Complete: ${proj.name}`,
          description: `Extracted functions, classes, and call relationships into code graph`,
          timestamp: dateStr,
          icon: Cpu,
          iconColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
          badge: 'Indexed',
          badgeColor: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
          targetScreen: 'graph',
        });
      }
    });

    // If selected project is present, add recent memory / audit item
    if (selectedProject) {
      list.unshift({
        id: `audit-${selectedProject.id}`,
        title: `Active Context: ${selectedProject.name}`,
        description: `Ready for semantic search, architecture X-Ray, and AI queries`,
        timestamp: 'Active Now',
        icon: CheckCircle2,
        iconColor: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
        badge: 'Live',
        badgeColor: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
        targetScreen: 'dashboard',
      });
    }

    return list.slice(0, 6);
  }, [projects, selectedProject]);

  return (
    <div className="rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-border)] p-5 relative overflow-hidden flex flex-col justify-between font-mono">
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[var(--term-border)] mb-4">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[var(--term-accent)] shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-[var(--term-text)] uppercase tracking-wider">## recent activity</h3>
            <p className="text-[11px] text-[var(--term-muted)]">audit logs &amp; codebase operations</p>
          </div>
        </div>

        <span className="text-[10px] font-mono text-[var(--term-accent)] border border-[var(--term-accent)]/35 px-2 py-0.5 rounded-[4px]">
          [realtime]
        </span>
      </div>

      {/* Activity Timeline List */}
      {activities.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-xs">
          No operations recorded yet. Upload a repository to see real activity logs.
        </div>
      ) : (
        <div className="space-y-4">
          {activities.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={() => item.targetScreen && setActiveScreen(item.targetScreen)}
                className="group flex items-start gap-3 p-2.5 rounded-[4px] hover:bg-[#16191D] transition-all cursor-pointer border border-transparent hover:border-[#1F2428]"
              >
                {/* Event Icon with Line */}
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${item.iconColor} group-hover:scale-105 transition-transform`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-200 truncate group-hover:text-cyan-300 transition-colors">
                      {item.title}
                    </h4>
                    <span
                      className={`text-[9px] font-mono font-medium px-2 py-0.5 rounded-full border shrink-0 ${item.badgeColor}`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {item.description}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-500 font-mono">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span>{item.timestamp}</span>
                  </div>
                </div>

                <ArrowUpRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-cyan-400 transition-colors shrink-0 opacity-0 group-hover:opacity-100 mt-1" />
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Link */}
      <div className="pt-4 mt-4 border-t border-[#1F2428] flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5 font-mono">
          <FolderGit2 className="w-3.5 h-3.5 text-slate-400" />
          <span>{projects.length} Total Projects in DB</span>
        </span>
        <button
          onClick={() => setActiveScreen('explorer')}
          className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
        >
          View Explorer →
        </button>
      </div>
    </div>
  );
};
