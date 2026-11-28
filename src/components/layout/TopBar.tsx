import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCircle2, Moon, Plus, Search, Sun, Timer } from 'lucide-react';
import { NAV_LABELS } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import { getEffectiveTaskStatus, getTodayKey } from '../../utils/dates';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '../../utils/notifications';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { Button } from '../ui/Primitives';
import { UserAvatar } from '../ui/UserAvatar';

export function TopBar({
  onQuickNewTask,
  onOpenCommandPalette,
}: {
  onQuickNewTask: () => void;
  onOpenCommandPalette: () => void;
}) {
  const { state, activeSection, setActiveSection, updateSettings, authUser, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const title = NAV_LABELS[lang][activeSection];
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermissionStatus());
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const displayName = state.settings.userName || authUser?.name || '';

  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [notifOpen]);

  const alerts = useMemo(() => {
    const today = getTodayKey();
    const list: Array<{ id: string; text: string; kind: 'overdue' | 'reminder' | 'autofocus' }> = [];
    for (const t of state.tasks) {
      const eff = getEffectiveTaskStatus(t, today);
      if (eff === 'overdue') {
        list.push({
          id: `ov_${t.id}`,
          text: isAr ? `متأخرة: ${t.title}` : `Overdue: ${t.title}`,
          kind: 'overdue',
        });
      } else if (
        t.status !== 'completed' &&
        t.startTime &&
        t.autoStartFocus !== false &&
        (!t.startDate || t.startDate === today || t.dueDate === today)
      ) {
        list.push({
          id: `af_${t.id}`,
          text: `${t.startTime} · ${t.title} (${t.estimatedDuration}m)`,
          kind: 'autofocus',
        });
      } else if (t.reminder && t.status !== 'completed' && (!t.dueDate || t.dueDate === today)) {
        list.push({
          id: `rm_${t.id}`,
          text: `${t.reminderTime || ''} · ${t.title}`.trim(),
          kind: 'reminder',
        });
      }
    }
    return list.slice(0, 7);
  }, [state.tasks, isAr]);

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa]/95 dark:bg-[#0a0a0a]/95 px-4 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <span className="lg:hidden font-extrabold text-base text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2 whitespace-nowrap">
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white text-xs font-extrabold grid place-items-center">
            N
          </span>
          Nuvio
        </span>
        <span className="lg:hidden text-[#d1d5db] dark:text-[#404040]">/</span>
        <h1 className="text-base sm:text-xl font-bold text-[#111827] dark:text-[#f5f5f5] truncate">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2 shrink-0 relative" ref={dropdownRef}>
        {/* Command Palette Quick Trigger (Ctrl+K) */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title={isAr ? 'بحث سريع (Ctrl+K)' : 'Quick Command (Ctrl+K)'}
          className="hidden md:flex items-center gap-2 h-10 px-3 rounded-[10px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] text-xs text-[#6b7280] dark:text-[#a3a3a3] hover:border-[#dc2626] dark:hover:border-[#ef4444] hover:text-[#111827] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="font-mono-tabular text-[11px]">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setNotifPerm(getNotificationPermissionStatus());
            setNotifOpen((v) => !v);
          }}
          aria-label={isAr ? 'التنبيهات' : 'Notifications'}
          className="relative w-10 h-10 rounded-[10px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] hover:text-[#111827] dark:hover:text-[#f5f5f5] flex items-center justify-center cursor-pointer transition-colors"
        >
          <Bell className="w-4 h-4" />
          {alerts.length > 0 && (
            <span className="absolute top-2 end-2 w-2 h-2 rounded-full bg-[#dc2626] dark:bg-[#ef4444]" />
          )}
        </button>

        <AnimatePresence>
          {notifOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: NUVIO_EASE }}
              className="absolute top-12 end-0 w-72 rounded-[16px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] shadow-2xl p-3.5 z-50"
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#e5e7eb] dark:border-[#262626]">
                <span className="text-xs font-bold text-[#111827] dark:text-[#f5f5f5]">
                  {isAr ? 'التنبيهات والتذكيرات' : 'Alerts & Reminders'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setActiveSection('settings');
                  }}
                  className="text-[11px] text-[#dc2626] dark:text-[#ef4444] hover:underline cursor-pointer"
                >
                  {isAr ? 'الإعدادات' : 'Settings'}
                </button>
              </div>
              {notifPerm === 'default' && (
                <button
                  type="button"
                  onClick={async () => {
                    const p = await requestNotificationPermission();
                    setNotifPerm(p);
                    if (p === 'granted') {
                      pushToast(isAr ? 'تم تفعيل إشعارات المتصفح' : 'Notifications enabled', 'success');
                    }
                  }}
                  className="w-full mb-2 px-2.5 py-1.5 rounded-[9px] bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444] text-[11px] font-semibold hover:bg-[#dc2626]/15 transition-colors cursor-pointer text-center"
                >
                  {isAr ? 'تفعيل إشعارات المتصفح الآن' : 'Enable browser notifications'}
                </button>
              )}
              {alerts.length === 0 ? (
                <div className="py-4 text-center text-xs text-[#6b7280] dark:text-[#737373] flex flex-col items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10b981]" />
                  <span>{isAr ? 'لا توجد تنبيهات عاجلة اليوم' : 'No pending alerts today'}</span>
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto">
                  {alerts.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          setActiveSection('tasks');
                        }}
                        className={`w-full text-start px-2.5 py-2 rounded-[10px] text-xs transition-colors cursor-pointer flex items-center gap-2 ${
                          a.kind === 'overdue'
                            ? 'bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444] hover:bg-[#dc2626]/15'
                            : a.kind === 'autofocus'
                              ? 'bg-[#10b981]/10 text-[#10b981] hover:bg-[#10b981]/15'
                              : 'bg-[#f3f4f6] dark:bg-[#1a1a1a] text-[#111827] dark:text-[#f5f5f5] hover:bg-[#e5e7eb] dark:hover:bg-[#1f1f1f]'
                        }`}
                      >
                        {a.kind === 'autofocus' && <Timer className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate font-mono-tabular">{a.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => updateSettings({ language: isAr ? 'en' : 'ar' })}
          title={isAr ? 'Switch to English' : 'التبديل للعربية'}
          className="w-10 h-10 rounded-[10px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] text-xs font-bold font-mono-tabular text-[#4b5563] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:border-[#dc2626] dark:hover:border-[#ef4444] flex items-center justify-center cursor-pointer transition-colors"
        >
          {isAr ? 'EN' : 'AR'}
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })}
          aria-label={isAr ? 'تبديل المظهر' : 'Toggle theme'}
          className="w-10 h-10 rounded-[10px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:border-[#dc2626] dark:hover:border-[#ef4444] flex items-center justify-center cursor-pointer transition-colors"
        >
          {state.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          title={isAr ? 'الملف الشخصي والصورة' : 'Profile & Photo'}
          className="cursor-pointer rounded-full hover:ring-2 hover:ring-[#dc2626]/40 dark:hover:ring-[#ef4444]/40 transition-all"
        >
          <UserAvatar src={state.settings.userAvatar} name={displayName} size="md" />
        </button>

        <Button variant="primary" size="md" onClick={onQuickNewTask}>
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">{isAr ? 'مهمة جديدة' : 'New Task'}</span>
        </Button>
      </div>
    </header>
  );
}
