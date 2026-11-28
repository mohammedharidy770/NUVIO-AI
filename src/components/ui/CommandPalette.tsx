import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  CheckSquare,
  Compass,
  Droplets,
  Flame,
  Languages,
  LayoutDashboard,
  Moon,
  NotebookPen,
  Play,
  Plus,
  Search,
  Settings,
  Sun,
  Timer,
} from 'lucide-react';
import { NAV_LABELS } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { AppSection } from '../../types/nuvio';
import { NUVIO_EASE } from './MotionPrimitives';

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNewTask,
}: {
  open: boolean;
  onClose: () => void;
  onNewTask: () => void;
}) {
  const { state, setActiveSection, updateSettings, startFocus } = useNuvio();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const labels = NAV_LABELS[lang];

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
    }
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const navItems: Array<{ id: AppSection; icon: React.ComponentType<{ className?: string }> }> = [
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

    const quickActions: CommandItem[] = [
      {
        id: 'act_new_task',
        label: isAr ? 'إنشاء مهمة جديدة' : 'Create New Task',
        hint: isAr ? 'إجراء سريع' : 'Quick Action',
        icon: Plus,
        action: () => {
          onClose();
          onNewTask();
        },
      },
      {
        id: 'act_start_focus',
        label: isAr ? 'بدء جلسة تركيز الآن' : 'Start Focus Session Now',
        hint: isAr ? 'مؤقت بومودورو' : 'Pomodoro',
        icon: Play,
        action: () => {
          startFocus('pomodoro');
          setActiveSection('focus');
          onClose();
        },
      },
      {
        id: 'act_toggle_theme',
        label:
          state.settings.theme === 'dark'
            ? isAr ? 'تفعيل الوضع الفاتح' : 'Switch to Light Mode'
            : isAr ? 'تفعيل الوضع الداكن' : 'Switch to Dark Mode',
        hint: isAr ? 'المظهر' : 'Theme',
        icon: state.settings.theme === 'dark' ? Sun : Moon,
        action: () => {
          updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' });
          onClose();
        },
      },
      {
        id: 'act_toggle_lang',
        label: isAr ? 'التبديل إلى الإنجليزية (English)' : 'Switch to Arabic (العربية)',
        hint: isAr ? 'اللغة' : 'Language',
        icon: Languages,
        action: () => {
          updateSettings({ language: isAr ? 'en' : 'ar' });
          onClose();
        },
      },
    ];

    const sectionCommands: CommandItem[] = navItems.map(({ id, icon }) => ({
      id: `nav_${id}`,
      label: labels[id],
      hint: isAr ? 'انتقال إلى' : 'Go to',
      icon,
      action: () => {
        setActiveSection(id);
        onClose();
      },
    }));

    return [...quickActions, ...sectionCommands];
  }, [isAr, labels, onClose, onNewTask, setActiveSection, startFocus, state.settings.theme, updateSettings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [filtered.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].action();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] p-4 bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: NUVIO_EASE }}
            onKeyDown={handleKeyDown}
            className="w-full max-w-lg rounded-[16px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#e5e7eb] dark:border-[#262626]">
              <Search className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isAr ? 'ابحث أو انتقل...' : 'Jump or run...'}
                className="flex-1 bg-transparent text-sm text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none"
              />
              <span className="text-[11px] font-mono-tabular text-[#6b7280] dark:text-[#737373]">ESC</span>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6b7280] dark:text-[#737373]">
                  {isAr ? 'لا توجد نتائج' : 'No results'}
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={item.action}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#dc2626]/10 dark:bg-[#ef4444]/15 text-[#dc2626] dark:text-[#ef4444] font-semibold'
                          : 'text-[#111827] dark:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1a1a1a]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[11px] text-[#6b7280] dark:text-[#737373] shrink-0">
                        {item.hint}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
