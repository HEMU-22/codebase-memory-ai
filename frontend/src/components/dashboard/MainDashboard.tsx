import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  FolderGit2,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Badge, Button, Card, CodeBlock, EmptyState, Reveal } from '../ui';
import { ProjectOverviewCard } from './ProjectOverviewCard';
import { CodebaseInsightsCard } from './CodebaseInsightsCard';
import { RecentActivityPanel } from './RecentActivityPanel';

const WORKFLOW_STEPS = [
  {
    num: '#1',
    title: 'Index your repository.',
    detail: 'Tree-sitter parses functions, classes, and dependencies into project-scoped memory.',
    actionLabel: 'Open Upload & Index',
    screen: 'upload',
    fileName: '01-index.ts',
    code: `export async function indexProject(projectId: string) {
  // Parses AST symbols & semantic chunks locally
  return await api.uploadProjectFiles(projectId, files);
}`,
  },
  {
    num: '#2',
    title: 'Ask with grounded citations.',
    detail: 'RAG retrieves the exact source chunks and answers with clickable file and line references.',
    actionLabel: 'Open AI Assistant',
    screen: 'chat',
    fileName: '02-rag-answer.ts',
    code: `export const answer = {
  provider: "auto-fallback", // Gemini -> Groq -> Ollama -> Mock
  citations: ["src/api/client.ts:42", "src/core/auth.py:18"],
  grounded: true,
};`,
  },
  {
    num: '#3',
    title: 'Pause for Live Assist.',
    detail: 'Suggestions appear as diffs in the side panel only when you pause — never silently editing files.',
    actionLabel: 'Open Inline Editor',
    screen: 'editor',
    fileName: '03-live-assist.ts',
    code: `export const proposal = {
  intent: "incomplete_function",
  requiresExplicitApply: true,
  undoHistory: "enabled",
};`,
  },
  {
    num: '#4',
    title: 'Verify before you apply.',
    detail: 'Every patch runs inside an isolated temp copy with whitelisted checks and honest status labels.',
    actionLabel: 'Open Redesign Studio',
    screen: 'redesign',
    fileName: '04-verify.ts',
    code: `export type VerificationStatus =
  | "Verified"           // syntax + lint + tests passed
  | "Partially verified" // syntax + lint passed, no tests
  | "Unverified";        // check failed — evidence shown`,
  },
];

