import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { LampProvider } from './context/LampContext';
import { LiveAssistPanel } from './components/live_assist/LiveAssistPanel';
import { NavigationSidebar } from './components/layout/NavigationSidebar';
import { WorkspaceHeader } from './components/layout/WorkspaceHeader';
import { CommandPalette } from './components/layout/CommandPalette';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SinglePageLogin } from './components/auth/SinglePageLogin';

export { LoginSignupScreen } from './components/auth/LoginSignupScreen';

// Route-level code splitting (Phase W2-e) — keeps initial bundle small & fast
const MainDashboard = lazy(() => import('./components/dashboard/MainDashboard').then((m) => ({ default: m.MainDashboard })));
const ProjectUploadScreen = lazy(() => import('./components/upload/ProjectUploadScreen').then((m) => ({ default: m.ProjectUploadScreen })));
const ProjectExplorerScreen = lazy(() => import('./components/explorer/ProjectExplorerScreen').then((m) => ({ default: m.ProjectExplorerScreen })));
const AICodeChatScreen = lazy(() => import('./components/chat/AICodeChatScreen').then((m) => ({ default: m.AICodeChatScreen })));
const SemanticSearchScreen = lazy(() => import('./components/search/SemanticSearchScreen').then((m) => ({ default: m.SemanticSearchScreen })));
const BugDetectionScreen = lazy(() => import('./components/bugs/BugDetectionScreen').then((m) => ({ default: m.BugDetectionScreen })));
const InteractiveCodeGraphScreen = lazy(() => import('./components/graph/InteractiveCodeGraphScreen').then((m) => ({ default: m.InteractiveCodeGraphScreen })));
const ProjectMemoryScreen = lazy(() => import('./components/memory/ProjectMemoryScreen').then((m) => ({ default: m.ProjectMemoryScreen })));
const SettingsScreen = lazy(() => import('./components/settings/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));
const CodeImpactRadarScreen = lazy(() => import('./components/radar/CodeImpactRadarScreen').then((m) => ({ default: m.CodeImpactRadarScreen })));
const ProjectXRayScreen = lazy(() => import('./components/xray/ProjectXRayScreen').then((m) => ({ default: m.ProjectXRayScreen })));
const AIDeveloperOnboardingScreen = lazy(() => import('./components/onboarding/AIDeveloperOnboardingScreen').then((m) => ({ default: m.AIDeveloperOnboardingScreen })));
const CodeHealthMonitorScreen = lazy(() => import('./components/health/CodeHealthMonitorScreen').then((m) => ({ default: m.CodeHealthMonitorScreen })));
const MultilingualExplanationScreen = lazy(() => import('./components/multilingual/MultilingualExplanationScreen').then((m) => ({ default: m.MultilingualExplanationScreen })));
const SmartProjectMemoryScreen = lazy(() => import('./components/bookmarks/SmartProjectMemoryScreen').then((m) => ({ default: m.SmartProjectMemoryScreen })));
const PreChangeRiskCheckerScreen = lazy(() => import('./components/risk/PreChangeRiskCheckerScreen').then((m) => ({ default: m.PreChangeRiskCheckerScreen })));
const DocumentationGeneratorScreen = lazy(() => import('./components/docs/DocumentationGeneratorScreen').then((m) => ({ default: m.DocumentationGeneratorScreen })));
const VoiceAssistantScreen = lazy(() => import('./components/voice/VoiceAssistantScreen').then((m) => ({ default: m.VoiceAssistantScreen })));
const SystemDiagnosticsScreen = lazy(() => import('./components/diagnostics/SystemDiagnosticsScreen').then((m) => ({ default: m.SystemDiagnosticsScreen })));
const WebsiteIntelScreen = lazy(() => import('./components/website_intel/WebsiteIntelScreen').then((m) => ({ default: m.WebsiteIntelScreen })));
const CodeEditorScreen = lazy(() => import('./components/editor/CodeEditorScreen').then((m) => ({ default: m.CodeEditorScreen })));
const UnifiedWorkspaceScreen = lazy(() => import('./components/workspace/UnifiedWorkspaceScreen').then((m) => ({ default: m.UnifiedWorkspaceScreen })));
const RedesignStudioScreen = lazy(() => import('./components/redesign/RedesignStudioScreen').then((m) => ({ default: m.RedesignStudioScreen })));
const ComponentShowcasePage = lazy(() => import('./components/dev/ComponentShowcasePage').then((m) => ({ default: m.ComponentShowcasePage })));

const RouteFallback: React.FC = () => (
  <div className="p-6 font-mono text-xs text-[var(--term-muted)]" role="status">
    <span className="text-[var(--term-accent)]">{'{ | }'}</span> loading route...
  </div>
);

const WorkspaceLayout: React.FC = () => {
  const { activeScreen } = useApp();
  const { silentBadgeCount, clearSilentBadge } = useToast();
  const prefersReduced = useReducedMotion();
  const [liveAssistOpen, setLiveAssistOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const renderActiveScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <MainDashboard />;
      case 'upload':
        return <ProjectUploadScreen />;
      case 'explorer':
        return <ProjectExplorerScreen />;
      case 'chat':
        return <AICodeChatScreen />;
      case 'search':
        return <SemanticSearchScreen />;
      case 'bugs':
        return <BugDetectionScreen />;
      case 'graph':
        return <InteractiveCodeGraphScreen />;
      case 'memory':
        return <ProjectMemoryScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'radar':
        return <CodeImpactRadarScreen />;
      case 'xray':
        return <ProjectXRayScreen />;
      case 'onboarding':
        return <AIDeveloperOnboardingScreen />;
      case 'health':
        return <CodeHealthMonitorScreen />;
      case 'multilingual':
        return <MultilingualExplanationScreen />;
      case 'bookmarks':
        return <SmartProjectMemoryScreen />;
      case 'risk':
        return <PreChangeRiskCheckerScreen />;
      case 'docs':
        return <DocumentationGeneratorScreen />;
      case 'voice':
        return <VoiceAssistantScreen />;
      case 'diagnostics':
        return <SystemDiagnosticsScreen />;
      case 'website-intel':
        return <WebsiteIntelScreen />;
      case 'editor':
        return <CodeEditorScreen />;
      case 'workspace':
        return <UnifiedWorkspaceScreen />;
      case 'redesign':
        return <RedesignStudioScreen />;
      default:
        return <MainDashboard />;
    }
  };

  const isFullHeightScreen = activeScreen === 'chat' || activeScreen === 'workspace';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--term-bg)] text-[var(--term-text)]">
      <NavigationSidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--term-bg)]">
        <WorkspaceHeader
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main
          className={
            isFullHeightScreen
              ? 'relative z-10 flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col'
              : 'relative z-10 flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden scrollbar-thin pb-16'
          }
        >
          <ErrorBoundary key={activeScreen} routeName={activeScreen}>
            <Suspense fallback={<RouteFallback />}>
              {prefersReduced ? (
                <div className={isFullHeightScreen ? 'flex-1 min-h-0 flex flex-col' : ''}>
                  {renderActiveScreen()}
                </div>
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className={isFullHeightScreen ? 'flex-1 min-h-0 flex flex-col' : ''}
                >
                  {renderActiveScreen()}
                </motion.div>
              )}
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Dark terminal floating live-assist chip */}
        {!liveAssistOpen && (
          <button
            type="button"
            onClick={() => {
              clearSilentBadge();
              setLiveAssistOpen(true);
            }}
            className="fixed bottom-4 right-4 z-30 flex items-center gap-2 h-8 px-3 rounded-[4px] bg-[var(--term-surface)] border border-[var(--term-accent)]/40 text-[var(--term-accent)] font-mono text-[11px] font-semibold shadow-[var(--term-glow-idle)] hover:border-[var(--term-accent)] hover:bg-[var(--term-surface-2)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--term-accent)]"
            title="Open Live Assist terminal"
            aria-label="Open Live Assist side panel"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full bg-[var(--term-accent)] ${
                silentBadgeCount > 0 ? 'cmai-term-pulse' : ''
              }`}
              aria-hidden="true"
            />
            <Sparkles className="w-3 h-3" />
            <span>[live-assist]</span>
            {silentBadgeCount > 0 && (
              <span className="text-[var(--term-amber)]">({silentBadgeCount})</span>
            )}
          </button>
        )}

        <LiveAssistPanel isOpen={liveAssistOpen} onClose={() => setLiveAssistOpen(false)} />
        <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    </div>
  );
};

const RootApp: React.FC = () => {
  const { activeScreen } = useApp();

  if (import.meta.env.DEV && typeof window !== 'undefined' && window.location.pathname === '/__components') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <ComponentShowcasePage />
      </Suspense>
    );
  }

  return (
    <div className="relative w-full min-h-screen bg-[var(--term-bg)]">
      {activeScreen === 'auth' ? <SinglePageLogin /> : <WorkspaceLayout />}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <LampProvider>
          <RootApp />
        </LampProvider>
      </ToastProvider>
    </AppProvider>
  );
}
