import React from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  CheckSquare,
  Compass,
  Droplets,
  Flame,
  LayoutDashboard,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Timer,
} from 'lucide-react';
import { NAV_LABELS } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { AppSection } from '../../types/nuvio';
import { formatClock } from '../../utils/dates';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { UserAvatar } from '../ui/UserAvatar';

interface NavGroup {
  labelAr: string;
  labelEn: string;
  items: Array<{ id: AppSection; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelAr: 'العمل والإنتاجية',
    labelEn: 'Productivity',
    items: [
      { id: 'dashboard', icon: LayoutDashboard },
      { id: 'tasks', icon: CheckSquare },
      { id: 'focus', icon: Timer },
      { id: 'calendar', icon: CalendarDays },
      { id: 'reports', icon: BarChart3 },
    ],
  },
  {
    labelAr: 'التتبع الشخصي',
    labelEn: 'Personal Tracking',
    items: [
      { id: 'habits', icon: Flame },
      { id: 'prayer', icon: Compass },
      { id: 'sleep', icon: Moon },
      { id: 'water', icon: Droplets },
      { id: 'notes', icon: NotebookPen },
    ],
  },
  {
    labelAr: 'النظام',
    labelEn: 'System',
    items: [{ id: 'settings', icon: Settings }],
  },
];

export function Sidebar() {
  const { state, activeSection, setActiveSection, updateSettings, focusRemainingMs, authUser } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const labels = NAV_LABELS[lang];
  const collapsed = Boolean(state.settings.sidebarCollapsed);
  const displayName = state.settings.userName || authUser?.name || (isAr ? 'المستخدم' : 'Workspace');
  const pendingCount = state.tasks.filter((t) => t.status !== 'completed').length;

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 z-20 border-e border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa] dark:bg-[#111111] transition-[width] duration-200 ${
        collapsed ? 'w-[76px]' : 'w-[256px]'
      }`}
    >
      {/* Brand + Collapse Toggle */}
      <div className={`flex items-center ${collapsed ? 'justify-center px-3' : 'justify-between px-4'} py-5 border-b border-[#e5e7eb] dark:border-[#262626]`}>
        <button
          type="button"
          onClick={() => setActiveSection('dashboard')}
          title="Nuvio"
          className="flex items-center gap-3 text-start cursor-pointer group min-w-0"
        >
          <div className="w-10 h-10 rounded-[10px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white flex items-center justify-center font-extrabold text-xl shadow-[0_4px_12px_rgba(220,38,38,0.3)] transition-transform duration-150 group-hover:scale-105 shrink-0">
            N
          </div>
          {!collapsed && (
            <span className="text-[22px] font-bold tracking-tight text-[#111827] dark:text-[#f5f5f5] whitespace-nowrap">
              Nuvio
            </span>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: true })}
            title={isAr ? 'تصغير القائمة' : 'Collapse sidebar'}
            aria-label={isAr ? 'تصغير القائمة' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-[8px] text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1a1a1a] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="px-3 pt-3 flex justify-center">
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: false })}
            title={isAr ? 'توسيع القائمة' : 'Expand sidebar'}
            aria-label={isAr ? 'توسيع القائمة' : 'Expand sidebar'}
            className="w-10 h-8 rounded-[8px] text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1a1a1a] flex items-center justify-center cursor-pointer transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Distinctive AI Nuvio Entry Point */}
      <div className="px-3 pt-4 pb-2">
        <button
          type="button"
          onClick={() => setActiveSection('ai')}
          title={labels.ai}
          className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2.5 rounded-[10px] border text-sm font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer ${
            activeSection === 'ai'
              ? 'bg-gradient-to-br from-[#ef4444] to-[#b91c1c] text-white border-[#ef4444] shadow-[0_4px_16px_rgba(220,38,38,0.32)]'
              : 'bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444] border-[#dc2626]/25 hover:bg-[#dc2626]/16 hover:border-[#ef4444]/40'
          }`}
        >
          <span
            className={`w-[30px] h-[30px] rounded-[9px] grid place-items-center shrink-0 ${
              activeSection === 'ai'
                ? 'bg-white/20 text-white'
                : 'bg-[#dc2626] text-white'
            }`}
          >
            <Bot className="w-4 h-4" />
          </span>
          {!collapsed && <span className="whitespace-nowrap">{labels.ai}</span>}
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto space-y-5 px-3 py-3" aria-label="Primary Navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelEn}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[11px] font-semibold text-[#6b7280] dark:text-[#737373]">
                {isAr ? group.labelAr : group.labelEn}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map(({ id, icon: Icon }) => {
                const isActive = activeSection === id;
                const showLiveTimer = id === 'focus' && state.focusTimer.isRunning;
                const showBadge = id === 'tasks' && pendingCount > 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSection(id)}
                    title={collapsed ? labels[id] : undefined}
                    className={`relative w-full flex items-center ${
                      collapsed ? 'justify-center px-2' : 'justify-between gap-2.5 px-4'
                    } py-2.5 rounded-[10px] text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap group ${
                      isActive
                        ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                        : 'text-[#4b5563] dark:text-[#a3a3a3] hover:text-[#dc2626] dark:hover:text-[#ef4444] hover:bg-[#f3f4f6] dark:hover:bg-[#1a1a1a]'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="nuvioActiveNav"
                        transition={{ duration: 0.22, ease: NUVIO_EASE }}
                        className="absolute inset-0 rounded-[10px] bg-[#dc2626]/10 border border-[#dc2626]/20 dark:border-[#ef4444]/25 pointer-events-none"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3">
                      <Icon className="w-[18px] h-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105" />
                      {!collapsed && <span>{labels[id]}</span>}
                    </span>
                    {!collapsed && showLiveTimer && (
                      <span className="relative z-10 text-xs font-mono-tabular text-[#dc2626] dark:text-[#ef4444] font-bold">
                        {formatClock(focusRemainingMs)}
                      </span>
                    )}
                    {!collapsed && !showLiveTimer && showBadge && (
                      <span className="relative z-10 bg-[#dc2626] dark:bg-[#ef4444] text-white text-[11px] font-bold px-2 py-0.5 rounded-[10px] min-w-[20px] text-center font-mono-tabular">
                        {pendingCount}
                      </span>
                    )}
                    {collapsed && (showLiveTimer || showBadge) && (
                      <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-[#dc2626] dark:bg-[#ef4444]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Profile Footer Area with Uploaded User Avatar */}
      <div className="p-3 border-t border-[#e5e7eb] dark:border-[#262626]">
        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          title={collapsed ? displayName : undefined}
          className={`w-full flex items-center ${collapsed ? 'justify-center p-1.5' : 'gap-3 p-2'} rounded-[10px] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] transition-colors text-start cursor-pointer`}
        >
          <UserAvatar src={state.settings.userAvatar} name={displayName} size="md" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] truncate">{displayName}</p>
              {authUser && (
                <p className="text-xs text-[#6b7280] dark:text-[#737373] truncate">{authUser.email}</p>
              )}
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
