import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiConversation,
  AiMessage,
  AiSkillId,
  AppSection,
  AuthUser,
  FocusMode,
  Habit,
  Note,
  NuvioSettings,
  NuvioWorkspaceState,
  PrayerConfig,
  SleepRecord,
  Task,
  TaskCompletionLog,
  WaterUnit,
} from '../types/nuvio';
import { createInitialWorkspaceState } from './initialState';
import { applyToolActionToState } from './actionExecutor';
import { createId, getTodayKey } from '../utils/dates';
import { playAlertChime, sendSystemNotification, unlockAudioContext } from '../utils/notifications';
import { computePrayerSchedule } from '../utils/prayer';
import { supabase } from '../lib/supabase';

const STORAGE_KEY = 'nuvio_workspace_v1';
const FIRED_STORAGE_KEY = 'nuvio_fired_triggers_v1';

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

interface NuvioContextValue {
  state: NuvioWorkspaceState;
  activeSection: AppSection;
  setActiveSection: (sec: AppSection) => void;
  zenMode: boolean;
  setZenMode: (v: boolean) => void;
  focusRemainingMs: number;
  toasts: ToastItem[];
  pushToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  // Tasks
  createTask: (input: Partial<Task> & { title: string }) => void;
  updateTask: (id: string, patch: Partial<Task>, logLabel?: string) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => void;
  toggleCompleteTask: (id: string) => void;
  // Focus
  startFocus: (mode?: FocusMode, customMinutes?: number) => void;
  pauseFocus: () => void;
  resumeFocus: () => void;
  resetFocus: () => void;
  switchFocusMode: (mode: FocusMode) => void;
  setLinkedFocusTask: (taskId: string | null) => void;
  // Habits
  createHabit: (input: Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'logs'>) => void;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  setHabitProgress: (id: string, dateKey: string, amount: number) => void;
  // Prayer
  updatePrayerConfig: (patch: Partial<PrayerConfig>) => void;
  // Sleep
  createSleepRecord: (record: Omit<SleepRecord, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateSleepRecord: (id: string, patch: Partial<SleepRecord>) => void;
  deleteSleepRecord: (id: string) => void;
  // Water
  addWaterLog: (amountMl: number, dateKey?: string) => void;
  deleteWaterLog: (id: string) => void;
  updateWaterConfig: (patch: { dailyTargetMl?: number; unit?: WaterUnit; hourlyReminder?: boolean }) => void;
  // Notes
  createNote: (input: Partial<Note> & { title: string }) => Note;
  updateNote: (id: string, patch: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  // AI Nuvio
  createAiConversation: () => string;
  selectAiConversation: (id: string) => void;
  deleteAiConversation: (id: string) => void;
  clearActiveAiConversation: () => void;
  appendAiMessage: (convId: string, msg: AiMessage) => void;
  updateAiConfig: (patch: Partial<{ activeSkill: AiSkillId; memoryEnabled: boolean; memorySummary: string }>) => void;
  executeToolAction: (toolName: string, args: Record<string, unknown>) => { ok: boolean; summary: string };
  // Settings & Data
  updateSettings: (patch: Partial<NuvioSettings>) => void;
  importWorkspace: (imported: NuvioWorkspaceState) => void;
  resetWorkspace: () => void;
  // Auth & Cloud Sync
  authUser: AuthUser | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  syncNow: () => Promise<void>;
}

const NuvioContext = createContext<NuvioContextValue | null>(null);


function makeTaskCompletion(task: Task, completedAt: string): TaskCompletionLog {
  const date = getTodayKey(new Date(completedAt));
  return {
    id: `${task.id}_${date}`,
    taskId: task.id,
    title: task.title,
    date,
    completedAt,
    category: task.category,
    priority: task.priority,
  };
}

function normalizeTaskWorkspace(workspace: NuvioWorkspaceState): NuvioWorkspaceState {
  const today = getTodayKey();
  const existing = Array.isArray(workspace.taskCompletions) ? workspace.taskCompletions : [];
  const legacy = workspace.tasks
    .filter((task) => task.status === 'completed' && task.completedAt)
    .map((task) => makeTaskCompletion(task, task.completedAt as string));
  const completionMap = new Map<string, TaskCompletionLog>();
  [...existing, ...legacy].forEach((entry) => completionMap.set(entry.id, entry));
  const taskCompletions = Array.from(completionMap.values()).sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const tasks = workspace.tasks.flatMap((task) => {
    const completedDate = task.completedAt ? getTodayKey(new Date(task.completedAt)) : '';
    if (task.status !== 'completed' || !completedDate || completedDate >= today) return [task];
    if (task.recurrence === 'daily') {
      return [{
        ...task,
        status: 'pending' as const,
        completedAt: null,
        startDate: today,
        dueDate: today,
        actualDuration: 0,
        updatedAt: new Date().toISOString(),
      }];
    }
    return [];
  });
  return { ...workspace, tasks, taskCompletions };
}

function loadPersistedState(): NuvioWorkspaceState {
  const base = createInitialWorkspaceState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<NuvioWorkspaceState>;
    return normalizeTaskWorkspace({
      ...base,
      ...parsed,
      taskCompletions: parsed.taskCompletions || [],
      focusTimer: { ...base.focusTimer, ...(parsed.focusTimer || {}) },
      prayer: { ...base.prayer, ...(parsed.prayer || {}) },
      water: { ...base.water, ...(parsed.water || {}) },
      ai: { ...base.ai, ...(parsed.ai || {}) },
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
        focusDurations: {
          ...base.settings.focusDurations,
          ...(parsed.settings?.focusDurations || {}),
        },
        notifications: {
          ...base.settings.notifications,
          ...(parsed.settings?.notifications || {}),
        },
      },
    });
  } catch {
    return base;
  }
}

