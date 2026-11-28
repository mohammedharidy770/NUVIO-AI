import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AlertTriangle, Bot, CheckCircle2, Info, X } from 'lucide-react';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { DashboardView } from './components/modules/DashboardView';
import { TaskEditorModal } from './components/modules/TaskEditorModal';
import { prefersReducedMotion } from './components/three/webglUtils';
import { CommandPalette } from './components/ui/CommandPalette';
import { PageTransition } from './components/ui/MotionPrimitives';
import { NuvioProvider, useNuvio } from './store/NuvioContext';

const AmbientOsCanvas = lazy(() =>
  import('./components/three/AmbientOsCanvas').then((m) => ({ default: m.AmbientOsCanvas }))
);
const OpeningIntroOverlay = lazy(() =>
  import('./components/three/HeroAstrolabe3D').then((m) => ({ default: m.OpeningIntroOverlay }))
);
const TasksView = lazy(() => import('./components/modules/TasksView').then((m) => ({ default: m.TasksView })));
const FocusView = lazy(() => import('./components/modules/FocusView').then((m) => ({ default: m.FocusView })));
const CalendarView = lazy(() => import('./components/modules/CalendarView').then((m) => ({ default: m.CalendarView })));
const ReportsView = lazy(() => import('./components/modules/ReportsView').then((m) => ({ default: m.ReportsView })));
const HabitsView = lazy(() => import('./components/modules/HabitsView').then((m) => ({ default: m.HabitsView })));
const PrayerView = lazy(() => import('./components/modules/PrayerView').then((m) => ({ default: m.PrayerView })));
const SleepView = lazy(() => import('./components/modules/SleepView').then((m) => ({ default: m.SleepView })));
const WaterView = lazy(() => import('./components/modules/WaterView').then((m) => ({ default: m.WaterView })));
const NotesView = lazy(() => import('./components/modules/NotesView').then((m) => ({ default: m.NotesView })));
const AiNuvioView = lazy(() => import('./components/modules/AiNuvioView').then((m) => ({ default: m.AiNuvioView })));
const SettingsView = lazy(() => import('./components/modules/SettingsView').then((m) => ({ default: m.SettingsView })));

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#0a0a0a] text-[#f5f5f5] text-center">
          <div className="max-w-md space-y-3">
            <h2 className="text-lg font-bold">حدث خطأ غير متوقع في الواجهة</h2>
            <p className="text-xs text-[#a3a3a3]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-[10px] bg-[#dc2626] text-white text-sm font-semibold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ToastStack() {
  const { toasts, dismissToast } = useNuvio();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 start-6 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
          ) : t.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444] shrink-0" />
          );

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-[12px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] text-[#111827] dark:text-[#f5f5f5] text-xs font-medium shadow-xl"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <span className="truncate">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] cursor-pointer shrink-0"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function NuvioShell() {
  const {
    state,
    activeSection,
    setActiveSection,
    zenMode,
    setZenMode,
    startFocus,
    pauseFocus,
    resumeFocus,
    authUser,
  } = useNuvio();
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(
    () => !prefersReducedMotion() && !sessionStorage.getItem('nuvio_intro_played')
  );
  const isAr = state.settings.language === 'ar';
  const userNameFor3D = state.settings.userName || authUser?.name || 'Nuvio';
  const isZenActive = zenMode && activeSection === 'focus';

  const closeIntro = () => {
    sessionStorage.setItem('nuvio_intro_played', '1');
    setIntroOpen(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape' && isZenActive) {
        setZenMode(false);
        return;
      }

      if (introOpen || cmdOpen || quickTaskOpen || document.querySelector('[role="dialog"]')) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Only toggle focus timer with Space when not clicking a focused button
        if (tag === 'button') return;
        e.preventDefault();
        const ft = state.focusTimer;
        if (ft.isRunning) pauseFocus();
        else if (ft.pausedRemainingMs < ft.durationMs) resumeFocus();
        else startFocus(ft.mode);
      } else if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setQuickTaskOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isZenActive,
    setZenMode,
    introOpen,
    cmdOpen,
    quickTaskOpen,
    state.focusTimer,
    pauseFocus,
    resumeFocus,
    startFocus,
  ]);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return (
          <DashboardView
            onOpenNewTask={() => setQuickTaskOpen(true)}
            onReplayIntro={() => setIntroOpen(true)}
          />
        );
      case 'tasks':
        return <TasksView />;
      case 'focus':
        return <FocusView />;
      case 'calendar':
        return <CalendarView />;
      case 'reports':
        return <ReportsView />;
      case 'habits':
        return <HabitsView />;
      case 'prayer':
        return <PrayerView />;
      case 'sleep':
        return <SleepView />;
      case 'water':
        return <WaterView />;
      case 'notes':
        return <NotesView />;
      case 'ai':
        return <AiNuvioView />;
      case 'settings':
        return <SettingsView />;
      default:
        return (
          <DashboardView
            onOpenNewTask={() => setQuickTaskOpen(true)}
            onReplayIntro={() => setIntroOpen(true)}
          />
        );
    }
  };

  return (
    <div className="relative min-h-screen flex bg-[#f3f4f6] dark:bg-[#0a0a0a] text-[#111827] dark:text-[#f5f5f5]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 nuvio-atmosphere-grid opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            state.settings.theme === 'dark'
              ? 'radial-gradient(ellipse 62% 40% at 55% 0%, rgba(239, 68, 68, 0.08), transparent 70%), radial-gradient(ellipse 40% 35% at 12% 90%, rgba(185, 28, 28, 0.05), transparent 70%)'
              : 'radial-gradient(ellipse 62% 40% at 55% 0%, rgba(220, 38, 38, 0.045), transparent 70%)',
        }}
      />
      <Suspense fallback={null}>
        <AmbientOsCanvas
          theme={state.settings.theme}
          focusRunning={state.focusTimer.isRunning}
          activeSection={activeSection}
          userName={userNameFor3D}
        />
      </Suspense>

      <Suspense fallback={null}>
        <OpeningIntroOverlay
          open={introOpen}
          theme={state.settings.theme}
          isAr={isAr}
          userName={userNameFor3D}
          onEnter={closeIntro}
        />
      </Suspense>

      <div className="relative z-10 flex flex-1 min-w-0">
        {!isZenActive && <Sidebar />}
        <div className="flex-1 flex flex-col min-w-0">
          {!isZenActive && (
            <TopBar
              onQuickNewTask={() => setQuickTaskOpen(true)}
              onOpenCommandPalette={() => setCmdOpen(true)}
            />
          )}
          <main
            className={`flex-1 w-full mx-auto px-4 lg:px-8 ${
              isZenActive
                ? 'max-w-3xl min-h-screen flex items-center justify-center py-8'
                : 'max-w-[1440px] py-6 pb-24 lg:pb-10'
            }`}
          >
            <Suspense
              fallback={
                <div className="py-12 text-center text-xs text-[#6b7280] dark:text-[#737373]">...</div>
              }
            >
              <PageTransition sectionKey={activeSection}>{renderSection()}</PageTransition>
            </Suspense>
          </main>
        </div>
      </div>

      {/* Signature Nuvio Floating AI Nuvio Launcher (desktop only; mobile has direct tab in MobileNav) */}
      {!isZenActive && activeSection !== 'ai' && (
        <button
          type="button"
          onClick={() => setActiveSection('ai')}
          title={isAr ? 'تحدث مع AI Nuvio' : 'Chat with AI Nuvio'}
          aria-label="AI Nuvio"
          className="hidden lg:flex fixed bottom-6 end-5 z-40 w-[52px] h-[52px] rounded-full bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white items-center justify-center shadow-[0_10px_28px_rgba(220,38,38,0.38)] hover:scale-105 hover:brightness-110 active:scale-95 transition-all cursor-pointer"
        >
          <Bot className="w-5 h-5" />
        </button>
      )}

      {!isZenActive && <MobileNav />}
      <ToastStack />
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNewTask={() => setQuickTaskOpen(true)}
      />
      <TaskEditorModal open={quickTaskOpen} onClose={() => setQuickTaskOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <NuvioProvider>
          <NuvioShell />
        </NuvioProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
