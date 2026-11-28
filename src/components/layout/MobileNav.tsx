import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  CheckSquare,
  Compass,
  Droplets,
  Flame,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  Settings,
  Timer,
  X,
} from 'lucide-react';
import { NAV_LABELS } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { AppSection } from '../../types/nuvio';
import { NUVIO_EASE } from '../ui/MotionPrimitives';

const ALL_SECTIONS: Array<{ id: AppSection; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'tasks', icon: CheckSquare },
  { id: 'focus', icon: Timer },
  { id: 'calendar', icon: CalendarDays },
  { id: 'reports', icon: BarChart3 },
  { id: 'habits', icon: Flame },
  { id: 'prayer', icon: Compass },
  { id: 'sleep', icon: Moon },
  { id: 'water', icon: Droplets },
  { id: 'notes', icon: NotebookPen },
  { id: 'ai', icon: Bot },
  { id: 'settings', icon: Settings },
];

export function MobileNav() {
  const { state, activeSection, setActiveSection } = useNuvio();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const lang = state.settings.language;
  const labels = NAV_LABELS[lang];

  const primaryTabs: Array<{ id: AppSection; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', icon: LayoutDashboard },
    { id: 'tasks', icon: CheckSquare },
    { id: 'ai', icon: Bot },
    { id: 'focus', icon: Timer },
  ];

  const handleNav = (id: AppSection) => {
    setActiveSection(id);
    setDrawerOpen(false);
  };

  return (
    <>
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="lg:hidden fixed inset-0 z-50 bg-[#0a0a0a]/80 flex items-end"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: NUVIO_EASE }}
              className="w-full rounded-t-2xl bg-white dark:bg-[#111111] border-t border-[#e5e7eb] dark:border-[#262626] p-4 pb-6 max-h-[80vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#e5e7eb] dark:border-[#262626]">
                <span className="font-bold text-sm text-[#111827] dark:text-[#f5f5f5]">
                  {lang === 'ar' ? 'جميع أقسام Nuvio' : 'All Nuvio Modules'}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg text-[#6b7280] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {ALL_SECTIONS.map(({ id, icon: Icon }) => {
                  const active = activeSection === id;
                  const isAi = id === 'ai';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNav(id)}
                      className={`flex flex-col items-center justify-center gap-1.5 min-h-[68px] p-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white border-[#ef4444]'
                          : isAi
                            ? 'bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444] border-[#dc2626]/25'
                            : 'bg-[#f9fafb] dark:bg-[#141414] text-[#4b5563] dark:text-[#a3a3a3] border-[#e5e7eb] dark:border-[#262626]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="truncate max-w-full">{labels[id]}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa]/95 dark:bg-[#111111]/95 px-2 flex items-center justify-around"
        aria-label="Mobile Navigation"
      >
        {primaryTabs.map(({ id, icon: Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-[#dc2626] dark:text-[#ef4444]'
                  : 'text-[#6b7280] dark:text-[#a3a3a3]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{labels[id]}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-lg text-[11px] font-semibold text-[#6b7280] dark:text-[#a3a3a3] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'المزيد' : 'More'}</span>
        </button>
      </nav>
    </>
  );
}