function loadFiredKeys(): Set<string> {
  try {
    const raw = sessionStorage.getItem(FIRED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.slice(-150)) : new Set();
  } catch {
    return new Set();
  }
}

function saveFiredKeys(set: Set<string>) {
  try {
    sessionStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-150)));
  } catch {
    // ignore
  }
}

function parseTodayTimeMs(hhmm: string, now: Date): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0).getTime();
}

export function NuvioProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<NuvioWorkspaceState>(() => loadPersistedState());
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [activeSection, setActiveSectionState] = useState<AppSection>('dashboard');
  const [zenMode, setZenMode] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [focusRemainingMs, setFocusRemainingMs] = useState<number>(() => {
    const ft = state.focusTimer;
    if (ft.isRunning && ft.startedAt) {
      return Math.max(0, ft.pausedRemainingMs - (Date.now() - ft.startedAt));
    }
    return ft.pausedRemainingMs;
  });

  const setActiveSection = useCallback((sec: AppSection) => {
    setActiveSectionState(sec);
    if (sec !== 'focus') {
      setZenMode(false);
    }
  }, []);

  // Auth held strictly in React memory (never persisted in localStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedRemindersRef = useRef<Set<string>>(loadFiredKeys());

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist to localStorage & sync DOM theme/lang/dir
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota issues
    }
    const html = document.documentElement;
    html.lang = state.settings.language;
    html.dir = state.settings.language === 'ar' ? 'rtl' : 'ltr';
    html.classList.toggle('dark', state.settings.theme === 'dark');
  }, [state]);

  // Archive completed tasks from previous days without deleting their independent completion records.
  useEffect(() => {
    const reconcileTaskDay = () => {
      setState((prev) => {
        const normalized = normalizeTaskWorkspace(prev);
        const changed =
          normalized.tasks.length !== prev.tasks.length ||
          normalized.tasks.some((task, index) => task !== prev.tasks[index]) ||
          normalized.taskCompletions.length !== (prev.taskCompletions || []).length;
        return changed ? { ...normalized, updatedAt: new Date().toISOString() } : prev;
      });
    };
    reconcileTaskDay();
    const timer = window.setInterval(reconcileTaskDay, 60_000);
    window.addEventListener('focus', reconcileTaskDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', reconcileTaskDay);
    };
  }, []);

  // Timestamp-based Focus Timer engine (resilient across tabs, navigation, suspension, refresh)
  const reconcileFocusTimer = useCallback(() => {
    setState((prev) => {
      const ft = prev.focusTimer;
      if (!ft.isRunning || !ft.startedAt) {
        setFocusRemainingMs(ft.pausedRemainingMs);
        return prev;
      }

      const elapsed = Date.now() - ft.startedAt;
      const remaining = Math.max(0, ft.pausedRemainingMs - elapsed);
      setFocusRemainingMs(remaining);

      if (remaining > 0) {
        return prev;
      }

      const completedEndTs = ft.startedAt + ft.pausedRemainingMs;
      if (ft.lastCompletedEndTs === completedEndTs) {
        return prev;
      }

      const durationMinutes = Math.max(1, Math.round(ft.durationMs / 60000));
      const linkedTask = ft.linkedTaskId ? prev.tasks.find((t) => t.id === ft.linkedTaskId) : undefined;
      const session = {
        id: createId('foc'),
        mode: ft.mode,
        durationMinutes,
        startedAt: new Date(completedEndTs - ft.durationMs).toISOString(),
        completedAt: new Date(completedEndTs).toISOString(),
        taskId: linkedTask ? linkedTask.id : null,
        taskTitle: linkedTask ? linkedTask.title : null,
      };

      const nextDurationMs = prev.settings.focusDurations[ft.mode] * 60 * 1000;
      const isAr = prev.settings.language === 'ar';
      const baseLabel =
        ft.mode === 'pomodoro'
          ? isAr
            ? 'اكتملت جلسة التركيز!'
            : 'Focus session completed!'
          : isAr
            ? 'انتهت فترة الاستراحة!'
            : 'Break finished!';
      const label = linkedTask ? `${baseLabel} · ${linkedTask.title}` : baseLabel;

      setTimeout(() => {
        if (prev.settings.notifications.sound !== false) {
          playAlertChime('focus');
        }
        pushToast(label, 'success');
        if (prev.settings.notifications.timer) {
          sendSystemNotification('Nuvio', label, `focus_done_${completedEndTs}`);
        }
      }, 0);

      setFocusRemainingMs(nextDurationMs);

      const updatedTasks = linkedTask && ft.mode === 'pomodoro'
        ? prev.tasks.map((t) =>
            t.id === linkedTask.id
              ? { ...t, actualDuration: (t.actualDuration || 0) + durationMinutes, updatedAt: new Date().toISOString() }
              : t
          )
        : prev.tasks;

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        tasks: updatedTasks,
        focusSessions: [session, ...prev.focusSessions],
        focusTimer: {
          ...ft,
          isRunning: false,
          startedAt: null,
          pausedRemainingMs: nextDurationMs,
          durationMs: nextDurationMs,
          lastCompletedEndTs: completedEndTs,
        },
      };
    });
  }, [pushToast]);

  useEffect(() => {
    reconcileFocusTimer();
    const interval = setInterval(reconcileFocusTimer, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        reconcileFocusTimer();
      }
    };
    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', reconcileFocusTimer);
    return () => {
      clearInterval(interval);
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', reconcileFocusTimer);
    };
  }, [reconcileFocusTimer]);

  // Unlock Web Audio on first user interaction so scheduled chimes play reliably
  useEffect(() => {
    const onInteract = () => unlockAudioContext();
    window.addEventListener('pointerdown', onInteract, { passive: true });
    window.addEventListener('keydown', onInteract, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('keydown', onInteract);
    };
  }, []);

  // Scheduled Auto-Focus Tasks + Reliable Reminders (2s check + 90s catch-up grace window)
  useEffect(() => {
    const GRACE_MS = 90_000;

    const markFired = (key: string) => {
      firedRemindersRef.current.add(key);
      saveFiredKeys(firedRemindersRef.current);
    };

    const checkSchedules = () => {
      const now = new Date();
      const nowMs = now.getTime();
      const today = getTodayKey(now);
      const isAr = state.settings.language === 'ar';
      const soundOn = state.settings.notifications.sound !== false;

      // 1. Auto-Start Focus Timer for Scheduled Tasks at startTime
      for (const task of state.tasks) {
        if (
          task.status === 'completed' ||
          !task.startTime ||
          task.autoStartFocus === false
        ) {
          continue;
        }
        const matchesToday =
          (!task.startDate && !task.dueDate) ||
          task.startDate === today ||
          task.dueDate === today;
        if (!matchesToday) continue;

        const targetMs = parseTodayTimeMs(task.startTime, now);
        if (targetMs === null) continue;
        if (nowMs >= targetMs && nowMs <= targetMs + GRACE_MS) {
          const key = `autofocus_${task.id}_${today}_${task.startTime}`;
          if (!firedRemindersRef.current.has(key)) {
            markFired(key);
            const mins = Math.max(1, Math.round(task.estimatedDuration || state.settings.focusDurations.pomodoro || 25));
            const durationMs = mins * 60 * 1000;
            const nowIso = new Date().toISOString();

            setFocusRemainingMs(durationMs);
            setState((prev) => ({
              ...prev,
              updatedAt: nowIso,
              tasks: prev.tasks.map((t) =>
                t.id === task.id
                  ? {
                      ...t,
                      status: 'in_progress',
                      updatedAt: nowIso,
                      history: [
                        ...t.history,
                        {
                          id: createId('hist'),
                          timestamp: nowIso,
                          action: isAr ? `بدء مؤقت التركيز التلقائي (${mins} د)` : `Auto-started focus (${mins}m)`,
                        },
                      ],
                    }
                  : t
              ),
              focusTimer: {
                ...prev.focusTimer,
                mode: 'pomodoro',
                isRunning: true,
                startedAt: Date.now(),
                pausedRemainingMs: durationMs,
                durationMs,
                linkedTaskId: task.id,
              },
            }));

            setActiveSection('focus');
            const msg = isAr
              ? `بدأ مؤقت التركيز للمهمة: ${task.title} (${mins} دقيقة)`
              : `Focus started for "${task.title}" (${mins} min)`;
            if (soundOn) playAlertChime('focus');
            pushToast(msg, 'success');
            if (state.settings.notifications.timer || state.settings.notifications.tasks) {
              sendSystemNotification('Nuvio', msg, key);
            }
          }
        }
      }

      // 2. Task Reminders
      if (state.settings.notifications.tasks) {
        for (const task of state.tasks) {
          if (
            task.status !== 'completed' &&
            task.reminder &&
            task.reminderTime &&
            (!task.dueDate || task.dueDate === today)
          ) {
            const targetMs = parseTodayTimeMs(task.reminderTime, now);
            if (targetMs !== null && nowMs >= targetMs && nowMs <= targetMs + GRACE_MS) {
              const key = `task_${task.id}_${today}_${task.reminderTime}`;
              if (!firedRemindersRef.current.has(key)) {
                markFired(key);
                const msg = isAr ? `تذكير بالمهمة: ${task.title}` : `Task reminder: ${task.title}`;
                if (soundOn) playAlertChime('task');
                pushToast(msg, 'warning');
                sendSystemNotification('Nuvio', msg, key);
              }
            }
          }
        }
      }

      // 3. Habit Reminders
      if (state.settings.notifications.habits) {
        const weekday = now.getDay();
        for (const habit of state.habits) {
          if (
            habit.reminderTime &&
            habit.weekdays.includes(weekday) &&
            (habit.logs[today] ?? 0) < habit.dailyTarget
          ) {
            const targetMs = parseTodayTimeMs(habit.reminderTime, now);
            if (targetMs !== null && nowMs >= targetMs && nowMs <= targetMs + GRACE_MS) {
              const key = `hab_${habit.id}_${today}_${habit.reminderTime}`;
              if (!firedRemindersRef.current.has(key)) {
                markFired(key);
                const msg = isAr ? `تذكير بالعادة: ${habit.name}` : `Habit reminder: ${habit.name}`;
                if (soundOn) playAlertChime('info');
                pushToast(msg, 'info');
                sendSystemNotification('Nuvio', msg, key);
              }
            }
          }
        }
      }

      // 4. Prayer Time Alerts
      if (state.settings.notifications.prayer !== false) {
        const schedule = computePrayerSchedule(state.prayer, now, state.settings.language);
        for (const item of schedule.items) {
          if (item.key === 'sunrise') continue;
          const pMs = item.time.getTime();
          if (nowMs >= pMs && nowMs <= pMs + GRACE_MS) {
            const key = `prayer_${today}_${item.key}`;
            if (!firedRemindersRef.current.has(key)) {
              markFired(key);
              const pName = isAr ? item.nameAr : item.nameEn;
              const msg = isAr ? `حان الآن موعد صلاة ${pName}` : `It is time for ${pName} prayer`;
              if (soundOn) playAlertChime('prayer');
              pushToast(msg, 'info');
              sendSystemNotification('Nuvio', msg, key);
            }
          }
        }
      }

      // 5. Hourly Water Reminder
      if (state.settings.notifications.water && state.water.hourlyReminder && now.getMinutes() <= 1) {
        const key = `water_${today}_${now.getHours()}`;
        if (!firedRemindersRef.current.has(key)) {
          markFired(key);
          const msg = isAr ? 'حان وقت شرب كوب ماء للبقاء رطباً' : 'Time to drink a glass of water';
          if (soundOn) playAlertChime('info');
          pushToast(msg, 'info');
          sendSystemNotification('Nuvio', msg, key);
        }
      }
    };

    checkSchedules();
    const id = setInterval(checkSchedules, 2000);
    const onWake = () => {
      if (document.visibilityState === 'visible') {
        checkSchedules();
      }
    };
    window.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', checkSchedules);
    return () => {
      clearInterval(id);
      window.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', checkSchedules);
    };
  }, [
    state.tasks,
    state.habits,
    state.prayer,
    state.water.hourlyReminder,
    state.settings.notifications,
    state.settings.language,
    state.settings.focusDurations.pomodoro,
    pushToast,
    setActiveSection,
  ]);

  // Automatic debounced Cloud Sync through Supabase (GitHub Pages has no API server).
  useEffect(() => {
    if (!authUser) return;
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        const { error } = await supabase.from('nuvio_user_state').upsert(
          {
            user_id: authUser.id,
            state,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
        if (error) throw error;
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch (error) {
        console.error('Nuvio cloud sync failed:', error);
        setSyncStatus('error');
      }
    }, 1500);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [state, authUser]);

  const createTask = useCallback((input: Partial<Task> & { title: string }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const isAr = prev.settings.language === 'ar';
      const task: Task = {
        id: createId('task'),
        title: input.title.trim(),
        description: input.description || '',
        category: input.category || (isAr ? 'عام' : 'General'),
        priority: input.priority || 'medium',
        status: input.status || 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        startDate: input.startDate || input.dueDate || getTodayKey(),
        dueDate: input.dueDate || getTodayKey(),
        startTime: input.startTime || '',
        estimatedDuration: input.estimatedDuration || 30,
        actualDuration: input.actualDuration || 0,
        recurrence: input.recurrence || 'none',
        reminder: Boolean(input.reminder),
        reminderTime: input.reminderTime || '',
        autoStartFocus:
          input.autoStartFocus !== undefined
            ? Boolean(input.autoStartFocus)
            : Boolean(input.startTime),
        tags: input.tags || [],
        completedAt: null,
        history: [{ id: createId('hist'), timestamp: nowIso, action: isAr ? 'إنشاء المهمة' : 'Task created' }],
      };
      return { ...prev, updatedAt: nowIso, tasks: [task, ...prev.tasks] };
    });
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<Task>, logLabel?: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const history = logLabel
          ? [...t.history, { id: createId('hist'), timestamp: nowIso, action: logLabel }]
          : t.history;
        return { ...t, ...patch, updatedAt: nowIso, history };
      }),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      tasks: prev.tasks.filter((t) => t.id !== id),
      focusTimer: prev.focusTimer.linkedTaskId === id ? { ...prev.focusTimer, linkedTaskId: null } : prev.focusTimer,
    }));
  }, []);

  const duplicateTask = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const source = prev.tasks.find((t) => t.id === id);
      if (!source) return prev;
      const isAr = prev.settings.language === 'ar';
      const copy: Task = {
        ...source,
        id: createId('task'),
        title: `${source.title} (${isAr ? 'نسخة' : 'Copy'})`,
        status: 'pending',
        completedAt: null,
        actualDuration: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        history: [{ id: createId('hist'), timestamp: nowIso, action: isAr ? 'نسخ المهمة' : 'Task duplicated' }],
      };
      return { ...prev, updatedAt: nowIso, tasks: [copy, ...prev.tasks] };
    });
  }, []);

  const toggleCompleteTask = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const isAr = prev.settings.language === 'ar';
      const target = prev.tasks.find((task) => task.id === id);
      if (!target) return prev;
      const completing = target.status !== 'completed';
      const logId = `${id}_${getTodayKey()}`;
      const taskCompletions = completing
        ? [...(prev.taskCompletions || []).filter((entry) => entry.id !== logId), makeTaskCompletion(target, nowIso)]
        : (prev.taskCompletions || []).filter((entry) => entry.id !== logId);
      return {
        ...prev,
        updatedAt: nowIso,
        taskCompletions,
        tasks: prev.tasks.map((t) => {
          if (t.id !== id) return t;
          return {
            ...t,
            status: completing ? 'completed' : 'pending',
            completedAt: completing ? nowIso : null,
            updatedAt: nowIso,
            history: [
              ...t.history,
              {
                id: createId('hist'),
                timestamp: nowIso,
                action: completing
                  ? isAr ? 'إكمال المهمة' : 'Task completed'
                  : isAr ? 'استعادة المهمة' : 'Task restored',
              },
            ],
          };
        }),
      };
    });
  }, []);

  const startFocus = useCallback((mode?: FocusMode, customMinutes?: number) => {
    setState((prev) => {
      const targetMode = mode || prev.focusTimer.mode;
      const mins = customMinutes || prev.settings.focusDurations[targetMode];
      const durationMs = Math.max(1, mins) * 60 * 1000;
      setFocusRemainingMs(durationMs);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        focusTimer: {
          ...prev.focusTimer,
          mode: targetMode,
          isRunning: true,
          startedAt: Date.now(),
          pausedRemainingMs: durationMs,
          durationMs,
        },
      };
    });
  }, []);

  const pauseFocus = useCallback(() => {
    setState((prev) => {
      const ft = prev.focusTimer;
      if (!ft.isRunning || !ft.startedAt) return prev;
      const remaining = Math.max(0, ft.pausedRemainingMs - (Date.now() - ft.startedAt));
      setFocusRemainingMs(remaining);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        focusTimer: { ...ft, isRunning: false, startedAt: null, pausedRemainingMs: remaining },
      };
    });
  }, []);

  const resumeFocus = useCallback(() => {
    setState((prev) => {
      const ft = prev.focusTimer;
      if (ft.isRunning) return prev;
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        focusTimer: { ...ft, isRunning: true, startedAt: Date.now() },
      };
    });
  }, []);

  const resetFocus = useCallback(() => {
    setState((prev) => {
      const ft = prev.focusTimer;
      const durationMs = prev.settings.focusDurations[ft.mode] * 60 * 1000;
      setFocusRemainingMs(durationMs);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        focusTimer: {
          ...ft,
          isRunning: false,
          startedAt: null,
          pausedRemainingMs: durationMs,
          durationMs,
        },
      };
    });
  }, []);

  const switchFocusMode = useCallback((mode: FocusMode) => {
    setState((prev) => {
      const durationMs = prev.settings.focusDurations[mode] * 60 * 1000;
      setFocusRemainingMs(durationMs);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        focusTimer: {
          ...prev.focusTimer,
          mode,
          isRunning: false,
          startedAt: null,
          pausedRemainingMs: durationMs,
          durationMs,
        },
      };
    });
  }, []);

  const setLinkedFocusTask = useCallback((taskId: string | null) => {
    setState((prev) => ({
      ...prev,
      focusTimer: { ...prev.focusTimer, linkedTaskId: taskId },
    }));
  }, []);

  const createHabit = useCallback((input: Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'logs'>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      habits: [
        {
          ...input,
          id: createId('hab'),
          createdAt: nowIso,
          updatedAt: nowIso,
          logs: {},
        },
        ...prev.habits,
      ],
    }));
  }, []);

  const updateHabit = useCallback((id: string, patch: Partial<Habit>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: nowIso } : h)),
    }));
  }, []);

  const deleteHabit = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  }, []);

  const setHabitProgress = useCallback((id: string, dateKey: string, amount: number) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      habits: prev.habits.map((h) =>
        h.id === id
          ? {
              ...h,
              updatedAt: nowIso,
              logs: { ...h.logs, [dateKey]: Math.max(0, amount) },
            }
          : h
      ),
    }));
  }, []);

  const updatePrayerConfig = useCallback((patch: Partial<PrayerConfig>) => {
    setState((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      prayer: { ...prev.prayer, ...patch },
    }));
  }, []);

  const createSleepRecord = useCallback((record: Omit<SleepRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      sleepRecords: [
        { ...record, id: createId('sleep'), createdAt: nowIso, updatedAt: nowIso },
        ...prev.sleepRecords,
      ],
    }));
  }, []);

  const updateSleepRecord = useCallback((id: string, patch: Partial<SleepRecord>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      sleepRecords: prev.sleepRecords.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowIso } : r)),
    }));
  }, []);

  const deleteSleepRecord = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      sleepRecords: prev.sleepRecords.filter((r) => r.id !== id),
    }));
  }, []);

  const addWaterLog = useCallback((amountMl: number, dateKey = getTodayKey()) => {
    if (amountMl <= 0) return;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      water: {
        ...prev.water,
        logs: [{ id: createId('water'), date: dateKey, amountMl: Math.round(amountMl), timestamp: nowIso }, ...prev.water.logs],
      },
    }));
  }, []);

  const deleteWaterLog = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      water: { ...prev.water, logs: prev.water.logs.filter((l) => l.id !== id) },
    }));
  }, []);

  const updateWaterConfig = useCallback((patch: { dailyTargetMl?: number; unit?: WaterUnit; hourlyReminder?: boolean }) => {
    setState((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      water: { ...prev.water, ...patch },
    }));
  }, []);

  const createNote = useCallback((input: Partial<Note> & { title: string }) => {
    const nowIso = new Date().toISOString();
    const note: Note = {
      id: createId('note'),
      title: input.title,
      content: input.content || '',
      tags: input.tags || [],
      color: input.color || 'default',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      notes: [note, ...prev.notes],
    }));
    return note;
  }, []);

  const updateNote = useCallback((id: string, patch: Partial<Note>) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: nowIso } : n)),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  const createAiConversation = useCallback(() => {
    const id = createId('conv');
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const conv: AiConversation = {
        id,
        title: prev.settings.language === 'ar' ? 'محادثة جديدة' : 'New Conversation',
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [],
      };
      return {
        ...prev,
        updatedAt: nowIso,
        ai: {
          ...prev.ai,
          activeConversationId: id,
          conversations: [conv, ...prev.ai.conversations],
        },
      };
    });
    return id;
  }, []);

  const selectAiConversation = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      ai: { ...prev.ai, activeConversationId: id },
    }));
  }, []);

  const deleteAiConversation = useCallback((id: string) => {
    setState((prev) => {
      const remaining = prev.ai.conversations.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const freshId = createId('conv');
        const nowIso = new Date().toISOString();
        return {
          ...prev,
          ai: {
            ...prev.ai,
            activeConversationId: freshId,
            conversations: [
              {
                id: freshId,
                title: prev.settings.language === 'ar' ? 'محادثة جديدة' : 'New Conversation',
                createdAt: nowIso,
                updatedAt: nowIso,
                messages: [],
              },
            ],
          },
        };
      }
      const nextActive = prev.ai.activeConversationId === id ? remaining[0].id : prev.ai.activeConversationId;
      return {
        ...prev,
        ai: { ...prev.ai, activeConversationId: nextActive, conversations: remaining },
      };
    });
  }, []);

  const clearActiveAiConversation = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        conversations: prev.ai.conversations.map((c) =>
          c.id === prev.ai.activeConversationId
            ? {
                ...c,
                title: prev.settings.language === 'ar' ? 'محادثة جديدة' : 'New Conversation',
                updatedAt: nowIso,
                messages: [],
              }
            : c
        ),
      },
    }));
  }, []);

  const appendAiMessage = useCallback((convId: string, msg: AiMessage) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: nowIso,
      ai: {
        ...prev.ai,
        conversations: prev.ai.conversations.map((c) => {
          if (c.id !== convId) return c;
          const nextTitle =
            c.messages.length === 0 && msg.role === 'user'
              ? msg.content.slice(0, 36) + (msg.content.length > 36 ? '…' : '')
              : c.title;
          return {
            ...c,
            title: nextTitle,
            updatedAt: nowIso,
            messages: [...c.messages, msg],
          };
        }),
      },
    }));
  }, []);

  const updateAiConfig = useCallback(
    (patch: Partial<{ activeSkill: AiSkillId; memoryEnabled: boolean; memorySummary: string }>) => {
      setState((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        ai: { ...prev.ai, ...patch },
      }));
    },
    []
  );

  const executeToolAction = useCallback((toolName: string, args: Record<string, unknown>) => {
    let outcome = { ok: false, summary: '' };
    setState((prev) => {
      const res = applyToolActionToState(prev, { toolName, args });
      outcome = { ok: res.ok, summary: res.summary };
      if (res.ok && toolName === 'startFocus') {
        setFocusRemainingMs(res.nextState.focusTimer.pausedRemainingMs);
      } else if (res.ok && toolName === 'resetFocus') {
        setFocusRemainingMs(res.nextState.focusTimer.pausedRemainingMs);
      }
      return res.nextState;
    });
    return outcome;
  }, []);

  const updateSettings = useCallback((patch: Partial<NuvioSettings>) => {
    setState((prev) => {
      const nextSettings: NuvioSettings = {
        ...prev.settings,
        ...patch,
        focusDurations: {
          ...prev.settings.focusDurations,
          ...(patch.focusDurations || {}),
        },
        notifications: {
          ...prev.settings.notifications,
          ...(patch.notifications || {}),
        },
      };
      let nextTimer = prev.focusTimer;
      if (!nextTimer.isRunning && patch.focusDurations) {
        const ms = nextSettings.focusDurations[nextTimer.mode] * 60 * 1000;
        nextTimer = { ...nextTimer, durationMs: ms, pausedRemainingMs: ms };
        setFocusRemainingMs(ms);
      }
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        settings: nextSettings,
        focusTimer: nextTimer,
      };
    });
  }, []);

  const importWorkspace = useCallback((imported: NuvioWorkspaceState) => {
    const base = createInitialWorkspaceState();
    setState(normalizeTaskWorkspace({
      ...base,
      ...imported,
      taskCompletions: imported.taskCompletions || [],
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const resetWorkspace = useCallback(() => {
    const fresh = createInitialWorkspaceState();
    setState(fresh);
    setFocusRemainingMs(fresh.focusTimer.durationMs);
  }, []);

  const syncPull = useCallback(async (_token: string, userId: string) => {
    setSyncStatus('syncing');
    try {
      const { data, error } = await supabase
        .from('nuvio_user_state')
        .select('state, updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;

      if (data?.state) {
        const remote = normalizeTaskWorkspace(data.state as NuvioWorkspaceState);
        setState((local) => {
          const localIsEmpty = !local.tasks.length && !local.notes.length && !local.habits.length;
          if (localIsEmpty) return remote;
          const remoteUpdatedAt = remote.updatedAt || data.updated_at || '';
          return remoteUpdatedAt > local.updatedAt ? remote : local;
        });
      } else {
        // First login on this account: preserve this device's existing workspace.
        const { error: saveError } = await supabase.from('nuvio_user_state').upsert(
          { user_id: userId, state: stateRef.current, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        );
        if (saveError) throw saveError;
      }

      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch (error) {
      console.error('Nuvio cloud sync pull failed:', error);
      setSyncStatus('error');
    }
  }, []);

  // Restore persisted Supabase sessions and keep auth state in sync.
  useEffect(() => {
    let active = true;
    const applySession = (session: import('@supabase/supabase-js').Session | null) => {
      if (!active) return;
      if (!session) {
        setAuthToken(null);
        setAuthUser(null);
        return;
      }
      const user = session.user;
      setAuthToken(session.access_token);
      setAuthUser({
        id: user.id,
        email: user.email || '',
        name: String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Nuvio'),
      });
      void syncPull(session.access_token, user.id);
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error('Supabase session restore failed:', error);
      applySession(data.session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [syncPull]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) return { ok: false, error: error.message };
      if (!data.session) return { ok: false, error: 'تعذر إنشاء جلسة دخول. حاول مرة أخرى.' };

      const user = data.user;
      setAuthToken(data.session.access_token);
      setAuthUser({
        id: user.id,
        email: user.email || email,
        name: String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Nuvio'),
      });
      await syncPull(data.session.access_token, user.id);
      return { ok: true };
    } catch (error) {
      console.error('Supabase login failed:', error);
      return { ok: false, error: 'تعذر الاتصال بخدمة الحسابات. تحقق من اتصال الإنترنت وحاول مجدداً.' };
    }
  }, [syncPull]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { full_name: name.trim() } },
      });
      if (error) return { ok: false, error: error.message };
      if (!data.session || !data.user) {
        return {
          ok: false,
          error: 'تم إنشاء الحساب. افتح بريدك الإلكتروني وأكّد عنوانك، ثم سجّل الدخول.',
        };
      }

      setAuthToken(data.session.access_token);
      setAuthUser({
        id: data.user.id,
        email: data.user.email || email,
        name: String(data.user.user_metadata?.full_name || name.trim() || email.split('@')[0]),
      });
      await syncPull(data.session.access_token, data.user.id);
      return { ok: true };
    } catch (error) {
      console.error('Supabase registration failed:', error);
      return { ok: false, error: 'تعذر الاتصال بخدمة الحسابات. تحقق من اتصال الإنترنت وحاول مجدداً.' };
    }
  }, [syncPull]);

  const logout = useCallback(() => {
    void supabase.auth.signOut();
    setAuthToken(null);
    setAuthUser(null);
    setSyncStatus('idle');
    setLastSyncedAt(null);
  }, []);

  const syncNow = useCallback(async () => {
    if (!authUser) return;
    setSyncStatus('syncing');
    try {
      const { error } = await supabase.from('nuvio_user_state').upsert(
        {
          user_id: authUser.id,
          state,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (error) throw error;
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch (error) {
      console.error('Manual Nuvio sync failed:', error);
      setSyncStatus('error');
    }
  }, [authUser, state]);

  const value = useMemo<NuvioContextValue>(
    () => ({
      state,
      activeSection,
      setActiveSection,
      zenMode,
      setZenMode,
      focusRemainingMs,
      toasts,
      pushToast,
      dismissToast,
      createTask,
      updateTask,
      deleteTask,
      duplicateTask,
      toggleCompleteTask,
      startFocus,
      pauseFocus,
      resumeFocus,
      resetFocus,
      switchFocusMode,
      setLinkedFocusTask,
      createHabit,
      updateHabit,
      deleteHabit,
      setHabitProgress,
      updatePrayerConfig,
      createSleepRecord,
      updateSleepRecord,
      deleteSleepRecord,
      addWaterLog,
      deleteWaterLog,
      updateWaterConfig,
      createNote,
      updateNote,
      deleteNote,
      createAiConversation,
      selectAiConversation,
      deleteAiConversation,
      clearActiveAiConversation,
      appendAiMessage,
      updateAiConfig,
      executeToolAction,
      updateSettings,
      importWorkspace,
      resetWorkspace,
      authUser,
      syncStatus,
      lastSyncedAt,
      login,
      register,
      logout,
      syncNow,
    }),
    [
      state,
      activeSection,
      setActiveSection,
      zenMode,
      focusRemainingMs,
      toasts,
      pushToast,
      dismissToast,
      createTask,
      updateTask,
      deleteTask,
      duplicateTask,
      toggleCompleteTask,
      startFocus,
      pauseFocus,
      resumeFocus,
      resetFocus,
      switchFocusMode,
      setLinkedFocusTask,
      createHabit,
      updateHabit,
      deleteHabit,
      setHabitProgress,
      updatePrayerConfig,
      createSleepRecord,
      updateSleepRecord,
      deleteSleepRecord,
      addWaterLog,
      deleteWaterLog,
      updateWaterConfig,
      createNote,
      updateNote,
      deleteNote,
      createAiConversation,
      selectAiConversation,
      deleteAiConversation,
      clearActiveAiConversation,
      appendAiMessage,
      updateAiConfig,
      executeToolAction,
      updateSettings,
      importWorkspace,
      resetWorkspace,
      authUser,
      syncStatus,
      lastSyncedAt,
      login,
      register,
      logout,
      syncNow,
    ]
  );

  return <NuvioContext.Provider value={value}>{children}</NuvioContext.Provider>;
}

export function useNuvio() {
  const ctx = useContext(NuvioContext);
  if (!ctx) throw new Error('useNuvio must be used inside NuvioProvider');
  return ctx;
}
