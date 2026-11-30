import type {
  FocusMode,
  Habit,
  HabitCategory,
  Note,
  NoteColor,
  NuvioWorkspaceState,
  SleepQuality,
  SleepRecord,
  Task,
  TaskCompletionLog,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
} from '../types/nuvio';
import { addDays, calculateSleepDurationMinutes, createId, getTodayKey } from '../utils/dates';

export interface ToolActionPayload {
  toolName: string;
  args: Record<string, unknown>;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

function asNumber(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePriority(val: unknown): TaskPriority {
  const s = asString(val).toLowerCase();
  if (s === 'low' || s === 'medium' || s === 'high' || s === 'urgent') return s;
  return 'medium';
}

function normalizeStatus(val: unknown): TaskStatus {
  const s = asString(val).toLowerCase();
  if (s === 'pending' || s === 'in_progress' || s === 'completed' || s === 'overdue') return s;
  return 'pending';
}

function normalizeRecurrence(val: unknown): TaskRecurrence {
  const s = asString(val).toLowerCase();
  if (s === 'daily' || s === 'weekly' || s === 'monthly') return s;
  return 'none';
}

function normalizeDateInput(val: unknown, fallback = ''): string {
  const s = asString(val).toLowerCase();
  if (!s) return fallback;
  if (s === 'today' || s === 'اليوم' || s === 'النهارده') return getTodayKey();
  if (s === 'tomorrow' || s === 'غدا' || s === 'غداً' || s === 'بكرة') return addDays(getTodayKey(), 1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return fallback;
}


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

function findTaskByQuery(tasks: Task[], id?: string, query?: string): Task | undefined {
  if (id) {
    const exact = tasks.find((t) => t.id === id);
    if (exact) return exact;
  }
  if (query) {
    const q = query.toLowerCase();
    return tasks.find((t) => t.title.toLowerCase().includes(q));
  }
  return undefined;
}

function findHabitByQuery(habits: Habit[], id?: string, query?: string): Habit | undefined {
  if (id) {
    const exact = habits.find((h) => h.id === id);
    if (exact) return exact;
  }
  if (query) {
    const q = query.toLowerCase();
    return habits.find((h) => h.name.toLowerCase().includes(q));
  }
  return undefined;
}

function findNoteByQuery(notes: Note[], id?: string, query?: string): Note | undefined {
  if (id) {
    const exact = notes.find((n) => n.id === id);
    if (exact) return exact;
  }
  if (query) {
    const q = query.toLowerCase();
    return notes.find((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
  }
  return undefined;
}

export function applyToolActionToState(
  prev: NuvioWorkspaceState,
  action: ToolActionPayload
): { nextState: NuvioWorkspaceState; summary: string; ok: boolean } {
  const nowIso = new Date().toISOString();
  const isAr = prev.settings.language === 'ar';
  const args = action.args || {};

  switch (action.toolName) {
    case 'createTasksBatch': {
      const items = Array.isArray(args.tasks) ? args.tasks.slice(0, 50) as Record<string, unknown>[] : [];
      if (items.length === 0) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على مهام صالحة في الجدول' : 'No valid tasks were found in the schedule', ok: false };
      }

      const createdTasks: Task[] = items
        .filter((item) => asString(item.title))
        .map((item) => {
          const dueDate = normalizeDateInput(item.dueDate || item.date, getTodayKey());
          const startDate = normalizeDateInput(item.startDate || item.date, dueDate);
          return {
            id: createId('task'),
            title: asString(item.title),
            description: asString(item.description),
            category: asString(item.category, isAr ? 'عام' : 'General'),
            priority: normalizePriority(item.priority),
            status: 'pending' as TaskStatus,
            createdAt: nowIso,
            updatedAt: nowIso,
            startDate,
            dueDate,
            startTime: asString(item.startTime || item.time),
            estimatedDuration: Math.max(1, Math.min(1440, asNumber(item.estimatedDuration ?? item.durationMinutes, 30))),
            actualDuration: 0,
            recurrence: normalizeRecurrence(item.recurrence),
            reminder: Boolean(item.reminder),
            reminderTime: asString(item.reminderTime),
            autoStartFocus: Boolean(asString(item.startTime || item.time)),
            tags: Array.isArray(item.tags) ? item.tags.map((tag) => String(tag).trim()).filter(Boolean) : [],
            completedAt: null,
            history: [{
              id: createId('hist'),
              timestamp: nowIso,
              action: isAr ? 'تم إنشاء المهمة من جدول' : 'Task created from schedule',
            }],
          };
        });

      if (createdTasks.length === 0) {
        return { nextState: prev, summary: isAr ? 'كل صفوف الجدول كانت بدون عنوان واضح' : 'No schedule rows had valid titles', ok: false };
      }

      return {
        nextState: { ...prev, updatedAt: nowIso, tasks: [...createdTasks, ...prev.tasks] },
        summary: isAr
          ? `تم إنشاء ${createdTasks.length} مهمة من الجدول بالكامل`
          : `Created all ${createdTasks.length} schedule items`,
        ok: true,
      };
    }

    case 'createTask':
    case 'createCalendarEvent': {
      const title = asString(args.title);
      if (!title) {
        return { nextState: prev, summary: isAr ? 'عنوان المهمة مطلوب' : 'Task title is required', ok: false };
      }
      const dueDate = normalizeDateInput(args.dueDate || args.date, getTodayKey());
      const startDate = normalizeDateInput(args.startDate || args.date, dueDate);
      const task: Task = {
        id: createId('task'),
        title,
        description: asString(args.description),
        category: asString(args.category, isAr ? 'عام' : 'General'),
        priority: normalizePriority(args.priority),
        status: normalizeStatus(args.status),
        createdAt: nowIso,
        updatedAt: nowIso,
        startDate,
        dueDate,
        startTime: asString(args.startTime || args.time),
        estimatedDuration: Math.max(1, Math.min(1440, asNumber(args.estimatedDuration ?? args.durationMinutes, 30))),
        actualDuration: 0,
        recurrence: normalizeRecurrence(args.recurrence),
        reminder: Boolean(args.reminder),
        reminderTime: asString(args.reminderTime),
        autoStartFocus:
          args.autoStartFocus !== undefined
            ? Boolean(args.autoStartFocus)
            : Boolean(asString(args.startTime || args.time)),
        tags: Array.isArray(args.tags) ? args.tags.map((t) => String(t).trim()).filter(Boolean) : [],
        completedAt: null,
        history: [
          {
            id: createId('hist'),
            timestamp: nowIso,
            action: isAr ? 'تم إنشاء المهمة' : 'Task created',
          },
        ],
      };
      return {
        nextState: { ...prev, updatedAt: nowIso, tasks: [task, ...prev.tasks] },
        summary: isAr ? `تم إنشاء المهمة: ${task.title}` : `Created task: ${task.title}`,
        ok: true,
      };
    }

    case 'updateTask': {
      const target = findTaskByQuery(prev.tasks, asString(args.taskId), asString(args.titleQuery || args.title));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على المهمة' : 'Task not found', ok: false };
      }
      const updated: Task = {
        ...target,
        title: asString(args.newTitle, target.title),
        description: args.description !== undefined ? asString(args.description) : target.description,
        category: args.category !== undefined ? asString(args.category, target.category) : target.category,
        priority: args.priority !== undefined ? normalizePriority(args.priority) : target.priority,
        status: args.status !== undefined ? normalizeStatus(args.status) : target.status,
        completedAt: args.status !== undefined
          ? normalizeStatus(args.status) === 'completed'
            ? target.status === 'completed' && target.completedAt ? target.completedAt : nowIso
            : null
          : target.completedAt,
        dueDate: args.dueDate !== undefined ? normalizeDateInput(args.dueDate, target.dueDate) : target.dueDate,
        startTime: args.startTime !== undefined ? asString(args.startTime) : target.startTime,
        estimatedDuration:
          args.estimatedDuration !== undefined
            ? Math.max(1, asNumber(args.estimatedDuration, target.estimatedDuration))
            : target.estimatedDuration,
        autoStartFocus:
          args.autoStartFocus !== undefined
            ? Boolean(args.autoStartFocus)
            : args.startTime !== undefined
              ? Boolean(asString(args.startTime))
              : target.autoStartFocus,
        updatedAt: nowIso,
        history: [
          ...target.history,
          { id: createId('hist'), timestamp: nowIso, action: isAr ? 'تم تحديث المهمة' : 'Task updated' },
        ],
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          taskCompletions: updated.status === 'completed' && target.status !== 'completed'
            ? [...(prev.taskCompletions || []).filter((entry) => entry.id !== `${target.id}_${getTodayKey()}`), makeTaskCompletion(updated, nowIso)]
            : updated.status !== 'completed' && target.status === 'completed'
              ? (prev.taskCompletions || []).filter((entry) => entry.id !== `${target.id}_${getTodayKey(new Date(target.completedAt || nowIso))}`)
              : (prev.taskCompletions || []),
          tasks: prev.tasks.map((t) => (t.id === target.id ? updated : t)),
        },
        summary: isAr ? `تم تحديث المهمة: ${updated.title}` : `Updated task: ${updated.title}`,
        ok: true,
      };
    }

    case 'completeTask': {
      const target = findTaskByQuery(prev.tasks, asString(args.taskId), asString(args.titleQuery || args.title));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على المهمة' : 'Task not found', ok: false };
      }
      const completed: Task = {
        ...target,
        status: 'completed',
        completedAt: nowIso,
        updatedAt: nowIso,
        history: [
          ...target.history,
          { id: createId('hist'), timestamp: nowIso, action: isAr ? 'تم إكمال المهمة' : 'Task completed' },
        ],
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          taskCompletions: [...(prev.taskCompletions || []).filter((entry) => entry.id !== `${target.id}_${getTodayKey()}`), makeTaskCompletion(completed, nowIso)],
          tasks: prev.tasks.map((t) => (t.id === target.id ? completed : t)),
        },
        summary: isAr ? `تم إكمال المهمة: ${target.title}` : `Completed task: ${target.title}`,
        ok: true,
      };
    }

    case 'deleteTask': {
      const target = findTaskByQuery(prev.tasks, asString(args.taskId), asString(args.titleQuery || args.title));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على المهمة' : 'Task not found', ok: false };
      }
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          tasks: prev.tasks.filter((t) => t.id !== target.id),
        },
        summary: isAr ? `تم حذف المهمة: ${target.title}` : `Deleted task: ${target.title}`,
        ok: true,
      };
    }

    case 'startFocus': {
      const modeRaw = asString(args.mode, 'pomodoro');
      const mode: FocusMode =
        modeRaw === 'short_break' || modeRaw === 'long_break' ? modeRaw : 'pomodoro';
      const defaultMins = prev.settings.focusDurations[mode];
      const minutes = Math.max(1, Math.min(180, asNumber(args.durationMinutes ?? args.minutes, defaultMins)));
      const durationMs = minutes * 60 * 1000;
      const linkedTask = args.taskId || args.taskTitle
        ? findTaskByQuery(prev.tasks, asString(args.taskId), asString(args.taskTitle))
        : undefined;

      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          focusTimer: {
            ...prev.focusTimer,
            mode,
            isRunning: true,
            startedAt: Date.now(),
            pausedRemainingMs: durationMs,
            durationMs,
            linkedTaskId: linkedTask ? linkedTask.id : prev.focusTimer.linkedTaskId,
          },
        },
        summary: isAr ? `تم بدء مؤقت التركيز (${minutes} دقيقة)` : `Started focus timer (${minutes} min)`,
        ok: true,
      };
    }

    case 'pauseFocus': {
      const ft = prev.focusTimer;
      if (!ft.isRunning || !ft.startedAt) {
        return { nextState: prev, summary: isAr ? 'المؤقت متوقف بالفعل' : 'Timer is already paused', ok: true };
      }
      const remaining = Math.max(0, ft.pausedRemainingMs - (Date.now() - ft.startedAt));
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          focusTimer: { ...ft, isRunning: false, startedAt: null, pausedRemainingMs: remaining },
        },
        summary: isAr ? 'تم إيقاف مؤقت التركيز مؤقتاً' : 'Paused focus timer',
        ok: true,
      };
    }

    case 'resumeFocus': {
      const ft = prev.focusTimer;
      if (ft.isRunning) {
        return { nextState: prev, summary: isAr ? 'المؤقت يعمل بالفعل' : 'Timer is already running', ok: true };
      }
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          focusTimer: { ...ft, isRunning: true, startedAt: Date.now() },
        },
        summary: isAr ? 'تم استئناف مؤقت التركيز' : 'Resumed focus timer',
        ok: true,
      };
    }

    case 'resetFocus': {
      const ft = prev.focusTimer;
      const durationMs = prev.settings.focusDurations[ft.mode] * 60 * 1000;
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          focusTimer: { ...ft, isRunning: false, startedAt: null, pausedRemainingMs: durationMs, durationMs },
        },
        summary: isAr ? 'تمت إعادة ضبط المؤقت' : 'Reset focus timer',
        ok: true,
      };
    }

    case 'createHabit': {
      const name = asString(args.name || args.title);
      if (!name) {
        return { nextState: prev, summary: isAr ? 'اسم العادة مطلوب' : 'Habit name is required', ok: false };
      }
      const catRaw = asString(args.category, 'routine');
      const category: HabitCategory = (['reading', 'studying', 'exercise', 'writing', 'learning', 'routine'] as HabitCategory[]).includes(
        catRaw as HabitCategory
      )
        ? (catRaw as HabitCategory)
        : 'routine';
      const habit: Habit = {
        id: createId('hab'),
        name,
        description: asString(args.description),
        icon: asString(args.icon, 'check'),
        color: 'blue',
        category,
        dailyTarget: Math.max(1, asNumber(args.dailyTarget ?? args.target, 1)),
        unit: asString(args.unit, isAr ? 'مرة' : 'times'),
        reminderTime: asString(args.reminderTime),
        weekdays: Array.isArray(args.weekdays) && args.weekdays.length > 0
          ? args.weekdays.map(Number).filter((d) => d >= 0 && d <= 6)
          : [0, 1, 2, 3, 4, 5, 6],
        createdAt: nowIso,
        updatedAt: nowIso,
        logs: {},
      };
      return {
        nextState: { ...prev, updatedAt: nowIso, habits: [habit, ...prev.habits] },
        summary: isAr ? `تمت إضافة العادة: ${habit.name}` : `Created habit: ${habit.name}`,
        ok: true,
      };
    }

    case 'updateHabit': {
      const target = findHabitByQuery(prev.habits, asString(args.habitId), asString(args.nameQuery || args.name));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على العادة' : 'Habit not found', ok: false };
      }
      const updated: Habit = {
        ...target,
        name: asString(args.newName, target.name),
        description: args.description !== undefined ? asString(args.description) : target.description,
        dailyTarget: args.dailyTarget !== undefined ? Math.max(1, asNumber(args.dailyTarget, target.dailyTarget)) : target.dailyTarget,
        unit: args.unit !== undefined ? asString(args.unit, target.unit) : target.unit,
        updatedAt: nowIso,
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          habits: prev.habits.map((h) => (h.id === target.id ? updated : h)),
        },
        summary: isAr ? `تم تحديث العادة: ${updated.name}` : `Updated habit: ${updated.name}`,
        ok: true,
      };
    }

    case 'completeHabit': {
      const target = findHabitByQuery(prev.habits, asString(args.habitId), asString(args.nameQuery || args.name));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على العادة' : 'Habit not found', ok: false };
      }
      const dateKey = normalizeDateInput(args.date, getTodayKey());
      const amount = args.amount !== undefined ? Math.max(0, asNumber(args.amount, target.dailyTarget)) : target.dailyTarget;
      const updated: Habit = {
        ...target,
        updatedAt: nowIso,
        logs: { ...target.logs, [dateKey]: amount },
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          habits: prev.habits.map((h) => (h.id === target.id ? updated : h)),
        },
        summary: isAr ? `تم تسجيل إنجاز العادة: ${target.name}` : `Logged habit: ${target.name}`,
        ok: true,
      };
    }

    case 'deleteHabit': {
      const target = findHabitByQuery(prev.habits, asString(args.habitId), asString(args.nameQuery || args.name));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على العادة' : 'Habit not found', ok: false };
      }
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          habits: prev.habits.filter((h) => h.id !== target.id),
        },
        summary: isAr ? `تم حذف العادة: ${target.name}` : `Deleted habit: ${target.name}`,
        ok: true,
      };
    }

    case 'createNote': {
      const title = asString(args.title, isAr ? 'مذكرة جديدة' : 'New Note');
      const content = asString(args.content);
      const colorRaw = asString(args.color, 'default');
      const color: NoteColor = (['default', 'blue', 'green', 'amber', 'red'] as NoteColor[]).includes(colorRaw as NoteColor)
        ? (colorRaw as NoteColor)
        : 'default';
      const note: Note = {
        id: createId('note'),
        title,
        content,
        tags: Array.isArray(args.tags) ? args.tags.map((t) => String(t).trim()).filter(Boolean) : [],
        color,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        nextState: { ...prev, updatedAt: nowIso, notes: [note, ...prev.notes] },
        summary: isAr ? `تم إنشاء المذكرة: ${note.title}` : `Created note: ${note.title}`,
        ok: true,
      };
    }

    case 'updateNote': {
      const target = findNoteByQuery(prev.notes, asString(args.noteId), asString(args.titleQuery || args.title));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على المذكرة' : 'Note not found', ok: false };
      }
      const updated: Note = {
        ...target,
        title: asString(args.newTitle, target.title),
        content: args.content !== undefined ? asString(args.content) : target.content,
        updatedAt: nowIso,
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          notes: prev.notes.map((n) => (n.id === target.id ? updated : n)),
        },
        summary: isAr ? `تم تحديث المذكرة: ${updated.title}` : `Updated note: ${updated.title}`,
        ok: true,
      };
    }

    case 'deleteNote': {
      const target = findNoteByQuery(prev.notes, asString(args.noteId), asString(args.titleQuery || args.title));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على المذكرة' : 'Note not found', ok: false };
      }
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          notes: prev.notes.filter((n) => n.id !== target.id),
        },
        summary: isAr ? `تم حذف المذكرة: ${target.title}` : `Deleted note: ${target.title}`,
        ok: true,
      };
    }

    case 'addWater': {
      let amountMl = asNumber(args.amountMl, 0);
      if (!amountMl && args.cups !== undefined) {
        amountMl = asNumber(args.cups, 1) * 250;
      }
      if (!amountMl && args.amount !== undefined) {
        const rawAmount = asNumber(args.amount, 250);
        amountMl = rawAmount <= 15 ? rawAmount * 250 : rawAmount;
      }
      if (amountMl <= 0) amountMl = 250;
      const log = {
        id: createId('water'),
        date: normalizeDateInput(args.date, getTodayKey()),
        amountMl: Math.round(amountMl),
        timestamp: nowIso,
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          water: {
            ...prev.water,
            logs: [log, ...prev.water.logs],
          },
        },
        summary: isAr ? `تم تسجيل شرب ${log.amountMl} مل مياه` : `Logged ${log.amountMl} ml of water`,
        ok: true,
      };
    }

    case 'createSleepRecord': {
      const bedtime = asString(args.bedtime, '23:30');
      const wakeTime = asString(args.wakeTime, '07:00');
      const qualityRaw = asString(args.quality, 'good').toLowerCase();
      const quality: SleepQuality = (['poor', 'fair', 'good', 'excellent'] as SleepQuality[]).includes(
        qualityRaw as SleepQuality
      )
        ? (qualityRaw as SleepQuality)
        : 'good';
      const durationMinutes = calculateSleepDurationMinutes(bedtime, wakeTime);
      const record: SleepRecord = {
        id: createId('sleep'),
        date: normalizeDateInput(args.date, getTodayKey()),
        bedtime,
        wakeTime,
        durationMinutes,
        quality,
        notes: asString(args.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          sleepRecords: [record, ...prev.sleepRecords],
        },
        summary: isAr ? `تم تسجيل النوم (${Math.round((durationMinutes / 60) * 10) / 10} ساعة)` : `Logged sleep record`,
        ok: true,
      };
    }

    case 'updateSleepRecord': {
      const id = asString(args.recordId);
      const dateKey = normalizeDateInput(args.date);
      const target = prev.sleepRecords.find((r) => (id ? r.id === id : dateKey ? r.date === dateKey : false));
      if (!target) {
        return { nextState: prev, summary: isAr ? 'لم يتم العثور على سجل النوم' : 'Sleep record not found', ok: false };
      }
      const bedtime = asString(args.bedtime, target.bedtime);
      const wakeTime = asString(args.wakeTime, target.wakeTime);
      const qualityRaw = asString(args.quality, target.quality).toLowerCase();
      const quality: SleepQuality = (['poor', 'fair', 'good', 'excellent'] as SleepQuality[]).includes(
        qualityRaw as SleepQuality
      )
        ? (qualityRaw as SleepQuality)
        : target.quality;
      const updated: SleepRecord = {
        ...target,
        bedtime,
        wakeTime,
        durationMinutes: calculateSleepDurationMinutes(bedtime, wakeTime),
        quality,
        notes: args.notes !== undefined ? asString(args.notes) : target.notes,
        updatedAt: nowIso,
      };
      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          sleepRecords: prev.sleepRecords.map((r) => (r.id === target.id ? updated : r)),
        },
        summary: isAr ? 'تم تحديث سجل النوم' : 'Updated sleep record',
        ok: true,
      };
    }

    case 'updateSettings': {
      const nextSettings = {
        ...prev.settings,
        focusDurations: { ...prev.settings.focusDurations },
        notifications: { ...prev.settings.notifications },
      };
      if (args.theme === 'dark' || args.theme === 'light') {
        nextSettings.theme = args.theme;
      }
      if (args.language === 'ar' || args.language === 'en') {
        nextSettings.language = args.language;
      }
      if (typeof args.userName === 'string') {
        nextSettings.userName = args.userName.trim();
      }
      if (args.pomodoroDuration !== undefined) {
        nextSettings.focusDurations.pomodoro = Math.max(1, Math.min(180, asNumber(args.pomodoroDuration, 25)));
      }
      if (args.shortBreakDuration !== undefined) {
        nextSettings.focusDurations.short_break = Math.max(1, Math.min(60, asNumber(args.shortBreakDuration, 5)));
      }
      if (args.longBreakDuration !== undefined) {
        nextSettings.focusDurations.long_break = Math.max(1, Math.min(90, asNumber(args.longBreakDuration, 15)));
      }

      let nextFocusTimer = prev.focusTimer;
      if (!nextFocusTimer.isRunning && args.pomodoroDuration !== undefined && nextFocusTimer.mode === 'pomodoro') {
        const ms = nextSettings.focusDurations.pomodoro * 60 * 1000;
        nextFocusTimer = { ...nextFocusTimer, durationMs: ms, pausedRemainingMs: ms };
      }

      return {
        nextState: {
          ...prev,
          updatedAt: nowIso,
          settings: nextSettings,
          focusTimer: nextFocusTimer,
        },
        summary: isAr ? 'تم تحديث إعدادات التطبيق' : 'Updated application settings',
        ok: true,
      };
    }

    default:
      return {
        nextState: prev,
        summary: isAr ? `أداة غير معروفة: ${action.toolName}` : `Unknown tool: ${action.toolName}`,
        ok: false,
      };
  }
}