export const MainDashboard: React.FC = () => {
  const { user, projects, selectedProject, setActiveScreen, refreshProjects } = useApp();
  const [activeStep, setActiveStep] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const glowRef = useRef<HTMLDivElement | null>(null);

  const totals = useMemo(() => {
    const totalFiles = projects.reduce((sum, p) => sum + (p.total_files || 0), 0);
    const indexedCount = projects.filter(
      (p) => p.status?.toLowerCase() === 'ready' || p.status?.toLowerCase() === 'indexed' || p.total_files > 0
    ).length;
    const selectedFiles = selectedProject?.total_files || 0;
    return { totalFiles, indexedCount, selectedFiles };
  }, [projects, selectedProject]);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!glowRef.current) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    glowRef.current.style.background = `radial-gradient(520px circle at ${x}px ${y}px, rgba(128, 230, 174, 0.085), transparent 65%)`;
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshProjects();
    } finally {
      setRefreshing(false);
    }
  };

  const currentStep = WORKFLOW_STEPS[activeStep];
  const displayName = user?.name?.trim() || 'Developer';

  return (
    <div className="min-h-full bg-[#0A0A0A] text-[var(--cmai-text)]">
      {/* 1. Editorial Hero with subtle cursor-following glow */}
      <section
        onMouseMove={handleHeroMouseMove}
        className="relative overflow-hidden border-b border-[var(--cmai-border)]"
      >
        <div
          ref={glowRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-slow"
          style={{
            background:
              'radial-gradient(520px circle at 25% 40%, rgba(128, 230, 174, 0.065), transparent 65%)',
          }}
        />
        <div className="relative max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-4 max-w-3xl">
              <div className="flex items-center gap-2 cmai-eyebrow">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--cmai-accent)]" />
                <span>01 · COMMAND CENTER</span>
              </div>
              <h2
                className="font-display font-medium tracking-[-0.035em] text-[var(--cmai-text)]"
                style={{ fontSize: 'var(--cmai-text-display)', lineHeight: 1.04 }}
              >
                Welcome back, {displayName}.
                <span className="block text-[var(--cmai-text-muted)]">
                  Your entire codebase, grounded in memory.
                </span>
              </h2>
              <p className="text-sm text-[var(--cmai-text-muted)] max-w-xl leading-relaxed">
                {projects.length > 0
                  ? `${projects.length} indexed ${projects.length === 1 ? 'repository' : 'repositories'} active${selectedProject ? ` — inspecting ${selectedProject.name}` : ''}. All figures below come directly from persisted database records.`
                  : 'No repositories indexed yet. Upload a project to build AST symbols, code memories, and cited RAG answers.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button variant="primary" size="md" onClick={() => setActiveScreen('chat')}>
                <Sparkles className="w-4 h-4" />
                <span>Ask AI Assistant</span>
                <ArrowUpRight className="w-4 h-4" />
              </Button>
              <Button variant="secondary" size="md" onClick={() => setActiveScreen('upload')}>
                <Plus className="w-4 h-4" />
                <span>Upload Project</span>
              </Button>
              <Button
                variant="ghost"
                size="md"
                onClick={handleRefresh}
                disabled={refreshing}
                aria-label="Refresh workspace data"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-10 space-y-12">
        {/* 2. Hairline KPI Strip (Real database values only — no fake percentages) */}
        <section aria-label="Workspace metrics">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--cmai-border)] rounded-[16px] bg-[var(--cmai-surface-1)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--cmai-border)] overflow-hidden">
            {[
              {
                label: 'Indexed Projects',
                value: String(projects.length),
                meta: projects.length === 0 ? 'Upload to begin' : 'Persisted in DB',
              },
              {
                label: 'Source Files',
                value: totals.totalFiles.toLocaleString(),
                meta: totals.totalFiles > 0 ? 'Across all repos' : 'Awaiting upload',
              },
              {
                label: 'Ready Workspaces',
                value: String(totals.indexedCount),
                meta: totals.indexedCount > 0 ? 'Status verified' : 'None ready yet',
              },
              {
                label: 'Selected Repo Files',
                value: selectedProject ? totals.selectedFiles.toLocaleString() : '—',
                meta: selectedProject ? selectedProject.name : 'No project selected',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="p-5 sm:p-6 space-y-2">
                <p className="cmai-eyebrow">{kpi.label}</p>
                <p className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--cmai-text)] tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-[11px] font-mono text-[var(--cmai-text-subtle)]">{kpi.meta}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Stepped Interactive Workflow Panel (Editorial Asymmetry) */}
        <Reveal>
          <section
            aria-label="How Codebase Memory AI works"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start py-4 border-y border-[var(--cmai-border)]"
          >
            <div className="lg:col-span-6 space-y-6 py-4">
              <div className="flex items-center gap-2 cmai-eyebrow">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--cmai-accent)]" />
                <span>02 · WORKFLOW</span>
              </div>

              <div className="space-y-1">
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isActive = idx === activeStep;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => setActiveStep(idx)}
                      onMouseEnter={() => setActiveStep(idx)}
                      className={`w-full text-left py-2.5 flex items-baseline gap-4 transition-all duration-fast group border-b border-[#1F2428] last:border-b-0 ${
                        isActive ? 'opacity-100' : 'opacity-45 hover:opacity-80'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs shrink-0 ${
                          isActive ? 'text-[var(--cmai-accent)]' : 'text-[var(--cmai-text-subtle)]'
                        }`}
                      >
                        {step.num}
                      </span>
                      <span className="font-display text-xl sm:text-2xl font-medium tracking-tight text-[var(--cmai-text)]">
                        {step.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 pt-2">
                <p className="text-sm text-[var(--cmai-text-muted)] leading-relaxed max-w-lg">
                  {currentStep.detail}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveScreen(currentStep.screen)}
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--cmai-accent)] hover:underline group"
                >
                  <span>{currentStep.actionLabel}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 py-4">
              <CodeBlock
                code={currentStep.code}
                fileName={currentStep.fileName}
                className="shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant="verified" dot>Verified</Badge>
                <Badge variant="partial" dot>Partially verified</Badge>
                <Badge variant="unverified" dot>Unverified</Badge>
              </div>
            </div>
          </section>
        </Reveal>

        {/* 4. Real Projects & Insights Split */}
        <Reveal delay={0.05}>
          <section
            aria-label="Projects and codebase insights"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            <div className="lg:col-span-7 w-full">
              {projects.length === 0 ? (
                <EmptyState
                  icon={<FolderGit2 className="w-5 h-5" />}
                  title="No repositories indexed yet"
                  description="Upload a ZIP archive or source files to populate real project overviews, language breakdowns, and RAG retrieval."
                  action={
                    <Button variant="primary" onClick={() => setActiveScreen('upload')}>
                      <Plus className="w-4 h-4" />
                      <span>Upload Your First Project</span>
                    </Button>
                  }
                />
              ) : (
                <Card variant="solid" padding="none" className="overflow-hidden">
                  <ProjectOverviewCard />
                </Card>
              )}
            </div>

            <div className="lg:col-span-5 w-full">
              <Card variant="solid" padding="none" className="overflow-hidden">
                <CodebaseInsightsCard />
              </Card>
            </div>
          </section>
        </Reveal>

        {/* 5. Recent Activity Feed */}
        <Reveal delay={0.08}>
          <section aria-label="Recent activity">
            <Card variant="solid" padding="none" className="overflow-hidden">
              <RecentActivityPanel />
            </Card>
          </section>
        </Reveal>

        {/* 6. Editorial Footer Anchor */}
        <footer className="pt-10 pb-4 border-t border-[var(--cmai-border)] space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-[var(--cmai-text-muted)]">
            <div className="space-y-1.5">
              <p className="cmai-eyebrow">Workspace</p>
              <button type="button" onClick={() => setActiveScreen('explorer')} className="block hover:text-[var(--cmai-text)] transition-colors">Projects</button>
              <button type="button" onClick={() => setActiveScreen('diagnostics')} className="block hover:text-[var(--cmai-text)] transition-colors">System Health</button>
            </div>
            <div className="space-y-1.5">
              <p className="cmai-eyebrow">Intelligence</p>
              <button type="button" onClick={() => setActiveScreen('chat')} className="block hover:text-[var(--cmai-text)] transition-colors">AI Assistant</button>
              <button type="button" onClick={() => setActiveScreen('editor')} className="block hover:text-[var(--cmai-text)] transition-colors">Inline Editor</button>
            </div>
            <div className="space-y-1.5">
              <p className="cmai-eyebrow">Honesty Contract</p>
              <p className="leading-relaxed">
                Zero fabricated metrics. All AI edits require explicit Apply and run in isolated verification copies.
              </p>
            </div>
          </div>

          <div
            className="font-display font-semibold tracking-[-0.045em] text-white/[0.08] select-none leading-none pt-2"
            style={{ fontSize: 'clamp(2.5rem, 8vw, 6.5rem)' }}
            aria-hidden="true"
          >
            Codebase Memory
          </div>
        </footer>
      </div>
    </div>
  );
};
